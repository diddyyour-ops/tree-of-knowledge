-- Checks the rules in schema.sql, leaderboard.sql and parties.sql on the real database.
-- Paste it into the SQL Editor on supabase.com after changing any of them. It ends with
-- "All database checks passed", or stops at the first check that fails.
--
-- Everything between BEGIN and ROLLBACK is undone at the end, so no player ever sees it.
-- The clock stands still in there, so instead of waiting the test moves a round's start.
begin;
do $$
declare
  ids text[] := array(select distinct prompt_id from public.answer_counts limit 7);
  t uuid[] := array(select gen_random_uuid() from generate_series(1, 6)); -- the party players' tickets
  s json; fox json; owl json; ticket uuid;
  code text; this_party text; -- the same code, for updates where "code" would mean the column
begin
  -- ---------- parties ----------
  code := public.party_create(ids, t[1], 'Ann', 'saint')->>'code'; this_party := code;
  s := public.party_start(code, t[1]);
  assert s->>'startsIn' is null, 'a party of one can start';
  assert public.party_join(code, t[2], 'ann', 'scarf')->>'error' = 'taken', 'two players have the same name';
  assert public.party_join(code, t[2], 'sh1t_lord', 'scarf')->>'error' = 'rude', 'a rude name was allowed';
  begin
    perform public.party_join(code, t[2], '', 'scarf');
    assert false, 'a player without a name got in';
  exception when check_violation then null; -- refused, as it should be
  end;
  for i in 2..5 loop
    assert public.party_join(code, t[i], 'Player_' || i, 'ghostfire')->>'code' = code, 'a seat is missing';
  end loop;
  assert public.party_join(code, t[6], 'Sixth', 'scarf')->>'error' = 'full', 'a sixth player got in';
  assert public.party_join(code, t[5], 'Player_5', 'scarf')->>'code' = code, 'a player whose reply got lost is locked out';
  assert public.party_state(code, t[6])->>'error' = 'missing', 'a stranger can watch a party';

  -- Leaving frees a seat, and so does being gone for long.
  perform public.party_leave(code, t[5]);
  assert public.party_join(code, t[6], 'Sixth', 'scarf')->>'code' = code, 'the seat of someone who left stays taken';
  update public.party_players p set seen_at = now() - interval '4 minutes' where p.ticket = t[6];
  assert public.party_join(code, t[5], 'Fifth', 'scarf')->>'code' = code, 'the seat of someone long gone stays taken';

  -- The first player is the leader. After 3 minutes away, the next one is.
  assert (public.party_state(code, t[2])->>'leader')::int = 0, 'the creator is not the leader';
  assert public.party_start(code, t[2])->>'startsIn' is null, 'anyone can start the climb';
  update public.party_players p set joined_at = now() + interval '1 second' where p.code = this_party and p.seat > 1;
  update public.party_players p set seen_at = now() - interval '2 minutes' where p.ticket = t[1];
  assert (public.party_state(code, t[2])->>'leader')::int = 0, 'the creator lost the party while inviting friends';
  update public.party_players p set seen_at = now() - interval '4 minutes' where p.ticket = t[1];
  assert (public.party_state(code, t[2])->>'leader')::int = 1, 'nobody can start when the leader is gone';
  s := public.party_state(code, t[1]);
  assert (s->>'leader')::int = 0 and s->>'prompts' is null, 'the prompts can be seen in the lobby';

  -- Starting leaves out whoever closed the game, and lets nobody else in.
  update public.party_players p set seen_at = now() - interval '181 seconds' where p.ticket = t[5];
  s := public.party_start(code, t[1]);
  assert (s->>'startsIn')::numeric = 5 and json_array_length(s->'players') = 4, 'the climb did not start with four players';
  assert public.party_join(code, t[6], 'Sixth', 'scarf')->>'error' = 'started', 'someone joined after the start';
  assert s->'players'->0->>'skin' = 'saint' and s->'players'->1->>'name' = 'Player_2', 'names or skins are mixed up';
  s := public.party_answer(code, t[1], 0::smallint, 'too early');
  assert not (s->'players'->0->>'answered')::boolean, 'an answer counted during the countdown';

  update public.parties p set starts_at = now() - interval '5 seconds' where p.code = this_party;
  perform public.party_answer(code, t[1], 0::smallint, 'lion');
  perform public.party_answer(code, t[1], 0::smallint, 'zebra'); -- only the first answer counts
  perform public.party_answer(code, t[2], 0::smallint, 'owl');
  s := public.party_answer(code, t[3], 0::smallint, 'fox');
  assert (s->>'round')::int = 0 and (s->'players'->0->>'answered')::boolean, 'the round did not wait for the last player';
  assert s::text not like '%lion%', 'an answer can be seen early';
  s := public.party_answer(code, t[4], 0::smallint, 'bee');
  assert (s->>'round')::int = 1 and (s->>'startsIn')::numeric = 8, 'the climb did not move on after every answer';
  assert s->'players'->0->'answers'->>0 = 'lion' and s->'players'->3->'answers'->>0 = 'bee', 'the revealed answers are wrong';

  -- Nobody waits for a player who left, but everyone still here gets their time.
  update public.parties p set starts_at = now() - interval '5 seconds' where p.code = this_party;
  perform public.party_leave(code, t[4]);
  perform public.party_answer(code, t[1], 1::smallint, 'lion');
  s := public.party_answer(code, t[2], 1::smallint, 'owl');
  assert (s->>'round')::int = 1, 'the round ended while someone was still thinking';
  s := public.party_answer(code, t[3], 1::smallint, 'fox');
  assert (s->>'round')::int = 2 and s->'players'->3->'answers'->>1 = '', 'the party waited for someone who left';
  assert (s->'players'->3->>'away')::boolean, 'nobody is told that a player left';

  update public.parties p set starts_at = now() - interval '28 seconds' where p.code = this_party;
  s := public.party_answer(code, t[1], 2::smallint, 'too late');
  assert (s->>'round')::int = 3 and s->'players'->0->'answers'->>2 = '', 'a late answer counted';

  code := public.party_create(ids, t[6], 'Alone', 'scarf')->>'code';
  perform public.party_leave(code, t[6]);
  assert public.party_join(code, t[1], 'Ann', 'scarf')->>'error' = 'missing', 'an empty party stays open';

  -- ---------- climbathon ----------
  begin
    perform public.party_create(ids, t[1], 'Ann', 'scarf', 'potato');
    assert false, 'a potato game with too few prompts was made';
  exception when raise_exception then null; -- refused, as it should be
  end;
  code := public.party_create(array(select distinct prompt_id from public.answer_counts limit 12), t[1], 'Ann', 'saint', 'potato')->>'code';
  this_party := code;
  for i in 2..3 loop perform public.party_join(code, t[i], 'Player_' || i, 'scarf'); end loop;
  s := public.party_start(code, t[1]);
  assert (s->>'up')::int = 0 and s->>'game' = 'potato' and json_array_length(s->'prompts') = 12, 'the first player does not get the potato';

  update public.parties p set starts_at = now() where p.code = this_party;
  perform public.potato_answer(code, t[2], 0::smallint, 'owl', true);
  perform public.party_state(code, t[2], 'owl');
  s := public.party_state(code, t[1], 'li');
  assert s->>'typing' = 'li' and (s->>'up')::int = 0, 'someone played out of turn';
  assert public.party_state(code, t[1], 'what the fuck')->>'typing' = '', 'rude typing is shown to the others';
  s := public.potato_answer(code, t[1], 0::smallint, 'lion', true);
  assert (s->>'up')::int = 1 and (s->>'round')::int = 0 and (s->>'startsIn')::numeric = 2.5 and s->>'typing' = '', 'the potato was not passed on';
  -- 12 seconds and 2 extra, and then it goes off.
  update public.parties p set starts_at = now() - interval '13 seconds' where p.code = this_party;
  assert (public.party_state(code, t[3])->>'up')::int = 1, 'the potato went off early';
  update public.parties p set starts_at = now() - interval '15 seconds' where p.code = this_party;
  s := public.party_state(code, t[3]);
  assert (s->>'up')::int = 2 and s->'turns'->1->>'hit' = 'false', 'the potato did not go off';
  update public.parties p set starts_at = now() where p.code = this_party;
  s := public.potato_answer(code, t[3], 0::smallint, 'nil', false); -- right, but no new letters
  assert (s->>'round')::int = 1 and (s->>'up')::int = 1, 'the second round does not start with the second player';

  -- Someone who leaves on their turn is out at once. Nobody waits for the full clock of someone who is away.
  perform public.party_leave(code, t[2]);
  assert public.party_state(code, t[2])->>'error' = 'missing', 'a late call brings back someone who left';
  s := public.party_state(code, t[1]);
  assert (s->>'up')::int = 2 and (s->'players'->1->>'left')::boolean, 'the party waits for someone who left';
  update public.party_players p set seen_at = now() - interval '11 seconds' where p.ticket = t[3];
  update public.parties p set starts_at = now() - interval '4 seconds' where p.code = this_party;
  assert (public.party_state(code, t[1])->>'up')::int = 0, 'the party waits for someone who is away';
  -- Player 3 misses for the third time, so Ann is the last one left.
  update public.parties p set starts_at = now() where p.code = this_party;
  s := public.potato_answer(code, t[1], 1::smallint, 'lynx', true);
  assert (s->>'round')::int = 2 and (s->>'up')::int = 0, 'round 3 starts with the wrong player';
  update public.parties p set starts_at = now() where p.code = this_party;
  perform public.potato_answer(code, t[1], 2::smallint, 'zebu', true);
  update public.parties p set starts_at = now() where p.code = this_party;
  s := public.potato_answer(code, t[3], 2::smallint, '', true); -- an empty answer never counts
  assert s->>'up' is null and (s->>'round')::int = 2, 'the game goes on with one player left';
  assert json_array_length(s->'turns') = 7, 'turns are missing';
  perform public.party_leave(code, t[1]); -- the winner closes the results first
  assert not (public.party_state(code, t[3])->'players'->0->>'left')::boolean, 'the winner counts as someone who quit';

  -- With two players, the game is over as soon as one of them quits.
  code := public.party_create(array(select distinct prompt_id from public.answer_counts limit 12), t[1], 'Ann', 'saint', 'potato')->>'code';
  perform public.party_join(code, t[2], 'Bob', 'scarf');
  perform public.party_start(code, t[1]);
  perform public.party_leave(code, t[2]);
  s := public.party_state(code, t[1]);
  assert s->>'up' is null and s->>'prompts' is not null, 'the last player has to play on alone';

  -- ---------- leaderboards ----------
  fox := public.leaderboard_join('zz_test_fox'); ticket := (fox->>'ticket')::uuid;
  owl := public.leaderboard_join('ZZ_Test_Fox');
  assert owl->>'error' = 'taken', 'the same name in capitals was allowed';
  assert public.leaderboard_join('F_u_c_k99')->>'error' = 'rude', 'a rude name was allowed';
  assert public.leaderboard_join('sh1t_lord')->>'error' = 'rude', 'a rude name with numbers was allowed';
  assert not public.rude_name('Therapist') and not public.rude_name('physiotherapist') and not public.rude_name('pachinko'), 'a normal word counts as rude';
  assert public.rude_name('The_Rapist') and public.rude_name('TheRapist') and public.rude_name('chink'), 'a rude word got through as a normal one';
  assert public.leaderboard_submit(gen_random_uuid(), null, 100)->>'error' = 'unknown', 'a made-up ticket can score';

  assert public.leaderboard_join('zz_test_fox', ticket)->>'ticket' = ticket::text, 'a player whose reply got lost loses the name';
  assert public.leaderboard_join('zz_test_fox', gen_random_uuid())->>'error' = 'taken', 'a name can be stolen';

  -- Changing a name: not to one that is taken, and the old one is free again.
  owl := public.leaderboard_join('zz.Test?Owl_1');
  assert owl->>'ticket' is not null, 'periods and question marks are refused';
  assert public.leaderboard_join('ZZ.test?owl_1', ticket)->>'error' = 'taken', 'a name was changed to one that is taken';
  assert public.leaderboard_join('zz_test_fox2', ticket)->>'ticket' = ticket::text, 'a name can not be changed';
  assert public.leaderboard_join('zz_test_fox', (owl->>'ticket')::uuid)->>'error' is null, 'an old name stays taken';
  assert public.leaderboard_join('zz_test_owl', (owl->>'ticket')::uuid)->>'error' is null, 'a name changes only once';
  assert public.leaderboard_join('zz_test_fox', ticket)->>'error' is null, 'you can not go back to your old name';
  assert public.leaderboard_join('F.u?c_k', ticket)->>'error' = 'rude', 'a rude name with symbols was allowed';
  foreach code in array array['', repeat('z', 16), 'zz test', 'zz-test'] loop
    begin
      perform public.leaderboard_join(code, ticket);
      assert false, 'this name was allowed: ' || code;
    exception when check_violation then null; -- refused, as it should be
    end;
  end loop;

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

  -- The board: the highest first, ties to whoever got there first, and your own place below the top 10.
  insert into public.players (ticket, name) select md5('zz' || i)::uuid, 'zz_board_' || i from generate_series(1, 12) i;
  insert into public.scores (player, day, height, created_at)
    select md5('zz' || i)::uuid, '2020-01-01', case when i <= 2 then 900 else 1300 - i * 100 end, now() + i * interval '1 second' from generate_series(1, 12) i;
  s := public.leaderboard_top('2020-01-01', md5('zz12')::uuid);
  assert json_array_length(s->'top') = 10, 'the board does not stop at 10';
  assert s->'top'->0->>'name' = 'zz_board_3' and s->'top'->1->>'name' = 'zz_board_1' and s->'top'->2->>'name' = 'zz_board_2'
    and s->'top'->3->>'name' = 'zz_board_4', 'the board is in the wrong order';
  assert (s->'me'->>'rank')::int = 12 and s->'me'->>'name' = 'zz_board_12', 'a place below the top 10 is wrong';
  assert (public.leaderboard_top('2020-01-01', md5('zz2')::uuid)->'me'->>'rank')::int = 3, 'your place differs from the board';
  assert public.leaderboard_top('2020-01-01')->>'me' is null, 'someone without a name has a place';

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
