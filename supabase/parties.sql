-- Multiplayer parties of 2 to 5. The database is the referee: it deals the prompts, keeps the
-- clock and hides each answer until everyone is done. Visitors can't touch these tables at
-- all; they can only call the functions below. Run leaderboard.sql first (it has rude_name).
create table public.parties (
  code text primary key,
  prompts text[] not null,
  round smallint not null default 0,              -- 0 to 6; 7 means the climb is over
  starts_at timestamptz,                          -- when this round's prompt appears; null in the lobby
  created_at timestamptz not null default now()
);
create table public.party_players (
  code text not null references public.parties on delete cascade,
  seat smallint not null check (seat between 0 and 4),
  ticket uuid not null,                           -- secret that proves the seat is yours
  name text not null check (name ~ '^[A-Za-z0-9_]{3,16}$'),
  skin text not null check (skin ~ '^[a-z]{1,20}$'), -- the game ignores skins it doesn't know
  joined_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),     -- when their game last asked how things stand
  primary key (code, seat),
  unique (code, ticket)
);
create table public.party_turns (
  code text not null,
  round smallint not null,
  seat smallint not null,
  answer text not null check (answer ~ '^[a-z0-9 ]{0,60}$'), -- '' is a miss
  primary key (code, round, seat),
  foreign key (code, seat) references public.party_players on delete cascade
);
alter table public.parties enable row level security;
alter table public.party_players enable row level security;
alter table public.party_turns enable row level security;
revoke all on public.parties, public.party_players, public.party_turns from anon, authenticated;

-- Every function that changes a party locks its row first, so calls for one party take turns.

-- Takes a seat before the climb starts. The player's game makes up the ticket, so if our reply
-- gets lost it can ask again and still get its seat.
create function public.party_join(p_code text, p_ticket uuid, p_name text, p_skin text)
returns json language plpgsql security definer set search_path = '' as $$
declare room public.parties;
begin
  if public.rude_name(p_name) then return json_build_object('error', 'rude'); end if;
  select * into room from public.parties where code = p_code for update;
  if not found or not exists (select 1 from public.party_players p
    where p.code = p_code and p.seen_at > now() - interval '10 minutes')
  then return json_build_object('error', 'missing'); end if;
  if exists (select 1 from public.party_players p where p.code = p_code and p.ticket = p_ticket) then
    return json_build_object('code', p_code);
  end if;
  if room.starts_at is not null then return json_build_object('error', 'started'); end if;
  -- Someone who closed the game a while ago doesn't keep a seat or a name from the others.
  delete from public.party_players p where p.code = p_code and p.seen_at < now() - interval '3 minutes'
    and ((select count(*) from public.party_players q where q.code = p_code) = 5 or lower(p.name) = lower(p_name));
  if exists (select 1 from public.party_players p where p.code = p_code and lower(p.name) = lower(p_name))
  then return json_build_object('error', 'taken'); end if;
  insert into public.party_players (code, seat, ticket, name, skin)
    select p_code, s, p_ticket, p_name, p_skin from generate_series(0, 4) s
    where not exists (select 1 from public.party_players p where p.code = p_code and p.seat = s)
    order by s limit 1;
  if not found then return json_build_object('error', 'full'); end if;
  return json_build_object('code', p_code);
end $$;

