// counts.js: talks to the shared Supabase database over the internet.
// If it can't be reached, the game carries on with the seed weights alone.

const API = 'https://kejgysbcsbfqqiupbtom.supabase.co/rest/v1';
// This key is meant to be public. What it may do is limited by supabase/schema.sql.
const HEADERS = {
  apikey: 'sb_publishable_9MjT7NWlHIMSPDV1JZSgRg_D0K9FUfU',
  'Content-Type': 'application/json',
};

// Returns { "lion": 12, "cheetah": 40 } for one prompt, or {} if offline.
export async function fetchCounts(promptId) {
  try {
    const query = `select=answer,n&n=gt.0&prompt_id=eq.${encodeURIComponent(promptId)}`;
    const response = await fetch(`${API}/answer_counts?${query}`, { headers: HEADERS });
    if (!response.ok) throw new Error(`reading counts: ${response.status}`);
    return Object.fromEntries((await response.json()).map((row) => [row.answer, row.n]));
  } catch (error) {
    console.warn(error);
    return {};
  }
}

// Wrong answers that research later confirmed as right, or [] if offline.
export async function fetchLearned() {
  try {
    const query = 'select=prompt_id,guess,accepted_as&accepted_as=not.is.null';
    const response = await fetch(`${API}/wrong_answers?${query}`, { headers: HEADERS });
    if (!response.ok) throw new Error(`reading learned answers: ${response.status}`);
    return await response.json();
  } catch (error) {
    console.warn(error);
    return [];
  }
}

// These two add 1 to an answer's count, right or wrong.
// The game never waits for them to finish.
export const recordAnswer = (promptId, answer) =>
  callFunction('record_answer', { p_prompt: promptId, p_answer: answer });
export const recordWrong = (promptId, guess) =>
  callFunction('record_wrong', { p_prompt: promptId, p_guess: guess });

async function callFunction(name, values) {
  try {
    const response = await fetch(`${API}/rpc/${name}`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify(values),
      keepalive: true, // still send it if the player closes the page
    });
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
  } catch (error) {
    console.warn(error);
  }
}
