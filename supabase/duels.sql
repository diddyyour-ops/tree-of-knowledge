-- Live duels. The database is the referee: it deals the prompts, keeps the clock and
-- hides each answer until both players are done. Visitors can't touch these tables at
-- all; they can only call the four functions below.
create table public.duels (
  code text primary key,
  prompts text[] not null,
  host uuid not null default gen_random_uuid(),   -- secret ticket of the player who made the room
  guest uuid,                                     -- secret ticket of the player who joined
  host_seen timestamptz not null default now(),
  guest_seen timestamptz,
  -- What each player wears, like 'ghostfire'. The game ignores names it doesn't know.
  host_skin text not null default 'scarf' check (host_skin ~ '^[a-z]{1,20}$'),
  guest_skin text not null default 'scarf' check (guest_skin ~ '^[a-z]{1,20}$'),
  round smallint not null default 0,              -- 0 to 6; 7 means the duel is over
  starts_at timestamptz,                          -- when this round's prompt appears
  created_at timestamptz not null default now()
);
create table public.duel_turns (
  code text not null references public.duels on delete cascade,
  round smallint not null,
  seat smallint not null check (seat in (0, 1)),  -- 0 = host, 1 = guest
  answer text not null check (answer ~ '^[a-z0-9 ]{0,60}$'), -- '' is a miss
  primary key (code, round, seat)
);
alter table public.duels enable row level security;
alter table public.duel_turns enable row level security;
revoke all on public.duels, public.duel_turns from anon, authenticated;

-- Makes a room and returns its code and the host's ticket.
-- shortcut: at most 2000 rooms at once, so a spammer can't fill the database; add a
-- limit per player if the cap is ever reached.
create function public.duel_create(p_prompts text[], p_skin text default 'scarf')
returns json language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := 'BCDFGHJKLMNPQRSTVWXZ';
  room public.duels;
begin
  if coalesce(array_length(p_prompts, 1), 0) <> 7 or (select count(distinct prompt_id)
    from public.answer_counts where prompt_id = any(p_prompts)) <> 7
  then raise exception 'a duel needs 7 known prompts'; end if;
  delete from public.duels where created_at < now() - interval '2 hours';
  if (select count(*) from public.duels) >= 2000 then return json_build_object('error', 'busy'); end if;
  loop -- try again in the rare case that the code is taken
    insert into public.duels (code, prompts, host_skin) values (
      (select string_agg(substr(letters, 1 + floor(random() * 20)::int, 1), '') from generate_series(1, 4)),
      p_prompts, p_skin)
    on conflict do nothing returning * into room;
    exit when found;
  end loop;
  return json_build_object('code', room.code, 'ticket', room.host);
end $$;

-- Takes the empty seat. The row lock means two people can't both get it. The guest's game
-- makes up the ticket, so if our reply gets lost it can ask again and still get its seat.
create function public.duel_join(p_code text, p_skin text default 'scarf', p_ticket uuid default gen_random_uuid())
returns json language plpgsql security definer set search_path = '' as $$
declare room public.duels;
begin
  select * into room from public.duels where code = p_code for update;
  if not found or room.host_seen < now() - interval '10 minutes' then
    return json_build_object('error', 'missing');
  end if;
  if room.guest <> p_ticket then return json_build_object('error', 'full'); end if;
  update public.duels set guest = p_ticket, guest_seen = now(), guest_skin = p_skin
  where code = p_code returning * into room;
  return json_build_object('code', room.code, 'ticket', room.guest);
end $$;

-- Each player's game calls this about once a second. It moves the duel along when it is
-- time to, then reports everything that player is allowed to know.
create function public.duel_state(p_code text, p_ticket uuid)
returns json language plpgsql security definer set search_path = '' as $$
declare
  room public.duels;
  me smallint;
  rival_away boolean;
begin
  update public.duels set
    host_seen = case when host = p_ticket then now() else host_seen end,
    guest_seen = case when guest = p_ticket then now() else guest_seen end
  where code = p_code and p_ticket in (host, guest) returning * into room;
  if not found then return json_build_object('error', 'missing'); end if;
  me := case when room.host = p_ticket then 0 else 1 end;
  rival_away := coalesce(case me when 0 then room.guest_seen else room.host_seen end
    < now() - interval '10 seconds', true);

  if room.starts_at is null then
    -- Start only when both players are looking at the game: the host may have switched
    -- to another app to send the code.
    if least(room.host_seen, room.guest_seen) > now() - interval '4 seconds' and room.guest is not null then
      update public.duels set starts_at = now() + interval '5 seconds'
      where code = p_code returning * into room;
    end if;
  elsif room.round < 7 then
    -- Out of time (25 seconds, plus 2 for a slow connection): whoever is missing scores a miss.
    if now() > room.starts_at + interval '27 seconds' then
      insert into public.duel_turns select p_code, room.round, s, '' from generate_series(0, 1) s
      on conflict do nothing;
    -- Don't make a player wait for someone who has left.
    elsif rival_away and exists (select 1 from public.duel_turns
      where code = p_code and round = room.round and seat = me) then
      insert into public.duel_turns values (p_code, room.round, 1 - me, '') on conflict do nothing;
    end if;
    -- Both are in: leave 8 seconds to compare, then the next prompt.
    if (select count(*) from public.duel_turns where code = p_code and round = room.round) = 2 then
      update public.duels set round = round + 1, starts_at = now() + interval '8 seconds'
      where code = p_code returning * into room;
    end if;
  end if;

  return json_build_object(
    'round', room.round,
    'seat', me,
    'joined', room.guest is not null,
    'rivalAway', rival_away,
    'rivalSkin', case me when 0 then room.guest_skin else room.host_skin end,
    'startsIn', extract(epoch from room.starts_at - now()), -- seconds; negative once it has begun
    'prompts', case when room.starts_at is not null then room.prompts end,
    'answered', exists (select 1 from public.duel_turns where code = p_code and round = room.round and seat = me),
    'rivalAnswered', exists (select 1 from public.duel_turns where code = p_code and round = room.round and seat = 1 - me),
    -- Only finished rounds, so nobody can peek at an answer early.
    'mine', (select coalesce(json_agg(answer order by round), '[]') from public.duel_turns
      where code = p_code and seat = me and round < room.round),
    'theirs', (select coalesce(json_agg(answer order by round), '[]') from public.duel_turns
      where code = p_code and seat = 1 - me and round < room.round));
end $$;

-- Locks in an answer. The first one counts; late, early or repeated ones are ignored.
-- shortcut: the game checks answers, not the database, so a determined cheat could send
-- any listed answer; check them here if duels ever count for anything.
create function public.duel_answer(p_code text, p_ticket uuid, p_round smallint, p_answer text)
returns json language plpgsql security definer set search_path = '' as $$
begin
  insert into public.duel_turns
  select d.code, d.round, case when d.host = p_ticket then 0 else 1 end, p_answer
  from public.duels d
  where d.code = p_code and p_ticket in (d.host, d.guest) and d.round = p_round and d.round < 7
    and now() between d.starts_at - interval '1 second' and d.starts_at + interval '27 seconds'
  for update
  on conflict do nothing;
  return public.duel_state(p_code, p_ticket);
end $$;

revoke all on function public.duel_create(text[], text), public.duel_join(text, text, uuid),
  public.duel_state(text, uuid), public.duel_answer(text, uuid, smallint, text) from public;
grant execute on function public.duel_create(text[], text), public.duel_join(text, text, uuid),
  public.duel_state(text, uuid), public.duel_answer(text, uuid, smallint, text) to anon, authenticated;
