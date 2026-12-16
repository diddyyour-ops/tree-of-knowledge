// main.js: runs the game. It shows each screen, listens to the player, asks rules.js
// for the score and tells art.js what to animate.

import * as rules from './rules.js';
import * as art from './art.js';
import { SKINS } from './skins.js';
import * as sound from './sound.js';
import * as db from './database.js';

const $ = (id) => document.getElementById(id);
const box = $('box');

let bank;          // { prompts, known } from prompts.json
let rareAnswers;   // a promise that is kept once extras.json is in the bank too
let run = null;    // the climb in progress, or null
let duel = null;   // the live duel in progress, or null
let ticking = 0;   // the timer's interval id, so it can be stopped

// ---------- helpers ----------

// Builds an HTML element. Strings become text nodes, so whatever a player types is
// shown as plain text and can never turn into real HTML (that protects against "XSS").
function el(tag, props, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child !== null));
  return node;
}
const button = (label, action, { note, className = '' } = {}) =>
  el('button', { type: 'button', className, onclick: () => { sound.click(); action(); } },
    label, note ? el('small', {}, note) : null);
const main = { className: 'main' }; // the button most players want next

// Replaces what is in the dialogue box.
function show(...children) {
  box.replaceChildren(...children.filter((child) => child !== null));
  box.scrollTop = 0;
}

const metres = (n) => `${n.toLocaleString()} m`;

