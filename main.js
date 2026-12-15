// main.js: runs the game. It shows each screen, listens to the player, asks rules.js
// for the score and tells art.js what to animate.

import * as rules from './rules.js';
import * as art from './art.js';
import { fetchCounts, fetchLearned, recordAnswer, recordWrong } from './counts.js';

const $ = (id) => document.getElementById(id);
const box = $('box');

let bank;          // { prompts, known } from prompts.json
let run = null;    // the climb in progress, or null
let ticking = 0;   // the timer's interval id, so it can be stopped

// ---------- helpers ----------

// Builds an HTML element. Strings become text nodes, so whatever a player types is
// shown as plain text and can never turn into real HTML (that protects against "XSS").
function el(tag, props, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child !== null));
  return node;
}
const button = (label, onclick, note) =>
  el('button', { type: 'button', onclick }, label, note ? el('small', {}, note) : null);

// Replaces what is in the dialogue box.
function show(...children) {
  box.replaceChildren(...children.filter((child) => child !== null));
  box.scrollTop = 0;
}

const metres = (n) => `${n.toLocaleString()} m`;
const percent = (share) => (share < 0.01 ? 'Under 1%' : `About ${Math.round(share * 100)}%`);

// localStorage is a small notebook the browser keeps for this site.
// Reading can fail (private windows, damaged data), so fall back to a default.
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* play on without saving */ }
}

// ---------- menu ----------

function showMenu() {
  clearInterval(ticking);
  run = null;
  art.resetScene();
  $('title').hidden = false;
  $('hud').hidden = true;

  const daily = load('tok-daily', null);
  const played = daily?.date === rules.localDate();
  const best = load('tok-best', 0);
  show(
    el('p', {}, 'Name something that fits the prompt. The fewer people who would say it, the higher you climb.'),
    el('nav', { className: 'menu' },
      button('Daily climb', () => (played ? showResults(daily.run) : startDaily()),
        played ? `Done today: ${metres(daily.run.height)}` : 'Same 7 prompts for everyone'),
      button('Endless climb', startEndless, best ? `Best: ${metres(best)}` : 'Three misses and it ends'),
      button('Friend duel', showDuel, 'Same prompts, compare heights'),
      button('How to play', showHelp)),
  );
}

function showHelp() {
  const back = button('Back', showMenu);
  show(
    el('h2', {}, 'How to play'),
    el('p', {}, `You get ${rules.SECONDS} seconds and one answer per prompt. A wrong answer or an empty clock climbs nothing.`),
    el('p', {}, 'Common answers climb 100 m. The rarest, a Seed of Knowledge, climbs 1,000 m.'),
    el('p', {}, `Vine Link: start your answer with the last letter of your previous one and climb ${rules.VINE_BONUS} m extra. After “lion”, an answer starting with N links. A miss cuts the vine.`),
    back,
  );
  back.focus();
}

function showDuel() {
  const input = el('input', { id: 'code', maxLength: 9, autocomplete: 'off', placeholder: 'K7QX-4350' });
  const error = el('p', { className: 'miss', role: 'alert' });
  const join = (event) => {
    event.preventDefault(); // stop the browser from reloading the page
    const duel = rules.parseDuelCode(input.value);
    if (!duel) {
      error.textContent = 'A duel code is 4 letters or digits, like K7QX or K7QX-4350. Check it and try again.';
      return;
    }
    // If you already climbed this duel, go straight to the comparison.
    const mine = load('tok-duels', {})[duel.code];
    if (mine) showResults({ ...mine, rival: duel.rival ?? mine.rival });
    else startDuel(duel.code, duel.rival);
  };
  show(
    el('h2', {}, 'Friend duel'),
    el('p', {}, 'Start a new duel, climb, then send your friend the code you get at the end.'),
    button('Start a new duel', () => startDuel(rules.newDuelCode(), null)),
    el('form', { onsubmit: join },
      el('label', { htmlFor: 'code' }, 'Got a code from a friend?'),
      el('div', { className: 'row' }, input, el('button', { type: 'submit' }, 'Use code'))),
    error,
    button('Back', showMenu),
  );
}

// ---------- starting a climb ----------

