// rules.js: the RULES of the game and nothing else.
// There is no drawing and no clicking in here, which makes these functions easy to
// test (see rules.test.js). Each one takes values in and hands a value back.

export const ROUNDS = 7;             // prompts in a daily climb or a duel
export const SECONDS = 20;           // time to answer each prompt

// Endless gets quicker: one second less every 3 prompts, but never under 10.
export const secondsFor = (mode, turn) =>
  (mode === 'endless' ? Math.max(10, SECONDS - Math.floor(turn / 3)) : SECONDS);

export const VINE_BONUS = 250;       // extra metres for a Vine Link
const VIRTUAL_PLAYERS = 300;         // how many pretend players the seed weights stand for

// Rarity tiers, most common first. `over` is the share of players an answer must
// beat to land in that tier (0.2 means 20%).
export const TIERS = [
  { name: 'Root',              over: 0.20,  points: 10,  color: '#7f8ce0' },
  { name: 'Sapling',           over: 0.10,  points: 25,  color: '#5aa0ff' },
  { name: 'Branch',            over: 0.05,  points: 45,  color: '#4be0ff' },
  { name: 'Canopy',            over: 0.02,  points: 65,  color: '#b08cff' },
  { name: 'Starleaf',          over: 0.005, points: 85,  color: '#f08bff' },
  { name: 'Seed of Knowledge', over: -1,    points: 100, color: '#fff1a8' },
];

export const tierFor = (share) => TIERS.find((tier) => share > tier.over);

// "Normalizing" turns different ways of typing one thing into the same text:
// "  The Mt. Fuji!" and "mt fuji" both become "mt fuji".
export function normalize(text) {
  return text
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // é -> e
    .toLowerCase()
    .replace(/['’.]/g, '')          // howl's -> howls
    .replace(/&/g, ' and ')
    .replace(/\+/g, ' plus ')       // c++ -> c plus plus
    .replace(/#/g, ' sharp')        // c# -> c sharp
    .replace(/[^a-z0-9]+/g, ' ')    // any other punctuation -> one space
    .trim()
    .replace(/^(the|an|a) (?=.)/, '');
}

// Levenshtein distance: the fewest single-letter edits (add, remove or swap a letter)
// that turn `a` into `b`. "girafe" -> "giraffe" is 1.
export function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,                                // remove a letter
        next[j - 1] + 1,                           // add a letter
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), // keep or swap a letter
      );
    }
    row = next;
  }
  return row[b.length];
}

// Turns the compact text in prompts.json into objects the game can use.
// Raw:    "3": "cougar|puma, hare"
// Result: { name: 'cougar', spellings: ['cougar', 'puma'], share: 0.01 }, ...
export function loadPrompts(raw) {
  const prompts = raw.map((prompt) => {
    const answers = Object.entries(prompt.seeds).flatMap(([weight, list]) =>
      list.split(',').map((entry) => {
        const names = entry.split('|').map((name) => name.trim());
        return { name: names[0], spellings: [...new Set(names.map(normalize))], seed: Number(weight) };
      }));
    const total = answers.reduce((sum, answer) => sum + answer.seed, 0);
    for (const answer of answers) answer.seed = (answer.seed / total) * VIRTUAL_PLAYERS;
    const loaded = { id: prompt.id, category: prompt.category, text: prompt.text, nouns: prompt.nouns?.split(' ') ?? [], answers };
    applyCounts(loaded, {}); // no real players yet
    return loaded;
  });

  // Every spelling in the whole game. findAnswer uses it to tell a typo from a
  // different real word: "australia" must not be "corrected" to "austria".
  const known = new Set(prompts.flatMap((p) => p.answers.flatMap((a) => a.spellings)));
  return { prompts, known };
}

// Works out every answer's share from the pretend players plus the real ones.
// `counts` looks like { lion: 12, cheetah: 40 }.
export function applyCounts(prompt, counts) {
  const live = (answer) => counts[answer.name] ?? 0;
  const total = prompt.answers.reduce((sum, answer) => sum + answer.seed + live(answer), 0);
  for (const answer of prompt.answers) answer.share = (answer.seed + live(answer)) / total;
  prompt.answers.sort((a, b) => b.share - a.share); // most popular first
}

// Adds answers that research confirmed after players kept typing them.
// Each row looks like { prompt_id, guess, accepted_as }. accepted_as is either the guess
// itself (a brand new answer) or the name of an answer we had under another spelling.
export function learnAnswers({ prompts, known }, rows) {
  for (const { prompt_id, guess, accepted_as } of rows) {
    const prompt = prompts.find((p) => p.id === prompt_id);
    if (!prompt || prompt.answers.some((a) => a.spellings.includes(guess))) continue;
    let answer = prompt.answers.find((a) => a.name === accepted_as);
    if (!answer) {
      answer = { name: accepted_as, spellings: [], seed: 1 }; // one pretend player
      prompt.answers.push(answer);
    }
    answer.spellings.push(guess);
    known.add(guess);
    applyCounts(prompt, {});
  }
}