// localStorage is a small notebook the browser keeps for this site. sessionStorage is the same,
// but it is thrown away when the tab closes. Some privacy settings make even touching them an
// error, so both are only ever used in here, where a failure falls back to a default.
function load(key, fallback, notebook = 'localStorage') {
  try { return JSON.parse(window[notebook].getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value, notebook = 'localStorage') {
  try { window[notebook].setItem(key, JSON.stringify(value)); } catch { /* play on without saving */ }
}

// A text box where the phone doesn't "correct" what you type.
function textBox(id, maxLength, more) {
  const input = el('input', { id, maxLength, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, ...more });
  input.setAttribute('autocorrect', 'off'); // iPhones only
  return input;
}

// Returns a function that runs an online action, one at a time so double clicks do nothing.
// If the internet fails, it shows `offline` in the `error` line.
function oneAtATime(error, offline) {
  let busy = false;
  return async (action) => {
    if (busy) return;
    busy = true;
    error.textContent = '';
    try {
      await action();
    } catch (problem) {
      console.warn(problem);
      error.textContent = offline;
    } finally {
      busy = false;
    }
  };
}

// Copies text and says so on the button that was pressed.
function copyButton(label, text) {
  const copy = button(label, async () => {
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Copying is blocked';
    }
  });
  return copy;
}

// The 26 leaves. Lit letters glow, and `fresh` ones pop because they were just lit.
function leafBoard(lit, fresh = '') {
  const board = el('div', { className: 'leaves', role: 'img' });
  board.ariaLabel = `${lit.length} of 26 letters lit${lit ? `: ${[...lit].join(' ')}` : ''}`;
  let popped = 0;
  for (const letter of rules.ALPHABET) {
    const isFresh = lit.includes(letter) && fresh.includes(letter);
    const state = isFresh ? 'lit fresh' : lit.includes(letter) ? 'lit' : '';
    const leaf = el('span', { className: `leaf v${rules.letterValue(letter)} ${state}` }, letter.toUpperCase());
    if (isFresh) leaf.style.animationDelay = `${popped++ * 70}ms`; // they light up one after another
    board.append(leaf);
  }
  return board;
}
const leafKey = () => el('p', { className: 'key' },
  el('span', { className: 'v100' }, 'White 100 m'), el('span', { className: 'v200' }, 'Blue 200 m'),
  el('span', { className: 'v300' }, 'Gold 300 m'), el('span', { className: 'v500' }, 'Rainbow 500 m'));

const letters = (text) => [...text].map((c) => c.toUpperCase()).join(' ');
const countLetters = (n) => `${n} new ${n === 1 ? 'letter' : 'letters'}`;

// ---------- menu ----------

function showMenu() {
  clearInterval(ticking);
  leaveDuel();
  run = null;
  art.resetScene();
  $('title').hidden = false;
  $('hud').hidden = true;

  const daily = load('tok-alphabet-daily', null);
  const today = daily?.date === rules.localDate();
  const streak = load('tok-streak', null);
  const days = streak?.date === rules.localDate() && streak.count > 1 ? `, ${streak.count} days in a row` : '';
  let dailyNote = 'The same 7 prompts for everyone';
  if (today) dailyNote = daily.run.done ? `Done today: ${metres(daily.run.height)}${days}` : 'Carry on where you left off';
  const best = load('tok-alphabet-best', 0);
  show(
    el('p', {}, 'Every answer lights its letters on the tree, and only new letters lift you. Can you light all 26?'),
    el('nav', { className: 'menu' },
      button('Daily climb', () => (today ? reopen(daily.run) : whenReady(startDaily)), { note: dailyNote, ...main }),
      button('Live duel', showDuel, { note: 'Race a friend in real time' }),
      button('Endless climb', () => whenReady(startEndless), { note: best ? `Best: ${metres(best)}` : 'Three slips and it ends' }),
      button('Leaderboard', showLeaderboard, { note: player() ? `Climbing as ${player().name}` : 'See the top climbers' }),
      button('Customize', showCustomize, { note: 'Choose your climber' }),
      button('How to play', showHelp, { note: 'Learn it in a minute' })),
  );
}

// Puts on the saved skin, or the red scarf if it is still locked, and returns its id.
// shortcut: the game counts the climbs, not the database, so a cheat could unlock every skin;
// count them there if skins ever cost something.
const climbs = () => rules.climbsDone(load('tok-streak', null));
function wornSkin() {
  const saved = load('tok-skin', null);
  return art.wearSkin(SKINS.find((skin) => skin.id === saved && skin.climbs <= climbs())?.id);
}

function showCustomize() {
  const worn = wornSkin(), done = climbs();
  const choices = SKINS.map((skin) => {
    const locked = skin.climbs > done;
    const choice = button(skin.name, () => {
      save('tok-skin', skin.id);
      art.wearSkin(skin.id);
      for (const other of choices) other.ariaPressed = String(other === choice);
    }, { note: locked ? `${done} of ${skin.climbs} daily climbs` : null });
    choice.disabled = locked;
    choice.prepend(art.skinPicture(skin));
    choice.ariaPressed = String(skin.id === worn);
    return choice;
  });
  show(
    el('div', { className: 'top' }, el('h2', {}, 'Customize'), button('Back', showMenu, { className: 'main small' })),
    el('p', {}, SKINS.some((skin) => skin.climbs > done)
      ? 'Choose your climber. Finish daily climbs to unlock the rest.' : 'Choose your climber.'),
    el('div', { className: 'skins' }, ...choices),
    player() ? null : el('p', { className: 'quiet' },
      'Your skins are saved only in this browser. An iPhone may clear them if you stay away for a week. Add a name on the Leaderboard and keep its recovery code, and you can always get them back.'),
  );
  choices.find((choice) => choice.ariaPressed === 'true').focus({ preventScroll: true });
}

function showHelp() {
  const back = button('Back', showMenu, { className: 'main small' });
  show(
    el('div', { className: 'top' }, el('h2', {}, 'How to play'), back),
    el('p', {}, `Answer the prompt within ${rules.SECONDS} seconds. “Name an animal”: “fox” lights F, O and X.`),
    leafBoard('fox', 'fox'),
    leafKey(),
    el('p', {}, 'A lit letter won’t lift you again, so the next answer needs different ones. Easy letters go first. Then you’re hunting for a true answer that has a Z in it.'),
    el('p', {}, `Light all 26 and the tree blooms: ${rules.FULL_TREE_BONUS} m extra, and a fresh set of leaves.`),
    el('p', {}, 'Not sure how to spell it? Type what it sounds like and the tree will suggest the word. Wrong guess? Keep trying until the clock runs out. Your first right answer counts. No right answer in time is a miss, and in an endless climb an answer with no new letters is one too.'),
    el('p', { className: 'quiet' }, 'Sure a rejected answer was right? Wrong answers that keep coming up get researched, and the correct ones are added.'),
  );
  back.focus({ preventScroll: true });
}

// ---------- leaderboards ----------

// Your { name, ticket }, or null if you haven't joined. Without one, nothing about you is sent.
// The ticket is the secret that proves the name is yours. Players see it as their recovery code.
function player() {
  const saved = load('tok-player', null);
  return saved?.name ? saved : null; // only a ticket means the name isn't confirmed yet
}
const forgetPlayer = () => save('tok-player', null); // the name was removed from the database

// Saves your daily climbs online, and brings back whatever is further there. Returns false if
// no player has this ticket.
async function syncPlayer(ticket) {
  const online = await db.playerSync(ticket, { ...load('tok-streak', null), total: climbs() });
  if (online.error) return false;
  save('tok-player', { name: online.name, ticket });
  save('tok-streak', rules.furthestStreak(load('tok-streak', null), online));
  save('tok-alphabet-best', Math.max(load('tok-alphabet-best', 0), online.best));
  return true;
}
// The same, for when nobody is waiting for it.
function syncQuietly() {
  const me = player();
  if (me) syncPlayer(me.ticket).then((found) => { if (!found) forgetPlayer(); }).catch(console.warn);
}

// Asks for a name the first time, then goes straight to the choice of boards.
function showLeaderboard() {
  if (player()) { showBoards(); return; }
  const input = textBox('name', 16);
  const error = el('p', { className: 'miss', role: 'alert' });
  const problems = {
    taken: 'Someone already has that name. Try another.',
    rude: 'Everyone can see this name, so please pick a friendlier one.',
    busy: 'The leaderboard is full right now.',
  };
  const online = oneAtATime(error, 'The game couldn’t reach the leaderboard. Check your connection and try again.');
  const join = (event) => {
    event.preventDefault();
    const name = rules.parseName(input.value);
    if (!name) { error.textContent = 'Use 3 to 16 letters, numbers or underscores, with no spaces.'; return; }
    online(async () => {
      // Saved before it is sent, so if the reply gets lost, trying again still gets your name.
      const ticket = load('tok-player', null)?.ticket ?? db.newTicket();
      save('tok-player', { ticket });
      const joined = await db.boardJoin(name, ticket);
      if (!joined.error) {
        save('tok-player', { name, ticket });
        syncQuietly();
      }
      if (!error.isConnected) return; // the player moved on meanwhile
      if (joined.error) error.textContent = problems[joined.error];
      else showBoards();
    });
  };
  show(
    el('h2', {}, 'Want a place on the leaderboard?'),
    el('p', {}, 'Add a username and every daily and endless climb you finish is recorded. The best ones make the board.'),
    el('form', { onsubmit: join },
      el('label', { htmlFor: 'name' }, 'Username (everyone can see it)'),
      el('div', { className: 'row' }, input, el('button', { type: 'submit', ...main }, 'Add my name'))),
    error,
    el('div', { className: 'row' },
      button('Just look, don’t record me', showBoards), button('I have a recovery code', showRecover),
      button('Back', showMenu)),
  );
  input.focus();
}

// The code that brings a player back after their browser forgot them, or on a new phone.
function showRecoveryCode() {
  const { ticket } = player();
  const back = button('Back', showBoards, main);
  show(
    el('h2', {}, 'Your recovery code'),
    el('p', {}, 'If your browser ever forgets you, this brings back your name, skins and streak. Keep it somewhere safe, like your notes.'),
    el('p', { className: 'code long' }, ticket),
    el('div', { className: 'row' }, copyButton('Copy code', ticket), back),
    el('p', { className: 'quiet' }, 'Don’t share it. Anyone who has it can climb as you.'),
  );
}

function showRecover() {
  const input = textBox('recovery', 60);
  const error = el('p', { className: 'miss', role: 'alert' });
  const online = oneAtATime(error, 'The game couldn’t reach the leaderboard. Check your connection and try again.');
  const recover = (event) => {
    event.preventDefault();
    const ticket = rules.parseTicket(input.value);
    if (!ticket) { error.textContent = 'A recovery code is 32 letters and numbers. Copy the whole code.'; return; }
    online(async () => {
      const found = await syncPlayer(ticket);
      if (!error.isConnected) return;
      if (found) showBoards();
      else error.textContent = 'No player has that code. Check that you copied all of it.';
    });
  };
  show(
    el('h2', {}, 'Welcome back'),
    el('form', { onsubmit: recover },
      el('label', { htmlFor: 'recovery' }, 'Paste your recovery code'),
      el('div', { className: 'row' }, input, el('button', { type: 'submit', ...main }, 'Bring me back'))),
    error,
    button('Back', showLeaderboard),
  );
  input.focus();
}

function showBoards() {
  const me = player();
  show(
    el('h2', {}, 'Leaderboard'),
    el('p', {}, me ? `You’re climbing as ${me.name}. Your finished climbs are recorded.`
      : 'You’re just looking, so your climbs aren’t recorded.'),
    el('nav', { className: 'menu' },
      button('Daily', () => showBoard(rules.localDate()), { note: 'Today’s prompts, new every day', ...main }),
      button('Endless', () => showBoard(null), { note: 'The highest climbs of all time', ...main }),
      me ? button('Recovery code', showRecoveryCode, { note: 'Keep your name and skins safe' }) : ''),
    button('Back', showMenu),
  );
}

// One board. `day` is today's date for the daily board, or null for endless.
async function showBoard(day) {
  const me = player();
  const list = el('div', { role: 'status' }, 'Loading the top climbers…');
  show(
    el('h2', {}, day ? 'Today’s top climbers' : 'Top endless climbers of all time'),
    list,
    button('Back', showBoards),
  );
  // Your climb is sent again here in case it was finished offline, or before the name was
  // added. The database keeps your first daily climb, and your best endless one.
  const daily = load('tok-alphabet-daily', null), best = load('tok-alphabet-best', 0);
  let mine = null;
  if (day && daily?.date === day && daily.run.done) mine = daily.run;
  if (!day && best) mine = { mode: 'endless', height: best };
  try {
    const board = me && mine ? await sendScore(mine) : await db.boardTop(day, me?.ticket ?? null);
    list.replaceChildren(...boardRows(rules.fillBoard(board, day), me?.name));
  } catch (problem) {
    console.warn(problem);
    if (!list.isConnected) return; // the player moved on meanwhile
    if (me && !player()) { showLeaderboard(); return; } // the name was removed, so pick a new one
    list.replaceChildren(el('p', { className: 'miss' }, 'The game couldn’t reach the leaderboard.'),
      button('Try again', () => showBoard(day), main));
  }
}

function boardRows({ top, me }, myName) {
  const row = ({ rank, name, height, bot }) => el('li', { className: !bot && name === myName ? 'mine' : '' },
    el('span', { className: `rank r${rank}` }, rank),
    el('span', {}, name, bot ? el('span', { className: 'quiet' }, ' *') : null), el('span', {}, metres(height)));
  // Outside the top 10, your own place is added underneath.
  return [
    el('ol', { className: 'board' }, ...top.map(row), ...(me && me.rank > top.length ? [row(me)] : [])),
    top.some(({ bot }) => bot) ? el('p', { className: 'quiet' }, '* Practice climber. Real players take their places.') : '',
  ];
}

// Records a finished climb under the player's name and returns the board it is on.
async function sendScore({ mode, date, height }) {
  const board = await db.boardSubmit(player().ticket, mode === 'daily' ? date : null, height);
  if (board.error === 'unknown') forgetPlayer();
  if (board.error) throw new Error(`recording a score: ${board.error}`);
  return board;
}

// The line on the results screen that says how recording went.
function scoreNote(finished) {
  const note = el('p', { className: 'quiet', role: 'status' });
  const send = async () => {
    note.textContent = 'Recording your climb…';
    try {
      // recordRun has already started sending. "Try again" sends it once more.
      const sending = finished.sending ?? sendScore(finished);
      finished.sending = null;
      const { me } = rules.fillBoard(await sending, finished.mode === 'daily' ? finished.date : null);
      const where = finished.mode === 'daily' ? 'on today’s leaderboard' : 'on the endless leaderboard';
      note.textContent = `Recorded. ${me.name} is number ${me.rank} ${where}.`;
    } catch (problem) {
      console.warn(problem);
      if (player()) note.replaceChildren('Your climb couldn’t be recorded. ', button('Try again', send, { className: 'small' }));
      else note.replaceChildren('Your name is no longer on the leaderboard. ', button('Choose a new one', showLeaderboard, { className: 'small' }));
    }
  };
  send();
  return note;
}

// ---------- starting a climb ----------

// Starts a climb once the rare answers are in. They are usually there long before a click.
async function whenReady(start) {
  const waiting = el('p', { role: 'status' }, 'Getting the last answers…');
  let wanted = true;
  const back = button('Back', () => { wanted = false; showMenu(); });
  const slow = setTimeout(() => show(waiting, back), 100); // don't flash it when there's no wait
  try {
    await rareAnswers;
    if (wanted) start();
  } catch (problem) {
    console.warn(problem);
    rareAnswers = getRareAnswers();
    rareAnswers.catch(() => {}); // pressing "Try again" shows any problem
    if (wanted) show(el('p', { className: 'miss' }, 'Some answers couldn’t be downloaded. Check your connection.'),
      el('div', { className: 'row' }, button('Try again', () => whenReady(start), main), back));
  } finally {
    clearTimeout(slow);
  }
}

const startDaily = () =>
  startRun({ mode: 'daily', date: rules.localDate() }, rules.dailyPrompts(bank.prompts, rules.localDate()));
const startEndless = () => startRun({ mode: 'endless' },
  rules.endlessOrder(bank.prompts, load('tok-recent', []), Math.random));

// Remembers the prompts you saw most recently in endless (half the bank at most).
function rememberPrompt(id) {
  const recent = load('tok-recent', []).filter((other) => other !== id);
  save('tok-recent', [...recent, id].slice(-Math.floor(bank.prompts.length / 2)));
}

function startRun(details, prompts) {
  run = { results: [], height: 0, misses: 0, lit: '', end: 0, ...details, prompts };
  replayClimb(run);
  $('title').hidden = true;
  $('hud').hidden = false;
  showHeight(run.height);
  askPrompt();
}

// Daily climbs are saved after every step, so a refresh neither loses your climb nor
// gives you a second try. Endless climbs are not saved.
function saveProgress(done) {
  const { mode, date, results, height, misses, lit, end } = run;
  const ids = run.prompts.map((p) => p.id); // so a half-finished climb keeps its prompts
  const progress = { mode, date, ids, results, height, misses, lit, end, done };
  if (mode === 'daily') save('tok-alphabet-daily', { date, run: progress });
  return progress;
}

// Opens a saved daily climb: its results if it is finished, otherwise the next prompt.
function reopen(saved) {
  if (saved.done) { showResults(saved); return; }
  const prompts = (saved.ids ?? []).map((id) => bank.prompts.find((p) => p.id === id));
  // If the game was updated and a prompt is gone, deal the day's prompts again.
  whenReady(() => startRun(saved,
    prompts.length && prompts.every(Boolean) ? prompts : rules.dailyPrompts(bank.prompts, saved.date)));
}

// Puts the climber and every branch back where a climb left them.
function replayClimb({ mode, results }) {
  art.resetScene({ isEndless: mode === 'endless', hasRival: mode === 'duel' });
  let total = 0;
  for (const turn of results) {
    if (!turn.metres) continue;
    total += turn.metres;
    art.climbTo(total, turn.level);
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

// Shows a prompt with its clock, for every mode. `end` is the time the clock runs out.
// Wrong guesses only show a popup: the player can keep trying until time runs out.
// onAnswer gets the finished turn: a right answer, or a miss if the clock ran out.
const counted = new Set(); // wrong guesses already sent, so one player counts only once
function showPrompt({ prompt, lit, seconds, end, onAnswer, extra = null }) {
  const input = textBox('answer', 60, { enterKeyHint: 'go' });
  const chunks = Array.from({ length: seconds }, () => el('i'));
  const timer = el('div', { className: 'timer', role: 'img', ariaLabel: `${seconds} second timer` }, ...chunks);
  const board = leafBoard(lit);
  const preview = el('p', { className: 'quiet' });
  const popup = el('div', { role: 'alert' });

  // While you type, the leaves you would light start to flicker.
  let offer = null; // the spelling we suggested last, while it is on screen
  const showPreview = () => {
    popup.replaceChildren(); // typing again closes the popup
    offer = null;
    const fresh = rules.freshLetters(rules.normalize(input.value), lit);
    [...board.children].forEach((leaf, i) => leaf.classList.toggle('maybe', fresh.includes(rules.ALPHABET[i])));
    preview.textContent = input.value.trim()
      ? `${countLetters(fresh.length)}, worth ${metres(rules.metresFor(fresh))} if it’s right`
      : 'Use letters that are still dark';
  };
  input.oninput = showPreview;
  // A held-down Enter key repeats itself. Only real presses may count.
  input.onkeydown = (event) => { if (event.key === 'Enter' && event.repeat) event.preventDefault(); };
  showPreview();

  const submit = (event) => {
    event.preventDefault(); // stop the browser from reloading the page
    const guess = input.value.trim();
    if (!guess) return; // ignore an accidental empty Enter
    const turn = rules.scoreTurn(guess, prompt, bank.known, lit);
    // "300" is a real film, but with no letters it can't light anything. Let the player go on.
    if (turn.answer && !rules.freshLetters(turn.answer, '')) {
      sound.almost();
      popup.replaceChildren(el('p', { className: 'popup near' },
        `“${turn.answer}” is right, but it has no letters to light. Try another!`));
      input.select();
      return;
    }
    if (turn.answer) {
      clearInterval(ticking);
      onAnswer(turn);
      return;
    }
    // Pressing Enter again on the same guess takes the spelling we just suggested.
    if (offer?.guess === guess) { offer.take(); return; }
    // The same miss 5 times gets researched: is the bank wrong, or is it a common misspelling?
    const miss = `${prompt.id} ${rules.normalize(guess)}`;
    if (!counted.has(miss)) db.recordWrong(prompt.id, rules.normalize(guess));
    counted.add(miss);
    const meant = rules.suggest(guess, prompt, bank.known);
    const isPart = !meant && rules.isPartOfAnswer(guess, prompt);
    if (meant || isPart) sound.almost();
    else { sound.miss(); art.slip(); }
    // A new element each time, so the animation and the screen reader start afresh.
    if (meant) {
      // Taking the suggestion is the same as typing that word yourself.
      const take = () => { clearInterval(ticking); onAnswer(rules.scoreTurn(meant, prompt, bank.known, lit)); };
      offer = { guess, take };
      popup.replaceChildren(el('div', { className: 'popup near offer' },
        el('p', {}, 'Did you mean ', el('strong', {}, meant), '?'),
        button('Yes, climb!', take, { note: 'or press Enter again' })));
    } else {
      popup.replaceChildren(el('p', { className: isPart ? 'popup near' : 'popup' }, isPart
        ? `“${guess}” is only part of an answer. Be more exact!`
        : `“${guess}” isn’t accepted here. Guess again!`));
    }
    input.select(); // typing replaces the guess, and the arrow keys let you fix it
  };

  show(
    el('h2', {}, prompt.text),
    timer,
    el('form', { className: 'row', onsubmit: submit },
      input, el('button', { type: 'submit', ...main }, 'Climb'), popup),
    preview,
    board,
    leafKey(),
    extra,
  );
  input.setAttribute('aria-label', prompt.text);
  input.focus();

  // Compare against a fixed end time. Counting ticks would drift, because browsers
  // slow timers down in background tabs.
  let lastLeft = seconds;
  clearInterval(ticking);
  ticking = setInterval(() => {
    const left = Math.ceil((end - Date.now()) / 1000);
    if (left <= 5 && left > 0 && left !== lastLeft) sound.tick();
    lastLeft = left;
    chunks.forEach((chunk, i) => chunk.classList.toggle('gone', i >= left));
    timer.classList.toggle('low', left <= 5);
    if (left <= 0) { clearInterval(ticking); onAnswer(rules.scoreTurn('', prompt, bank.known, lit)); }
  }, 100);
}

function askPrompt() {
  updateHud();
  const seconds = rules.secondsFor(run.mode, run.results.length);
  const prompt = run.prompts[run.results.length % run.prompts.length];
  run.end ||= Date.now() + seconds * 1000; // a reopened climb keeps the end time it had
  saveProgress(false);
  if (run.mode === 'endless') rememberPrompt(prompt.id);
  showPrompt({ prompt, lit: run.lit, seconds, end: run.end, onAnswer: (turn) => finishTurn(prompt, turn) });
}

// The heading after a turn: what it was worth, or what went wrong.
function turnHeadline(turn) {
  const headline = el('h2', { role: 'status' });
  if (turn.metres) {
    headline.append(el('span', { style: `color:${rules.LEVELS[turn.level].color}` }, `+${metres(turn.metres)}`),
      ` with ${countLetters(turn.fresh.length)}`);
  } else {
    headline.className = 'miss';
    headline.textContent = turn.answer ? 'No new letters' : 'Out of time';
  }
  return headline;
}
function turnDetail(turn) {
  if (turn.full) return `“${turn.answer}” lit your last leaves. The whole tree blooms for ${rules.FULL_TREE_BONUS} m extra, and the leaves start over.`;
  if (turn.metres) return `“${turn.answer}” lit ${letters(turn.fresh)}.`;
  if (turn.answer) return `“${turn.answer}” is right, but you had already lit all its letters.`;
  return 'No right answer before the clock ran out, so you stay where you are.';
}

// Shouts the climb across the screen. Bigger climbs get bigger words.
const CHEERS = ['', 'Nice!', 'Great!', 'Brilliant!', 'Spectacular!', 'Legendary!'];
function cheer(turn) {
  const { color } = rules.LEVELS[turn.level];
  const node = $('cheer');
  node.replaceChildren(el('b', {}, `+${metres(turn.metres)}`), turn.full ? 'Full tree!' : CHEERS[turn.level]);
  node.style.setProperty('--glow', color);
  node.className = `level${turn.level}`;
  void node.offsetWidth; // makes the browser restart the animation
  node.classList.add('show');
}

// The climb itself, with its sounds. Used by every mode.
function playClimb(turn, height) {
  if (turn.metres) {
    sound.launch(turn.level, turn.fresh.length);
    art.climbTo(height, turn.level, () => {
      sound.land(turn.level, /[jqxz]/.test(turn.fresh));
      cheer(turn);
    });
    showHeight(height, true);
  } else {
    sound.miss();
    art.slip();
  }
}

function finishTurn(prompt, turn) {
  const before = run.lit;
  run.results.push(turn);
  run.height += turn.metres;
  run.lit = turn.lit;
  run.end = 0; // the next prompt gets a fresh clock
  if (!turn.metres) run.misses++;
  playClimb(turn, run.height);
  // Save right away, not when a button is pressed: the player may close the page or quit.
  const over = run.mode === 'endless' ? run.misses >= 3 : run.results.length >= rules.ROUNDS;
  if (run.mode === 'endless' && run.height > load('tok-alphabet-best', 0)) {
    save('tok-alphabet-best', run.height);
    run.record = true;
  }
  const finished = saveProgress(over);
  if (over) recordRun(finished);
  updateHud();
  if (run.mode !== 'endless') $('progress').textContent = `${run.results.length} of ${rules.ROUNDS}`;

  const next = button(over ? 'See results' : 'Next prompt', () => {
    if (!over) { askPrompt(); return; }
    sound.finish();
    showResults(finished);
  }, main);
  const best = rules.bestAnswer(prompt, before);
  const bestMetres = rules.metresFor(rules.freshLetters(best, before));
  show(
    turnHeadline(turn),
    el('p', {}, turnDetail(turn)),
    leafBoard(turn.full ? rules.ALPHABET : turn.lit, turn.fresh),
    el('p', { className: 'quiet' }, bestMetres > rules.metresFor(turn.fresh)
      ? `The tree’s pick: “${best}” for ${metres(bestMetres)}.` : 'Nothing here could have climbed higher.'),
    next,
  );
  // A short wait, so holding Enter doesn't skip straight past this screen.
  setTimeout(() => next.focus({ preventScroll: true }), 500);
}

// ---------- live duels ----------
// The database is the referee (see supabase/duels.sql). Once a second we ask it how the
// duel stands. The screen is redrawn only when the duel reaches a new step.

function showDuel() {
  const input = textBox('code', 4, { autocapitalize: 'characters' });
  const error = el('p', { className: 'miss', role: 'alert' });
  const problems = {
    missing: 'There’s no open room with that code. Check it with your friend, or create a new room.',
    full: 'That room already has two players. Create a new room instead.',
    busy: 'Every duel room is taken right now. Try again in a few minutes.',
  };
  const online = oneAtATime(error, 'Duels need the internet, and the game couldn’t connect. Check your connection and try again.');
  const enter = (request) => online(async () => {
    const room = await request();
    if (!error.isConnected) return; // the player went back to the menu meanwhile
    if (room.error) error.textContent = problems[room.error];
    else enterRoom(room);
  });
  const ticket = db.newTicket(); // the same one for every try, in case a reply gets lost
  const deal = () => rules.shuffle(bank.prompts, Math.random).slice(0, rules.ROUNDS).map((p) => p.id);
  const join = (event) => {
    event.preventDefault();
    const code = rules.parseRoomCode(input.value);
    if (code) enter(() => db.duelJoin(code, wornSkin(), ticket));
    else error.textContent = 'A room code is 4 letters with no vowels, like KQXT.';
  };
  show(
    el('h2', {}, 'Live duel'),
    el('p', {}, 'You both get the same prompt at the same moment. Answers are revealed once you’ve both locked in.'),
    button('Create a room', () => enter(() => db.duelCreate(deal(), wornSkin())), { note: 'Get a code to send to a friend', ...main }),
    el('form', { onsubmit: join },
      el('label', { htmlFor: 'code' }, 'Or type a friend’s room code'),
      el('div', { className: 'row' }, input, el('button', { type: 'submit' }, 'Join room'))),
    error,
    button('Back', showMenu),
  );
}

// `room` is { code, ticket }. The ticket is the secret that proves which player you are.
async function enterRoom(room) {
  const mine = duel = { ...room, step: '', state: null, sent: null, failures: 0 };
  // Kept until this tab closes, so a refresh brings you back to your duel.
  save('tok-duel', room, 'sessionStorage');
  show(el('p', {}, 'Opening the room…'));
  // Both players must score with the same answer bank, so get the newest one first. The duel
  // can't start without us, because it waits until we ask how it stands.
  while (duel === mine) {
    try {
      await getNewestBank();
      mine.failures = 0;
      break;
    } catch (problem) {
      console.warn(problem);
      mine.failures++;
      if (duel === mine) updateDuel(); // says we're still trying
      await new Promise((wake) => { setTimeout(wake, 1000); });
    }
  }
  while (duel === mine) {
    try {
      const { sent, state } = mine;
      const fresh = sent && sent.round === (state?.round ?? -1) && !state.answered
        ? await db.duelAnswer(mine, sent.round, sent.answer) : await db.duelState(mine);
      if (duel !== mine) return;
      if (fresh.error) { closedRoom(); return; }
      mine.failures = 0;
      // Each round's start is worked out once, so the clock doesn't jump about.
      if (fresh.startsIn !== null && mine.state?.startsIn == null || fresh.round !== mine.state?.round) {
        mine.startsAt = Date.now() + fresh.startsIn * 1000;
      }
      mine.state = fresh;
    } catch (problem) {
      console.warn(problem);
      mine.failures++;
    }
    if (duel !== mine) return;
    updateDuel();
    if (mine.state?.round >= rules.ROUNDS) return; // nothing left to ask about
    // Wait a second, or less if the player locks in an answer.
    await new Promise((wake) => { mine.wake = wake; setTimeout(wake, 1000); });
  }
}

function leaveDuel() {
  duel = null;
  save('tok-duel', null, 'sessionStorage');
}

function closedRoom() {
  leaveDuel();
  run = null;
  $('hud').hidden = true;
  show(
    el('h2', {}, 'This room has closed'),
    el('p', {}, 'Rooms stay open for two hours. Create a new one to play again.'),
    button('Back to duels', () => { showMenu(); showDuel(); }, main),
  );
}

// Works out which step the duel is at, and shows it if it is new.
function updateDuel() {
  const { state, startsAt, sent } = duel;
  if (!state) { // never got through, for example right after a refresh
    if (duel.failures > 1) show(el('p', {}, 'Trying to reach the duel room…'), button('Leave', showMenu));
    return;
  }
  const started = startsAt !== undefined && state.prompts && Date.now() >= startsAt;
  const locked = state.answered || sent?.round === state.round;

  let step;
  if (!state.prompts) step = state.joined ? 'almost' : 'waiting';
  else if (state.round === 0 && !started) step = 'countdown';
  else if (!started || state.round >= rules.ROUNDS) step = `compare ${state.round}`;
  else step = `${locked ? 'locked' : 'ask'} ${state.round}`;

  if (step !== duel.step) {
    const first = duel.step === '';
    duel.step = step;
    clearInterval(ticking);
    if (state.prompts && !setUpDuel(first)) return;
    const name = step.split(' ')[0];
    ({ waiting: showWaiting, almost: showAlmost, countdown: showCountdown, compare: showCompare, ask: showAsk, locked: showLocked })[name]();
    if (!duel) return;
  }
  // Small live notes on whichever screen is showing.
  const note = $('rival');
  if (note) {
    if (duel.failures > 2) note.textContent = 'Connection lost. Trying again…';
    else if (state.rivalAway) note.textContent = 'Your rival has left or lost connection.';
    else if (step.startsWith('compare')) note.textContent = '';
    else note.textContent = state.rivalAnswered ? 'Your rival has locked in!' : 'Your rival is thinking…';
  }
}
const rivalNote = () => el('p', { id: 'rival', className: 'rival', role: 'status' });

// Scores both players from the answers the database has revealed so far.
function setUpDuel(first) {
  const prompts = duel.state.prompts.map((id) => bank.prompts.find((p) => p.id === id));
  if (prompts.includes(undefined)) { // the two players have different versions of the game
    leaveDuel();
    show(el('h2', {}, 'Your game is out of date'), el('p', {}, 'Refresh the page, then start a new duel.'));
    return false;
  }
  art.dressRival(duel.state.rivalSkin);
  duel.mine = rules.scoreAll(duel.state.mine, prompts, bank.known);
  duel.theirs = rules.scoreAll(duel.state.theirs, prompts, bank.known);
  if (!run) {
    run = { mode: 'duel', prompts, ...duel.mine };
    $('title').hidden = true;
    $('hud').hidden = false;
    // After a refresh, put both climbers back without replaying the climb.
    replayClimb(run);
    let total = 0; // one branch at a time, so the rival's whole trail comes back
    for (const turn of duel.theirs.results) art.setRival(total += turn.metres);
    showHeight(run.height);
    duel.restored = first && duel.state.round;
  }
  Object.assign(run, duel.mine);
  $('progress').textContent = `${Math.min(duel.state.round + 1, rules.ROUNDS)} of ${rules.ROUNDS}`;
  return true;
}

function showWaiting() {
  show(
    el('h2', {}, 'Your room code'),
    el('div', { className: 'row' }, el('span', { className: 'code' }, duel.code), copyButton('Copy code', duel.code)),
    el('p', {}, 'Send it to your friend. They choose Live duel, type the code and join.'),
    el('p', { className: 'rival', role: 'status' }, 'Waiting for your friend…'),
    button('Close room', showMenu),
  );
}

function showAlmost() {
  show(
    el('h2', {}, 'You’re both in the room'),
    el('p', { role: 'status' }, 'The duel starts as soon as you both have the game open on screen.'),
    button('Leave', showMenu),
  );
}

// Counts down to the next prompt, then moves on without waiting for the next check.
function countDown(node, text) {
  const mine = duel;
  let last = 0;
  const tick = () => {
    const left = Math.ceil((mine.startsAt - Date.now()) / 1000);
    if (duel !== mine || left <= 0) {
      clearInterval(ticking);
      if (duel === mine) updateDuel();
      return;
    }
    node.textContent = text(left);
    if (left <= 3 && left !== last) sound.tick();
    last = left;
  };
  clearInterval(ticking);
  ticking = setInterval(tick, 100);
  node.textContent = text(Math.max(1, Math.ceil((mine.startsAt - Date.now()) / 1000)));
}

function showCountdown() {
  const number = el('p', { className: 'count' });
  show(
    el('h2', { role: 'status' }, 'Your rival is here'),
    el('p', {}, 'Same prompts, same clock. Light letters your rival can’t.'),
    number,
  );
  countDown(number, String);
}

function showAsk() {
  const round = duel.state.round;
  const prompt = run.prompts[round];
  showPrompt({
    prompt,
    lit: run.lit,
    seconds: rules.SECONDS,
    end: duel.startsAt + rules.SECONDS * 1000,
    extra: rivalNote(),
    onAnswer: (turn) => {
      duel.sent = { round, answer: turn.answer ?? '', turn };
      sound.click();
      updateDuel();
      duel.wake?.(); // send it now
    },
  });
}

function showLocked() {
  // After a refresh we only know that an answer went in, not what it was.
  const { turn } = duel.sent ?? {};
  show(
    turn ? turnHeadline(turn) : el('h2', {}, 'Your answer is locked in'),
    turn ? el('p', {}, turnDetail(turn)) : null,
    rivalNote(),
  );
}

// Both answers side by side, then the next prompt.
function showCompare() {
  const { mine, theirs, state, restored } = duel;
  const last = state.round - 1;
  const me = mine.results[last], rival = theirs.results[last];
  if (restored !== state.round) {
    playClimb(me, mine.height);
    art.setRival(theirs.height);
  }
  $('progress').textContent = `${state.round} of ${rules.ROUNDS}`;

  let headline = 'You match each other';
  if (me.metres > rival.metres) headline = 'You out-climb your rival';
  if (me.metres < rival.metres) headline = 'Your rival out-climbs you';
  const gap = mine.height - theirs.height;
  let standing = 'You’re level overall.';
  if (gap > 0) standing = `You lead by ${metres(gap)}.`;
  if (gap < 0) standing = `You’re ${metres(-gap)} behind.`;

  const next = el('p', { className: 'quiet' });
  const over = state.round >= rules.ROUNDS;
  const done = over ? button('See results', showDuelResults, main) : null;
  show(
    el('h2', { role: 'status', className: me.metres < rival.metres ? 'miss' : '' }, headline),
    el('div', { className: 'versus' },
      duelSide('You', me, mine.height), duelSide('Rival', rival, theirs.height)),
    el('p', {}, over ? 'That was the last prompt.' : standing),
    rivalNote(),
    over ? done : next,
  );
  if (over) setTimeout(() => done.focus({ preventScroll: true }), 500);
  else countDown(next, (left) => `Next prompt in ${left}`);
}
const duelSide = (name, turn, height) => el('section', { className: name === 'You' ? 'you' : 'them' },
  el('h3', {}, name),
  el('p', { className: turn.answer ? 'said' : 'said miss' }, turn.answer ?? 'Miss'),
  el('p', {}, el('span', { style: `color:${rules.LEVELS[turn.level].color}` }, `+${metres(turn.metres)}`),
    turn.fresh ? `, ${countLetters(turn.fresh.length)}` : ''),
  el('p', { className: 'quiet' }, `${metres(height)} up`));

function showDuelResults() {
  const { mine, theirs } = duel;
  const gap = mine.height - theirs.height;
  leaveDuel();
  run = null;
  sound.finish();
  $('hud').hidden = true;
  let headline = `A tie at ${metres(mine.height)}`;
  if (gap > 0) headline = `You win by ${metres(gap)}`;
  if (gap < 0) headline = `Your rival wins by ${metres(-gap)}`;
  const side = (turn, name) => el('span', turn.metres ? { style: `color:${rules.LEVELS[turn.level].color}` } : { className: 'miss' },
    `${name}: ${turn.answer ?? 'miss'}, ${metres(turn.metres)}`);
  show(
    el('h2', { role: 'status' }, headline),
    el('p', {}, `You reached ${metres(mine.height)} with ${rules.lettersLit(mine.results)}. Your rival reached ${metres(theirs.height)} with ${rules.lettersLit(theirs.results)}.`),
    el('div', { className: 'row' }, button('New duel', () => { showMenu(); showDuel(); }, main), button('Menu', showMenu)),
    el('ol', { className: 'results duel' }, ...mine.results.map((turn, i) => el('li', {},
      el('span', { className: 'quiet' }, turn.prompt), side(turn, 'You'), side(theirs.results[i], 'Rival')))),
  );
}

// ---------- the end ----------

// Counts a finished climb: the streak, any skin it unlocks, and the leaderboard if the player has a name.
function recordRun(finished) {
  finished.record = run.record; // a new best?
  if (finished.mode === 'daily') {
    const before = climbs();
    save('tok-streak', rules.nextStreak(load('tok-streak', null), finished.date));
    finished.unlocked = SKINS.find((skin) => skin.climbs > before && skin.climbs <= climbs())?.name;
  }
  if (!player()) return;
  syncQuietly();
  finished.sending = sendScore(finished);
  finished.sending.catch(() => {}); // the results screen (scoreNote) shows any problem
}

// "You reached the old trunk, 340 m short of the great branches."
function zoneSummary(height, endless) {
  const index = rules.zoneIndex(height, endless);
  const next = endless && index === 4 ? null : rules.ZONES[index + 1];
  return `You reached ${rules.ZONES[index].name}${next ? `, ${metres(next.from - height)} short of ${next.name}` : ''}.`;
}

function showResults(finished) {
  const { mode, results, height } = finished;
  $('title').hidden = true;
  $('hud').hidden = true;

  // Opened from the menu, so the climber still has to be put in place.
  if (!run) replayClimb(finished);
  run = null;

  // Link to the game too, once it lives on a real web address.
  const link = location.protocol === 'https:' ? `\n${location.origin}${location.pathname}` : '';
  const title = mode === 'daily' ? `Tree of Knowledge, ${finished.date}` : 'Tree of Knowledge, endless climb';
  const streak = load('tok-streak', null);
  show(
    el('h2', { role: 'status' }, `${finished.record ? 'New best' : 'You climbed'}${finished.record ? ':' : ''} ${metres(height)}`),
    el('p', {}, `${zoneSummary(height, mode === 'endless')} You lit ${rules.lettersLit(results)}.`),
    finished.unlocked ? el('p', { className: 'unlocked' }, `New climber unlocked: ${finished.unlocked}! Put it on in Customize.`) : null,
    leafBoard(results.at(-1).lit),
    mode === 'daily' ? el('p', { className: 'quiet' },
      `${streak?.count > 1 ? `${streak.count} days in a row. ` : ''}Seven new prompts arrive at midnight.`) : null,
    player() ? scoreNote(finished) : null,
    el('div', { className: 'row' },
      mode === 'endless' ? button('Climb again', () => whenReady(startEndless), main) : null,
      copyButton('Copy result', rules.shareText(title, results, height) + link),
      button('Menu', showMenu)),
    el('ol', { className: 'results' }, ...results.map((turn) => el('li', {},
      el('span', turn.metres ? { style: `color:${rules.LEVELS[turn.level].color}` } : { className: 'miss' },
        turn.answer ?? 'Miss'),
      el('span', {}, metres(turn.metres)),
      el('span', { className: 'quiet' }, turn.prompt)))),
  );
}

// ---------- start up ----------

// prompts.json is enough to show the menu. extras.json holds the rare answers and is much
// bigger, so it follows while the player reads.
const download = (file, options) => db.getJson(file, options, 60);
const getRareAnswers = async () => rules.addExtras(bank.prompts, await download('extras.json'));

// Adds answers that research has confirmed to the bank. Throws if the internet is down.
async function learnNewAnswers() {
  rules.learnAnswers(bank, await db.fetchLearned());
}

// Replaces the whole bank with the newest one, for duels. "no-cache" asks whether a file has
// changed, and only downloads it again if it has.
async function getNewestBank() {
  const files = await Promise.all(['prompts.json', 'extras.json'].map((file) => download(file, { cache: 'no-cache' })));
  bank = rules.loadPrompts(...files);
  rareAnswers = Promise.resolve();
  await learnNewAnswers();
}

// An iPhone slides its keyboard over the page without telling the layout, so the answer box
// would sit behind it. visualViewport is the part of the page that can still be seen. (Android
// shrinks the whole page instead, see index.html, so there this finds nothing covered.)
const seen = window.visualViewport;
function makeRoomForKeyboard() {
  const covered = $('scene').clientHeight - seen.height - seen.offsetTop; // hidden at the bottom
  // Anything small is only the browser's own bars, and a zoomed-in page is not a keyboard.
  const open = seen.scale < 1.05 && $('scene').clientHeight - seen.height > 100;
  const root = document.documentElement;
  root.classList.toggle('keyboard', open);
  if (!open) return;
  root.style.setProperty('--covered', `${Math.max(0, covered)}px`);
  root.style.setProperty('--seen', `${seen.height}px`);
  // Start from the question. If the box is too short to show the input as well, scroll to it.
  const input = document.activeElement;
  if (input.tagName !== 'INPUT') return;
  box.scrollTop = 0;
  const hidden = input.getBoundingClientRect().bottom + 12 - box.getBoundingClientRect().bottom;
  if (hidden > 0) box.scrollTop = hidden;
}
seen?.addEventListener('resize', makeRoomForKeyboard);
seen?.addEventListener('scroll', makeRoomForKeyboard); // the iPhone may also push the page up

$('quit').onclick = showMenu;

const labelSound = () => { $('sound').textContent = sound.isMuted() ? 'Sound off' : 'Sound on'; };
$('sound').onclick = () => { sound.toggleMute(); labelSound(); };
labelSound();
wornSkin();

try {
  bank = rules.loadPrompts(await download('prompts.json'));
  rareAnswers = getRareAnswers();
  rareAnswers.catch(() => {}); // starting a climb shows any problem (whenReady)
  syncQuietly();
  // Refreshed in the middle of a duel? Go straight back in.
  const room = load('tok-duel', null, 'sessionStorage');
  if (room) enterRoom(room);
  else {
    learnNewAnswers().catch(console.warn); // solo climbs play on without them
    showMenu();
  }
} catch (error) {
  console.error(error);
  show(el('p', {}, 'The prompts could not be loaded. Refresh the page to try again.'));
}
