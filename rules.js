// rules.js: the RULES of the game and nothing else.
// There is no drawing and no clicking in here, which makes these functions easy to
// test (see rules.test.js). Each one takes values in and hands a value back.

export const ROUNDS = 7;             // prompts in a daily climb or a party
export const SECONDS = 25;           // time to answer each prompt (party_state in parties.sql uses it too)
export const FULL_TREE_BONUS = 1500; // extra metres for lighting all 26 letters

// Endless gets quicker: one second less every 3 prompts, but never under 12.
export const secondsFor = (mode, turn) =>
  (mode === 'endless' ? Math.max(12, SECONDS - Math.floor(turn / 3)) : SECONDS);

// THE BIG IDEA: your tree has 26 leaves, one for each letter. An answer lights the
// letters it is spelled with, and only letters that were still dark lift you up.
// Letters that are harder to find in words are worth more. The four rarities come from counting
// our own answers: each rainbow letter is in under 4% of them, and each gold one in 7 to 15%.
export const ALPHABET = 'abcdefghijklmnopqrstuvwxyz';
export function letterValue(letter) {
  if ('jqxz'.includes(letter)) return 500;     // rainbow
  if ('fkvwy'.includes(letter)) return 300;    // gold
  if ('bcdghmp'.includes(letter)) return 200;  // blue
  return 100;                                  // white
}

// Which letters of `text` are still dark? Each letter counts once.
// freshLetters('banana', 'a') -> 'bn'
export const freshLetters = (text, lit) =>
  [...new Set(text)].filter((c) => ALPHABET.includes(c) && !lit.includes(c)).join('');

export const metresFor = (letters) => [...letters].reduce((sum, c) => sum + letterValue(c), 0);

// How big a climb was, from 0 (small) to 5 (huge). It picks the color and the fanfare.
export const LEVELS = [
  { from: 0, color: '#7f8ce0' },
  { from: 200, color: '#5aa0ff' },
  { from: 400, color: '#4be0ff' },
  { from: 700, color: '#b08cff' },
  { from: 1000, color: '#f08bff' },
  { from: 1300, color: '#fff1a8' },
];
export const levelFor = (metres) => LEVELS.findLastIndex((level) => metres >= level.from);

// "Normalizing" turns different ways of typing one thing into the same text:
// "  The Mt. Fuji!" and "mt fuji" both become "mt fuji".
// These letters are not a plain letter plus an accent, so each needs its own replacement.
const PLAIN = { ø: 'o', ł: 'l', æ: 'ae', œ: 'oe', ß: 'ss', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };
export function normalize(text) {
  return text
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // é -> e
    .toLowerCase()
    .replace(/[øłæœßđðþı]/g, (c) => PLAIN[c]) // malmø -> malmo
    .replace(/['’.]/g, '')          // howl's -> howls
    .replace(/&/g, ' and ')
    .replace(/\+/g, ' plus ')       // c++ -> c plus plus
    .replace(/#/g, ' sharp')        // c# -> c sharp
    .replace(/[^a-z0-9]+/g, ' ')    // any other punctuation -> one space
    .trim()
    .replace(/^(the|an|a) (?=.)/, '');
}

// Edit distance: the fewest typing slips that turn `a` into `b`. A slip is adding,
// removing or changing a letter, or swapping two neighbours. "girafe" -> "giraffe" is 1,
// and so is "zues" -> "zeus".
export function editDistance(a, b) {
  let before = []; // the row before last, needed to spot swapped neighbours
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,                                // remove a letter
        next[j - 1] + 1,                           // add a letter
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), // keep or change a letter
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        next[j] = Math.min(next[j], before[j - 2] + 1); // two letters swapped
      }
    }
    before = row;
    row = next;
  }
  return row[b.length];
}

// Boils a word down to a "key", so small differences in writing don't matter:
// "Sea Horses", "seahorse" and "the sea-horse" all become "seahorse".
export const keyOf = (word) => word
  .replace(/^(?:the|an?|some) (?=.)/, '')
  .replace(/\b(?:and|n)\b/g, '')                         // "mac n cheese"
  .replace(/ /g, '')
  .replace(/ies$/, 'y')                                  // berries -> berry
  .replace(/^(.*(?:ss|sh|ch|x))es$|^(.*..[^s])s$/, '$1$2'); // foxes -> fox, dogs -> dog

