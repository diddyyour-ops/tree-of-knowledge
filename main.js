// main.js: runs the game. It shows each screen, listens to the player, asks rules.js
// for the score and tells art.js what to animate.

import * as rules from './rules.js';
import * as art from './art.js';
import { SKINS, SEAT_COLORS } from './skins.js';
import * as sound from './sound.js';
import * as db from './database.js';

const $ = (id) => document.getElementById(id);
const box = $('box');

let bank;          // { prompts, known } from prompts.json
let rareAnswers;   // a promise that is kept once extras.json is in the bank too
let run = null;    // the climb in progress, or null
let party = null;  // the party you are in, or null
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

// Where the keyboard reset plays (showReset). It is made here and not in index.html, because
// right after an update a browser may still show its saved copy of the old page.
document.body.append(el('div', { id: 'reset', ariaHidden: 'true' }));
// The names above the other climbers in a party. The list in the box says the same in words.
// They come before the buttons at the top, so they pass behind them.
$('hud').before(el('div', { id: 'tags', ariaHidden: 'true' }));

const calm = matchMedia('(prefers-reduced-motion: reduce)'); // some people get motion sick
let gliding = null; // the box's change of size, while it lasts
let nextGlide = 0;
let settling = false; // true until the box starts to change size

// A picture of what is in the box now, to fade out on top of the next screen. It is a copy, so
// the real screen is gone at once and nothing in the game can mistake the old one for it.
function leavingScreen() {
  const old = el('div', { className: 'leaving', ariaHidden: 'true' });
  for (const child of box.children) if (child.className !== 'leaving') old.append(child.cloneNode(true));
  for (const node of old.querySelectorAll('[id]')) node.removeAttribute('id');
  const pictures = box.querySelectorAll(':scope > :not(.leaving) canvas'); // copies of these start out empty
  old.querySelectorAll('canvas').forEach((copy, i) => copy.getContext('2d').drawImage(pictures[i], 0, 0));
  for (const popup of old.querySelectorAll('.popup')) popup.remove();
  return old;
}

// Fades the old screen out and the new one in, while the box glides to its new size.
function changeScreens(old, oldHeight, oldScroll) {
  for (const child of box.children) {
    child.animate([{ opacity: 0, transform: 'translateY(0.5rem)' }, { opacity: 1, transform: 'none' }],
      { duration: 200, delay: 80, easing: 'ease-out', fill: 'backwards' });
  }
  box.append(old);
  old.scrollTop = oldScroll;
  old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }).onfinish = () => old.remove();
  // Just before the next picture is painted, because focusing an input needs the full size.
  settling = true;
  nextGlide = requestAnimationFrame(() => {
    settling = false;
    const height = box.offsetHeight;
    if (height === oldHeight) return;
    box.classList.toggle('gliding', box.scrollHeight <= box.clientHeight); // no scrollbar on the way
    gliding = box.animate([{ height: `${oldHeight}px` }, { height: `${height}px` }], { duration: 240, easing: 'ease-out' });
    gliding.onfinish = () => box.classList.remove('gliding');
  });
}

// Replaces what is in the dialogue box.
function show(...children) {
  const old = calm.matches ? null : leavingScreen(), oldHeight = box.offsetHeight, oldScroll = box.scrollTop;
  cancelAnimationFrame(nextGlide);
  gliding?.cancel();
  box.classList.remove('gliding');
  $('reset').replaceChildren(); // never in the way of the next prompt
  if ($('cheer').classList.contains('near')) $('cheer').className = ''; // nor is this one
  box.classList.remove('fell');
  box.replaceChildren(...children.filter((child) => child !== null));
  box.scrollTop = 0;
  if (old) changeScreens(old, oldHeight, oldScroll);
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

// Opens the phone's own share menu. Without one (laptops), the result is copied instead.
function shareButton(text) {
  if (!navigator.share || !matchMedia('(pointer: coarse)').matches) return copyButton('Copy result', text);
  return button('Share result', () => navigator.share({ text }).catch(console.warn)); // also when they change their mind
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

const climbToday = () => rules.todaysClimb(load('tok-alphabet-daily', null), rules.localDate());

// The menu may be left open overnight, so draw it again for the new day when the player returns.
let menu = null; // { nav, day } of the last menu drawn
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && menu?.nav.isConnected && menu.day !== rules.localDate()) showMenu();
});

