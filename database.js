// database.js: talks to the shared Supabase database over the internet.
// Without it only live duels and leaderboards stop working. Everything else plays offline.

const API = 'https://kejgysbcsbfqqiupbtom.supabase.co/rest/v1';
// This key is meant to be public. What it may do is limited by supabase/schema.sql.
const HEADERS = {
  apikey: 'sb_publishable_9MjT7NWlHIMSPDV1JZSgRg_D0K9FUfU',
  'Content-Type': 'application/json',
};

// Wrong answers that research later confirmed as right. Throws if the internet is down.
export async function fetchLearned() {
  const query = 'select=prompt_id,guess,accepted_as&accepted_as=not.is.null';
  const response = await fetch(`${API}/wrong_answers?${query}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(8000), // a duel waits for this list, so never wait forever
  });
  if (!response.ok) throw new Error(`reading learned answers: ${response.status}`);
  return response.json();
}

// Counts a wrong answer, so ones that keep coming up can be researched.
// The game never waits for this to finish.
export const recordWrong = (promptId, guess) =>
  callFunction('record_wrong', { p_prompt: promptId, p_guess: guess }).catch(console.warn);

// ---------- live duels (the other half of this is in supabase/duels.sql) ----------
// Each returns an object from the database, or throws if the internet is down.
export const duelCreate = (promptIds, skin) =>
  callFunction('duel_create', { p_prompts: promptIds, p_skin: skin });
export const duelJoin = (code, skin) => callFunction('duel_join', { p_code: code, p_skin: skin });
export const duelState = ({ code, ticket }) =>
  callFunction('duel_state', { p_code: code, p_ticket: ticket });
export const duelAnswer = ({ code, ticket }, round, answer) =>
  callFunction('duel_answer', { p_code: code, p_ticket: ticket, p_round: round, p_answer: answer });

// ---------- leaderboards (the other half is in supabase/leaderboard.sql) ----------
// `day` is a date like "2026-12-14" for that daily board, or null for the endless one.
// `ticket` is the secret that proves a name is yours, or null if you have no name.
export const boardJoin = (name) => callFunction('leaderboard_join', { p_name: name });
export const boardTop = (day, ticket) => callFunction('leaderboard_top', { p_day: day, p_ticket: ticket });
export const boardSubmit = (ticket, day, height) =>
  callFunction('leaderboard_submit', { p_ticket: ticket, p_day: day, p_height: height });

// Asks the database to run one of its functions.
async function callFunction(name, values) {
  const response = await fetch(`${API}/rpc/${name}`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify(values),
    keepalive: true, // still send it if the player closes the page
    signal: AbortSignal.timeout(8000), // give up on a dead connection
  });
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.status === 204 ? null : response.json(); // 204 means "done, nothing to say"
}