// Turns the compact text in prompts.json into objects the game can use.
// Raw:    "cougar|puma, hare"   (a comma separates answers, | separates names for one answer)
// Result: { name: 'cougar', spellings: ['cougar', 'puma'] }, { name: 'hare', ... }
// `extras` is extras.json: long researched lists of rarer answers, by prompt id. They count when
// typed, but they are never shown as the best answer, because hardly anyone knows them.
export function loadPrompts(raw, extras = {}) {
  const prompts = raw.map((prompt) => ({
    id: prompt.id,
    text: prompt.text,
    category: prompt.category, // keeps look-alikes apart in endlessOrder
    nouns: prompt.nouns?.split(' ') ?? [],
    kinds: prompt.kinds ?? false, // true: "cherry pie" may count as just "pie"
    extras: new Map(), // filled by addExtras
    mistakes: new Map(), // misspellings learned from players: 'dotson' -> 'dachshund'
    answers: prompt.answers.split(',').map((entry) => {
      const names = entry.split('|').map((name) => name.trim());
      return { name: names[0], spellings: [...new Set(names.map(normalize))] };
    }),
  }));

  addExtras(prompts, extras);

  // Every spelling in the whole game. findAnswer uses it to tell a typo from a
  // different real word: "australia" must not be "corrected" to "austria".
  const known = new Set(prompts.flatMap((p) => p.answers.flatMap((a) => a.spellings)));
  return { prompts, known };
}

// Adds the rare answers. They are a big download, so the game fetches them after the rest.
export function addExtras(prompts, extras) {
  for (const prompt of prompts) {
    let words; // sorted out when the prompt first comes up: all of them at once would freeze a phone
    Object.defineProperty(prompt, 'extras', { configurable: true,
      get: () => words ??= new Map((extras[prompt.id]?.split(',') ?? []).map((word) => [keyOf(word), word])) });
  }
}

