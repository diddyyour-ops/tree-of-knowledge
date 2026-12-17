// database.js: talks to the shared Supabase database over the internet.
// Without it only multiplayer, leaderboards and online progress stop working. Climbs play offline.

const API = 'https://kejgysbcsbfqqiupbtom.supabase.co/rest/v1';
// This key is meant to be public. What it may do is limited by the files in supabase/.
const HEADERS = {
  apikey: 'sb_publishable_9MjT7NWlHIMSPDV1JZSgRg_D0K9FUfU',
  'Content-Type': 'application/json',
};

// Downloads JSON, and throws if that fails or takes too long, so nothing ever waits forever.
// (AbortSignal.timeout would be shorter, but iPhones before iOS 16 don't have it.)
export async function getJson(address, options = {}, seconds = 8) {
  const giveUp = new AbortController();
  const timer = setTimeout(() => giveUp.abort(), seconds * 1000);
  try {
    const response = await fetch(address, { ...options, signal: giveUp.signal });
    if (!response.ok) throw Object.assign(new Error(`${address}: ${response.status}`), { status: response.status });
    return response.status === 204 ? null : await response.json(); // 204 means "done, nothing to say"
  } finally {
    clearTimeout(timer);
  }
}

// Asks the database to run one of its functions.
const callFunction = (name, values) => getJson(`${API}/rpc/${name}`, {
  method: 'POST',
  headers: HEADERS,
  body: JSON.stringify(values),
  keepalive: true, // still send it if the player closes the page
});

// Wrong answers that research later confirmed as right. The database sends at most 1000 rows at
// a time, so this keeps asking until a page isn't full. The order is fixed, so that everyone
// in a party ends up with the same list.
const PAGE = 1000;
export async function fetchLearned() {
  const query = `select=prompt_id,guess,accepted_as&accepted_as=not.is.null&order=prompt_id,guess&limit=${PAGE}`;
  const all = [];
  for (;;) {
    const rows = await getJson(`${API}/wrong_answers?${query}&offset=${all.length}`, { headers: HEADERS });
    all.push(...rows);
    if (rows.length < PAGE) return all;
  }
}

// Counts a wrong answer, so ones that keep coming up can be researched.
// The game never waits for this to finish.
export const recordWrong = (promptId, guess) =>
  callFunction('record_wrong', { p_prompt: promptId, p_guess: guess }).catch(console.warn);

// A ticket is a secret that proves a name or a seat in a party is yours. The game makes it up, not the
// database: if the reply gets lost on the way, sending the same ticket again still works.
export function newTicket() {
  const bytes = [...crypto.getRandomValues(new Uint8Array(16))];
  return bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// ---------- multiplayer (the other half of this is in supabase/parties.sql) ----------
// Each returns an object from the database, or throws if the internet is down.
// `game` is 'climb' or 'potato'.
export const partyCreate = (game, promptIds, ticket, name, skin) =>
  callFunction('party_create', { p_prompts: promptIds, p_ticket: ticket, p_name: name, p_skin: skin, p_game: game });
export const partyJoin = (code, ticket, name, skin) =>
  callFunction('party_join', { p_code: code, p_ticket: ticket, p_name: name, p_skin: skin });
export const partyState = ({ code, ticket }, typing = null) =>
  callFunction('party_state', { p_code: code, p_ticket: ticket, p_typing: typing });
export const partyStart = ({ code, ticket }) => callFunction('party_start', { p_code: code, p_ticket: ticket });
export const partyAnswer = ({ code, ticket }, round, answer) =>
  callFunction('party_answer', { p_code: code, p_ticket: ticket, p_round: round, p_answer: answer });
export const potatoAnswer = ({ code, ticket }, round, answer, hit) =>
  callFunction('potato_answer', { p_code: code, p_ticket: ticket, p_round: round, p_answer: answer, p_hit: hit });
export const partyLeave = ({ code, ticket }) => callFunction('party_leave', { p_code: code, p_ticket: ticket });

// ---------- leaderboards (the other half is in supabase/leaderboard.sql) ----------
// `day` is a date like "2026-12-14" for that daily board, or null for the endless one.
// Without a name, `ticket` is null.
export const boardJoin = (name, ticket) => callFunction('leaderboard_join', { p_name: name, p_ticket: ticket });
export const boardTop = (day, ticket) => callFunction('leaderboard_top', { p_day: day, p_ticket: ticket });
export const boardSubmit = (ticket, day, height) =>
  callFunction('leaderboard_submit', { p_ticket: ticket, p_day: day, p_height: height });
// Saves your daily climbs if they are further than the ones online, and your skin unless it is
// null. Returns what is there now.
export const playerSync = (ticket, { total, count = 0, date = null }, skin) =>
  callFunction('player_sync', { p_ticket: ticket, p_climbs: total, p_streak: count, p_day: date, p_skin: skin });