const seededPrompts = (seed) =>
  rules.shuffle(bank.prompts, rules.seededRandom(seed)).slice(0, rules.ROUNDS);

const startDaily = () =>
  startRun({ mode: 'daily', date: rules.localDate() }, seededPrompts(rules.localDate()));
const startEndless = () => startRun({ mode: 'endless' }, rules.shuffle(bank.prompts, Math.random));
const startDuel = (code, rival) => startRun({ mode: 'duel', code, rival }, seededPrompts(code));

function startRun(details, prompts) {
  run = { ...details, prompts, results: [], height: 0, misses: 0, letter: '' };
  art.resetScene({ isEndless: run.mode === 'endless', rivalMetres: run.rival ?? null });
  $('title').hidden = true;
  $('hud').hidden = false;
  askPrompt();
}

function updateHud() {
  $('height').textContent = metres(run.height);
  const round = run.results.length;
  $('progress').textContent = run.mode === 'endless'
    ? `${3 - run.misses} ${run.misses === 2 ? 'slip' : 'slips'} left`
    : `${Math.min(round + 1, rules.ROUNDS)} of ${rules.ROUNDS}`;
}

// ---------- one turn ----------

function askPrompt() {
  updateHud();
  const prompt = run.prompts[run.results.length % run.prompts.length];
  const input = el('input', {
    id: 'answer', maxLength: 60, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, enterKeyHint: 'go',
  });
  const chunks = Array.from({ length: rules.SECONDS }, () => el('i'));
  const timer = el('div', { className: 'timer', role: 'img', ariaLabel: `${rules.SECONDS} second timer` }, ...chunks);

  const submit = (event) => {
    event.preventDefault();
    if (input.value.trim()) finishTurn(prompt, input.value); // ignore an accidental empty Enter
  };
  show(
    el('h2', {}, prompt.text),
    timer,
    el('form', { className: 'row', onsubmit: submit },
      input, el('button', { type: 'submit' }, 'Climb')),
    run.letter
      ? el('p', { className: 'vine' }, el('span', { className: 'letter' }, run.letter.toUpperCase()),
        `Start with this letter to climb ${rules.VINE_BONUS} m extra`)
      : null,
  );
  input.setAttribute('aria-label', prompt.text);
  input.focus();

  // Real players' counts arrive while the player thinks. A very fast answer, or one
  // made offline, is scored with whatever was known before.
  const turnNumber = run.results.length;
  const thisRun = run;
  fetchCounts(prompt.id).then((counts) => {
    if (run === thisRun && run.results.length === turnNumber) rules.applyCounts(prompt, counts);
  });

  // Compare against a fixed end time. Counting ticks would drift, because browsers
  // slow timers down in background tabs.
  const end = Date.now() + rules.SECONDS * 1000;
  clearInterval(ticking);
  ticking = setInterval(() => {
    const left = Math.ceil((end - Date.now()) / 1000);
    chunks.forEach((chunk, i) => chunk.classList.toggle('gone', i >= left));
    timer.classList.toggle('low', left <= 5);
    if (left <= 0) finishTurn(prompt, null);
  }, 100);
}

// `text` is what the player typed, or null if the clock ran out.
function finishTurn(prompt, text) {
  clearInterval(ticking);
  const turn = rules.scoreTurn(text ?? '', prompt, bank.known, run.letter);
  run.results.push(turn);
  run.height += turn.metres;
  run.letter = turn.letter;

  if (turn.answer) {
    recordAnswer(prompt.id, turn.answer);
    art.climbTo(run.height, turn.tier, turn.linked);
  } else {
    run.misses++;
    // The same miss 5 times gets researched, in case the bank is the one that's wrong.
    if (text) recordWrong(prompt.id, rules.normalize(text));
    art.slip();
  }
  updateHud();
  $('progress').textContent = run.mode === 'endless' ? $('progress').textContent : `${run.results.length} of ${rules.ROUNDS}`;

  const over = run.mode === 'endless' ? run.misses >= 3 : run.results.length >= rules.ROUNDS;
  const next = button(over ? 'See results' : 'Next prompt', () => (over ? endRun() : askPrompt()));
  const tier = rules.TIERS[turn.tier];
  const common = prompt.answers[0];
  const rare = prompt.answers.filter((a) => a.name !== turn.answer).slice(-10); // the 10 least said
  const example = rare[Math.floor(Math.random() * rare.length)];

  const headline = el('h2', { role: 'status' });
  if (turn.answer) {
    headline.append(el('span', { style: `color:${tier.color}` }, tier.name), `: +${metres(turn.metres)}`);
  } else {
    headline.className = 'miss';
    headline.textContent = text === null ? 'Out of time' : 'You slip';
  }
  show(
    headline,
    el('p', {}, turn.answer
      ? `${percent(turn.share)} of climbers say “${turn.answer}”.${turn.linked ? ` Vine Link added ${rules.VINE_BONUS} m.` : ''}`
      : text === null ? 'The vine is cut and you stay where you are.' : `“${text.trim()}” isn’t an accepted answer here.`),
    el('p', { className: 'quiet' }, `Most common: ${common.name}. A rare one: ${example.name}.`),
    next,
  );
  // A short wait, so holding Enter doesn't skip straight past this screen.
  setTimeout(() => next.focus(), 500);
}

