// main.js: runs the game. It shows each screen, listens to the player, asks rules.js
// for the score and tells art.js what to animate.

import * as rules from './rules.js';
import * as art from './art.js';
import * as sound from './sound.js';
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
const button = (label, action, note) =>
  el('button', { type: 'button', onclick: () => { sound.click(); action(); } }, label, note ? el('small', {}, note) : null);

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

// Copies text and says so on the button that was pressed.
function copyButton(label, text) {
  const copy = button(label, async () => {
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Copying is blocked here';
    }
  });
  return copy;
}

// ---------- menu ----------

function showMenu() {
  clearInterval(ticking);
  run = null;
  art.resetScene();
  $('title').hidden = false;
  $('hud').hidden = true;

  const daily = load('tok-daily', null);
  const today = daily?.date === rules.localDate();
  const streak = load('tok-streak', null);
  const days = streak?.date === rules.localDate() && streak.count > 1 ? `, ${streak.count} days in a row` : '';
  let dailyNote = 'Same 7 prompts for everyone';
  if (today) dailyNote = daily.run.done ? `Done today: ${metres(daily.run.height)}${days}` : 'Carry on where you left off';
  const best = load('tok-best', 0);
  show(
    el('p', {}, 'Name something that fits the prompt. The fewer people who would say it, the higher you climb.'),
    el('nav', { className: 'menu' },
      button('Daily climb', () => (today ? reopen(daily.run) : startDaily()), dailyNote),
      button('Endless climb', startEndless, best ? `Best: ${metres(best)}` : 'Three misses and it ends. It gets faster'),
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
    el('p', {}, 'Sure a rejected answer was right? Wrong answers that keep coming up get researched, and the correct ones are added.'),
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
    if (mine) reopen({ ...mine, rival: duel.rival ?? mine.rival });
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
  run = { results: [], height: 0, misses: 0, letter: '', end: 0, ...details, prompts };
  replayClimb(run);
  $('title').hidden = true;
  $('hud').hidden = false;
  showHeight(run.height);
  askPrompt();
}

// Daily climbs and duels are saved after every step, so a refresh neither loses your
// climb nor gives you a second try. Endless climbs are not saved.
function saveProgress(done) {
  const { mode, code, rival, date, results, height, misses, letter, end } = run;
  const progress = { mode, code, rival, date, results, height, misses, letter, end, done };
  if (mode === 'daily') save('tok-daily', { date, run: progress });
  if (mode === 'duel') save('tok-duels', { ...load('tok-duels', {}), [code]: progress });
  return progress;
}

// Opens a saved climb: its results if it is finished, otherwise the next prompt.
function reopen(saved) {
  if (saved.done) showResults(saved);
  else if (saved.results.length >= rules.ROUNDS) { run = saved; endRun(); }
  else startRun(saved, seededPrompts(saved.mode === 'daily' ? saved.date : saved.code));
}

// Puts the climber and every branch back where a climb left them.
function replayClimb({ mode, rival, results }) {
  art.resetScene({ isEndless: mode === 'endless', rivalMetres: rival ?? null });
  let total = 0;
  for (const turn of results) {
    if (!turn.answer) continue;
    total += turn.metres;
    art.climbTo(total, turn.tier, turn.linked);
  }
}

// Counts the height up on screen, and announces a new part of the tree.
let shownHeight = 0;
function showHeight(target, animate = false) {
  const from = shownHeight, start = performance.now();
  const endless = run.mode === 'endless';
  shownHeight = target;
  if (!animate) { $('height').textContent = metres(target); return; }
  const step = (now) => {
    if (shownHeight !== target) return; // a newer climb took over
    const t = Math.min(1, (now - start) / 900);
    $('height').textContent = metres(Math.round((from + (target - from) * t) / 10) * 10);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);

  const zone = rules.zoneIndex(target, endless);
  if (zone > rules.zoneIndex(from, endless)) {
    const { name } = rules.ZONES[zone];
    $('zone').textContent = name[0].toUpperCase() + name.slice(1);
    $('zone').classList.remove('show');
    void $('zone').offsetWidth; // makes the browser restart the animation
    $('zone').classList.add('show');
    sound.zone();
  }
}

function updateHud() {
  const round = run.results.length;
  $('progress').textContent = run.mode === 'endless'
    ? `${3 - run.misses} ${run.misses === 2 ? 'slip' : 'slips'} left`
    : `${Math.min(round + 1, rules.ROUNDS)} of ${rules.ROUNDS}`;
}

// ---------- one turn ----------

function askPrompt() {
  updateHud();
  const seconds = rules.secondsFor(run.mode, run.results.length);
  const prompt = run.prompts[run.results.length % run.prompts.length];
  const input = el('input', {
    id: 'answer', maxLength: 60, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, enterKeyHint: 'go',
  });
  const chunks = Array.from({ length: seconds }, () => el('i'));
  const timer = el('div', { className: 'timer', role: 'img', ariaLabel: `${seconds} second timer` }, ...chunks);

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
  // A reopened climb keeps the end time it already had.
  const end = run.end || Date.now() + seconds * 1000;
  run.end = end;
  saveProgress(false);
  let lastLeft = seconds;
  clearInterval(ticking);
  ticking = setInterval(() => {
    const left = Math.ceil((end - Date.now()) / 1000);
    if (left <= 5 && left > 0 && left !== lastLeft) sound.tick();
    lastLeft = left;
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
  run.end = 0; // the next prompt gets a fresh clock
  if (turn.answer) {
    recordAnswer(prompt.id, turn.answer);
    sound.launch();
    art.climbTo(run.height, turn.tier, turn.linked, () => sound.land(turn.tier, turn.linked));
    showHeight(run.height, true);
  } else {
    run.misses++;
    sound.miss();
    // The same miss 5 times gets researched, in case the bank is the one that's wrong.
    if (text) recordWrong(prompt.id, rules.normalize(text));
    art.slip();
  }
  saveProgress(false);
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
  const finished = saveProgress(true);
  sound.finish();
  if (finished.mode === 'endless') {
    finished.record = finished.height > load('tok-best', 0);
    if (finished.record) save('tok-best', finished.height);
  }
  if (finished.mode === 'daily') save('tok-streak', rules.nextStreak(load('tok-streak', null), finished.date));
  showResults(finished);
}

// "You reached the old trunk, 340 m short of the great branches."
function zoneSummary(height, endless) {
  const index = rules.zoneIndex(height, endless);
  const next = endless && index === 4 ? null : rules.ZONES[index + 1];
  return `You reached ${rules.ZONES[index].name}${next ? `, ${metres(next.from - height)} short of ${next.name}` : ''}.`;
}

function showResults(finished) {
  const { mode, code, rival, results, height } = finished;
  const comparing = mode === 'duel' && (rival ?? null) !== null;
  $('title').hidden = true;
  $('hud').hidden = true;

  // Opened from the menu or a code, so the climber still has to be put in place.
  if (!run) replayClimb(finished);
  run = null;

  let headline = `You climbed ${metres(height)}`;
  if (finished.record) headline = `New best: ${metres(height)}`;
  if (comparing) {
    const gap = Math.abs(height - rival);
    headline = gap === 0 ? `A tie at ${metres(height)}`
      : height > rival ? `You win by ${metres(gap)}` : `Your friend wins by ${metres(gap)}`;
  }

  const shareCode = `${code}-${height}`;
  // Link to the game too, once it lives on a real web address.
  const link = location.protocol === 'https:' ? `\n${location.origin}${location.pathname}` : '';
  const title = { daily: `Tree of Knowledge, ${finished.date}`, endless: 'Tree of Knowledge, endless climb' }[mode];
  const streak = load('tok-streak', null);
  show(
    el('h2', { role: 'status' }, headline),
    comparing ? el('p', {}, `You ${metres(height)}, friend ${metres(rival)}`) : null,
    mode === 'duel' ? el('p', {}, comparing
      ? 'Send your code back so they can see the result too:'
      : 'Send this code to a friend. They get the same prompts and your height to beat:') : null,
    mode === 'duel' ? el('div', { className: 'row' }, el('span', { className: 'code' }, shareCode), copyButton('Copy code', shareCode)) : null,
    el('p', { className: 'quiet' }, zoneSummary(height, mode === 'endless')),
    mode === 'daily' ? el('p', { className: 'quiet' },
      `${streak?.count > 1 ? `${streak.count} days in a row. ` : ''}Seven new prompts arrive at midnight.`) : null,
    title ? copyButton('Copy result to share', rules.shareText(title, results, height) + link) : null,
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

const labelSound = () => { $('sound').textContent = sound.isMuted() ? 'Sound off' : 'Sound on'; };
$('sound').onclick = () => { sound.toggleMute(); labelSound(); };
labelSound();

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
