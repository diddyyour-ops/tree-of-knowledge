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
  document.body.classList.remove('potato');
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
      error.scrollIntoView({ block: 'nearest' }); // a small phone may not have room for all of the box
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
  sound.pause(document.hidden);
  if (!document.hidden && menu?.nav.isConnected && menu.day !== rules.localDate()) showMenu();
});

function showMenu() {
  clearInterval(ticking);
  leaveParty();
  run = null;
  $('tags').replaceChildren();
  art.resetScene();
  hearMap();
  sound.music(true);
  art.standOn(() => (settling ? null : box.getBoundingClientRect().top - 4)); // 4: its white edge
  $('title').hidden = false;
  $('hud').hidden = true;
  $('goal').textContent = '';

  const today = climbToday();
  const streak = load('tok-streak', null);
  const status = rules.streakStatus(streak, rules.localDate());
  let dailyNote = '7 new prompts every day';
  if (status === 'yes') dailyNote = streak.count > 1 ? `Keep your ${streak.count}-day streak` : 'Climb again to start a streak';
  if (status === 'forgiven' && streak.count > 1) dailyNote = `Last chance to save your ${streak.count}-day streak`;
  if (today) {
    const days = streak?.count > 1 ? `, ${streak.count}-day streak` : '';
    dailyNote = today.done ? `Done today: ${metres(today.height)}${days}` : 'Carry on where you left off';
  }
  const best = load('tok-alphabet-best', 0), reward = rules.nextReward(REWARDS, climbs());
  menu = {
    day: rules.localDate(),
    nav: el('nav', { className: 'menu' },
      // Looked up again when pressed, because midnight may have passed since the menu was drawn.
      button('Daily climb', () => { const saved = climbToday(); if (saved) reopen(saved); else whenReady(startDaily); },
        { note: dailyNote, ...(today?.done ? {} : main) }),
      button('Multiplayer', showMultiplayer, { note: 'Fun games with friends' }),
      button('Endless climb', () => whenReady(startEndless), { note: best ? `Best: ${metres(best)}` : 'Three slips and it ends', ...(today?.done ? main : {}) }),
      button('Leaderboard', showLeaderboard, { note: player() ? `Climbing as ${player().name}` : 'See the top climbers' }),
      button('Customize', showCustomize, {
        note: reward ? `${reward.left} daily ${reward.left === 1 ? 'climb' : 'climbs'} to ${reward.items[0].name}` : 'Choose your climber and map' }),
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
  const id = art.travelTo(art.MAPS.find((map) => map.id === saved && map.climbs <= climbs())?.id);
  hearMap();
  return id;
}
const hearMap = () => sound.background(art.shownMap());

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
  hearMap();
}

function showCustomize() {
  const skins = choiceButtons(SKINS, wornSkin(), art.skinPicture, wear);
  const maps = choiceButtons(art.MAPS, chosenMap(), art.mapPicture, goTo);
  show(
    el('div', { className: 'top' }, el('h2', {}, 'Customize'), button('Back', showMenu, { className: 'main small' })),
    el('p', {}, [...skins, ...maps].some((choice) => choice.disabled)
      ? 'Choose your climber and your map. Finish daily climbs to unlock the rest.' : 'Choose your climber and your map.'),
    el('div', { className: 'row' }, ...(player()
      ? [button('Change username', showRename), button('My profile code', () => showProfileCode(showCustomize))]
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

// The streak from online may not know about today's climb on this device yet.
const withToday = (streak) => (climbToday()?.done ? rules.nextStreak(streak, rules.localDate()) : streak);

// Saves your daily climbs and skin online, and brings back whatever is further there. Returns
// false if no player has this ticket.
async function syncPlayer(ticket) {
  // The skin is only sent if you chose it since the last sync (`me.skin` is the one online). So
  // signing in, or opening the game on your other device, never undoes your latest choice.
  const me = player(), mine = load('tok-skin', null);
  const online = await db.playerSync(ticket, { ...load('tok-streak', null), total: climbs() },
    me && me.skin !== mine ? mine : null);
  if (online.error) return false;
  if (me && player()?.ticket !== ticket) return true; // signed out while this was on its way
  save('tok-player', { name: online.name, ticket, skin: online.skin });
  // Unless you picked another one while this was on its way.
  if (online.skin && load('tok-skin', null) === mine) save('tok-skin', online.skin);
  const streak = withToday(rules.furthestStreak(load('tok-streak', null), online));
  save('tok-streak', streak);
  if (rules.climbsDone(streak) > online.climbs) await db.playerSync(ticket, { ...streak, total: climbs() }, null).catch(console.warn);
  save('tok-alphabet-best', Math.max(load('tok-alphabet-best', 0), online.best));
  wornSkin();
  chosenMap();
  return true;
}
// Signing in with a profile code. A profile with progress replaces what a guest did in this browser
// (only a climb finished today still counts), so two people on one device don't get mixed up.
async function signInWith(ticket) {
  const online = await db.playerSync(ticket, { total: 0 }, null); // sends nothing, only asks
  if (online.error) return false;
  // Signed in and replaced in one go, so losing the connection now can't leave a guest with half of each.
  save('tok-player', { name: online.name, ticket, skin: online.skin });
  if (online.climbs || online.best) {
    save('tok-streak', withToday(online.climbs ? rules.furthestStreak(null, online) : null));
    save('tok-alphabet-best', online.best);
    save('tok-skin', online.skin);
  }
  wornSkin();
  chosenMap();
  syncQuietly();
  return true;
}
// Saves everything online first, then makes this browser forget the player.
async function signOut() {
  const { ticket } = player();
  if (!await syncPlayer(ticket)) { forgetPlayer(); return; } // removed online, so this is the only copy
  const best = load('tok-alphabet-best', 0), daily = climbToday();
  if (best) await db.boardSubmit(ticket, null, best);
  if (daily?.done) {
    await db.boardSubmit(ticket, daily.date, daily.height).catch((problem) => {
      if (problem.status !== 400) throw problem; // 400: refused, because this device's date is wrong
    });
  }
  for (const key of ['tok-player', 'tok-streak', 'tok-alphabet-best', 'tok-alphabet-daily', 'tok-skin', 'tok-map', 'tok-party-name']) save(key, null);
  wornSkin();
  chosenMap();
}
// The same as syncPlayer, for when nobody is waiting for it.
function syncQuietly() {
  const me = player();
  if (me) syncPlayer(me.ticket).then((found) => { if (!found) forgetPlayer(); }).catch(console.warn);
}

// The form to claim a username, or to change it if you have one. Whoever asks the database first gets
// the name. `done` runs once it is yours.
const NAME_RULE = '1 to 15 letters, numbers, underscores, periods or question marks, with no spaces';
function nameForm(label, error, done) {
  const me = player();
  const input = textBox('name', 40, { value: me?.name ?? '' }); // room for a whole profile code, which must never become a name
  const problems = {
    taken: 'Someone already has that name. Try another.',
    rude: 'Everyone can see this name, so please pick a friendlier one.',
    busy: 'The leaderboard is full right now.',
  };
  const online = oneAtATime(error, 'The game couldn’t reach the leaderboard. Check your connection and try again.');
  const claim = (event) => {
    event.preventDefault();
    if (!me && rules.parseTicket(input.value)) { showSignIn(showLeaderboard, input.value); return; }
    const name = rules.parseName(input.value);
    if (!name) { error.textContent = `Use ${NAME_RULE}.`; return; }
    online(async () => {
      // Saved before it is sent, so if the reply gets lost, trying again still gets your name.
      const ticket = me?.ticket ?? load('tok-player', null)?.ticket ?? db.newTicket();
      if (!me) save('tok-player', { ticket });
      const joined = await db.boardJoin(name, ticket);
      const saved = load('tok-player', null);
      if (!joined.error && (!me || saved?.ticket === ticket)) { // or they signed out meanwhile
        save('tok-player', { ...saved, name, ticket });
        if (me && load('tok-party-name', null) === me.name) save('tok-party-name', name);
        syncQuietly();
      }
      if (!error.isConnected) return; // the player moved on meanwhile
      if (joined.error) error.textContent = problems[joined.error];
      else done();
    });
  };
  const form = el('form', { onsubmit: claim },
    el('label', { htmlFor: 'name' }, 'Username (everyone can see it)'),
    el('div', { className: 'row' }, input, el('button', { type: 'submit', ...main }, label)));
  return { input, form };
}

// Asks for a name the first time, then goes straight to the choice of boards.
function showLeaderboard() {
  if (player()) { showBoards(); return; }
  const error = el('p', { className: 'miss', role: 'alert' });
  const { input, form } = nameForm('Add my name', error, showBoards);
  show(
    el('h2', {}, 'Want a place on the leaderboard?'),
    el('p', {}, 'Add a username and every daily and endless climb you finish is recorded. The best ones make the board.'),
    form,
    error,
    el('div', { className: 'row' },
      button('Just look, don’t record me', showBoards), button('I have a profile code', () => showSignIn(showLeaderboard)),
      button('Back', showMenu)),
  );
  input.focus();
}

function showRename() {
  const error = el('p', { className: 'miss', role: 'alert' });
  const { input, form } = nameForm('Save', error, showCustomize);
  show(
    el('h2', {}, 'Change your username'),
    form,
    error,
    el('p', { className: 'quiet' }, `Use ${NAME_RULE}. Your scores and profile code stay the same, and your old name is free for anyone to take.`),
    button('Back', showCustomize),
  );
  input.focus();
  input.select();
}

// The code that brings a player back after their browser forgot them, or on a new phone.
// `goBack` is the screen to return to.
function showProfileCode(goBack) {
  const { ticket } = player();
  const back = button('Back', goBack, main);
  const error = el('p', { className: 'miss', role: 'alert' });
  const online = oneAtATime(error, 'Signing out needs the internet, to save your progress first. Check your connection and try again.');
  const leave = button('Sign out', () => {
    if (leave.textContent === 'Sign out') { leave.textContent = 'I saved my code, sign out'; return; }
    online(async () => {
      await signOut();
      if (error.isConnected) showMenu();
    });
  });
  show(
    el('h2', {}, 'Your profile code'),
    el('p', {}, 'Sign in with this on any device, or if your browser ever forgets you, to get back your name, skins and streak. Keep it somewhere safe, like your notes.'),
    el('p', { className: 'code long' }, ticket),
    climbToday()?.done === false ? el('p', {}, 'Finish today’s climb before you sign out, or it starts again.') : null,
    el('div', { className: 'row' }, copyButton('Copy code', ticket), back, leave),
    error,
    el('p', { className: 'quiet' }, 'Don’t share it. Anyone who has it can climb as you.'),
  );
}

function showSignIn(goBack, code = '') {
  const input = textBox('profile', 60, { value: code });
  const error = el('p', { className: 'miss', role: 'alert' });
  const online = oneAtATime(error, 'The game couldn’t reach your profile. Check your connection and try again.');
  const signIn = (event) => {
    event.preventDefault();
    const ticket = rules.parseTicket(input.value);
    if (!ticket) { error.textContent = 'A profile code is 32 letters and numbers. Copy the whole code.'; return; }
    online(async () => {
      const found = await signInWith(ticket);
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
  // For slow internet. Rare answers that arrive during the climb still count from then on.
  const without = button('Play without rare answers', () => { wanted = false; start(); });
  const slow = setTimeout(() => show(waiting, el('div', { className: 'row' }, without, back)), 100); // don't flash it when there's no wait
  try {
    await rareAnswers;
    if (wanted) start();
  } catch (problem) {
    console.warn(problem);
    rareAnswers = getRareAnswers();
    rareAnswers.catch(() => {}); // pressing "Try again" shows any problem
    if (wanted) show(el('p', { className: 'miss' }, 'Some answers couldn’t be downloaded. Check your connection.'),
      el('div', { className: 'row' }, button('Try again', () => whenReady(start), main), without, back));
  } finally {
    clearTimeout(slow);
  }
}

const startDaily = () =>
  startRun({ mode: 'daily', date: rules.localDate() }, rules.dailyPrompts(bank.prompts, rules.localDate()));
const startEndless = () => startRun({ mode: 'endless' },
  rules.endlessOrder(bank.prompts, load('tok-recent', []), Math.random));

// Remembers every prompt you had, in any mode and the latest one last, so endless can avoid them.
const rememberPrompt = (id) => save('tok-recent', [...load('tok-recent', []).filter((other) => other !== id), id]);

function startRun(details, prompts) {
  run = { results: [], height: 0, misses: 0, lit: '', end: 0, best: load('tok-alphabet-best', 0), ...details, prompts };
  replayClimb(run);
  sound.music(false);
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
  hearMap();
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
  // Something to chase: the player's own best. A first climb has none yet.
  const chasing = run.mode === 'endless' && run.best;
  $('goal').textContent = !chasing ? '' : run.record ? 'New best!' : `${metres(run.best - run.height)} to your best`;
  $('goal').classList.toggle('beaten', Boolean(chasing && run.record));
}

// ---------- one turn ----------

// The answer box with its letters, for every mode. Wrong guesses only show a popup: the player can
// keep trying until time runs out. `ask` says what to answer: { prompt, lit, onAnswer }. onAnswer
// gets the finished turn. In Climbathon `ask` changes while the box stays, and it also has `worth`
// (what to say about new letters), `refuse` (why this turn can't be sent, or null) and `onType`.
const counted = new Set(); // wrong guesses already sent, so one player counts only once
function answerBox(ask, label) {
  const input = textBox('answer', 60, { enterKeyHint: 'go' });
  let board = leafBoard(ask.lit);
  const preview = el('p', { className: 'quiet' });
  const popup = el('div', { role: 'alert' });

  // While you type, the leaves you would light start to flicker.
  let offer = null; // the spelling we suggested last, while it is on screen
  const previewOf = (text) => {
    const dark = [...rules.ALPHABET.toUpperCase()].filter((letter) => !ask.lit.includes(letter.toLowerCase()));
    const fresh = rules.freshLetters(rules.normalize(text), ask.lit);
    [...board.children].forEach((leaf, i) => leaf.classList.toggle('maybe', fresh.includes(rules.ALPHABET[i])));
    if (!text.trim()) preview.textContent = dark.length > 3 ? 'Use letters that are still dark' : `Still dark: ${dark.join(', ')}`;
    else preview.textContent = `${countLetters(fresh.length)}${ask.worth ?? `, worth ${metres(rules.metresFor(fresh))} if it’s right`}`;
  };
  // Hints that aren't a miss. The guess is selected, so typing replaces it.
  const nearly = (text) => {
    sound.almost();
    popup.replaceChildren(el('p', { className: 'popup near' }, text));
    input.select();
  };
  const finish = (turn) => {
    const problem = ask.refuse?.(turn);
    if (problem) nearly(problem);
    else ask.onAnswer(turn);
  };
  input.oninput = () => {
    popup.replaceChildren(); // typing again closes the popup
    offer = null;
    previewOf(input.value);
    ask.onType?.(input.value);
  };
  // A held-down Enter key repeats itself. Only real presses may count.
  input.onkeydown = (event) => { if (event.key === 'Enter' && event.repeat) event.preventDefault(); };
  previewOf('');

  const submit = (event) => {
    event.preventDefault(); // stop the browser from reloading the page
    const guess = input.value.trim();
    if (!guess) return; // ignore an accidental empty Enter
    if (ask.closed) { // a Climbathon player who typed ahead
      popup.replaceChildren(el('p', { className: 'popup near' }, ask.closed));
      return;
    }
    const { prompt, lit } = ask;
    const turn = rules.scoreTurn(guess, prompt, bank.known, lit);
    previewOf(''); // this guess is settled, so stop showing what it could be worth
    // "300" is a real film, but with no letters it can't light anything. Let the player go on.
    if (turn.answer && !rules.freshLetters(turn.answer, '')) { nearly('Right, but it has no letters!'); return; }
    if (turn.answer) { finish(turn); return; }
    // Pressing Enter again on the same guess takes the spelling we just suggested.
    if (offer?.guess === guess) { offer.take(); return; }
    // The same miss 5 times gets researched: is the bank wrong, or is it a common misspelling?
    const miss = `${prompt.id} ${rules.normalize(guess)}`;
    // Without the rare answers it may be right after all, so look again once they are in.
    if (!counted.has(miss)) {
      rareAnswers.then(() => rules.findAnswer(guess, prompt, bank.known) || db.recordWrong(prompt.id, rules.normalize(guess)), () => {});
    }
    counted.add(miss);
    const meant = rules.suggest(guess, prompt, bank.known);
    const isPart = !meant && rules.isPartOfAnswer(guess, prompt);
    if (meant || isPart) sound.almost();
    else { sound.miss(); art.slip(); }
    // A new element each time, so the animation and the screen reader start afresh.
    if (meant) {
      // Taking the suggestion is the same as typing that word yourself.
      const take = () => { if (!ask.closed && ask.prompt === prompt) finish(rules.scoreTurn(meant, prompt, bank.known, ask.lit)); };
      offer = { guess, take };
      popup.replaceChildren(el('div', { className: 'popup near offer' },
        el('p', {}, 'Did you mean ', el('strong', {}, meant), '?'),
        button(ask.worth ? 'Yes, jump!' : 'Yes, climb!', take, { note: 'or press Enter again' })));
    } else {
      // Short enough for one line on the smallest phone, so it never covers the letters.
      popup.replaceChildren(el('p', { className: isPart ? 'popup near' : 'popup' },
        isPart ? 'That’s only part of it!' : 'Not accepted. Guess again!'));
    }
    input.select(); // typing replaces the guess, and the arrow keys let you fix it
  };
  const form = el('form', { className: 'row', onsubmit: submit }, input, el('button', { type: 'submit', ...main }, label), popup);
  // After `ask` has changed: shows its letters, and looks again at what is already typed.
  const refresh = (fresh) => {
    const old = board;
    board = leafBoard(ask.lit, fresh);
    old.replaceWith(board);
    popup.replaceChildren();
    offer = null;
    previewOf(input.value);
  };
  return { input, form, preview, board, refresh };
}

// A bar that loses one chunk each second.
function clockBar(seconds) {
  const chunks = Array.from({ length: seconds }, () => el('i'));
  const timer = el('div', { className: 'timer', role: 'img', ariaLabel: `${seconds} second timer` }, ...chunks);
  timer.showLeft = (left) => {
    chunks.forEach((chunk, i) => chunk.classList.toggle('gone', i >= left));
    timer.classList.toggle('low', left <= 5);
  };
  return timer;
}

// Shows a prompt with its clock. `end` is the time the clock runs out. onAnswer gets the finished
// turn: a right answer, or a miss if the clock ran out.
function showPrompt({ prompt, lit, seconds, end, onAnswer, extra = null }) {
  rememberPrompt(prompt.id);
  const finish = (turn) => { clearInterval(ticking); onAnswer(turn); };
  const { input, form, preview, board } = answerBox({ prompt, lit, onAnswer: finish }, 'Climb');
  const timer = clockBar(seconds);
  show(el('h2', {}, prompt.text), timer, form, preview, board, leafKey(), extra);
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
    timer.showLeft(left);
    if (left <= 0) finish(rules.scoreTurn('', prompt, bank.known, lit));
  }, 100);
}

function askPrompt() {
  updateHud();
  const seconds = rules.secondsFor(run.mode, run.results.length);
  const at = run.results.length % run.prompts.length;
  run.prompts = rules.dealPossible(run.prompts, at, [run.lit], bank.prompts);
  const prompt = run.prompts[at];
  run.end ||= Date.now() + seconds * 1000; // a reopened climb keeps the end time it had
  saveProgress(false);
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
  node.replaceChildren(el('b', {}, `+${metres(turn.metres)}`), turn.full ? 'Keyboard reset!' : turn.record ? 'New best!' : near || CHEERS[turn.level],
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
      if (turn.record) sound.zone();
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
  // Save right away, not when a button is pressed: the player may close the page or quit.
  const over = run.mode === 'endless' ? run.misses >= 3 : run.results.length >= rules.ROUNDS;
  if (run.mode === 'endless' && run.height > load('tok-alphabet-best', 0)) {
    save('tok-alphabet-best', run.height);
    turn.record = Boolean(run.best && !run.record); // the moment they pass their old best
    run.record = true;
  }
  playClimb(turn, run.height);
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
// 2 to 5 players in a party, and two games to choose from. The database is the referee (see supabase/parties.sql). Once a
// second we ask it how things stand. The screen is redrawn only when the party reaches a new step.

function showMultiplayer() {
  const nameBox = textBox('name', 40, { value: load('tok-party-name', null) ?? player()?.name ?? '' });
  const codeBox = textBox('code', 12, { autocapitalize: 'characters' }); // room for spaces around a pasted code
  const error = el('p', { className: 'miss', role: 'alert' });
  const status = el('p', { className: 'quiet', role: 'status' });
  const problems = {
    missing: 'There’s no open party with that code. Check it with your friend, or create a new party.',
    full: 'That party already has 5 players. Create a new party instead.',
    started: 'That party has already started playing. Ask them for the code of their next one.',
    taken: 'Someone in that party already has that name. Try another.',
    rude: 'Everyone in the party can see this name, so please pick a friendlier one.',
    busy: 'Every party is taken right now. Try again in a few minutes.',
  };
  const online = oneAtATime(error, 'Parties need the internet, and the game couldn’t connect. Check your connection and try again.');
  const ticket = db.newTicket(); // the same one for every try, in case a reply gets lost
  const enter = (request) => {
    const name = rules.parseName(nameBox.value);
    if (!name) {
      error.textContent = `First type your name: ${NAME_RULE}.`;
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
  const create = (game, rounds) => enter((name) =>
    db.partyCreate(game, rules.shuffle(bank.prompts, Math.random).slice(0, rounds).map((p) => p.id), ticket, name, wornSkin()));
  const join = (event) => {
    event.preventDefault();
    const code = rules.parsePartyCode(codeBox.value);
    if (code) enter((name) => db.partyJoin(code, ticket, name, wornSkin()));
    else error.textContent = 'A party code is 4 letters with no vowels, like KQXT.';
  };
  show(
    el('h2', {}, 'Multiplayer'),
    el('p', {}, 'Play in a party of 2 to 5. Pick a game and send your friends the code, or join theirs.'),
    el('label', { htmlFor: 'name' }, 'Your name (the party can see it)'),
    el('div', { className: 'row' }, nameBox),
    error,
    status,
    el('div', { className: 'menu' },
      button('Climbathon', () => create('potato', rules.POTATO_ROUNDS), { note: 'Take turns, 3 lives, last one standing wins', ...main }),
      button('Race', () => create('climb', rules.ROUNDS), { note: '7 prompts, all at once, highest climb wins', ...main })),
    el('form', { onsubmit: join },
      el('label', { htmlFor: 'code' }, 'Or type a friend’s party code'),
      el('div', { className: 'row' }, codeBox, el('button', { type: 'submit' }, 'Join party'))),
    button('Back', showMenu),
  );
}

// `seat` is { code, ticket }. The ticket is the secret that proves which player you are.
// `isReady` is false after a refresh, when the newest answers still have to be downloaded.
async function enterParty(seat, isReady = true) {
  const mine = party = { ...seat, step: '', state: null, sent: null, starting: false, failures: 0, potato: null, typing: null };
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
          ? await (state.game === 'potato' ? db.potatoAnswer(mine, sent.round, sent.answer, sent.hit) : db.partyAnswer(mine, sent.round, sent.answer))
          : await db.partyState(mine, mine.typing);
      if (party !== mine) return;
      if (fresh.error) { closedParty(); return; }
      mine.failures = 0;
      if (starting) mine.starting = false;
      // Each round's start is worked out once, so the clock doesn't jump about.
      if (fresh.startsIn !== null && mine.state?.startsIn == null || fresh.round !== mine.state?.round || fresh.up !== mine.state?.up) {
        mine.startsAt = Date.now() + fresh.startsIn * 1000;
      }
      mine.state = fresh;
    } catch (problem) {
      console.warn(problem);
      mine.failures++;
    }
    if (party !== mine) return;
    updateParty();
    const { game, round, up } = mine.state ?? {};
    if (game === 'potato' ? mine.state.prompts && up === null : round >= rules.ROUNDS) return; // nothing left to ask about
    // Wait a second, or less if the player locks in an answer. Climbathon is quicker, because
    // everyone watches what the others type.
    await new Promise((wake) => { mine.wake = wake; setTimeout(wake, mine.potato ? 600 : 1000); });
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
  clearInterval(ticking);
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
    if (party.failures === 2) show(el('p', {}, 'Trying to reach your party…'), button('Leave', showMenu));
    return;
  }
  if (state.game === 'potato' && state.prompts) { updatePotato(); return; }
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

// The party's prompts, or null if the players have different versions of the game. Any that someone
// can't answer with the letters they have left is replaced, for everyone.
function partyPrompts() {
  const { game, players, round, turns } = party.state;
  const prompts = party.state.prompts.map((id) => bank.prompts.find((p) => p.id === id));
  if (!prompts.includes(undefined)) {
    // In a Climbathon the others may say some of your answers first, so there must be one for each player.
    return game === 'potato' ? rules.dealParty(players, turns, prompts, round, bank, players.length)
      : rules.dealParty(players, players.flatMap(({ seat, answers }) => answers.map((answer, i) => ({ round: i, seat, answer }))), prompts, round, bank);
  }
  leaveParty();
  show(el('h2', {}, 'Your game is out of date'), el('p', {}, 'Refresh the page, then start a new party.'));
  return null;
}

// Scores everyone from the answers the database has revealed so far.
function setUpParty(first) {
  const { state } = party;
  const prompts = partyPrompts();
  if (!prompts) return false;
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
    sound.music(false);
    party.rivals.forEach((rival, i) => {
      let total = 0; // one branch at a time, so the rival's whole trail comes back
      for (const turn of rival.results) art.setRival(i, total += turn.metres);
    });
    showHeight(height);
    party.restored = first && state.round;
  }
  Object.assign(run, { prompts, results, height, lit });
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
  const isPotato = party.state.game === 'potato';
  show(
    el('h2', {}, isPotato ? 'Climbathon party' : 'Race party'),
    el('div', { className: 'row' }, el('span', { className: 'code' }, party.code), copyButton('Copy code', party.code)),
    el('p', { id: 'lobby-status', role: 'status' }),
    el('div', { className: 'row' }, // above the list, so a full party can't push it off a phone screen
      button('Start the game', () => { party.starting = true; party.wake?.(); }, { className: 'main start' }),
      button('Leave party', showMenu)),
    partyNote(),
    el('ol', { id: 'members', className: 'board party' }),
    el('p', { className: 'quiet' }, `Friends choose Multiplayer, type their name and this code, then join. ${isPotato
      ? 'Answer before the time runs out! Everyone gets the same prompt, one after the other. A right answer with a new letter jumps you up. Three misses and you fall off the cliff.'
      : 'Everyone answers the same 7 prompts at once. The highest climb wins.'}`),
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
  else if (mayStart) status = state.players.length < 5 ? 'Start when everyone is here.' : 'The party is full. Time to play!';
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

// ---------- Climbathon ----------
// One player answers at a time, while everyone watches. The screen is built
// once and then only changes, so a phone's keyboard stays open and everyone can type ahead.

const laneOf = (seat) => party.state.players.findIndex((other) => other.seat === seat);
const listLives = (n) => `${n} ${n === 1 ? 'life' : 'lives'}`;

function openPotato() {
  const { state } = party;
  const prompts = partyPrompts();
  if (!prompts) return false;
  clearInterval(ticking);
  const game = party.potato = {
    prompts, seen: state.turns.length, key: '', round: -1, said: new Map(), wait: 0, isLive: false, beat: 0,
    gone: state.players.filter((other) => other.left).map((other) => other.seat), // who quit, once that was shown
    players: rules.playPotato(state.players, state.turns, prompts, bank.known),
  };
  const mine = me({ ...state, players: game.players });
  const ask = game.ask = {
    prompt: prompts[state.round], lit: mine.lit, worth: ' if it’s right', closed: 'Not yet! Keep it ready.',
    refuse: ({ answer }) => {
      const name = rules.answerName(answer, ask.prompt, bank.known);
      return game.said.has(name) ? `“${answer}” was already said. Keep going!` : null;
    },
    onAnswer: (turn) => sendPotato(turn),
    onType: () => showTyping(),
  };
  Object.assign(game, answerBox(ask, 'Send'));
  game.heading = el('h2', {});
  game.clock = clockBar(rules.potatoSeconds(state.round));
  game.note = el('p', { className: 'turn', role: 'status' });
  game.form.hidden = game.preview.hidden = !mine.lives;

  game.figures = game.players.map((other) => ({
    skin: other.skin, colors: SEAT_COLORS[other.seat], isYou: other.seat === state.seat, steps: other.steps,
    lives: other.left ? 0 : other.lives,
    tag: el('span', { className: 'lane', style: `color:${colorOf(other)}` }, other.name), bubble: el('span', { className: 'bubble' }),
  }));
  $('tags').replaceChildren(...game.figures.flatMap(({ tag, bubble }) => [tag, bubble]));
  $('tags').style.setProperty('--lanes', game.figures.length);
  art.startCliff(game.figures);
  hearMap();
  sound.music(false);
  art.standOn(() => (settling ? null : box.getBoundingClientRect().top - 4));
  $('title').hidden = true;
  $('hud').hidden = false;
  show(game.note, game.heading, game.clock, game.form, game.preview, mine.lives ? game.board : null);
  document.body.classList.add('potato');
  game.input.focus({ preventScroll: true });
  ticking = setInterval(tickPotato, 100);
  return true;
}

function bubble(seat, text, kind = '') {
  const node = party.potato.figures[laneOf(seat)].bubble;
  node.textContent = text;
  node.className = `bubble ${kind}`;
}

function updatePotato() {
  const first = !party.potato;
  if (first && !openPotato()) return;
  const { state, potato: game } = party;
  if (state.round !== game.round) game.prompts = partyPrompts();
  // Play every turn that is new. A phone that slept catches up at once, and only sees the last one.
  while (game.seen < state.turns.length) playPotatoTurn(state.turns[game.seen++], game.seen < state.turns.length);
  game.players = rules.playPotato(state.players, state.turns, game.prompts, bank.known);
  game.players.forEach(({ seat, left, lives }, lane) => {
    if (left && lives && !game.gone.includes(seat)) { // they quit, so down they go
      game.gone.push(seat);
      sound.fall();
      art.dropOff(lane);
    }
    game.figures[lane].tag.classList.toggle('out', Boolean(left || !lives));
  });
  updatePotatoHud();

  const key = `${state.round} ${state.up}`;
  if (key !== game.key) {
    game.key = key;
    game.isLive = false;
    const mine = party;
    clearTimeout(game.wait);
    // First let everyone see the jump or the bang. After a long sleep there is no time for that.
    const pause = first || party.startsAt < Date.now() + 1000 && state.up !== null ? 0 : state.up === null ? 3500 : 1200;
    const next = () => { if (party === mine) (state.up === null ? showPotatoResults : beginPotatoTurn)(); };
    if (pause) game.wait = setTimeout(next, pause);
    else next();
  }
  showTyping();
  const lost = 'Connection lost. Trying again…', shown = game.note.textContent;
  if (party?.failures > 2 && shown !== lost) {
    game.beforeLost = shown;
    game.note.textContent = lost;
  } else if (party?.failures === 0 && shown === lost) game.note.textContent = game.beforeLost;
}

function updatePotatoHud() {
  const { state, potato: { players } } = party;
  const left = players.filter((other) => other.lives && !other.left).length;
  $('height').textContent = listLives(me({ ...state, players }).lives);
  $('progress').textContent = `Round ${state.round + 1}, ${left} of ${players.length} left`;
}

// What the player whose turn it is types, over their head. Your own letters show at once, and
// the others get them the next time the game asks the database how things stand.
function showTyping() {
  if (!party?.potato?.isLive) return;
  const { state, potato: game } = party;
  const isMine = state.up === state.seat;
  const typed = isMine ? rules.normalize(game.input.value).slice(0, 60) : state.typing;
  if (party.sent?.key !== game.key) bubble(state.up, typed || '…', 'now');
  party.typing = isMine ? typed : null;
}

// The next player has to answer.
function beginPotatoTurn() {
  const { state, potato: game } = party;
  const { ask } = game;
  const isMine = state.up === state.seat, player = me({ ...state, seat: state.up });
  const alive = me({ ...state, players: game.players }).lives > 0;
  if (state.round !== game.round) { // a new prompt, so everything said is forgotten
    game.round = state.round;
    game.said = new Map(state.turns.filter((turn) => turn.round === state.round && turn.answer)
      .map(({ answer }) => [rules.answerName(answer, game.prompts[state.round], bank.known), answer]));
    for (const other of state.players) bubble(other.seat, '');
    ask.prompt = game.prompts[state.round];
    rememberPrompt(ask.prompt.id);
    game.heading.textContent = ask.prompt.text;
    game.input.setAttribute('aria-label', ask.prompt.text);
    const old = game.clock;
    game.clock = clockBar(rules.potatoSeconds(state.round));
    old.replaceWith(game.clock);
    game.input.value = ''; // what you typed ahead was for the last prompt
    game.refresh();
  }
  game.clock.showLeft(Infinity);
  game.isLive = true;
  game.beat = 0;
  ask.closed = isMine ? null : alive ? `Not yet! ${player.name} is up.` : 'You are out.';
  game.note.textContent = isMine ? 'Your turn! Answer!' : `${player.name} is up!`;
  game.note.style = `color:${colorOf(player)}`;
  game.input.placeholder = isMine ? 'Your turn!' : `${player.name} is up…`;
  game.form.classList.toggle('waiting', !isMine);
  game.figures.forEach(({ tag }, lane) => tag.classList.toggle('up', lane === laneOf(state.up)));
  art.setTurn(laneOf(state.up));
  if (isMine) {
    sound.yourTurn();
    game.input.focus({ preventScroll: true }); // only opens an iPhone's keyboard after a tap, but never closes it
  }
}

// The clock, for everyone. It only starts a moment after the last turn.
function tickPotato() {
  const { state, startsAt, sent, potato: game } = party ?? {};
  if (!game?.isLive || sent?.key === game.key) return;
  const seconds = rules.potatoSeconds(state.round), gone = (Date.now() - startsAt) / 1000;
  const left = Math.ceil(Math.min(seconds, seconds - gone));
  game.clock.showLeft(left);
  // It ticks like a bomb: every second, and twice as fast near the end.
  const beat = Math.floor(gone * (left <= 3 ? 2 : 1));
  if (gone > 0 && left > 0 && beat !== game.beat) sound.tick();
  game.beat = beat;
  if (left <= 0 && state.up === state.seat) sendPotato(rules.scoreTurn('', game.ask.prompt, bank.known, game.ask.lit));
}

function sendPotato(turn) {
  const { state, potato: game } = party;
  party.sent = { key: game.key, round: state.round, answer: turn.answer ?? '', hit: turn.fresh !== '' };
  party.typing = null;
  game.ask.closed = 'Sent!';
  game.input.value = '';
  bubble(state.seat, turn.answer ?? '…', 'now');
  party.wake?.(); // send it now
}

// Shows a turn that the database has recorded. `isOld` skips the show.
function playPotatoTurn({ round, seat, answer, hit }, isOld) {
  const { state, potato: game } = party;
  game.players = rules.playPotato(state.players, state.turns.slice(0, game.seen), game.prompts, bank.known);
  const player = me({ ...state, players: game.players }), actor = me({ seat, players: game.players }), lane = laneOf(seat);
  const { fresh, level, full } = actor.last;
  if (round === game.round) {
    if (answer) game.said.set(rules.answerName(answer, game.prompts[round], bank.known), answer);
    // Only words from the answer bank, or a cheat could show the others anything.
    bubble(seat, answer ? actor.last.answer ?? '???' : 'Too slow!', hit ? 'right' : 'wrong');
  }
  if (hit) {
    if (!isOld) sound.launch(level, fresh.length);
    art.hop(lane, actor.steps, level, isOld ? null : () => sound.land(Math.min(level, 3), /[jqxz]/.test(fresh)));
  } else {
    if (!isOld) sound.miss();
    if (!actor.lives && !isOld) sound.fall();
    art.loseLife(lane, actor.lives, isOld ? null : sound.thud);
  }
  if (actor !== player) {
    if (!isOld) game.note.textContent = hit ? `${actor.name} jumps!` : `${actor.name} ${actor.lives ? `has ${listLives(actor.lives)} left` : 'is out!'}`;
    return;
  }
  game.ask.lit = player.lit;
  game.ask.closed = 'You have had your turn. Wait for the next prompt.';
  game.input.value = '';
  game.refresh(fresh);
  let news = full ? 'All 26 letters! They go dark again.' : `You jump with ${countLetters(fresh.length)}!`;
  if (!hit) news = `${answer ? 'No new letters.' : 'Too slow!'} ${player.lives ? `${listLives(player.lives)} left.` : 'You are out!'}`;
  game.note.textContent = news;
  if (!player.lives) { // from now on they watch
    game.form.hidden = game.preview.hidden = true;
    box.querySelector('.leaves')?.replaceWith('');
    game.input.blur();
  }
}

function showPotatoResults() {
  const { state, potato: game } = party;
  clearInterval(ticking);
  const order = rules.standings(game.players);
  const winners = order.filter(({ rank }) => rank === 1);
  const ledges = (n) => `${n} ${n === 1 ? 'ledge' : 'ledges'}`;
  const list = el('ol', { className: 'board party' }, ...order.map((other) => {
    let how = 'Still standing';
    if (other.left && other.lives) how = 'Left the party';
    else if (!other.lives) how = `Fell in round ${other.fell + 1}`;
    return el('li', { className: other.seat === state.seat ? 'mine' : '' },
      el('span', { className: `rank r${other.rank}` }, other.rank),
      el('span', {}, el('span', { style: `color:${colorOf(other)}` }, other.name), el('small', { className: 'quiet' }, how)),
      el('span', { className: 'right' }, ledges(other.steps)));
  }));
  let headline = `${listNames(winners)} tie after ${rules.POTATO_ROUNDS} rounds`;
  if (winners.length === 1) headline = winners[0].seat === state.seat ? 'You win!' : `${winners[0].name} wins!`;
  leaveParty();
  sound.finish();
  $('hud').hidden = true;
  show(
    el('h2', { role: 'status' }, headline),
    list,
    el('div', { className: 'row' }, button('New party', () => { showMenu(); showMultiplayer(); }, main), button('Menu', showMenu)),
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
  finished.best = run.best; // the one to beat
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
  let versus = ''; // how close it was
  if (mode === 'endless' && finished.best) {
    versus = finished.record ? ` That beats your old best by ${metres(height - finished.best)}.`
      : height === finished.best ? ' That ties your best!' : ` Your best is ${metres(finished.best - height)} higher.`;
  }
  show(
    el('h2', { role: 'status' }, `${finished.record ? 'New best' : 'You climbed'}${finished.record ? ':' : ''} ${metres(height)}`),
    el('p', {}, `${zoneSummary(height, mode === 'endless')} You finished with ${rules.lettersLit(results)}.${versus}`),
    el('div', { className: 'row' },
      button(mode === 'endless' ? 'Climb again' : 'Endless climb', () => whenReady(startEndless), main),
      shareButton(rules.shareText(title, results, height) + link),
      button('Menu', showMenu)),
    mode === 'daily' ? rewardNote() : null,
    leafBoard(results.at(-1).lit),
    rules.gotAway(results.at(-1).lit) ? el('p', {}, rules.gotAway(results.at(-1).lit)) : null,
    mode === 'daily' ? el('p', { className: 'quiet' },
      `${streak?.count > 1 ? `${streak.count}-day streak. ` : ''}${streak?.forgiven === finished.date ? 'Your missed day is forgiven. ' : ''}Seven new prompts in ${rules.untilMidnight()}.`) : null,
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
const short = matchMedia('(max-height: 450px)'); // a sideways phone
function makeRoomForKeyboard() {
  const covered = $('scene').clientHeight - seen.height - seen.offsetTop; // hidden at the bottom
  // Anything small is only the browser's own bars, and a zoomed-in page is not a keyboard.
  const open = seen.scale < 1.05 && $('scene').clientHeight - seen.height > 100;
  const root = document.documentElement;
  root.classList.toggle('keyboard', open);
  root.classList.toggle('compact', open || short.matches); // little room for the box in a Climbathon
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
if (seen) makeRoomForKeyboard(); // the phone may already be sideways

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
