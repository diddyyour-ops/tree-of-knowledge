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
   Most of those came from Wikidata and Wikipedia categories. They count when typed, but the game
   never shows them as the best answer, so an odd one does little harm.
2. Run `node --test`.
3. Run `node supabase/seed.js > supabase/seed.sql` and paste that file into the SQL Editor.
   **Do this before the new prompts go live.** The database refuses any party that picks a prompt
   it doesn't know, and the game then blames the internet connection.

## Names and progress

Skins and streaks are saved in the player's browser. Once a player adds a username, a copy is kept
online too, with the skin they wear. They can change the username in Customize. Capitals don't make a
name different: "Fox" and "fox" are the same one. Their profile code (Customize, then My profile code) brings it
all back on any device. Signing in replaces what a guest did in that browser, except a daily climb
finished that day. Signing out (on the profile code screen) saves everything online, then clears it.

## The two party games

Both use the same party code, and the player who makes the party picks the game.

No prompt is ever impossible, alone or in a party: if a prompt has no answer with a letter the player still
needs, another one takes its place (`dealPossible` in `rules.js`). In a party it must work for every player,
and everyone gets the same new prompt.

- **Race:** everyone answers the same 7 prompts at once, and the highest climb wins.
- **Climbathon** (called `potato` in the code and the database): one player answers at a time, with the same prompt for everyone in a round. A right
  answer with a new letter jumps one ledge up. Running out of time, or having no new letter, costs one
  of 3 lives. The last one on the cliff wins, or the highest after 12 rounds. The clock starts at 12
  seconds and drops to 7: change it in `potatoSeconds` (`rules.js`) **and** `potato_seconds`
  (`supabase/parties.sql`).

## After the new version goes live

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
| `mountain.js`, `city.js`, `titan.js`, `galaxy.js`, `heaven.js` | The Monk Mountain, Neon City, Atlantis, Meteor Galaxy and Stairway to Heaven maps. The list of maps is in `art.js`. |
| `pixels.js` | Small drawing tools that `art.js`, the maps and `skins.js` share |
| `sound.js` | The sounds, the background of each map and the music of the menu |
| `database.js` | Talks to Supabase |
| `rules.test.js`, `art.test.js`, `main.test.js` | The tests. The second plays every skin's jump on a pretend canvas, the third a daily climb and both party games on a pretend page. |
| `supabase/` | The database's tables and functions |
| `supabase/review.md` | How to research wrong answers that keep coming up |