function showMenu() {
  clearInterval(ticking);
  leaveParty();
  run = null;
  $('tags').replaceChildren();
  art.resetScene();
  art.standOn(() => (settling ? null : box.getBoundingClientRect().top - 4)); // 4: its white edge
  $('title').hidden = false;
  $('hud').hidden = true;

  const today = climbToday();
  const streak = load('tok-streak', null);
  const status = rules.streakStatus(streak, rules.localDate());
  let dailyNote = 'The same 7 prompts for everyone';
  if (status === 'yes') dailyNote = streak.count > 1 ? `Keep your ${streak.count}-day streak` : 'Climb again to start a streak';
  if (status === 'forgiven' && streak.count > 1) dailyNote = `Last chance to save your ${streak.count}-day streak`;
  if (today) {
    const days = streak?.count > 1 ? `, ${streak.count}-day streak` : '';
    dailyNote = today.done ? `Done today: ${metres(today.height)}${days}` : 'Carry on where you left off';
  }
  const best = load('tok-alphabet-best', 0);
  menu = {
    day: rules.localDate(),
    nav: el('nav', { className: 'menu' },
      // Looked up again when pressed, because midnight may have passed since the menu was drawn.
      button('Daily climb', () => { const saved = climbToday(); if (saved) reopen(saved); else whenReady(startDaily); },
        { note: dailyNote, ...main }),
      button('Multiplayer', showMultiplayer, { note: 'Climb with up to 5 players' }),
      button('Endless climb', () => whenReady(startEndless), { note: best ? `Best: ${metres(best)}` : 'Three slips and it ends' }),
      button('Leaderboard', showLeaderboard, { note: player() ? `Climbing as ${player().name}` : 'See the top climbers' }),
      button('Customize', showCustomize, { note: 'Choose your climber and map' }),
      button('How to play', showHelp, { note: 'Learn it in a minute' })),
  };
  show(
    el('p', {}, 'Every answer lights its letters on the tree, and only new letters lift you. Can you light all 26?'),
    menu.nav,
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

// The same for the map, which falls back to the tree.
// shortcut: the map is only remembered in this browser (the climbs that unlock it are online), so
// on a new device the player picks it again; save it in player_sync like the skin if that annoys.
function chosenMap() {
  const saved = load('tok-map', null);
  return art.travelTo(art.MAPS.find((map) => map.id === saved && map.climbs <= climbs())?.id);
}

// A button with a picture for each skin or map. `current` is the id of the one in use.
function choiceButtons(items, current, picture, choose) {
  const done = climbs();
  const choices = items.map((item) => {
    const locked = item.climbs > done;
    const choice = button(item.name, () => {
      choose(item.id);
      for (const other of choices) other.ariaPressed = String(other === choice);
    }, { note: locked ? `${done} of ${item.climbs} daily ${item.climbs === 1 ? 'climb' : 'climbs'}` : null });
    choice.disabled = locked;
    choice.prepend(picture(item));
    choice.ariaPressed = String(item.id === current);
    return choice;
  });
  return choices;
}

function wear(id) {
  save('tok-skin', id);
  art.wearSkin(id);
  syncQuietly();
}
function goTo(id) {
  save('tok-map', id);
  art.travelTo(id);
}

function showCustomize() {
  const skins = choiceButtons(SKINS, wornSkin(), art.skinPicture, wear);
  const maps = choiceButtons(art.MAPS, chosenMap(), art.mapPicture, goTo);
  show(
    el('div', { className: 'top' }, el('h2', {}, 'Customize'), button('Back', showMenu, { className: 'main small' })),
    el('p', {}, [...skins, ...maps].some((choice) => choice.disabled)
      ? 'Choose your climber and your map. Finish daily climbs to unlock the rest.' : 'Choose your climber and your map.'),
    el('div', { className: 'row' }, ...(player()
      ? [button('My profile code', () => showProfileCode(showCustomize))]
      : [button('Sign in with profile code', () => showSignIn(showCustomize)), button('Make a profile', showLeaderboard)])),
    el('h3', {}, 'Climbers'),
    el('div', { className: 'skins' }, ...skins),
    el('h3', {}, 'Maps'),
    el('div', { className: 'skins maps' }, ...maps),
    el('p', { className: 'quiet' }, player()
      ? `Signed in as ${player().name}. Your skins are saved to your profile. Keep your profile code, and you can sign in and get them back on any device.`
      : 'Your skins are saved only in this browser, and an iPhone may clear them if you stay away for a week. Sign in, or make a profile, to keep them for good.'),
  );
  skins.find((choice) => choice.ariaPressed === 'true').focus({ preventScroll: true });
}

function showHelp() {
  const back = button('Back', showMenu, { className: 'main small' });
  show(
    el('div', { className: 'top' }, el('h2', {}, 'How to play'), back),
    el('p', {}, `Answer the prompt within ${rules.SECONDS} seconds. “Name an animal”: “fox” lights F, O and X.`),
    leafBoard('fox', 'fox'),
    leafKey(),
    el('p', {}, 'A lit letter won’t lift you again, so the next answer needs different ones. Easy letters go first. Then you’re hunting for a true answer that has a Z in it.'),
    el('p', {}, `Light all 26 and the keyboard resets: ${metres(rules.FULL_TREE_BONUS)} extra, and every letter lifts you again.`),
    el('p', {}, 'Finish a daily climb each day to build a streak and unlock new climbers and maps. Once a week, a missed day won’t break your streak.'),
    el('p', {}, 'Not sure how to spell it? Type what it sounds like and the tree will suggest the word. Wrong guess? Keep trying until the clock runs out. Your first right answer counts. No right answer in time is a miss, and in an endless climb an answer with no new letters is one too.'),
    el('p', { className: 'quiet' }, 'Sure a rejected answer was right? Wrong answers that keep coming up get researched, and the correct ones are added.'),
  );
  back.focus({ preventScroll: true });
}

// ---------- leaderboards ----------

// Your { name, ticket }, or null if you haven't joined. Without one, nothing about you is sent.
// The ticket is the secret that proves the name is yours. Players see it as their profile code.
function player() {
  const saved = load('tok-player', null);
  return saved?.name ? saved : null; // only a ticket means the name isn't confirmed yet
}
const forgetPlayer = () => save('tok-player', null); // the name was removed from the database

// Saves your daily climbs and skin online, and brings back whatever is further there. Returns
// false if no player has this ticket.
async function syncPlayer(ticket) {
  // The skin is only sent if you chose it since the last sync (`me.skin` is the one online). So
  // signing in, or opening the game on your other device, never undoes your latest choice.
  const me = player(), mine = load('tok-skin', null);
  const online = await db.playerSync(ticket, { ...load('tok-streak', null), total: climbs() },
    me && me.skin !== mine ? mine : null);
  if (online.error) return false;
  save('tok-player', { name: online.name, ticket, skin: online.skin });
  // Unless you picked another one while this was on its way.
  if (online.skin && load('tok-skin', null) === mine) save('tok-skin', online.skin);
  save('tok-streak', rules.furthestStreak(load('tok-streak', null), online));
  save('tok-alphabet-best', Math.max(load('tok-alphabet-best', 0), online.best));
  wornSkin();
  chosenMap();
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
      button('Just look, don’t record me', showBoards), button('I have a profile code', () => showSignIn(showLeaderboard)),
      button('Back', showMenu)),
  );
  input.focus();
}

