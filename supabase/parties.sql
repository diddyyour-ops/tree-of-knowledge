-- Multiplayer parties of 2 to 5. The database is the referee: it deals the prompts, keeps the
-- clock and hides each answer until everyone is done. Visitors can't touch these tables at
-- all; they can only call the functions below. Run leaderboard.sql first (it has rude_name).
--
-- There are two games. In 'climb' everyone answers 7 prompts at the same time. In 'potato'
-- (Climbathon) one player answers at a time, and whoever has 3 misses is out.
create table public.parties (
  code text primary key,
  prompts text[] not null,
  game text not null default 'climb' check (game in ('climb', 'potato')),
  round smallint not null default 0,              -- 0 to 6; 7 means the climb is over
  starts_at timestamptz,                          -- when this round's prompt appears; null in the lobby
  -- Climbathon only. There `starts_at` is when the turn of the player in seat `up` begins.
  up smallint,                                    -- null in the lobby, and once the game is over
  typing text not null default '',                -- what that player is typing, for the others to see
  created_at timestamptz not null default now()
);
create table public.party_players (
  code text not null references public.parties on delete cascade,
  seat smallint not null check (seat between 0 and 4),
  ticket uuid not null,                           -- secret that proves the seat is yours
  name text not null check (name ~ '^[A-Za-z0-9_.?]{1,15}$'),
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
  hit boolean,                                    -- Climbathon only: did it light a new letter?
  at timestamptz not null default clock_timestamp(),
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
create function public.party_create(p_prompts text[], p_ticket uuid, p_name text, p_skin text, p_game text default 'climb')
returns json language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := 'BCDFGHJKLMNPQRSTVWXZ';
  new_code text;
  many constant int := case p_game when 'potato' then 12 else 7 end;
begin
  if coalesce(array_length(p_prompts, 1), 0) <> many or (select count(distinct prompt_id)
    from public.answer_counts where prompt_id = any(p_prompts)) <> many
  then raise exception 'a party needs % known prompts', many; end if;
  if public.rude_name(p_name) then return json_build_object('error', 'rude'); end if;
  delete from public.parties where created_at < now() - interval '2 hours';
  if (select count(*) from public.parties) >= 2000 then return json_build_object('error', 'busy'); end if;
  loop -- try again in the rare case that the code is taken
    insert into public.parties (game, code, prompts) values (p_game,
      (select string_agg(substr(letters, 1 + floor(random() * 20)::int, 1), '') from generate_series(1, 4)), p_prompts)
    on conflict do nothing returning code into new_code;
    exit when found;
  end loop;
  insert into public.party_players (code, seat, ticket, name, skin) values (new_code, 0, p_ticket, p_name, p_skin);
  return json_build_object('code', new_code);
end $$;

-- Climbathon: who is still on the cliff, in order of seat. Out are players with 3 misses and
-- players who left.
create function public.potato_alive(p_code text) returns smallint[] language sql stable set search_path = '' as $$
  select coalesce(array_agg(p.seat order by p.seat), '{}') from public.party_players p
  where p.code = p_code and p.seen_at > '-infinity'
    and (select count(*) from public.party_turns t where t.code = p_code and t.seat = p.seat and not t.hit) < 3
$$;

-- Climbathon: seconds to answer. One less each round, but never under 7 (potatoSeconds in rules.js).
create function public.potato_seconds(p_round int) returns int language sql immutable set search_path = '' as $$
  select greatest(7, 12 - p_round)
$$;

-- Climbathon: hands the potato to the next player. Everyone gets the same prompt once, and then
-- the next round starts, each time with a different player first. It is over when one player is
-- left, or after 12 rounds.
create function public.potato_pass(p_code text) returns void language plpgsql set search_path = '' as $$
declare
  room public.parties;
  alive constant smallint[] := public.potato_alive(p_code);
  next_up smallint;
begin
  select * into room from public.parties where code = p_code;
  -- Going round from the player who just had it: whoever has not had this prompt yet.
  select s into next_up from unnest(alive) s
  where not exists (select 1 from public.party_turns t where t.code = p_code and t.round = room.round and t.seat = s)
  order by s <= room.up, s limit 1;
  if cardinality(alive) < 2 or next_up is null and room.round >= 11 then
    update public.parties set up = null, typing = '' where code = p_code;
  elsif next_up is not null then -- 2.5 seconds to watch the jump or the bang
    update public.parties set up = next_up, typing = '', starts_at = now() + interval '2.5 seconds' where code = p_code;
  else -- 5 seconds, because there is a new prompt to read
    update public.parties set round = round + 1, up = alive[1 + (room.round + 1) % cardinality(alive)],
      typing = '', starts_at = now() + interval '5 seconds' where code = p_code;
  end if;
end $$;

-- Each player's game calls this about once a second. It moves the climb along when it is
-- time to, then reports everything that player is allowed to know. In Climbathon the player whose
-- turn it is also sends what they have typed so far.
create function public.party_state(p_code text, p_ticket uuid, p_typing text default null)
returns json language plpgsql security definer set search_path = '' as $$
declare
  room public.parties;
  me smallint;
  away constant timestamptz := now() - interval '10 seconds'; -- not seen since then? Then they're away
begin
  select * into room from public.parties where code = p_code for update;
  -- A call that was still on its way when its player left must not bring them back.
  update public.party_players set seen_at = now() where code = p_code and ticket = p_ticket and seen_at > '-infinity'
  returning seat into me;
  if me is null then return json_build_object('error', 'missing'); end if;

  if room.game = 'potato' and room.up is not null then
    -- They left in the middle of their turn, or everyone else left.
    if room.up <> all(public.potato_alive(p_code)) or cardinality(public.potato_alive(p_code)) < 2 then
      perform public.potato_pass(p_code);
    -- Out of time, with 2 seconds extra for a slow connection. Nobody waits that long for someone
    -- who lost their connection.
    elsif now() > room.starts_at + make_interval(secs => public.potato_seconds(room.round) + 2)
      or now() > room.starts_at + interval '3 seconds'
        and exists (select 1 from public.party_players p where p.code = p_code and p.seat = room.up and p.seen_at < away)
    then
      insert into public.party_turns (code, round, seat, answer, hit) values (p_code, room.round, room.up, '', false);
      perform public.potato_pass(p_code);
    elsif room.up = me and p_typing is not null then
      update public.parties set typing = case when p_typing !~ '^[a-z0-9 ]{0,60}$' or public.rude_name(p_typing)
        then '' else p_typing end where code = p_code;
    end if;
    select * into room from public.parties where code = p_code;
  end if;

  if room.game = 'climb' and room.starts_at is not null and room.round < 7 then
    -- Out of time (25 seconds, plus 2 for a slow connection): whoever is missing scores a miss.
    -- So do players who are away, once everyone who is still here has answered.
    insert into public.party_turns (code, round, seat, answer) select p_code, room.round, p.seat, '' from public.party_players p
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
    'game', room.game,
    'round', room.round,
    'seat', me,
    'up', room.up,
    'typing', room.typing,
    -- Climbathon has no secrets: every turn so far, in the order they were played.
    'turns', case when room.game = 'potato' then (select coalesce(json_agg(json_build_object(
      'round', t.round, 'seat', t.seat, 'answer', t.answer, 'hit', t.hit) order by t.at), '[]')
      from public.party_turns t where t.code = p_code) end,
    -- Who can press Start: whoever joined first. If they are gone for 3 minutes, the next one can.
    -- (An iPhone freezes the game while its player sends the code to friends.)
    'leader', (select p.seat from public.party_players p where p.code = p_code
      and p.seen_at > now() - interval '3 minutes' order by p.joined_at, p.seat limit 1),
    'startsIn', extract(epoch from room.starts_at - now()), -- seconds; negative once it has begun
    'prompts', case when room.starts_at is not null then room.prompts end,
    'players', (select json_agg(json_build_object(
      'seat', p.seat, 'name', p.name, 'skin', p.skin, 'away', p.seen_at < away, 'left', p.seen_at = '-infinity',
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
  update public.parties set starts_at = now() + interval '5 seconds',
    up = case game when 'potato' then (select min(seat) from public.party_players where code = p_code) end
  where code = p_code;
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
  if room.game = 'climb' and room.round = p_round and p_round < 7
    and now() between room.starts_at - interval '1 second' and room.starts_at + interval '27 seconds'
  then
    insert into public.party_turns (code, round, seat, answer)
    select p_code, p_round, seat, p_answer from public.party_players where code = p_code and ticket = p_ticket
    on conflict do nothing;
  end if;
  return public.party_state(p_code, p_ticket);
end $$;

-- Climbathon: the answer of the player whose turn it is. `p_hit` says whether it lit a new letter.
-- The same shortcut as in party_answer: the game checks that, not the database.
create function public.potato_answer(p_code text, p_ticket uuid, p_round smallint, p_answer text, p_hit boolean)
returns json language plpgsql security definer set search_path = '' as $$
declare room public.parties;
begin
  select * into room from public.parties where code = p_code for update;
  if room.round = p_round and exists (select 1 from public.party_players where code = p_code and ticket = p_ticket and seat = room.up)
    and now() between room.starts_at - interval '1 second'
      and room.starts_at + make_interval(secs => public.potato_seconds(p_round) + 2)
  then
    insert into public.party_turns (code, round, seat, answer, hit)
      values (p_code, p_round, room.up, p_answer, coalesce(p_hit and p_answer <> '', false));
    perform public.potato_pass(p_code);
  end if;
  return public.party_state(p_code, p_ticket);
end $$;

-- In the lobby this frees the seat. Later the player's climb stays, but nobody waits for them.
-- Once a Climbathon is over nothing changes, or a winner who closes the results would count as a quitter.
create function public.party_leave(p_code text, p_ticket uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare room public.parties;
begin
  select * into room from public.parties where code = p_code for update;
  if room.starts_at is null then
    delete from public.party_players where code = p_code and ticket = p_ticket;
    delete from public.parties where code = p_code
      and not exists (select 1 from public.party_players where code = p_code);
  elsif room.game = 'climb' or room.up is not null then
    update public.party_players set seen_at = '-infinity' where code = p_code and ticket = p_ticket;
  end if;
end $$;

revoke all on function public.party_create(text[], uuid, text, text, text), public.party_join(text, uuid, text, text),
  public.party_state(text, uuid, text), public.party_start(text, uuid),
  public.party_answer(text, uuid, smallint, text), public.potato_answer(text, uuid, smallint, text, boolean),
  public.party_leave(text, uuid) from public;
revoke all on function public.potato_alive(text), public.potato_seconds(int), public.potato_pass(text)
  from public, anon, authenticated; -- only the functions above use these
grant execute on function public.party_create(text[], uuid, text, text, text), public.party_join(text, uuid, text, text),
  public.party_state(text, uuid, text), public.party_start(text, uuid),
  public.party_answer(text, uuid, smallint, text), public.potato_answer(text, uuid, smallint, text, boolean),
  public.party_leave(text, uuid) to anon, authenticated;
