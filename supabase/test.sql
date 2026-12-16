-- Checks the rules in schema.sql, duels.sql and leaderboard.sql on the real database.
-- Paste it into the SQL Editor on supabase.com after changing any of them. It ends with
-- "All database checks passed", or stops at the first check that fails.
--
-- Everything between BEGIN and ROLLBACK is undone at the end, so no player ever sees it.
-- The clock stands still in there, so instead of waiting the test moves a round's start.
begin;
do $$
declare
  ids text[] := array(select distinct prompt_id from public.answer_counts limit 7);
  room json; guest json; s json; fox json; owl json; ticket uuid;
  code text; h uuid; g uuid;
begin
  -- ---------- live duels ----------
  room := public.duel_create(ids, 'saint');
  code := room->>'code'; h := (room->>'ticket')::uuid;
  s := public.duel_state(code, h);
  assert s->>'prompts' is null, 'the host sees the prompts before anyone has joined';
  guest := public.duel_join(code, 'ghostfire'); g := (guest->>'ticket')::uuid;
  assert public.duel_join(code)->>'error' = 'full', 'a third player got in';
  assert public.duel_join(code, 'ghostfire', g)->>'ticket' = g::text, 'a guest whose reply got lost is locked out';
  assert public.duel_state(code, gen_random_uuid())->>'error' = 'missing', 'a stranger can watch a duel';

  assert public.duel_state(code, g)->>'rivalSkin' = 'saint', 'the guest sees the wrong skin on the host';
  assert public.duel_state(code, h)->>'rivalSkin' = 'ghostfire', 'the host sees the wrong skin on the guest';
  begin
    perform public.duel_create(ids, 'Not a skin!');
    assert false, 'a skin name with symbols was allowed';
  exception when check_violation then null; -- refused, as it should be
  end;

  perform public.duel_state(code, h); -- both are here now, so this starts the countdown
  s := public.duel_answer(code, h, 0::smallint, 'too early');
  assert not (s->>'answered')::boolean, 'an answer counted during the countdown';

  update public.duels d set starts_at = now() - interval '5 seconds' where d.code = room->>'code';
  perform public.duel_answer(code, h, 0::smallint, 'lion');
  perform public.duel_answer(code, h, 0::smallint, 'zebra'); -- only the first answer counts
  s := public.duel_state(code, g);
  assert (s->>'rivalAnswered')::boolean, 'the guest is not told that the host has answered';
  assert s->>'theirs' = '[]' and s::text not like '%lion%', 'the guest can see the answer early';

  s := public.duel_answer(code, g, 0::smallint, 'fox');
  assert (s->>'round')::int = 1, 'the duel did not move on after both answers';
  assert s->'theirs'->>0 = 'lion' and s->'mine'->>0 = 'fox', 'the revealed answers are wrong';

  update public.duels d set starts_at = now() - interval '28 seconds' where d.code = room->>'code';
  s := public.duel_answer(code, h, 1::smallint, 'too late');
  assert (s->>'round')::int = 2 and s->'mine'->>1 = '', 'a late answer counted';

  -- ---------- leaderboards ----------
  fox := public.leaderboard_join('zz_test_fox'); ticket := (fox->>'ticket')::uuid;
  owl := public.leaderboard_join('ZZ_Test_Fox');
  assert owl->>'error' = 'taken', 'the same name in capitals was allowed';
  assert public.leaderboard_join('F_u_c_k99')->>'error' = 'rude', 'a rude name was allowed';
  assert public.leaderboard_join('sh1t_lord')->>'error' = 'rude', 'a rude name with numbers was allowed';
  assert public.leaderboard_submit(gen_random_uuid(), null, 100)->>'error' = 'unknown', 'a made-up ticket can score';

  assert public.leaderboard_join('zz_test_fox', ticket)->>'ticket' = ticket::text, 'a player whose reply got lost loses the name';
  assert public.leaderboard_join('zz_test_fox', gen_random_uuid())->>'error' = 'taken', 'a name can be stolen';

  -- Progress saved online only goes up, and needs the right ticket.
  perform public.player_sync(ticket, 14, 3, '2026-12-14');
  s := public.player_sync(ticket, 0, 0, null);
  assert (s->>'climbs')::int = 14 and (s->>'streak')::int = 3 and s->>'name' = 'zz_test_fox', 'an empty browser wiped the saved progress';
  assert public.player_sync(gen_random_uuid(), 1, 1, '2026-12-14')->>'error' = 'unknown', 'a made-up ticket has progress';

  -- The chosen skin is saved, and signing in (which sends no skin) brings it back.
  assert s->>'skin' is null, 'a player who never chose a skin has one';
  perform public.player_sync(ticket, 14, 3, '2026-12-14', 'ghostfire');
  assert public.player_sync(ticket, 0, 0, null)->>'skin' = 'ghostfire', 'the chosen skin is not brought back';
  begin
    perform public.player_sync(ticket, 14, 3, '2026-12-14', 'Not a skin!');
    assert false, 'a skin name with symbols was saved';
  exception when check_violation then null; -- refused, as it should be
  end;

  -- Endless keeps the best climb, in one row.
  perform public.leaderboard_submit(ticket, null, 900000);
  s := public.leaderboard_submit(ticket, null, 100);
  assert (s->'me'->>'height')::int = 900000, 'a lower climb replaced the best one';
  s := public.leaderboard_submit(ticket, null, 1000000);
  assert (s->'me'->>'height')::int = 1000000 and (s->'me'->>'rank')::int = 1, 'a better climb was not recorded';
  assert (public.player_sync(ticket, 0, 0, null)->>'best')::int = 1000000, 'the best endless climb is not brought back';
  assert (select count(*) from public.scores where player = ticket) = 1, 'endless climbs pile up';

  -- Daily keeps the first one, because everyone gets a single try.
  perform public.leaderboard_submit(ticket, (now() at time zone 'utc')::date, 300);
  s := public.leaderboard_submit(ticket, (now() at time zone 'utc')::date, 5000);
  assert (s->'me'->>'height')::int = 300, 'a second try at the daily climb counted';
  begin
    perform public.leaderboard_submit(ticket, (now() at time zone 'utc')::date + 5, 300);
    assert false, 'a daily climb from the future counted';
  exception when raise_exception then null; -- refused, as it should be
  end;

  perform public.leaderboard_submit(ticket, (now() at time zone 'utc')::date - 1, 20700); -- the most a climb could ever reach
  begin
    perform public.leaderboard_submit(ticket, (now() at time zone 'utc')::date, 20800);
    assert false, 'an impossibly high daily climb counted';
  exception when raise_exception then null; -- refused, as it should be
  end;

  -- ---------- wrong answers ----------
  delete from public.wrong_answers where prompt_id = ids[1];
  insert into public.wrong_answers (prompt_id, guess, n)
    select ids[1], 'test guess ' || i, case when i <= 3 then 4 else 1 end from generate_series(1, 500) i;
  perform public.record_wrong(ids[1], 'brand new guess');
  assert exists (select 1 from public.wrong_answers where guess = 'brand new guess'), 'a full list stops learning';
  assert (select count(*) from public.wrong_answers where prompt_id = ids[1]) = 4, 'repeated guesses were thrown away';
end $$;
rollback;
select 'All database checks passed' as result;
