-- The shared database, as set up in Supabase. Live duels are in duels.sql.
-- One row per accepted answer. The game no longer scores by popularity, but this list
-- is how the database knows which prompts exist, so keep it up to date (see seed.js).
create table public.answer_counts (
  prompt_id text not null,
  answer text not null,
  n bigint not null default 0 check (n >= 0),
  primary key (prompt_id, answer)
);

-- Row level security (RLS): nobody can touch a row unless a policy allows it.
-- Visitors may read counts. They have no permission to write to the table.
alter table public.answer_counts enable row level security;
revoke all on public.answer_counts from anon, authenticated;
grant select on public.answer_counts to anon, authenticated;
create policy "anyone can read counts" on public.answer_counts
  for select to anon, authenticated using (true);

-- Only the first version of the game calls this. Once the new version is live, delete it here
-- and run:  drop function public.record_answer(text, text);
-- The only way to write: add 1 to an answer that already exists. "security definer"
-- lets the function do this one job even though visitors can't. The addition is
-- atomic, so two people answering at the same moment are both counted.
create function public.record_answer(p_prompt text, p_answer text)
returns void language sql security definer set search_path = '' as $$
  update public.answer_counts set n = n + 1
  where prompt_id = p_prompt and answer = p_answer;
$$;
revoke all on function public.record_answer(text, text) from public;
grant execute on function public.record_answer(text, text) to anon, authenticated;

-- ---------- Learning from wrong answers ----------
-- Every miss is counted here. Once the same miss reaches 5 it is due for research
-- (see review.md). accepted_as stays empty unless research shows it was right.
create table public.wrong_answers (
  prompt_id text not null,
  guess text not null check (guess ~ '^[a-z0-9][a-z0-9 ]{1,39}$'),
  n bigint not null default 1,
  reviewed boolean not null default false,
  accepted_as text,
  note text,
  primary key (prompt_id, guess)
);

-- Visitors can only see guesses that were confirmed, never what others got wrong.
alter table public.wrong_answers enable row level security;
revoke all on public.wrong_answers from anon, authenticated;
grant select (prompt_id, guess, accepted_as) on public.wrong_answers to anon, authenticated;
create policy "anyone can read confirmed answers" on public.wrong_answers
  for select to anon, authenticated using (accepted_as is not null);

-- Called by the game after a miss.
-- At most 500 unreviewed guesses per prompt, so nobody can fill the database. When a list is
-- full, guesses that only one person ever typed make room for new ones.
-- shortcut: a spammer could still crowd a list; add a limit per player if someone does.
create function public.record_wrong(p_prompt text, p_guess text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.wrong_answers set n = n + 1 where prompt_id = p_prompt and guess = p_guess;
  if found then return; end if;
  if p_guess !~ '^[a-z0-9][a-z0-9 ]{1,39}$'
    or not exists (select 1 from public.answer_counts where prompt_id = p_prompt)
  then return; end if;
  if (select count(*) from public.wrong_answers where prompt_id = p_prompt and not reviewed) >= 500 then
    delete from public.wrong_answers where prompt_id = p_prompt and not reviewed and n = 1;
    if not found then return; end if; -- every guess on the list has been repeated, so keep them
  end if;
  insert into public.wrong_answers (prompt_id, guess) values (p_prompt, p_guess)
  on conflict (prompt_id, guess) do update set n = public.wrong_answers.n + 1;
end $$;
revoke all on function public.record_wrong(text, text) from public;
grant execute on function public.record_wrong(text, text) to anon, authenticated;

-- Saves a research verdict. Only the project owner can run it.
-- If the guess was right, the times people typed it become its live count.
create function public.review_guess(p_prompt text, p_guess text, p_accepted_as text, p_note text)
returns void language plpgsql set search_path = '' as $$
declare times bigint;
begin
  update public.wrong_answers set reviewed = true, accepted_as = p_accepted_as, note = p_note
  where prompt_id = p_prompt and guess = p_guess and not reviewed returning n into times;
  if not found then raise exception 'no unreviewed guess % / %', p_prompt, p_guess; end if;
  if p_accepted_as is not null then
    insert into public.answer_counts (prompt_id, answer, n) values (p_prompt, p_accepted_as, times)
    on conflict (prompt_id, answer) do update set n = public.answer_counts.n + excluded.n;
  end if;
end $$;
revoke all on function public.review_guess(text, text, text, text) from public, anon, authenticated;
