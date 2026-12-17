-- Leaderboards. Visitors can't touch these tables; they can only call the four functions below.
create table public.players (
  ticket uuid primary key default gen_random_uuid(), -- secret that proves the name is yours
  -- The live database also lets through one older name of 16 characters, so that player can go on.
  name text not null check (name ~ '^[A-Za-z0-9_.?]{1,15}$'),
  -- A copy of the player's progress, so a profile code can bring it back. Climbs unlock skins.
  climbs int not null default 0 check (climbs between 0 and 100000),
  streak int not null default 0 check (streak between 0 and climbs),
  last_day date,                                     -- the last daily climb
  skin text check (skin ~ '^[a-z]{1,20}$'),          -- the skin they wear; null until they choose one
  created_at timestamptz not null default now()
);
create unique index players_name on public.players (lower(name)); -- "Fox" and "fox" are one name

-- One row per player on each board: their only daily climb of that day, or their best endless one.
create table public.scores (
  id bigint generated always as identity primary key,
  player uuid not null references public.players on delete cascade,
  day date,                                          -- the daily climb's date; null means endless
  height int not null check (height between 0 and 1000000 and height % 100 = 0),
  created_at timestamptz not null default now(),
  unique nulls not distinct (player, day)            -- "nulls not distinct" makes endless count as one day too
);
-- In the order of the board. Endless climbs have no day, so they are filed under "infinity".
create index scores_board on public.scores (coalesce(day, 'infinity'), height desc, created_at);
alter table public.players enable row level security;
alter table public.scores enable row level security;
revoke all on public.players, public.scores from anon, authenticated;

-- Others see these names, so ones containing a rude word are refused, also when it is spelled
-- with numbers or symbols ("sh1t", "s_h.i?t"). A word list never catches everything.
-- "Therapist" and "pachinko" only look rude, so they are taken out first. That is fussy about capitals
-- and symbols on purpose: the other ways to write the first one stay refused.
create or replace function public.rude_name(p_name text) returns boolean language sql immutable set search_path = '' as $$
  select translate(lower(regexp_replace(p_name, '[Tt]herapist|[Pp]achinko', '', 'g')), '013457_.?', 'oieast') ~
    'fuck|shit|cunt|nigg|fagg|bitch|whore|slut|hitler|nazi|porn|penis|vagina|retard|trann[iy]|kike|chink|rapist|pedoph'
$$;
revoke all on function public.rude_name(text) from public, anon, authenticated;

-- Claims a name for a ticket. The player's game makes up the ticket, so if our reply gets lost
-- it can ask again and still get its name. With another name, the same ticket changes its name, and
-- the old one is free again. To remove a player
-- and their scores by hand, run:
--   delete from public.players where lower(name) = lower('TheirName');
-- shortcut: at most 100,000 names, so a spammer can't fill the database; add a limit per
-- visitor if the cap is ever reached.
create or replace function public.leaderboard_join(p_name text, p_ticket uuid default gen_random_uuid())
returns json language plpgsql security definer set search_path = '' as $$
begin
  if public.rude_name(p_name) then return json_build_object('error', 'rude'); end if;
  if (select count(*) from public.players) >= 100000 then return json_build_object('error', 'busy'); end if;
  insert into public.players (ticket, name) values (p_ticket, p_name)
  on conflict (ticket) do update set name = excluded.name;
  return json_build_object('ticket', p_ticket);
exception when unique_violation then return json_build_object('error', 'taken');
end $$;

-- Keeps the player's progress if it is further than what is saved, and the skin if one is sent,
-- then returns what is saved.
-- shortcut: the game counts the climbs, not the database, so a cheat can send a made-up number;
-- count the rows in scores instead if skins ever cost something.
create function public.player_sync(p_ticket uuid, p_climbs int, p_streak int, p_day date, p_skin text default null)
returns json language plpgsql security definer set search_path = '' as $$
declare me public.players;
begin
  update public.players set climbs = p_climbs, streak = p_streak, last_day = p_day
  where ticket = p_ticket and (p_climbs > climbs or (p_climbs = climbs and p_day > last_day));
  if p_skin is not null then update public.players set skin = p_skin where ticket = p_ticket; end if;
  select * into me from public.players where ticket = p_ticket;
  if not found then return json_build_object('error', 'unknown'); end if;
  return json_build_object('name', me.name, 'climbs', me.climbs, 'streak', me.streak, 'day', me.last_day, 'skin', me.skin,
    'best', (select coalesce(max(height), 0) from public.scores where player = p_ticket and day is null));
end $$;

-- The top 10, plus the caller's own place if they have one. Ties go to whoever got there first.
-- It reads the first 10 rows of the index and counts who is above you, so it stays quick with many players.
create function public.leaderboard_top(p_day date, p_ticket uuid default null)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'top', (select coalesce(json_agg(json_build_object('rank', rank, 'name', name, 'height', height) order by rank), '[]')
      from (select p.name, s.height, row_number() over (order by s.height desc, s.created_at) as rank
        from public.scores s join public.players p on p.ticket = s.player
        where coalesce(s.day, 'infinity') = coalesce(p_day, 'infinity')
        order by s.height desc, s.created_at limit 10) best),
    'me', (select json_build_object('rank', (select 1 + count(*) from public.scores s
          where coalesce(s.day, 'infinity') = coalesce(p_day, 'infinity') and s.height >= mine.height
            and (s.height > mine.height or s.created_at < mine.created_at)),
        'name', p.name, 'height', mine.height)
      from public.scores mine join public.players p on p.ticket = mine.player
      where mine.player = p_ticket and coalesce(mine.day, 'infinity') = coalesce(p_day, 'infinity')));
$$;

-- Records a finished climb, then returns the board it belongs to. The first daily climb
-- counts, and in endless only a better climb replaces the old one.
-- shortcut: the game works out the score, not the database, so a cheat can send a made-up
-- height within these limits; replay the answers here if that becomes a problem.
create function public.leaderboard_submit(p_ticket uuid, p_day date, p_height int)
returns json language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.players where ticket = p_ticket)
  then return json_build_object('error', 'unknown'); end if;
  -- "Today" differs around the world, so allow a day either side.
  -- No daily climb can pass 20,700 m: two keyboard resets, then a last answer with all 26 letters.
  if p_day is not null and (abs(p_day - (now() at time zone 'utc')::date) > 1 or p_height > 20700)
  then raise exception 'not a possible daily climb'; end if;
  insert into public.scores as old (player, day, height) values (p_ticket, p_day, p_height)
  on conflict (player, day) do update set height = excluded.height, created_at = now()
  where old.day is null and excluded.height > old.height;
  return public.leaderboard_top(p_day, p_ticket);
end $$;

revoke all on function public.leaderboard_join(text, uuid), public.player_sync(uuid, int, int, date, text),
  public.leaderboard_top(date, uuid), public.leaderboard_submit(uuid, date, int) from public;
grant execute on function public.leaderboard_join(text, uuid), public.player_sync(uuid, int, int, date, text),
  public.leaderboard_top(date, uuid), public.leaderboard_submit(uuid, date, int) to anon, authenticated;
