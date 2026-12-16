# Tree of Knowledge

A trivia climb through the alphabet. Every answer lights its letters, and only new letters lift you.
It is plain HTML, CSS and JavaScript: nothing to install or build.

## Run it

```bash
python3 -m http.server 8123
```

Then open http://localhost:8123. It uses the real online database, so parties, leaderboard
scores and wrong answers are real even when you test.

## Test it

```bash
node --test
```

After changing anything in `supabase/`, also paste `supabase/test.sql` into the SQL Editor on
supabase.com. It undoes everything it does.

## Add prompts

1. Add them at the end of `prompts.json`, because the order decides which week a prompt is used in.
   Rarer answers go in `extras.json`, under the prompt's id.
2. Run `node --test`.
3. Run `node supabase/seed.js > supabase/seed.sql` and paste that file into the SQL Editor.
   **Do this before the new prompts go live.** The database refuses any party that picks a prompt
   it doesn't know, and the game then blames the internet connection.

## Names and progress

Skins and streaks are saved in the player's browser. Once a player adds a username, a copy is kept
online too, with the skin they wear. Their profile code (Customize, then My profile code) brings it
all back on any device.

## Before parties go live

Do this once, **before** the new game files are published, or every party will fail. In the SQL
Editor on supabase.com, run these in order:

1. From `supabase/leaderboard.sql`, the two functions `rude_name` and `leaderboard_join`, with the
   `revoke` line between them. Don't run the whole file: its tables already exist.
2. All of `supabase/parties.sql`.
3. All of `supabase/test.sql`, to check it.

The version with duels keeps working in the meantime. Delete this section afterwards.

## After the new version goes live

The first version of the game still calls `record_answer`. Once nobody can open that version, delete
it as described in `supabase/schema.sql`.

Before parties there were duels for two. Once nobody has that version open any more, run:

```sql
drop function public.duel_create, public.duel_join, public.duel_state, public.duel_answer;
drop table public.duel_turns, public.duels;
```

## Where things are

| File | What it does |
|---|---|
| `rules.js` | Matching answers, scoring, daily prompts. No drawing or clicking. |
| `main.js` | Every screen, and the flow of a climb or party |
| `art.js` | Paints the tree and the sky, and moves the climbers |
| `skins.js` | The climbers: how each looks, jumps and lands. Add new skins here. |
| `mountain.js`, `city.js` | The Monk Mountain and Neon City maps. The list of maps is in `art.js`. |
| `pixels.js` | Small drawing tools that `art.js`, the maps and `skins.js` share |
| `sound.js` | The sounds |
| `database.js` | Talks to Supabase |
| `rules.test.js`, `art.test.js`, `main.test.js` | The tests. The second plays every skin's jump on a pretend canvas, the third a daily climb on a pretend page. |
| `supabase/` | The database's tables and functions |
| `supabase/review.md` | How to research wrong answers that keep coming up |