-- Makes a party with one player in it, and returns its code.
-- shortcut: at most 2000 parties at once, so a spammer can't fill the database; add a
-- limit per player if the cap is ever reached.
create function public.party_create(p_prompts text[], p_ticket uuid, p_name text, p_skin text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := 'BCDFGHJKLMNPQRSTVWXZ';
  new_code text;
begin
  if coalesce(array_length(p_prompts, 1), 0) <> 7 or (select count(distinct prompt_id)
    from public.answer_counts where prompt_id = any(p_prompts)) <> 7
  then raise exception 'a party needs 7 known prompts'; end if;
  if public.rude_name(p_name) then return json_build_object('error', 'rude'); end if;
  delete from public.parties where created_at < now() - interval '2 hours';
  if (select count(*) from public.parties) >= 2000 then return json_build_object('error', 'busy'); end if;
  loop -- try again in the rare case that the code is taken
    insert into public.parties (code, prompts) values (
      (select string_agg(substr(letters, 1 + floor(random() * 20)::int, 1), '') from generate_series(1, 4)), p_prompts)
    on conflict do nothing returning code into new_code;
    exit when found;
  end loop;
  insert into public.party_players (code, seat, ticket, name, skin) values (new_code, 0, p_ticket, p_name, p_skin);
  return json_build_object('code', new_code);
end $$;

-- Each player's game calls this about once a second. It moves the climb along when it is
-- time to, then reports everything that player is allowed to know.
create function public.party_state(p_code text, p_ticket uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare
  room public.parties;
  me smallint;
  away constant timestamptz := now() - interval '10 seconds'; -- not seen since then? Then they're away
begin
  select * into room from public.parties where code = p_code for update;
  update public.party_players set seen_at = now() where code = p_code and ticket = p_ticket returning seat into me;
  if me is null then return json_build_object('error', 'missing'); end if;

  if room.starts_at is not null and room.round < 7 then
    -- Out of time (25 seconds, plus 2 for a slow connection): whoever is missing scores a miss.
    -- So do players who are away, once everyone who is still here has answered.
    insert into public.party_turns select p_code, room.round, p.seat, '' from public.party_players p
    where p.code = p_code and (now() > room.starts_at + interval '27 seconds' or p.seen_at < away and not exists (
      select 1 from public.party_players q where q.code = p_code and q.seen_at >= away and not exists (
        select 1 from public.party_turns t where t.code = p_code and t.round = room.round and t.seat = q.seat)))
    on conflict do nothing;
    -- All in: leave 8 seconds to compare, then the next prompt.
    if (select count(*) from public.party_turns t where t.code = p_code and t.round = room.round)
      = (select count(*) from public.party_players p where p.code = p_code)
    then
      update public.parties set round = round + 1, starts_at = now() + interval '8 seconds'
      where code = p_code returning * into room;
    end if;
  end if;

  return json_build_object(
    'round', room.round,
    'seat', me,
    -- Who can press Start: whoever joined first. If they are gone for 3 minutes, the next one can.
    -- (An iPhone freezes the game while its player sends the code to friends.)
    'leader', (select p.seat from public.party_players p where p.code = p_code
      and p.seen_at > now() - interval '3 minutes' order by p.joined_at, p.seat limit 1),
    'startsIn', extract(epoch from room.starts_at - now()), -- seconds; negative once it has begun
    'prompts', case when room.starts_at is not null then room.prompts end,
    'players', (select json_agg(json_build_object(
      'seat', p.seat, 'name', p.name, 'skin', p.skin, 'away', p.seen_at < away,
      'answered', exists (select 1 from public.party_turns t where t.code = p_code and t.round = room.round and t.seat = p.seat),
      -- Only finished rounds, so nobody can peek at an answer early.
      'answers', (select coalesce(json_agg(t.answer order by t.round), '[]') from public.party_turns t
        where t.code = p_code and t.seat = p.seat and t.round < room.round)
    ) order by p.seat) from public.party_players p where p.code = p_code));
end $$;

-- Starts the climb for everyone, if the leader asks and at least two players are here.
create function public.party_start(p_code text, p_ticket uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare state json := public.party_state(p_code, p_ticket); -- this also locks the party
begin
  if state->>'error' is not null or state->>'startsIn' is not null or state->>'leader' <> state->>'seat' then return state; end if;
  if (select count(*) from public.party_players where code = p_code and seen_at > now() - interval '10 seconds') < 2
  then return state; end if;
  -- Leave out anyone who closed the game. Someone who was here a moment ago can still come back.
  delete from public.party_players where code = p_code and seen_at < now() - interval '3 minutes';
  update public.parties set starts_at = now() + interval '5 seconds' where code = p_code;
  return public.party_state(p_code, p_ticket);
end $$;

-- Locks in an answer. The first one counts; late, early or repeated ones are ignored.
-- shortcut: the game checks answers, not the database, so a determined cheat could send
-- any listed answer; check them here if parties ever count for anything.
create function public.party_answer(p_code text, p_ticket uuid, p_round smallint, p_answer text)
returns json language plpgsql security definer set search_path = '' as $$
declare room public.parties;
begin
  select * into room from public.parties where code = p_code for update;
  if room.round = p_round and p_round < 7
    and now() between room.starts_at - interval '1 second' and room.starts_at + interval '27 seconds'
  then
    insert into public.party_turns
    select p_code, p_round, seat, p_answer from public.party_players where code = p_code and ticket = p_ticket
    on conflict do nothing;
  end if;
  return public.party_state(p_code, p_ticket);
end $$;

-- In the lobby this frees the seat. Later the player's climb stays, but nobody waits for them.
create function public.party_leave(p_code text, p_ticket uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare room public.parties;
begin
  select * into room from public.parties where code = p_code for update;
  if room.starts_at is null then
    delete from public.party_players where code = p_code and ticket = p_ticket;
    delete from public.parties where code = p_code
      and not exists (select 1 from public.party_players where code = p_code);
  else
    update public.party_players set seen_at = '-infinity' where code = p_code and ticket = p_ticket;
  end if;
end $$;

revoke all on function public.party_create(text[], uuid, text, text), public.party_join(text, uuid, text, text),
  public.party_state(text, uuid), public.party_start(text, uuid),
  public.party_answer(text, uuid, smallint, text), public.party_leave(text, uuid) from public;
grant execute on function public.party_create(text[], uuid, text, text), public.party_join(text, uuid, text, text),
  public.party_state(text, uuid), public.party_start(text, uuid),
  public.party_answer(text, uuid, smallint, text), public.party_leave(text, uuid) to anon, authenticated;