// Adds answers that research confirmed after players kept typing them.
// Each row looks like { prompt_id, guess, accepted_as }. accepted_as is either the guess
// itself (a brand new answer) or the name of an answer we had under another spelling.
// With a ~ in front, the guess is only a common misspelling: '~dachshund'. It isn't accepted
// as an answer, but the game then knows what to suggest.
export function learnAnswers({ prompts, known }, rows) {
  for (const { prompt_id, guess, accepted_as } of rows) {
    const prompt = prompts.find((p) => p.id === prompt_id);
    if (!prompt || prompt.answers.some((a) => a.spellings.includes(guess))) continue;
    if (accepted_as.startsWith('~')) {
      prompt.mistakes.set(guess, normalize(accepted_as));
      continue;
    }
    let answer = prompt.answers.find((a) => a.name === accepted_as);
    if (!answer) {
      answer = { name: accepted_as, spellings: [] };
      prompt.answers.push(answer);
    }
    answer.spellings.push(guess);
    known.add(guess);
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
  const short = withoutNouns(whole, prompt);
  return short === whole ? null : matchWord(short, prompt, known);
}

function withoutNouns(text, prompt) {
  const words = text.split(' ');
  while (words.length > 1 && prompt.nouns.includes(words.at(-1))) words.pop();
  while (words.length > 1 && prompt.nouns.includes(words[0])) words.shift();
  return words.join(' ');
}

function matchWord(guess, prompt, known) {
  const spelled = (test) => {
    for (const answer of prompt.answers) {
      const typed = answer.spellings.find(test);
      if (typed) return { answer, typed };
    }
    return null;
  };
  const key = keyOf(guess);
  const hit = spelled((s) => s === guess) || spelled((s) => keyOf(s) === key);
  if (hit) return hit;
  const extra = prompt.extras.get(key);
  if (extra) return { answer: { name: extra, spellings: [extra] }, typed: extra };

  // Longer words may contain more typos. Four-letter words may only have their letters
  // in the wrong order, and shorter ones must be exact. A real answer to some other prompt is
  // spelled right already, so it is never treated as a typo.
  const allowed = known.has(guess) ? 0 : guess.length >= 8 ? 2 : guess.length >= 4 ? 1 : 0;
  const sameLetters = (word) => [...word].sort().join('') === [...guess].sort().join('');
  let best = null;
  let bestScore = Infinity;
  for (const answer of prompt.answers) {
    for (const spelling of answer.spellings) {
      if (spelling.length < 4 || (guess.length === 4 && !sameLetters(spelling))) continue;
      const distance = editDistance(guess, spelling);
      if (distance > allowed) continue;
      // Between two close words, the one that sounds right wins: "tiranosaurus" is one
      // letter from "titanosaurus", but it was meant to be "tyrannosaurus".
      const score = distance + 2 * editDistance(soundOf(guess), soundOf(spelling));
      if (score < bestScore) {
        bestScore = score;
        best = { answer, typed: spelling };
      }
    }
  }
  if (best || !prompt.kinds) return best;

  // "Cherry pie" is a kind of pie, so count the longest ending that is an answer. Only the
  // letters of "pie" light up, so adding nonsense words in front gains nothing.
  const words = guess.split(' ');
  for (let i = 1; i < words.length; i++) {
    const ending = keyOf(words.slice(i).join(' '));
    const kind = ending.length > 2 && spelled((s) => keyOf(s) === ending);
    if (kind) return kind;
  }
  return null;
}

// Is a wrong guess only part of an answer? Like "whale" when we need "killer whale".
export function isPartOfAnswer(text, prompt) {
  const guess = normalize(text);
  return guess.length >= 4
    && prompt.answers.some((a) => a.spellings.some((s) => ` ${s} `.includes(` ${guess} `)));
}

// ---------- "Did you mean ...?" ----------
// People who can't spell a word usually write down what it SOUNDS like: "teradactle" for
// "pterodactyl". So we compare sounds as well as letters.

// Each rule is [letters to find, the sound they make]. They run from top to bottom, so the
// order matters. Capital letters stand for sounds that need two letters: C = ch, S = sh.
// (None of them uses a "lookbehind", (?<=...), because iPhones before iOS 16.4 can't read those
// and the whole game would fail to open.)
const SOUND_RULES = [
  [/\b(?:p(?=[nst])|[kg](?=n)|w(?=r)|m(?=n))/g, ''], // silent starts: Pterodactyl, Knight, GNome, WRench
  [/ph/g, 'f'],                    // PHoenix
  [/ght/g, 't'],                   // niGHT
  [/gh\b/g, ''],                   // PittsburGH aside, mostly silent: sleiGH
  [/t?ch/g, 'C'],                  // waTCH, CHeese
  [/sch|sh|(?!^)[tsc]i(?=o|a)/g, 'S'], // SHark, CroaTIa, aSIa
  [/sc(?=[eiy])/g, 's'],           // SCissors
  [/c(?=[eiy])/g, 's'],            // Cereal
  [/ck|c|qu?/g, 'k'],              // duCK, Cat, QUiche
  [/x/g, 'ks'],                    // foX
  [/z/g, 's'],                     // Zebra
  [/dg(?=e)|g(?=[eiy])/g, 'j'],    // baDGEr, Giraffe
  [/mb\b/g, 'm'],                  // laMB
  [/le\b/g, 'al'],                 // turtLE sounds like "turtal"
  [/([a-z])e\b/g, '$1'],           // a silent E at the end
  [/h|([aeiou])w/g, '$1'],         // H is often silent: rHino, and so is the W in "yellow"
  [/[aeiouy]+/g, 'a'],             // vowels get mixed up more than anything, so all are equal
  [/ /g, ''],                      // "cockerspaniel"
  [/(.)\1+/g, '$1'],               // double letters: zuCCHini, broCColi
];
const sounds = new Map(); // remembered, because one guess is compared with thousands of answers
export function soundOf(word) {
  if (!sounds.has(word)) {
    sounds.set(word, SOUND_RULES.reduce((text, [letters, sound]) => text.replace(letters, sound), word));
  }
  return sounds.get(word);
}

// Words that are said so differently from how they're written that no rule can help.
// Left: how players tend to write it. Right: the correct spelling.
const MISTAKES = new Map(Object.entries({
  yot: 'yacht', yat: 'yacht', yaught: 'yacht', chowawa: 'chihuahua', dotson: 'dachshund', doxin: 'dachshund',
  dockson: 'dachshund', docksund: 'dachshund', daxon: 'dachshund', wooster: 'worcestershire',
  worchester: 'worcestershire', wooshtershire: 'worcestershire', nyoki: 'gnocchi', noki: 'gnocchi',
  nokie: 'gnocchi', yoki: 'gnocchi', keenwa: 'quinoa', kinwa: 'quinoa', kenwa: 'quinoa', fuh: 'pho',
  yeero: 'gyro', yiro: 'gyro', torteeya: 'tortilla', tortia: 'tortilla', kesadia: 'quesadilla',
  casadia: 'quesadilla', kasadiya: 'quesadilla', quasont: 'croissant', kwasont: 'croissant',
  cwasont: 'croissant', keesh: 'quiche', kish: 'quiche', quish: 'quiche', sue: 'sioux', soo: 'sioux',
  versigh: 'versailles', versai: 'versailles', vairsigh: 'versailles', versi: 'versailles', loov: 'louvre',
  demoyn: 'des moines', 'de moin': 'des moines', demoine: 'des moines', toosan: 'tucson',
  'san hosay': 'san jose', 'san hozay': 'san jose', albakirky: 'albuquerque', alberkerkey: 'albuquerque',
  jabooty: 'djibouti', showpan: 'chopin', 'show pan': 'chopin', bok: 'bach', vorjak: 'dvorak', daygah: 'degas',
  dayga: 'degas', monay: 'monet', manay: 'manet', renwah: 'renoir', sayzan: 'cezanne', daycart: 'descartes',
  dekart: 'descartes', decart: 'descartes', balay: 'ballet', beray: 'beret', buray: 'beret', fyusha: 'fuchsia',
  pershoot: 'prosciutto', fokasha: 'focaccia', asaiee: 'acai', asighee: 'acai', grooyair: 'gruyere',
  porsha: 'porsche', jivonshee: 'givenchy', youkalaylee: 'ukulele', yukalaylee: 'ukulele', oorugwhy: 'uruguay',
  shyann: 'cheyenne', shian: 'cheyenne', shampain: 'champagne', dakaree: 'daiquiri', dackery: 'daiquiri',
  dackeree: 'daiquiri', hala: 'challah', leprikon: 'leprechaun', shoobert: 'schubert', azma: 'asthma',
  shitsofrenia: 'schizophrenia', skitsofrenia: 'schizophrenia', skitzo: 'schizophrenia', tung: 'tongue',
  tounge: 'tongue', coljet: 'courgette', beegle: 'bagel', baygull: 'bagel', 'rooster sauce': 'sriracha',
  pewjo: 'peugeot', pujo: 'peugeot', poojo: 'peugeot', pooshow: 'peugeot', perjo: 'peugeot', renno: 'renault',
  owdy: 'audi', wuster: 'worcester', tems: 'thames', temz: 'thames', yangsee: 'yangtze',
  checkia: 'czech republic', lao: 'laos', wahaka: 'oaxaca', ocopy: 'okapi', 'la zanya': 'lasagna',
  fetuchini: 'fettuccine', rockfor: 'roquefort', mutzadell: 'mozzarella', oberjean: 'aubergine',
  roogala: 'arugula', sooflay: 'souffle', suflay: 'souffle', booyabase: 'bouillabaisse',
  bouyabase: 'bouillabaisse', borsh: 'borscht', benyay: 'beignet', konyak: 'cognac', genis: 'guinness',
  'la kroy': 'la croix', goochi: 'gucci', goochy: 'gucci', shaomi: 'xiaomi', anenome: 'anemone', kyuri: 'curie',
  sikey: 'psyche', sykee: 'psyche', seezer: 'caesar', sezar: 'caesar', ayafyatlayokull: 'eyjafjallajokull',
  foogie: 'fuji', looj: 'luge', loozh: 'luge', simbles: 'cymbals', simble: 'cymbal', shofer: 'chauffeur',
  showfer: 'chauffeur', shofur: 'chauffeur', purgery: 'perjury', mov: 'mauve', bayj: 'beige', oker: 'ochre',
  oaker: 'ochre', safire: 'sapphire', saffire: 'sapphire', kwarts: 'quartz',
}));

// The answer a wrong guess was probably meant to be, or null if nothing is close enough.
// suggest('teradactle', ...) -> 'pterodactyl'
export function suggest(text, prompt, known) {
  const guess = withoutNouns(normalize(text), prompt);
  if (guess.length < 3) return null;
  const spellings = [...prompt.answers.flatMap((a) => a.spellings), ...prompt.extras.values()];

  // First the mistakes we know: ones learned from players, then the list above.
  const meant = prompt.mistakes.get(guess) ?? MISTAKES.get(guess);
  if (spellings.includes(meant)) return meant;

  // Then whichever answer looks and sounds most alike.
  const sound = soundOf(guess);
  let best = null;
  let bestScore = 0.3; // 0 is a perfect match, 1 is nothing alike. Above 0.3 is too much of a stretch.
  for (const spelling of spellings) {
    // Tiny words resemble everything, and an answer like "1984" has no letters to light.
    if (spelling.length < 4 || !freshLetters(spelling, '')) continue;
    const target = soundOf(spelling);
    // A real answer from another prompt is usually just wrong here, not misspelled. Only
    // suggest something if it sounds the same: "columbia" (a city) for "colombia".
    if (known.has(guess) && sound !== target) continue;
    const letterSlips = editDistance(guess, spelling) / Math.max(guess.length, spelling.length);
    const soundSlips = editDistance(sound, target) / Math.max(sound.length, target.length);
    const score = (letterSlips + soundSlips) / 2;
    if (score < bestScore) [best, bestScore] = [spelling, score];
  }
  return best;
}

// Scores one turn. `lit` holds the letters this player has already lit, like 'aelnost'.
// The letters come from the spelling we matched, so a typo can't light extra ones.
export function scoreTurn(text, prompt, known, lit) {
  const found = findAnswer(text, prompt, known);
  if (!found) return { prompt: prompt.text, answer: null, fresh: '', metres: 0, level: 0, full: false, lit };
  const fresh = freshLetters(found.typed, lit);
  const all = [...lit + fresh].sort().join('');
  const full = all.length === ALPHABET.length;
  const metres = metresFor(fresh) + (full ? FULL_TREE_BONUS : 0);
  return {
    prompt: prompt.text,
    answer: found.typed,
    fresh,
    metres,
    level: full ? LEVELS.length - 1 : levelFor(metres), // a full tree gets the biggest show
    full,
    lit: full ? '' : all, // a full tree blooms, then starts over with dark leaves
  };
}

// What to shout when a turn brings the full keyboard closer, or '' if it's nothing special.
export function milestone({ full, fresh, lit }) {
  if (full || !fresh) return '';
  const left = ALPHABET.length - lit.length;
  if (left <= 3) return `Only ${left} ${left === 1 ? 'letter' : 'letters'} left!`;
  const passed = (mark) => lit.length >= mark && lit.length - fresh.length < mark;
  if (passed(20)) return `${lit.length} letters lit!`;
  return passed(13) ? `Halfway! ${lit.length} letters lit` : '';
}

// Scores a whole list of answers in order, starting from a dark tree. Everyone in a
// party runs this on the same lists with the same answer bank, so they agree on the score.
export function scoreAll(answers, prompts, known) {
  let lit = '', height = 0;
  const results = answers.map((text, i) => {
    const turn = scoreTurn(text, prompts[i % prompts.length], known, lit);
    lit = turn.lit;
    height += turn.metres;
    return turn;
  });
  return { results, lit, height };
}

// ---------- no impossible prompts ----------

// Makes sure prompt number `at` can be won: each of `lits` (the letters a player has already lit) must
// leave `need` answers or more with a new letter in them. If not, another prompt takes its place: one
// that isn't in `prompts` yet, or else a later one, which then swaps places with it. Without any chance
// in it, so that everyone in a party gets the same one.
export function dealPossible(prompts, at, lits, bank, need = 1) {
  // Counted like answerName does: "crab apple" and "crabapple" are one.
  const isPossible = (prompt) => lits.every((lit) =>
    new Set(prompt.answers.filter((a) => freshLetters(a.spellings[0], lit)).map((a) => keyOf(a.name))).size >= need);
  const dealt = prompts[at];
  if (isPossible(dealt)) return prompts;
  const from = bank.indexOf(dealt), others = [...bank.slice(from + 1), ...bank.slice(0, from)];
  const next = others.find((p) => !prompts.includes(p) && isPossible(p)) ?? prompts.slice(at + 1).find(isPossible)
    ?? others.find(isPossible) ?? dealt;
  return prompts.map((p, i) => (i === at ? next : i > at && p === next ? dealt : p));
}

// The same for a party, up to the prompt of `round`. `turns` are all answers so far, as in playPotato.
export function dealParty(players, turns, prompts, round, { prompts: bank, known }, need) {
  const lit = new Map(players.map(({ seat }) => [seat, '']));
  for (let at = 0; at <= round && at < prompts.length; at++) {
    prompts = dealPossible(prompts, at, [...lit.values()], bank, need);
    for (const { round: when, seat, answer, hit } of turns) {
      if (when === at && hit !== false) lit.set(seat, scoreTurn(answer, prompts[at], known, lit.get(seat)).lit);
    }
  }
  return prompts;
}

// ---------- Climbathon ----------
// The party game where one player answers at a time. The database decides whose turn it is
// (potato_pass in supabase/parties.sql).
export const POTATO_ROUNDS = 12;
export const LIVES = 3;
// One second less every round, but never under 7 (potato_seconds in parties.sql does the same).
export const potatoSeconds = (round) => Math.max(7, 12 - round);

// Which answer is this? "puma" and "cougar" are one, and so are "crab apple" and "crabapple", so nobody
// can say both in a round.
export function answerName(text, prompt, known) {
  const found = findAnswer(text, prompt, known);
  return found && keyOf(found.answer.name);
}

// Works out where everyone stands from the turns so far, each { round, seat, answer, hit }. Every
// player gets their letters `lit`, the `steps` they climbed, their `lives`, and their `last` turn.
// `fell` is the round in which they lost their last life. `height` is only for `standings`: whoever
// is still on the cliff comes first, then whoever fell last, and then those who left.
export function playPotato(players, turns, prompts, known) {
  const game = players.map((player) => ({ ...player, lit: '', steps: 0, lives: LIVES, last: null, fell: null, height: 0 }));
  turns.forEach(({ round, seat, answer, hit }, i) => {
    const player = game.find((other) => other.seat === seat);
    player.last = { ...scoreTurn(answer, prompts[round], known, player.lit), hit };
    if (hit) {
      player.lit = player.last.lit;
      player.steps++;
    } else if (--player.lives === 0) Object.assign(player, { fell: round, height: i });
  });
  for (const player of game) if (player.lives) player.height = player.left ? -1 : 1000 + player.steps;
  return game;
}

// The answer that would have climbed highest with these letters already lit.
export function bestAnswer(prompt, lit) {
  const value = (spelling) => metresFor(freshLetters(spelling, lit));
  return prompt.answers.flatMap((a) => a.spellings)
    .reduce((best, spelling) => (value(spelling) > value(best) ? spelling : best));
}

// A SEEDED random generator: the same seed text always gives the same "random" numbers.
// That is how everybody is dealt the same daily prompts without any server (dealPossible may swap one).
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

// Counts days, so two dates can be compared: dayNumber('2026-12-15') - dayNumber('2026-12-14') is 1.
const dayNumber = (date) => Date.parse(`${date}T00:00Z`) / 86400000;

// The 7 prompts for a day. The bank is split into three groups, and each week uses one group, so
// a prompt stays away for at least two weeks. Within its week, every prompt draws a number made
// from the week and its own id, and each day takes the next 7 in that order. So a prompt added
// at the end of prompts.json changes at most one of a day's prompts.
export function dailyPrompts(prompts, date) {
  const week = Math.floor(dayNumber(date) / 7), day = dayNumber(date) % 7;
  const group = prompts.filter((_, i) => i % 3 === week % 3);
  const draw = new Map(group.map((p) => [p, seededRandom(`${week} ${p.id}`)()]));
  return group.sort((a, b) => draw.get(a) - draw.get(b)).slice(day * ROUNDS, (day + 1) * ROUNDS);
}

// Today's date on the player's own clock, e.g. "2026-12-14".
export function localDate(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// How long until the next daily climb, e.g. "5 h 12 min".
export function untilMidnight(now = new Date()) {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const minutes = Math.ceil((midnight - now) / 60000), hours = Math.floor(minutes / 60);
  return [hours && `${hours} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ');
}

// Puts players in order of height, and gives each a `rank`. Players level with each other share one.
export const standings = (players) => players.map((player) =>
  ({ ...player, rank: 1 + players.filter((other) => other.height > player.height).length })).sort((a, b) => a.rank - b.rank);

// Party codes are 4 letters without vowels, so they never spell a word.
// Returns the tidied code, or null if it can't be one.
export function parsePartyCode(text) {
  const code = text.trim().toUpperCase();
  return /^[BCDFGHJKLMNPQRSTVWXZ]{4}$/.test(code) ? code : null;
}

// The prompts for a new endless climb. `seenIds` is every prompt you ever had, the latest one last.
// Prompts you never had come first, then the ones you had longest ago. Each is drawn at random from
// the 50 that waited longest, so they don't come back in the order you know. And two prompts about
// the same thing (African capitals, Asian capitals) have at least three others between them, and so do
// two that came close together last time. That also counts the last three you had before this climb.
export function endlessOrder(prompts, seenIds, random) {
  const lastSeen = new Map(seenIds.map((id, i) => [id, i + 1]));
  const since = (p) => lastSeen.get(p.id) ?? 0;
  const waiting = shuffle(prompts, random).sort((a, b) => since(a) - since(b)), order = [];
  const before = seenIds.slice(-3).map((id) => prompts.find((p) => p.id === id)).filter(Boolean);
  while (waiting.length) {
    const just = [...before, ...order].slice(-3);
    const isFar = (p) => just.every((q) => p.category !== q.category && (!since(p) || Math.abs(since(p) - since(q)) > 3));
    const fresh = waiting.filter((p) => !since(p)), oldest = waiting.slice(0, 50);
    const pool = [fresh.filter(isFar), oldest.filter(isFar), oldest].find((list) => list.length);
    const next = pool[Math.floor(random() * pool.length)];
    order.push(next);
    waiting.splice(waiting.indexOf(next), 1);
  }
  return order;
}

// PRACTICE CLIMBERS: made-up names that fill the empty spots on a leaderboard while few
// people play. They carry `bot: true`, so the screen can mark them as not real players,
// and they never go into the database. Every real player pushes one off the board.
const BOT_NAMES = ['SapRunner', 'owlbert', 'Fernanda_V', 'TwigSnapper', 'quizzly_bear', 'Barkley', 'MossyPete',
  'knotwise', 'VineSwinger', 'acorn_annie', 'LeafMeAlone', 'WillowByte', 'rootbeard', 'PineNutz',
  'cedarcat', 'Juniper77', 'branchmgr', 'Lichen_It', 'treehugz', 'old_elm'];
// High scores that strong players really reach (from simulated games). In endless there is a
// jump after about 5,000 m, because lighting the whole tree pays a big bonus.
const BOT_DAILY = [4700, 4400, 4200, 4000, 3800, 3600, 3300, 3000, 2700, 2300];
const BOT_ENDLESS = [11600, 10300, 8700, 7800, 5100, 4800, 4600, 4300, 3900, 3400];

// Tops a board up to 10 rows. `day` is the daily board's date, or null for endless. The
// date is the random seed, so everyone sees the same practice climbers on the same day.
export function fillBoard({ top, me }, day) {
  if (top.length >= 10) return { top, me };
  const random = seededRandom(`board ${day ?? 'endless'}`);
  const taken = top.map((row) => row.name.toLowerCase());
  const names = shuffle(BOT_NAMES, random).filter((name) => !taken.includes(name.toLowerCase()));
  const bots = (day ? BOT_DAILY : BOT_ENDLESS).slice(0, 10 - top.length).map((height, i) => ({
    name: names[i], bot: true, height: height + (day ? Math.floor(random() * 5) * 100 : 0),
  }));
  // Sorting keeps ties in order, so a real player beats a practice climber on the same height.
  const rows = [...top, ...bots].sort((a, b) => b.height - a.height).map((row, i) => ({ ...row, rank: i + 1 }));
  return { top: rows, me: me && rows.find((row) => !row.bot && row.name === me.name) };
}

// Usernames: 1 to 15 letters, numbers, underscores, periods or question marks, so nobody can copy a
// name with look-alike symbols. Returns the tidied name, or null. The database checks it too.
export function parseName(text) {
  const name = text.trim();
  return /^[A-Za-z0-9_.?]{1,15}$/.test(name) ? name : null;
}

// Named parts of the tree. `from` is the height in metres where each one begins.
export const ZONES = [
  { from: 0, name: 'the roots' },
  { from: 400, name: 'the old trunk' },
  { from: 1100, name: 'the great branches' },
  { from: 2000, name: 'the cloud line' },
  { from: 3200, name: 'the starlit heights' },
  { from: 4000, name: 'the glowing crown' },
  { from: 5400, name: 'the treetop' },
];
// The endless tree has no crown, so its last zone is the starlit heights.
export const zoneIndex = (height, endless) =>
  ZONES.slice(0, endless ? 5 : 7).findLastIndex((zone) => height >= zone.from);

// The saved daily climb ({ date, run }) if it is today's, or null if today's is still to be started.
export const todaysClimb = (saved, today) => (saved?.date === today ? saved.run : null);

// Finished daily climbs, all together. Saves from before `total` existed only have the streak.
export const climbsDone = (streak) => streak?.total ?? streak?.count ?? 0;

// What the next daily climbs lead to: { items, left, at }, or null when everything is unlocked.
// `items` can be two things at once, like a climber and a map.
export function nextReward(rewards, done) {
  const at = Math.min(...rewards.map((item) => item.climbs).filter((n) => n > done));
  return at === Infinity ? null : { items: rewards.filter((item) => item.climbs === at), left: at - done, at };
}

// Can a climb today carry the streak on? 'yes', 'forgiven' (yesterday was missed, which is fine
// once in 7 days), or null. `streak` is what nextStreak returned last time, or null.
export function streakStatus(streak, today) {
  if (!streak) return null;
  const now = dayNumber(today), gap = now - dayNumber(streak.date);
  if (gap === 1) return 'yes';
  const lastForgiven = streak.forgiven ? dayNumber(streak.forgiven) : -Infinity;
  return gap === 2 && Math.abs(now - lastForgiven) >= 7 ? 'forgiven' : null;
}

// Daily climbs finished without a break (`count`), and all of them together (`total`).
// `forgiven` is the last day a climb made up for a missed one.
// shortcut: `forgiven` is not saved online, so a profile code may forgive one extra day.
export function nextStreak(previous, today) {
  const ahead = previous ? dayNumber(previous.date) - dayNumber(today) : -1;
  // A day ahead: you flew west after your climb. Any further and the clock was wrong back then.
  if (ahead === 0 || ahead === 1) return previous;
  const status = streakStatus(previous, today);
  return {
    count: status ? previous.count + 1 : 1,
    total: climbsDone(previous) + 1,
    date: today,
    forgiven: status === 'forgiven' ? today : previous?.forgiven,
  };
}

// Your streak after comparing it with the one saved online: whichever has more climbs.
export const furthestStreak = (mine, { climbs, streak, day }) =>
  (climbs > climbsDone(mine) ? { count: streak, total: climbs, date: day } : mine);

// A profile code is a player's secret ticket: 32 letters and numbers, usually with dashes.
// Returns it without them, or null if it can't be one.
export function parseTicket(text) {
  const ticket = text.trim().toLowerCase().replace(/-/g, '');
  return /^[0-9a-f]{32}$/.test(ticket) ? ticket : null;
}

// A result to post anywhere. It shows how you did without giving away any answers.
const SQUARES = ['🟫', '🟩', '🟦', '🟪', '🌸', '🌟'];
export function shareText(title, results, height) {
  const squares = results.map((r) => (r.answer ? SQUARES[r.level] : '⬛')).join('');
  return `${title}\n${height.toLocaleString('en-US')} m, ${lettersLit(results)}\n${squares}`;
}

// "Only Q and Z stayed dark.", or nothing if the climb wasn't that close to all 26.
export function gotAway(lit) {
  const dark = [...ALPHABET].filter((letter) => !lit.includes(letter)).map((letter) => letter.toUpperCase());
  if (!dark.length || dark.length > 3) return '';
  const last = dark.pop();
  return `Only ${dark.length ? `${dark.join(', ')} and ` : ''}${last} stayed dark.`;
}

// "21 of 26 letters", or how many times the whole alphabet was finished.
export function lettersLit(results) {
  const resets = results.filter((r) => r.full).length;
  const count = `${results.at(-1)?.lit.length ?? 0} of 26 letters`;
  if (!resets) return count;
  return `${resets} keyboard ${resets > 1 ? 'resets' : 'reset'}${results.at(-1).lit ? ` and ${count}` : ''}`;
}
