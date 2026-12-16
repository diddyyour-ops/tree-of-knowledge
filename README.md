# Tree of Knowledge

A trivia climb through the alphabet. Every answer lights its letters, and only new letters lift you.
It is plain HTML, CSS and JavaScript: nothing to install or build.

## Run it

```bash
python3 -m http.server 8123
```

Then open http://localhost:8123. It uses the real online database, so duels, leaderboard
scores and wrong answers are real even when you test.

## Test it

```bash
node --test
```

After changing anything in `supabase/`, also paste `supabase/test.sql` into the SQL Editor on
supabase.com. It undoes everything it does.

## Add prompts

1. Add them to `prompts.json`. Rarer answers go in `extras.json`, under the prompt's id.
2. Run `node --test`.
3. Run `node supabase/seed.js > supabase/seed.sql` and paste that file into the SQL Editor.
   **Do this before the new prompts go live.** The database refuses any duel that picks a prompt
   it doesn't know, and the game then blames the internet connection.

## Where things are

| File | What it does |
|---|---|
| `rules.js` | Matching answers, scoring, daily prompts. No drawing or clicking. |
| `main.js` | Every screen, and the flow of a climb or duel |
| `art.js`, `sound.js` | The painted tree, and the sounds |
| `database.js` | Talks to Supabase |
| `supabase/` | The database's tables and functions |
| `supabase/review.md` | How to research wrong answers that keep coming up |
