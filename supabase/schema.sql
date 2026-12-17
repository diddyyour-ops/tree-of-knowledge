-- The shared database, as set up in Supabase. Parties are in parties.sql.
-- One row per accepted answer. The game no longer scores by popularity, but this list
-- is how the database knows which prompts exist, so keep it up to date (see seed.js).
create table public.answer_counts (
  prompt_id text not null,
  answer text not null,
  n bigint not null default 0 check (n >= 0),
  primary key (prompt_id, answer)
);

-- Row level security (RLS): nobody can touch a row unless a policy allows it. Visitors can't touch
-- this table at all. Only the functions here and in parties.sql read it.
alter table public.answer_counts enable row level security;
revoke all on public.answer_counts from anon, authenticated;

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
create function public.review_guess(p_prompt text, p_guess text, p_accepted_as text, p_note text)
returns void language plpgsql set search_path = '' as $$
begin
  update public.wrong_answers set reviewed = true, accepted_as = p_accepted_as, note = p_note
  where prompt_id = p_prompt and guess = p_guess and not reviewed;
  if not found then raise exception 'no unreviewed guess % / %', p_prompt, p_guess; end if;
end $$;
revoke all on function public.review_guess(text, text, text, text) from public, anon, authenticated;