// The code that brings a player back after their browser forgot them, or on a new phone.
// `goBack` is the screen to return to.
function showProfileCode(goBack) {
  const { ticket } = player();
  const back = button('Back', goBack, main);
  show(
    el('h2', {}, 'Your profile code'),
    el('p', {}, 'Sign in with this on any device, or if your browser ever forgets you, to get back your name, skins and streak. Keep it somewhere safe, like your notes.'),
    el('p', { className: 'code long' }, ticket),
    el('div', { className: 'row' }, copyButton('Copy code', ticket), back),
    el('p', { className: 'quiet' }, 'Don’t share it. Anyone who has it can climb as you.'),
  );
}

function showSignIn(goBack) {
  const input = textBox('profile', 60);
  const error = el('p', { className: 'miss', role: 'alert' });
  const online = oneAtATime(error, 'The game couldn’t reach your profile. Check your connection and try again.');
  const signIn = (event) => {
    event.preventDefault();
    const ticket = rules.parseTicket(input.value);
    if (!ticket) { error.textContent = 'A profile code is 32 letters and numbers. Copy the whole code.'; return; }
    online(async () => {
      const found = await syncPlayer(ticket);
      if (!error.isConnected) return;
      if (found) goBack();
      else error.textContent = 'No player has that code. Check that you copied all of it.';
    });
  };
  show(
    el('h2', {}, 'Welcome back'),
    el('form', { onsubmit: signIn },
      el('label', { htmlFor: 'profile' }, 'Paste your profile code'),
      el('div', { className: 'row' }, input, el('button', { type: 'submit', ...main }, 'Sign in'))),
    error,
    button('Back', goBack),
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
      me ? button('Profile code', () => showProfileCode(showBoards), { note: 'Keep your name and skins safe' }) : ''),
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
function replayClimb({ mode, results, rivals }) {
  art.resetScene({ isEndless: mode === 'endless', rivals });
  art.standOn(null);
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
    const name = art.zoneName(zone);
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
  const dark = [...rules.ALPHABET.toUpperCase()].filter((letter) => !lit.includes(letter.toLowerCase()));
  const stillDark = dark.length > 3 ? 'Use letters that are still dark' : `Still dark: ${dark.join(', ')}`;
  const previewOf = (text) => {
    const fresh = rules.freshLetters(rules.normalize(text), lit);
    [...board.children].forEach((leaf, i) => leaf.classList.toggle('maybe', fresh.includes(rules.ALPHABET[i])));
    preview.textContent = text.trim()
      ? `${countLetters(fresh.length)}, worth ${metres(rules.metresFor(fresh))} if it’s right`
      : stillDark;
  };
  input.oninput = () => {
    popup.replaceChildren(); // typing again closes the popup
    offer = null;
    previewOf(input.value);
  };
  // A held-down Enter key repeats itself. Only real presses may count.
  input.onkeydown = (event) => { if (event.key === 'Enter' && event.repeat) event.preventDefault(); };
  previewOf('');

  const submit = (event) => {
    event.preventDefault(); // stop the browser from reloading the page
    const guess = input.value.trim();
    if (!guess) return; // ignore an accidental empty Enter
    const turn = rules.scoreTurn(guess, prompt, bank.known, lit);
    previewOf(''); // this guess is settled, so stop showing what it could be worth
    // "300" is a real film, but with no letters it can't light anything. Let the player go on.
    if (turn.answer && !rules.freshLetters(turn.answer, '')) {
      sound.almost();
      popup.replaceChildren(el('p', { className: 'popup near' },
        'Right, but it has no letters!'));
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
      // Short enough for one line on the smallest phone, so it never covers the letters.
      popup.replaceChildren(el('p', { className: isPart ? 'popup near' : 'popup' },
        isPart ? 'That’s only part of it!' : 'Not accepted. Guess again!'));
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
// `last` is true when this slip ends an endless climb.
function turnDetail(turn, last) {
  if (turn.full) return `“${turn.answer}” lit your last letter. The keyboard resets for ${metres(rules.FULL_TREE_BONUS)} extra!`;
  if (turn.metres) return `“${turn.answer}” lit ${letters(turn.fresh)}.`;
  if (turn.answer) return `“${turn.answer}” is right, but you had already lit all its letters.`;
  return `No right answer before the clock ran out${last ? '' : ', so you stay where you are'}.`;
}

// Shouts the climb across the screen. Bigger climbs get bigger words.
const CHEERS = ['', 'Nice!', 'Great!', 'Brilliant!', 'Spectacular!', 'Legendary!'];
function cheer(turn) {
  const { color } = rules.LEVELS[turn.level];
  const node = $('cheer');
  // Close to lighting them all? Then also show how close, unless the next prompt is already up.
  const near = $('answer') ? '' : rules.milestone(turn);
  node.replaceChildren(el('b', {}, `+${metres(turn.metres)}`), turn.full ? 'Keyboard reset!' : near || CHEERS[turn.level],
    near ? el('div', {}, ...[...rules.ALPHABET].map((_, i) => el('i', { className: i < turn.lit.length ? 'on' : '' }))) : '');
  node.style.setProperty('--glow', color);
  node.className = `level${turn.level}${near ? ' near' : ''}`;
  void node.offsetWidth; // makes the browser restart the animation
  node.classList.add('show');
}

// All 26 letters lit: a keyboard drops in, its keys flip back to dark in a wave, and the bonus lands.
function showReset() {
  const keys = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map((row) => el('div', {}, ...[...row].map((letter, i) => {
    const key = el('span', { className: `v${rules.letterValue(letter)}` }, letter.toUpperCase());
    key.dataset.letter = letter.toUpperCase(); // also on the lit side, which style.css draws
    key.style.setProperty('--at', i + (10 - row.length) / 2);
    return key;
  })));
  $('reset').replaceChildren(el('div', { className: 'show' },
    el('p', {}, 'Keyboard reset!'), ...keys, el('b', {}, `+${metres(rules.FULL_TREE_BONUS)}`)));
  sound.reset();
}

// The climb itself, with its sounds. Used by every mode.
function playClimb(turn, height) {
  if (turn.metres) {
    sound.launch(turn.level, turn.fresh.length);
    art.climbTo(height, turn.level, () => {
      sound.land(turn.level, /[jqxz]/.test(turn.fresh));
      // A quick player may already be at the next prompt. Don't cover that one.
      if (turn.full && !$('answer')) showReset();
      else cheer(turn);
    });
    showHeight(height, true);
  } else if (run?.mode === 'endless' && run.misses >= 3) {
    sound.fall();
    art.fall(sound.thud);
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
    if (finished.unlocked?.length) showUnlocked(finished.unlocked, () => showResults(finished));
    else { sound.finish(); showResults(finished); }
  }, main);
  const best = rules.bestAnswer(prompt, before);
  const bestMetres = rules.metresFor(rules.freshLetters(best, before));
  const fell = over && run.mode === 'endless';
  const board = leafBoard(turn.full ? rules.ALPHABET : turn.lit, turn.fresh);
  // After a full tree, let all 26 shine for a moment, then show them going dark again.
  if (turn.full && !over) setTimeout(() => board.replaceWith(leafBoard('')), 2500);
  show(
    turnHeadline(turn),
    el('p', {}, turnDetail(turn, fell), fell ? ' That was your last slip, so down you go! Your height still counts.' : ''),
    board,
    el('p', { className: 'quiet' }, bestMetres > rules.metresFor(turn.fresh)
      ? `The tree’s pick: “${best}” for ${metres(bestMetres)}.` : 'Nothing here could have climbed higher.'),
    next,
  );
  box.classList.toggle('fell', fell); // on a phone the box waits until the fall is over (style.css)
  // A short wait, so holding Enter doesn't skip straight past this screen.
  setTimeout(() => next.focus({ preventScroll: true }), 500);
}

// ---------- multiplayer ----------
// 2 to 5 players in a party. The database is the referee (see supabase/parties.sql). Once a
// second we ask it how things stand. The screen is redrawn only when the party reaches a new step.

function showMultiplayer() {
  const nameBox = textBox('name', 16, { value: load('tok-party-name', null) ?? player()?.name ?? '' });
  const codeBox = textBox('code', 4, { autocapitalize: 'characters' });
  const error = el('p', { className: 'miss', role: 'alert' });
  const status = el('p', { className: 'quiet', role: 'status' });
  const problems = {
    missing: 'There’s no open party with that code. Check it with your friend, or create a new party.',
    full: 'That party already has 5 players. Create a new party instead.',
    started: 'That party has already started climbing. Ask them for the code of their next one.',
    taken: 'Someone in that party already has that name. Try another.',
    rude: 'Everyone in the party can see this name, so please pick a friendlier one.',
    busy: 'Every party is taken right now. Try again in a few minutes.',
  };
  const online = oneAtATime(error, 'Parties need the internet, and the game couldn’t connect. Check your connection and try again.');
  const ticket = db.newTicket(); // the same one for every try, in case a reply gets lost
  const enter = (request) => {
    const name = rules.parseName(nameBox.value);
    if (!name) {
      error.textContent = 'First type your name: 3 to 16 letters, numbers or underscores, with no spaces.';
      nameBox.focus();
      return;
    }
    save('tok-party-name', name);
    online(async () => {
      try {
        // Everyone must score with the same answers, so get the newest ones before taking a seat.
        status.textContent = 'Getting ready…';
        await getNewestBank();
        if (!error.isConnected) return; // the player went back to the menu meanwhile
        const joined = await request(name);
        if (joined.error) error.textContent = problems[joined.error];
        else if (error.isConnected) enterParty({ code: joined.code, ticket });
        else db.partyLeave({ code: joined.code, ticket }).catch(console.warn);
      } finally {
        status.textContent = '';
      }
    });
  };
  const deal = () => rules.shuffle(bank.prompts, Math.random).slice(0, rules.ROUNDS).map((p) => p.id);
  const join = (event) => {
    event.preventDefault();
    const code = rules.parsePartyCode(codeBox.value);
    if (code) enter((name) => db.partyJoin(code, ticket, name, wornSkin()));
    else error.textContent = 'A party code is 4 letters with no vowels, like KQXT.';
  };
  show(
    el('h2', {}, 'Multiplayer'),
    el('p', {}, 'Climb in a party of up to 5. Everyone gets the same prompts, and answers are revealed once you’ve all locked in.'),
    el('label', { htmlFor: 'name' }, 'Your name (the party can see it)'),
    el('div', { className: 'row' }, nameBox),
    error,
    status,
    button('Create a party', () => enter((name) => db.partyCreate(deal(), ticket, name, wornSkin())),
      { note: 'Get a code to send to your friends', ...main }),
    el('form', { onsubmit: join },
      el('label', { htmlFor: 'code' }, 'Or type a friend’s party code'),
      el('div', { className: 'row' }, codeBox, el('button', { type: 'submit' }, 'Join party'))),
    button('Back', showMenu),
  );
}

// `seat` is { code, ticket }. The ticket is the secret that proves which player you are.
// `isReady` is false after a refresh, when the newest answers still have to be downloaded.
async function enterParty(seat, isReady = true) {
  const mine = party = { ...seat, step: '', state: null, sent: null, starting: false, failures: 0 };
  // Kept until this tab closes, so a refresh brings you back to your party.
  save('tok-party', seat, 'sessionStorage');
  if (!isReady) show(el('p', {}, 'Going back to your party…'));
  while (party === mine) {
    try {
      if (!isReady) await getNewestBank();
      isReady = true;
      if (party !== mine) return;
      const { sent, state, starting } = mine;
      const fresh = starting ? await db.partyStart(mine)
        : sent && sent.round === (state?.round ?? -1) && !me(state).answered
          ? await db.partyAnswer(mine, sent.round, sent.answer) : await db.partyState(mine);
      if (party !== mine) return;
      if (fresh.error) { closedParty(); return; }
      mine.failures = 0;
      if (starting) mine.starting = false;
      // Each round's start is worked out once, so the clock doesn't jump about.
      if (fresh.startsIn !== null && mine.state?.startsIn == null || fresh.round !== mine.state?.round) {
        mine.startsAt = Date.now() + fresh.startsIn * 1000;
      }
      mine.state = fresh;
    } catch (problem) {
      console.warn(problem);
      mine.failures++;
    }
    if (party !== mine) return;
    updateParty();
    if (mine.state?.round >= rules.ROUNDS) return; // nothing left to ask about
    // Wait a second, or less if the player locks in an answer.
    await new Promise((wake) => { mine.wake = wake; setTimeout(wake, 1000); });
  }
}

// Your own entry in a list of players.
const me = ({ players, seat }) => players.find((other) => other.seat === seat);
const colorOf = ({ seat }) => SEAT_COLORS[seat][0];
// "You, Ann and Bo"
const listNames = (players) => {
  const names = players.filter((other) => other.seat !== party.state.seat).map((other) => other.name);
  if (names.length < players.length) names.unshift('You');
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
};

// Tells the others too, so they never wait for someone who is gone.
function leaveParty() {
  if (party) db.partyLeave(party).catch(console.warn);
  party = null;
  save('tok-party', null, 'sessionStorage');
}

function closedParty() {
  leaveParty();
  run = null;
  $('hud').hidden = true;
  $('tags').replaceChildren();
  show(
    el('h2', {}, 'You’re no longer in this party'),
    el('p', {}, 'Parties close after two hours, and they climb on without players who were away at the start.'),
    button('Back to multiplayer', () => { showMenu(); showMultiplayer(); }, main),
  );
}

// Works out which step the party is at, and shows it if it is new.
function updateParty() {
  const { state, startsAt, sent } = party;
  if (!state) { // never got through, for example right after a refresh
    if (party.failures > 1) show(el('p', {}, 'Trying to reach your party…'), button('Leave', showMenu));
    return;
  }
  const started = state.prompts && Date.now() >= startsAt;
  const locked = me(state).answered || sent?.round === state.round;

  let step;
  if (!state.prompts) step = 'lobby';
  else if (state.round === 0 && !started) step = 'countdown';
  else if (!started || state.round >= rules.ROUNDS) step = `compare ${state.round}`;
  else step = `${locked ? 'locked' : 'ask'} ${state.round}`;

  if (step !== party.step) {
    const first = party.step === '';
    party.step = step;
    clearInterval(ticking);
    if (state.prompts && !setUpParty(first)) return;
    const name = step.split(' ')[0];
    ({ lobby: showLobby, countdown: showCountdown, compare: showCompare, ask: showAsk, locked: showLocked })[name]();
    if (!party) return;
  }
  if (step === 'lobby') updateLobby();
  // Small live notes on whichever screen is showing.
  const note = $('party-note');
  if (!note) return;
  const here = state.players.filter((other) => other.seat !== state.seat && !other.away);
  const thinking = here.filter((other) => !other.answered);
  if (party.failures > 2) note.textContent = 'Connection lost. Trying again…';
  else if (step === 'lobby' || step.startsWith('compare')) note.textContent = '';
  else if (!here.length) note.textContent = 'Everyone else has left or lost connection.';
  else if (!thinking.length) note.textContent = here.length > 1 ? 'Everyone else has locked in!' : `${here[0].name} has locked in!`;
  else note.textContent = `Still thinking: ${listNames(thinking)}`;
}
const partyNote = () => el('p', { id: 'party-note', role: 'status' });

// Scores everyone from the answers the database has revealed so far.
function setUpParty(first) {
  const { state } = party;
  const prompts = state.prompts.map((id) => bank.prompts.find((p) => p.id === id));
  if (prompts.includes(undefined)) { // the players have different versions of the game
    leaveParty();
    show(el('h2', {}, 'Your game is out of date'), el('p', {}, 'Refresh the page, then start a new party.'));
    return false;
  }
  party.players = state.players.map((other) => ({ ...other, ...rules.scoreAll(other.answers, prompts, bank.known) }));
  party.me = me({ ...state, players: party.players });
  party.rivals = party.players.filter((other) => other !== party.me);
  const { results, height, lit } = party.me;
  if (!run) {
    // Their names float above their climbers (art.js moves them).
    const rivals = party.rivals.map((other) => ({
      skin: other.skin, colors: SEAT_COLORS[other.seat], tag: el('span', { style: `color:${colorOf(other)}` }, other.name),
    }));
    $('tags').replaceChildren(...rivals.map((rival) => rival.tag));
    run = { mode: 'party', prompts, rivals, results, height, lit };
    $('title').hidden = true;
    $('hud').hidden = false;
    // After a refresh, put every climber back without replaying the climb.
    replayClimb(run);
    party.rivals.forEach((rival, i) => {
      let total = 0; // one branch at a time, so the rival's whole trail comes back
      for (const turn of rival.results) art.setRival(i, total += turn.metres);
    });
    showHeight(height);
    party.restored = first && state.round;
  }
  Object.assign(run, { results, height, lit });
  catchUp();
  $('progress').textContent = `${Math.min(state.round + 1, rules.ROUNDS)} of ${rules.ROUNDS}`;
  return true;
}

// An iPhone freezes the game while you use another app, so a round's results may never be shown.
// This puts everyone where they were before the climb that is shown next, if any.
function catchUp() {
  const next = party.step.startsWith('compare') && party.restored !== party.state.round;
  const before = ({ height, results }) => height - (next ? results.at(-1).metres : 0);
  party.rivals.forEach((rival, i) => art.setRival(i, before(rival)));
  const height = before(party.me);
  if (height === shownHeight) return;
  art.climbTo(height, 0);
  showHeight(height);
}

function showLobby() {
  show(
    el('h2', {}, 'Your party code'),
    el('div', { className: 'row' }, el('span', { className: 'code' }, party.code), copyButton('Copy code', party.code)),
    el('p', { id: 'lobby-status', role: 'status' }),
    el('div', { className: 'row' }, // above the list, so a full party can't push it off a phone screen
      button('Start the climb', () => { party.starting = true; party.wake?.(); }, { className: 'main start' }),
      button('Leave party', showMenu)),
    partyNote(),
    el('ol', { id: 'members', className: 'board party' }),
    el('p', { className: 'quiet' }, 'Friends choose Multiplayer, type their name and this code, then join.'),
  );
}

// Who is in the lobby, and who can start. Only touches the page when something changed, so a
// screen reader doesn't repeat itself every second.
function updateLobby() {
  const { state } = party;
  const leader = state.players.find((other) => other.seat === state.leader);
  const here = state.players.filter((other) => !other.away).length;
  const mayStart = leader.seat === state.seat;
  let status = `Waiting for ${leader.name} to start.`;
  if (here < 2) status = 'Waiting for friends to join…';
  else if (mayStart) status = state.players.length < 5 ? 'Start when everyone is here.' : 'The party is full. Time to climb!';
  const rows = state.players.map((other) => {
    const notes = [other.seat === state.seat && 'you', other === leader && 'leader', other.away && 'away'].filter(Boolean);
    return el('li', { className: other.seat === state.seat ? 'mine' : '' },
      el('span', { className: 'dot', style: `color:${colorOf(other)}` }, '■'), el('span', {}, other.name),
      el('span', { className: 'quiet' }, notes.join(', ')));
  });
  const start = box.querySelector('.start');
  start.hidden = !mayStart;
  start.disabled = here < 2;
  const summary = `${status}${rows.map((row) => row.textContent)}`;
  if (party.lobby === summary && $('members').children.length) return;
  party.lobby = summary;
  $('members').replaceChildren(...rows);
  $('lobby-status').textContent = `${state.players.length} of 5 players. ${status}`;
}

// Counts down to the next prompt, then moves on without waiting for the next check.
function countDown(node, text) {
  const mine = party;
  let last = 0;
  const tick = () => {
    const left = Math.ceil((mine.startsAt - Date.now()) / 1000);
    if (party !== mine || left <= 0) {
      clearInterval(ticking);
      if (party === mine) updateParty();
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
    el('h2', { role: 'status' }, `You’re climbing with ${listNames(party.rivals)}`),
    el('p', {}, 'Same prompts, same clock. Light letters your rivals can’t.'),
    number,
  );
  countDown(number, String);
}

function showAsk() {
  const round = party.state.round;
  const prompt = run.prompts[round];
  showPrompt({
    prompt,
    lit: run.lit,
    seconds: rules.SECONDS,
    end: party.startsAt + rules.SECONDS * 1000,
    extra: partyNote(),
    onAnswer: (turn) => {
      party.sent = { round, answer: turn.answer ?? '', turn };
      sound.click();
      updateParty();
      party.wake?.(); // send it now
    },
  });
}

function showLocked() {
  // After a refresh we only know that an answer went in, not what it was.
  const { turn } = party.sent ?? {};
  show(
    turn ? turnHeadline(turn) : el('h2', {}, 'Your answer is locked in'),
    turn ? el('p', {}, turnDetail(turn)) : null,
    partyNote(),
  );
}

// Everyone's answer, highest climber first, then the next prompt.
function showCompare() {
  const { me, rivals, players, state, restored } = party;
  const last = state.round - 1;
  if (restored !== state.round) {
    playClimb(me.results[last], me.height);
    rivals.forEach((rival, i) => art.setRival(i, rival.height));
  }
  $('progress').textContent = `${state.round} of ${rules.ROUNDS}`;

  const most = Math.max(...players.map(({ results }) => results[last].metres));
  const best = players.filter(({ results }) => results[last].metres === most);
  let headline = 'Nobody climbs this time';
  if (most) headline = `${listNames(best)} ${best.length === 1 && best[0] !== me ? 'climbs' : 'climb'} highest`;

  const next = el('p', { className: 'quiet' });
  const over = state.round >= rules.ROUNDS;
  const done = over ? button('See results', showPartyResults, main) : null;
  show(
    el('h2', { role: 'status', className: best.includes(me) ? '' : 'miss' }, headline),
    over ? done : next,
    standingsList((other) => {
      const turn = other.results[last];
      return [el('small', { className: turn.answer ? '' : 'miss' }, turn.answer ?? 'Miss'),
        el('small', { style: `color:${rules.LEVELS[turn.level].color}` }, `+${metres(turn.metres)}`)];
    }),
    partyNote(),
  );
  if (over) setTimeout(() => done.focus({ preventScroll: true }), 500);
  else countDown(next, (left) => `Next prompt in ${left}`);
}

// Everyone in order of height. `details` returns what goes under a player's name and height.
const standingsList = (details) => el('ol', { className: 'board party' }, ...rules.standings(party.players).map((other) => {
  const [left, right] = details(other);
  return el('li', { className: other.seat === party.me.seat ? 'mine' : '' },
    el('span', { className: `rank r${other.rank}` }, other.rank),
    el('span', {}, el('span', { style: `color:${colorOf(other)}` }, other.name), left),
    el('span', { className: 'right' }, metres(other.height), right));
}));

function showPartyResults() {
  const { me } = party;
  const order = rules.standings(party.players);
  const winners = order.filter(({ rank }) => rank === 1);
  let headline = `${listNames(winners)} tie at ${metres(winners[0].height)}`;
  if (winners.length === 1) {
    headline = `${winners[0].seat === me.seat ? 'You win' : `${winners[0].name} wins`} by ${metres(order[0].height - order[1].height)}`;
  }
  const list = standingsList((other) => [el('small', { className: 'quiet' }, rules.lettersLit(other.results)), '']);
  const rounds = me.results.map((turn, i) => el('li', {},
    el('span', { className: 'quiet' }, turn.prompt),
    ...order.flatMap((other) => {
      const { answer, metres: climbed, level } = other.results[i];
      return [el('span', {}, el('span', { style: `color:${colorOf(other)}` }, other.name), `: ${answer ?? 'miss'}`),
        el('span', climbed ? { style: `color:${rules.LEVELS[level].color}` } : { className: 'miss' }, metres(climbed))];
    })));
  leaveParty();
  run = null;
  sound.finish();
  $('hud').hidden = true;
  show(
    el('h2', { role: 'status' }, headline),
    list,
    el('div', { className: 'row' }, button('New party', () => { showMenu(); showMultiplayer(); }, main), button('Menu', showMenu)),
    el('ol', { className: 'results' }, ...rounds),
  );
}

// ---------- the end ----------

const REWARDS = [...SKINS, ...art.MAPS]; // what daily climbs unlock
const isMap = (item) => art.MAPS.includes(item);
const pictureOf = (item) => (isMap(item) ? art.mapPicture(item) : art.skinPicture(item));

// Shows off what a climb unlocked, one at a time, and then goes on with `after`.
function showUnlocked([item, ...rest], after) {
  const next = () => (rest.length ? showUnlocked(rest, after) : after());
  const use = button(isMap(item) ? 'Climb it now' : 'Wear it now', () => { (isMap(item) ? goTo : wear)(item.id); next(); }, main);
  sound.land(3, true);
  show(
    el('h2', { role: 'status' }, isMap(item) ? 'New map unlocked!' : 'New climber unlocked!'),
    el('div', { className: 'reveal' }, pictureOf(item)),
    el('p', { className: 'prize' }, item.name),
    el('div', { className: 'row' }, use, button('Maybe later', next)),
  );
  setTimeout(() => use.focus({ preventScroll: true }), 500);
}

// "2 more daily climbs until Crimson Saint", with a bar that fills up.
function rewardNote() {
  const done = climbs(), next = rules.nextReward(REWARDS, done);
  if (!next) return null;
  const names = next.items.map((item) => item.name).join(' and ');
  return el('div', { className: 'reward' }, ...next.items.map(pictureOf),
    el('div', {},
      el('p', {}, `${next.left} more daily ${next.left === 1 ? 'climb' : 'climbs'} until ${names}`),
      el('div', { className: 'timer', ariaHidden: 'true' },
        ...Array.from({ length: next.at }, (_, i) => el('i', { className: i < done ? '' : 'gone' })))));
}

// Counts a finished climb: the streak, anything it unlocks, and the leaderboard if the player has a name.
function recordRun(finished) {
  finished.record = run.record; // a new best?
  if (finished.mode === 'daily') {
    const before = climbs();
    save('tok-streak', rules.nextStreak(load('tok-streak', null), finished.date));
    finished.unlocked = REWARDS.filter((item) => item.climbs > before && item.climbs <= climbs());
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
  return `You reached ${art.zoneName(index)}${next ? `, ${metres(next.from - height)} short of ${art.zoneName(index + 1)}` : ''}.`;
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
    el('p', {}, `${zoneSummary(height, mode === 'endless')} You finished with ${rules.lettersLit(results)}.`),
    el('div', { className: 'row' },
      mode === 'endless' ? button('Climb again', () => whenReady(startEndless), main) : null,
      shareButton(rules.shareText(title, results, height) + link),
      button('Menu', showMenu)),
    mode === 'daily' ? rewardNote() : null,
    leafBoard(results.at(-1).lit),
    mode === 'daily' ? el('p', { className: 'quiet' },
      `${streak?.count > 1 ? `${streak.count}-day streak. ` : ''}${streak?.forgiven === finished.date ? 'Your missed day is forgiven. ' : ''}Seven new prompts arrive at midnight.`) : null,
    player() ? scoreNote(finished) : null,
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

// Replaces the whole bank with the newest one, for parties. "no-cache" asks whether a file has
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
  gliding?.finish(); // measure the box at its real size
  box.scrollTop = 0;
  const hidden = input.getBoundingClientRect().bottom + 12 - box.getBoundingClientRect().bottom;
  if (hidden > 0) box.scrollTop = hidden;
}
seen?.addEventListener('resize', makeRoomForKeyboard);
seen?.addEventListener('scroll', makeRoomForKeyboard); // the iPhone may also push the page up

// Quitting takes two taps, because an endless climb or a party can't be picked up again.
let quitTimer = 0;
function labelQuit(sure) {
  clearTimeout(quitTimer);
  $('quit').textContent = sure ? 'Sure?' : 'Quit';
  if (sure) quitTimer = setTimeout(labelQuit, 3000, false);
}
$('quit').onclick = () => {
  const sure = $('quit').textContent === 'Sure?';
  labelQuit(!sure);
  if (sure) showMenu();
};

const labelSound = () => { $('sound').textContent = sound.isMuted() ? 'Sound off' : 'Sound on'; };
$('sound').onclick = () => { sound.toggleMute(); labelSound(); };
labelSound();
wornSkin();
chosenMap();

try {
  bank = rules.loadPrompts(await download('prompts.json'));
  rareAnswers = getRareAnswers();
  rareAnswers.catch(() => {}); // starting a climb shows any problem (whenReady)
  syncQuietly();
  // Refreshed while in a party? Go straight back in.
  const seat = load('tok-party', null, 'sessionStorage');
  if (seat) enterParty(seat, false);
  else {
    learnNewAnswers().catch(console.warn); // solo climbs play on without them
    showMenu();
  }
} catch (error) {
  console.error(error);
  show(el('p', {}, 'The prompts could not be loaded. Refresh the page to try again.'));
}