// ---------- the end ----------

function endRun() {
  // Keep only what the results screen needs.
  const { mode, code, rival, results, height, date } = run;
  const finished = { mode, code, rival, results, height };
  if (mode === 'daily') save('tok-daily', { date, run: finished });
  if (mode === 'endless') {
    finished.record = height > load('tok-best', 0);
    if (finished.record) save('tok-best', height);
  }
  if (mode === 'duel') save('tok-duels', { ...load('tok-duels', {}), [code]: finished });
  showResults(finished);
}

function showResults(finished) {
  const { mode, code, rival, results, height } = finished;
  const comparing = mode === 'duel' && rival !== null;
  $('title').hidden = true;
  $('hud').hidden = true;

  // Opened from the menu or a code, so the climber still has to be put in place.
  if (!run || comparing) {
    run = null;
    art.resetScene({ isEndless: mode === 'endless', rivalMetres: comparing ? rival : null });
    if (height) art.climbTo(height, results.findLast((r) => r.answer).tier, false);
  }

  let headline = `You climbed ${metres(height)}`;
  if (finished.record) headline = `New best: ${metres(height)}`;
  if (comparing) {
    const gap = Math.abs(height - rival);
    headline = gap === 0 ? `A tie at ${metres(height)}`
      : height > rival ? `You win by ${metres(gap)}` : `Your friend wins by ${metres(gap)}`;
  }

  const shareCode = `${code}-${height}`;
  const copy = button('Copy code', async () => {
    try {
      await navigator.clipboard.writeText(shareCode);
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Select the code and copy it';
    }
  });
  show(
    el('h2', { role: 'status' }, headline),
    comparing ? el('p', {}, `You ${metres(height)}, friend ${metres(rival)}`) : null,
    mode === 'duel' ? el('p', {}, comparing
      ? 'Send your code back so they can see the result too:'
      : 'Send this code to a friend. They get the same prompts and your height to beat:') : null,
    mode === 'duel' ? el('div', { className: 'row' }, el('span', { className: 'code' }, shareCode), copy) : null,
    mode === 'daily' ? el('p', { className: 'quiet' }, 'Seven new prompts arrive at midnight.') : null,
    el('ol', { className: 'results' }, ...results.map((r) => el('li', {},
      el('span', r.answer ? { style: `color:${rules.TIERS[r.tier].color}` } : { className: 'miss' },
        r.answer ? `${r.answer}${r.linked ? ' (vine link)' : ''}` : 'Miss'),
      el('span', {}, metres(r.metres)),
      el('span', { className: 'quiet' }, r.prompt)))),
    mode === 'endless' ? button('Climb again', startEndless) : null,
    button('Menu', showMenu),
  );
}

// ---------- start up ----------

$('quit').onclick = showMenu;

try {
  const response = await fetch('prompts.json');
  if (!response.ok) throw new Error(`prompts.json: ${response.status}`);
  bank = rules.loadPrompts(await response.json());
  showMenu();
  fetchLearned().then((rows) => rules.learnAnswers(bank, rows)); // no need to wait for it
} catch (error) {
  console.error(error);
  show(el('p', {}, 'The prompts could not be loaded. Refresh the page to try again.'));
}