// Finds what the player meant. Returns { answer, typed } or null if it isn't in the bank.
export function findAnswer(text, prompt, known) {
  const whole = normalize(text);
  if (!whole) return null;
  const hit = matchWord(whole, prompt, known);
  if (hit) return hit;
  // "Nile River", "River Nile" and "Nile" are the same answer, so try again without
  // the prompt's own noun at either end.
  const words = whole.split(' ');
  if (words.length > 1 && prompt.nouns.includes(words.at(-1))) words.pop();
  if (words.length > 1 && prompt.nouns.includes(words[0])) words.shift();
  const short = words.join(' ');
  return short === whole ? null : matchWord(short, prompt, known);
}

function matchWord(guess, prompt, known) {
  const exact = (word) => {
    const answer = prompt.answers.find((a) => a.spellings.includes(word));
    return answer && { answer, typed: word };
  };
  const hit = exact(guess) || exact(guess.replace(/s$/, '')) || exact(guess.replace(/es$/, ''));
  if (hit) return hit;
  if (known.has(guess)) return null; // a real answer, but to some other prompt

  // Longer words may contain more typos. Very short ones must be exact.
  const allowed = guess.length >= 8 ? 2 : guess.length >= 5 ? 1 : 0;
  let best = null;
  let bestDistance = allowed + 1;
  for (const answer of prompt.answers) {
    for (const spelling of answer.spellings) {
      if (spelling.length < 4) continue;
      const distance = editDistance(guess, spelling);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { answer, typed: spelling };
      }
    }
  }
  return best;
}

// VINE LINK: an answer starting with the last letter of your previous answer.
// "lion" -> next answer should start with N.
export const vineLetter = (typed) => typed.replace(/[^a-z]/g, '').slice(-1);
export const isLinked = (letter, typed) => Boolean(letter) && typed.startsWith(letter);

// Scores one turn. `letter` is the vine letter left by the previous answer ('' if none).
export function scoreTurn(text, prompt, known, letter) {
  const found = findAnswer(text, prompt, known);
  if (!found) return { prompt: prompt.text, answer: null, metres: 0, linked: false, letter: '' };
  const tier = tierFor(found.answer.share);
  const linked = isLinked(letter, found.typed);
  return {
    prompt: prompt.text,
    answer: found.answer.name,
    share: found.answer.share,
    tier: TIERS.indexOf(tier),
    metres: tier.points * 10 + (linked ? VINE_BONUS : 0),
    linked,
    letter: vineLetter(found.typed),
  };
}

// A SEEDED random generator: the same seed text always gives the same "random" numbers.
// That is how everybody gets the same daily prompts without any server.
export function seededRandom(seedText) {
  let state = 2166136261;
  for (const char of seedText) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fisher-Yates shuffle: walk backwards, swapping each item with a random earlier one.
export function shuffle(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Today's date on the player's own clock, e.g. "2026-12-14".
export function localDate(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Duel codes skip letters and digits that look alike (I/1, O/0).
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newDuelCode = () =>
  Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

// "K7QX" is a fresh duel. "K7QX-4350" also carries the height a friend reached.
export function parseDuelCode(text) {
  const match = text.trim().toUpperCase().match(/^([A-HJ-NP-Z2-9]{4})(?:-(\d{1,4}))?$/);
  return match && { code: match[1], rival: match[2] === undefined ? null : Number(match[2]) };
}

// Named parts of the tree. `from` is the height in metres where each one begins.
export const ZONES = [
  { from: 0, name: 'the roots' },
  { from: 500, name: 'the old trunk' },
  { from: 1600, name: 'the great branches' },
  { from: 2900, name: 'the cloud line' },
  { from: 4700, name: 'the starlit heights' },
  { from: 5900, name: 'the glowing crown' },
  { from: 8000, name: 'the treetop' },
];
// The endless tree has no crown, so its last zone is the starlit heights.
export const zoneIndex = (height, endless) =>
  ZONES.slice(0, endless ? 5 : 7).findLastIndex((zone) => height >= zone.from);

// Days in a row with a finished daily climb. `previous` is { count, date } or null.
export function nextStreak(previous, today) {
  if (previous?.date === today) return previous;
  const [year, month, day] = today.split('-').map(Number);
  const yesterday = localDate(new Date(year, month - 1, day - 1));
  return { count: previous?.date === yesterday ? previous.count + 1 : 1, date: today };
}

// A result to post anywhere. It shows how you did without giving away any answers.
const SQUARES = ['🟫', '🟩', '🟦', '🟪', '🌸', '🌟'];
export function shareText(title, results, height) {
  const squares = results.map((r) => (r.answer ? SQUARES[r.tier] : '⬛')).join('');
  const links = results.filter((r) => r.linked).length;
  const vines = links ? `, ${links} Vine Link${links > 1 ? 's' : ''}` : '';
  return `${title}\n${height.toLocaleString('en-US')} m${vines}\n${squares}`;
}
