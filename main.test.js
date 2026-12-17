// Run with:  node --test
// Plays a daily climb, an endless climb and both party games in main.js on a pretend page, because that is where saving, quitting,
// the change of day and the party's steps happen. The page has only the parts main.js uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dailyPrompts, bestAnswer, loadPrompts, findAnswer, scoreAll, freshLetters } from './rules.js';

// ---------- the pretend page ----------

const pen = new Proxy({}, {
  get: (_, name) => (...values) => {
    if (name === 'createImageData') return { data: new Uint8ClampedArray(values[0] * values[1] * 4) };
    return { addColorStop() {} }; // for gradients and patterns
  },
  set: () => true,
});

class Element {
  constructor(tag) { Object.assign(this, { tag, children: [], className: '', hidden: false, dataset: {}, clientWidth: 390, clientHeight: 664, offsetHeight: 0 }); }
  style = { setProperty() {} };
  classList = {
    contains: (name) => this.className.split(' ').includes(name),
    remove: (name) => { this.className = this.className.split(' ').filter((other) => other !== name).join(' '); },
    add: (name) => { this.classList.remove(name); this.className += ` ${name}`; },
    toggle: (name, on) => this.classList[on ? 'add' : 'remove'](name),
  };
  get textContent() { return this.children.map((child) => child.textContent ?? child).join(''); }
  set textContent(text) { this.replaceChildren(text); }
  append(...nodes) { for (const node of nodes) { if (node instanceof Element) node.parent = this; this.children.push(node); } }
  replaceChildren(...nodes) { for (const child of this.children) if (child instanceof Element) child.parent = null; this.children = []; this.append(...nodes); }
  replaceWith() {}
  prepend(...nodes) { const rest = this.children; this.children = []; this.append(...nodes, ...rest); }
  before(node) { node.parent = this.parent; this.parent.children.push(node); }
  get isConnected() { return this === document.body || Boolean(this.parent?.isConnected); }
  all() { return this.children.flatMap((child) => (child instanceof Element ? [child, ...child.all()] : [])); }
  querySelector(name) { return this.all().find((node) => node.classList.contains(name.slice(1))) ?? null; } // only '.name'
  getContext() { return pen; }
  getBoundingClientRect() { return { top: 300, bottom: 600 }; }
  setAttribute() {}
  focus() {}
  scrollIntoView() {}
  blur() {}
  select() {}
}

const IDS = ['scene', 'hud', 'height', 'progress', 'goal', 'quit', 'sound', 'zone', 'cheer', 'title', 'box'];
let listeners;
function openPage() { // what a fresh page has, before main.js runs
  listeners = {};
  globalThis.document = {
    body: new Element('body'), documentElement: new Element('html'), hidden: false,
    createElement: (tag) => new Element(tag),
    getElementById: (id) => document.body.all().find((node) => node.id === id) ?? null,
    addEventListener: (name, action) => { listeners[name] = action; },
  };
  document.body.append(...IDS.map((id) => Object.assign(new Element('div'), { id })));
}
const notebook = () => {
  const saved = new Map();
  return { getItem: (key) => saved.get(key) ?? null, setItem: (key, text) => saved.set(key, text) };
};
const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url)));
const define = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true });
define('window', globalThis);
define('localStorage', notebook());
define('sessionStorage', notebook());
define('location', { protocol: 'http:' });
define('matchMedia', () => ({ matches: true })); // reduced motion, so every jump lands at once
define('addEventListener', () => {});
define('requestAnimationFrame', () => 0);
define('cancelAnimationFrame', () => {});
// The answers load. Everything online goes to `online`, which fails as it does without internet.
const offline = () => { throw new Error('offline'); };
let online = offline;
let rareAnswers = () => read('extras.json'); // how that download goes
define('fetch', async (address, options) => {
  const reply = await (address === 'extras.json' ? rareAnswers()
    : address.endsWith('.json') ? read(address) : online(address.split('/').pop(), options.body && JSON.parse(options.body)));
  const status = reply?.refused ? 400 : 200;
  return { ok: status === 200, status, json: async () => reply };
});
console.warn = () => {}; // the game warns about being offline

// ---------- playing ----------

const $ = (id) => document.getElementById(id);
const heading = () => $('box').all().find((node) => node.tag === 'h2')?.textContent;
const find = (label) => $('box').all().find((node) => node.tag === 'button' && node.textContent.startsWith(label));
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise(setImmediate); };
async function press(label) {
  assert.ok(find(label), `no "${label}" button on: ${$('box').textContent}`);
  find(label).onclick();
  await settle();
}
const saved = (key) => JSON.parse(localStorage.getItem(key));
let copies = 0;
async function load() { // opens the page, or refreshes it
  openPage();
  await import(`./main.js?${copies++}`);
  await settle();
}

const { prompts } = loadPrompts(read('./prompts.json'));
const answer = (prompt, lit) => {
  assert.equal(heading(), prompt.text);
  $('answer').value = bestAnswer(prompt, lit);
  $('box').all().find((node) => node.tag === 'form').onsubmit({ preventDefault() {} });
};

test('a daily climb survives a refresh, counts once, and makes way for the next day', async (t) => {
  const timers = (now) => t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now });
  timers(new Date(2026, 11, 16, 12));
  const today = dailyPrompts(prompts, '2026-12-16');
  await load();

  await press('Daily climb');
  for (let i = 0; i < 3; i++) {
    answer(today[i], saved('tok-alphabet-daily').run.lit);
    await press('Next prompt');
  }
  const height = saved('tok-alphabet-daily').run.height;
  assert.ok(height > 0);
  t.mock.timers.tick(10000);

  // A refresh stops the old page's clocks. The climb goes on at the same prompt and height.
  const now = Date.now();
  t.mock.timers.reset();
  timers(now);
  await load();
  assert.match(find('Daily climb').textContent, /Carry on/);
  await press('Daily climb');
  assert.equal(heading(), today[3].text);
  assert.equal($('height').textContent, `${height.toLocaleString()} m`);

  // Quit takes two taps, and the second must come soon after the first.
  $('quit').onclick();
  assert.equal(heading(), today[3].text);
  t.mock.timers.tick(3000);
  $('quit').onclick();
  assert.equal(heading(), today[3].text, 'two taps far apart quit the climb');
  $('quit').onclick();
  assert.ok(find('Daily climb'), 'two quick taps did not quit');
  await press('Daily climb');

  t.mock.timers.tick(13000); // 10 seconds before the refresh, 3 while quitting, and 13 now
  assert.equal(heading(), 'Out of time', 'a refresh gave more time');
  for (let i = 4; i < 7; i++) {
    await press('Next prompt');
    answer(today[i], saved('tok-alphabet-daily').run.lit);
  }
  await press('See results');
  if (find('Maybe later')) await press('Maybe later'); // the first climb unlocks a climber
  assert.match(heading(), /^You climbed/);
  assert.equal(saved('tok-streak').total, 1);
  assert.deepEqual(saved('tok-recent'), today.map((p) => p.id), 'endless does not know which prompts you had');

  // Opening it again shows the result and doesn't start or count another climb.
  const result = heading();
  await press('Menu');
  await press('Daily climb');
  assert.equal(heading(), result);
  assert.equal(saved('tok-streak').total, 1);

  // The menu stays open overnight. The button must start the new day's climb.
  await press('Menu');
  assert.match(find('Daily climb').textContent, /Done today/);
  t.mock.timers.setTime(new Date(2026, 11, 17, 8).getTime());
  const oldButton = find('Daily climb');
  listeners.visibilitychange(); // the player comes back, so the menu is drawn again
  assert.doesNotMatch(find('Daily climb').textContent, /Done today/);
  oldButton.onclick(); // and a menu that was never drawn again works too
  await settle();
  assert.equal(heading(), dailyPrompts(prompts, '2026-12-17')[0].text);
});

test('an endless climb chases your best, and says when you beat it', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: new Date(2026, 11, 18, 12) });
  localStorage.setItem('tok-alphabet-best', '150');
  const [unseen, ...seen] = prompts.map((p) => p.id);
  localStorage.setItem('tok-recent', JSON.stringify(seen));
  await load();
  await press('Endless climb');
  assert.equal(heading(), prompts[0].text, 'the only prompt you never had does not come first');
  assert.deepEqual(saved('tok-recent'), [...seen, unseen]);
  assert.equal($('goal').textContent, '150 m to your best');
  const prompt = prompts.find((p) => p.text === heading());
  answer(prompt, '');
  assert.equal($('goal').textContent, 'New best!');
  const best = saved('tok-alphabet-best');
  for (let i = 0; i < 3; i++) {
    await press('Next prompt');
    t.mock.timers.tick(26000); // out of time
  }
  await press('See results');
  assert.match($('box').textContent, new RegExp(`beats your old best by ${(best - 150).toLocaleString()} m`));

  // The next climb is a short one.
  await press('Climb again');
  assert.equal($('goal').textContent, `${best.toLocaleString()} m to your best`);
  for (let i = 0; i < 3; i++) {
    if (i) await press('Next prompt');
    t.mock.timers.tick(26000);
  }
  await press('See results');
  assert.match($('box').textContent, new RegExp(`Your best is ${best.toLocaleString()} m higher`));
});

test('a party can be played, also when the phone slept through a round or the page was refreshed', async (t) => {
  const timers = (now) => t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now });
  timers(new Date(2026, 11, 17, 12));
  const pass = async (seconds) => { for (let i = 0; i < seconds; i++) { t.mock.timers.tick(1000); await settle(); } };
  t.after(() => { online = offline; });

  // The pretend database. The test moves the party along by changing `room`.
  const deal = prompts.slice(0, 7), room = { round: 0, startsIn: null, answered: false, mine: [], theirs: [], friend: false };
  const sent = [];
  online = (name, values) => {
    sent.push(name);
    if (name.startsWith('wrong_answers')) return [];
    if (name === 'party_create') { assert.equal(values.p_name, 'Maya'); assert.equal(values.p_game, 'climb'); return { code: 'KQXT' }; }
    if (name === 'party_start') room.startsIn = 5;
    if (name === 'party_answer') { room.answered = true; room.locked = values.p_answer; }
    if (name === 'party_leave') return null;
    if (!name.startsWith('party_')) return offline();
    const player = (seat, name, answers, answered) => ({ seat, name, skin: 'scarf', away: false, answered, answers });
    return { round: room.round, seat: 0, leader: 0, startsIn: room.startsIn,
      prompts: room.startsIn === null ? null : deal.map((p) => p.id),
      players: [player(0, 'Maya', room.mine, room.answered), ...(room.friend ? [player(1, 'Theo', room.theirs, false)] : [])] };
  };
  const total = () => scoreAll(room.mine, deal, loadPrompts(read('./prompts.json')).known).height;
  const shown = () => $('height').textContent;
  const metres = (n) => `${n.toLocaleString()} m`;

  await load();
  await press('Multiplayer');
  $('name').value = '';
  await press('Race');
  assert.match($('box').textContent, /First type your name/);
  assert.ok(!sent.includes('party_create'), 'a player without a name made a party');
  $('name').value = 'Maya';
  await press('Race');
  assert.equal(find('Start the game').disabled, true, 'a party of one can start');
  room.friend = true;
  await pass(1);
  assert.equal(find('Start the game').disabled, false);
  await press('Start the game');
  assert.match(heading(), /climbing with Theo/);
  await pass(5);

  answer(deal[0], '');
  await settle();
  assert.equal(room.locked, bestAnswer(deal[0], ''));
  // The phone sleeps through the results of round 0, and wakes up in the middle of round 1.
  Object.assign(room, { round: 1, startsIn: -5, answered: false, mine: [room.locked], theirs: [''] });
  await pass(2);
  assert.equal(heading(), deal[1].text);
  assert.ok(total() > 0);
  assert.equal(shown(), metres(total()), 'the height is behind after a round was slept through');
  // Round 1 is a miss, so nothing climbs.
  Object.assign(room, { round: 2, startsIn: 8, mine: [room.locked, ''], theirs: ['', ''] });
  await pass(2);
  assert.equal(heading(), 'Nobody climbs this time');
  assert.equal(shown(), metres(total()));

  // A refresh leads straight back to the party, at the same height, also when the internet was gone for a while.
  const now = Date.now(), reply = online;
  t.mock.timers.reset();
  timers(now);
  room.startsIn = -1;
  online = (name, values) => (name === 'party_state' ? offline() : reply(name, values));
  await load();
  await pass(2);
  const leave = find('Leave');
  assert.match($('box').textContent, /Trying to reach your party/);
  await pass(3);
  assert.equal(find('Leave'), leave, 'the screen is drawn again after every try');
  online = reply;
  await pass(1);
  assert.equal(heading(), deal[2].text);
  assert.equal(shown(), metres(total()));

  const { lit } = scoreAll(room.mine, deal, new Set());
  const rest = deal.slice(2).map((p, i) => (i ? '' : bestAnswer(p, lit)));
  Object.assign(room, { round: 7, startsIn: 8, mine: [...room.mine, ...rest], theirs: Array(7).fill('') });
  await pass(1);
  await press('See results');
  assert.equal(heading(), `You win by ${metres(total())}`);
  assert.equal(JSON.parse(sessionStorage.getItem('tok-party')), null);
  t.mock.timers.reset();
});

test('climbathon: only your turn counts, repeats are refused, and three misses end it', async (t) => {
  const timers = (now) => t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now });
  timers(new Date(2026, 11, 17, 12));
  const pass = async (seconds) => { for (let i = 0; i < seconds * 10; i++) { t.mock.timers.tick(100); await settle(); } };
  t.after(() => { online = offline; });
  sessionStorage.setItem('tok-party', 'null');
  localStorage.setItem('tok-recent', '[]');

  const deal = prompts.slice(0, 12), room = { round: 0, up: null, startsIn: null, typing: '', turns: [], typed: [] };
  online = (name, values) => {
    if (name.startsWith('wrong_answers')) return [];
    if (room.isDown) return offline();
    if (name === 'party_create') { assert.equal(values.p_game, 'potato'); assert.equal(values.p_prompts.length, 12); return { code: 'KQXT' }; }
    if (name === 'party_start') Object.assign(room, { up: 1, startsIn: 5 });
    if (name === 'party_state' && values.p_typing != null) room.typed.push(values.p_typing);
    if (name === 'potato_answer') {
      assert.deepEqual([values.p_round, room.up], [room.round, 0]);
      room.turns.push({ round: room.round, seat: 0, answer: values.p_answer, hit: values.p_hit });
      Object.assign(room, { round: room.round + 1, up: 1, startsIn: 5 });
    }
    if (name === 'party_leave') return null;
    if (!name.startsWith('party_') && name !== 'potato_answer') return offline();
    const player = (seat, name) => ({ seat, name, skin: 'scarf', away: false, left: false, answered: false, answers: [] });
    return { game: 'potato', round: room.round, seat: 0, leader: 0, up: room.up, typing: room.typing, startsIn: room.startsIn, turns: [...room.turns],
      prompts: room.startsIn === null ? null : deal.map((p) => p.id), players: [player(0, 'Maya'), player(1, 'Theo')] };
  };
  // Theo answers, and then it is Maya's turn in the same round.
  const theo = (answer) => {
    room.turns.push({ round: room.round, seat: 1, answer, hit: answer !== '' });
    Object.assign(room, { up: 0, startsIn: 2.5 });
  };
  const type = (text) => { $('answer').value = text; $('answer').oninput(); };
  const send = async (text) => {
    type(text);
    $('box').all().find((node) => node.tag === 'form').onsubmit({ preventDefault() {} });
    await settle();
  };
  const text = () => $('box').textContent;

  await load();
  await press('Multiplayer');
  $('name').value = 'Maya';
  await press('Climbathon');
  assert.match(text(), /Three misses/);
  await press('Start the game');
  await pass(1);
  const box = $('answer');
  assert.equal(heading(), deal[0].text);
  assert.match(text(), /Theo is up/);
  const first = bestAnswer(deal[0], '');
  await send(first);
  assert.match(text(), /Not yet! Theo is up/);
  assert.equal(room.turns.length, 0, 'you answered on the turn of somebody else');

  theo(first);
  await pass(3);
  assert.match(text(), /Your turn/);
  assert.equal(box, $('answer'), 'a new answer box would close the keyboard of a phone');
  room.isDown = true;
  await pass(3);
  assert.match(text(), /Connection lost/);
  room.isDown = false;
  await pass(1);
  assert.match(text(), /Your turn/, 'it still says the connection is lost');
  await send(first);
  assert.match(text(), /already said/);
  assert.equal(room.turns.length, 1, 'a repeat was sent');
  const second = deal[0].answers.find((a) => !a.spellings.includes(first) && freshLetters(a.spellings[0], '')).spellings[0];
  await send(second);
  assert.deepEqual(room.turns[1], { round: 0, seat: 0, answer: second, hit: true });
  assert.ok(room.typed.length > 0, 'the others can not see what you type');
  await pass(2);
  assert.equal(heading(), deal[1].text);
  assert.equal($('height').textContent, '3 lives');

  // The clock runs out three times. After the first, a refresh leads back to the same game.
  for (let i = 1; i <= 3; i++) {
    theo(i === 2 ? 'you are stupid' : bestAnswer(deal[i], '')); // a cheat can send anything
    await pass(1);
    if (i === 2) assert.match($('tags').textContent, /\?\?\?/);
    assert.doesNotMatch($('tags').textContent, /stupid/);
    await pass(15);
    assert.equal(room.turns.length, 2 + i * 2, 'the time ran out without a miss');
    assert.deepEqual(room.turns.at(-1), { round: i, seat: 0, answer: '', hit: false });
    if (i === 3) break;
    await pass(1);
    assert.equal($('height').textContent, i === 1 ? '2 lives' : '1 life');
    if (i > 1) continue;
    const now = Date.now();
    t.mock.timers.reset();
    timers(now);
    await load();
    await pass(1);
    assert.equal(heading(), deal[2].text);
    assert.equal($('height').textContent, '2 lives');
  }
  room.up = null;
  await pass(6);
  assert.equal(heading(), 'Theo wins!');
  assert.match(text(), /Fell in round 4/);
  assert.deepEqual(saved('tok-recent'), deal.slice(0, 5).map((p) => p.id), 'endless does not know the prompts of a party'); // the fifth came up as Maya fell
  assert.equal(JSON.parse(sessionStorage.getItem('tok-party')), null);
  t.mock.timers.reset();
});

test('profiles: signing in keeps today\'s climb, guests don\'t mix in, and signing out loses nothing', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: new Date(2026, 11, 22, 12) });
  t.after(() => { online = offline; });
  define('localStorage', notebook());
  const code = 'ab'.repeat(16), fox = { name: 'Fox', climbs: 14, streak: 3, day: '2026-12-21', skin: 'golden', best: 900 };
  const scores = [], names = [];
  online = (name, values) => { // the pretend database follows leaderboard.sql
    if (name.startsWith('wrong_answers')) return [];
    if (name === 'leaderboard_join') { names.push(values.p_name); return { ticket: values.p_ticket }; }
    if (name === 'leaderboard_submit') { scores.push([values.p_day, values.p_height]); return { top: [], me: null }; }
    if (name !== 'player_sync') return offline();
    if (values.p_ticket !== code) return { error: 'unknown' };
    if (values.p_climbs > fox.climbs || (values.p_climbs === fox.climbs && values.p_day > fox.day)) {
      Object.assign(fox, { climbs: values.p_climbs, streak: values.p_streak, day: values.p_day });
    }
    if (values.p_skin) fox.skin = values.p_skin;
    return { ...fox };
  };
  const submit = async () => { $('box').all().find((node) => node.tag === 'form').onsubmit({ preventDefault() {} }); await settle(); };

  // A guest with a higher endless best finishes today's climb, and then Fox signs in.
  localStorage.setItem('tok-alphabet-best', '5000');
  localStorage.setItem('tok-streak', JSON.stringify({ count: 1, total: 20, date: '2026-12-22' }));
  localStorage.setItem('tok-alphabet-daily', JSON.stringify({ date: '2026-12-22', run: { mode: 'daily', date: '2026-12-22', done: true, height: 700, results: [] } }));
  await load();
  await press('Leaderboard');
  $('name').value = code; // in the wrong box
  await submit();
  assert.equal($('profile')?.value, code, 'a profile code was not recognised');
  await submit();
  assert.deepEqual(names, [], 'a profile code became a public name');
  assert.equal(saved('tok-player').name, 'Fox');
  assert.deepEqual([saved('tok-streak').total, saved('tok-streak').count], [15, 4], 'today\'s climb was lost, or the guest\'s were added');
  assert.deepEqual([fox.climbs, fox.streak, fox.day], [15, 4, '2026-12-22']);
  assert.equal(saved('tok-alphabet-best'), 900, 'the best of a guest went to Fox');
  assert.equal(saved('tok-skin'), 'golden');

  // Without internet nobody is signed out, because their progress might not be saved.
  localStorage.setItem('tok-alphabet-best', '1200');
  localStorage.setItem('tok-streak', JSON.stringify({ count: 5, total: 16, date: '2026-12-22' })); // not online yet
  await press('Profile code');
  const back = online;
  online = offline;
  await press('Sign out');
  assert.equal(saved('tok-player').name, 'Fox', 'one tap signed out');
  await press('I saved my code');
  assert.equal(saved('tok-player').name, 'Fox');
  assert.match($('box').textContent, /needs the internet/);
  online = back;
  await press('I saved my code');
  assert.deepEqual(scores, [[null, 1200], ['2026-12-22', 700]]);
  assert.deepEqual([fox.climbs, fox.streak], [16, 5], 'signing out threw climbs away');
  for (const key of ['tok-player', 'tok-streak', 'tok-alphabet-best', 'tok-alphabet-daily', 'tok-skin']) assert.equal(saved(key), null, key);
  assert.ok(find('Daily climb'));

  // Signing back in works on one reply: if the connection drops right after it, nothing is half done.
  localStorage.setItem('tok-streak', JSON.stringify({ count: 1, total: 20, date: '2026-12-21' }));
  let replies = 1;
  online = (name, values) => (name === 'player_sync' && !replies-- ? offline() : back(name, values));
  await press('Leaderboard');
  $('name').value = code;
  await submit();
  await submit();
  assert.equal(saved('tok-player')?.name, 'Fox', 'the progress was replaced, but nobody is signed in');
  assert.equal(saved('tok-streak').total, 16);

  // An unfinished climb is lost by signing out, so it says so. A finished one has nothing to warn about.
  const climb = (done) => localStorage.setItem('tok-alphabet-daily', JSON.stringify({ date: '2026-12-22', run: { date: '2026-12-22', done, height: 700, results: [] } }));
  climb(false);
  await press('Profile code');
  assert.match($('box').textContent, /starts again/);
  climb(true);
  await press('Back');
  await press('Profile code');
  assert.doesNotMatch($('box').textContent, /starts again/);

  // The database refuses the daily score when this device's date is wrong. That must not keep anyone signed in.
  online = (name, values) => (name === 'leaderboard_submit' && values.p_day ? { refused: true } : back(name, values));
  await press('Sign out');
  await press('I saved my code');
  assert.equal(saved('tok-player'), null, 'a wrong date blocks signing out');

  // A profile without any progress takes over what the guest did.
  Object.assign(fox, { climbs: 0, streak: 0, day: null, skin: null, best: 0 });
  localStorage.setItem('tok-streak', JSON.stringify({ count: 1, total: 2, date: '2026-12-21' }));
  online = back;
  await press('Leaderboard');
  $('name').value = code;
  await submit();
  await submit();
  assert.deepEqual([saved('tok-streak')?.total, fox.climbs], [2, 2], 'an empty profile wiped the progress of a guest');

  // A reply that comes in after signing out must not sign them in again.
  let arrive;
  online = (name, values) => {
    online = back;
    return new Promise((done) => { arrive = () => done(back(name, values)); });
  };
  await press('Back');
  await press('Customize');
  await press('Red Scarf'); // which is saved online
  await press('My profile code');
  await press('Sign out');
  await press('I saved my code');
  assert.equal(saved('tok-player'), null);
  arrive();
  await settle();
  assert.deepEqual([saved('tok-player'), saved('tok-streak')], [null, null], 'a late reply signed them in again');
});

test('slow internet: a climb can start without the rare answers', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: new Date(2026, 11, 24, 12) });
  t.after(() => { rareAnswers = () => read('extras.json'); });
  define('localStorage', notebook());
  const today = dailyPrompts(prompts, '2026-12-24');
  rareAnswers = offline;
  await load();
  await press('Daily climb');
  assert.match($('box').textContent, /couldn’t be downloaded/);
  await press('Play without rare answers');
  answer(today[0], '');
  await press('Next prompt');

  // Or while they are still on their way. When they arrive, the climb just goes on.
  let arrive;
  rareAnswers = () => new Promise((done) => { arrive = () => done(read('extras.json')); });
  await load();
  await press('Daily climb');
  t.mock.timers.tick(100);
  await press('Play without rare answers');
  const { known } = loadPrompts(read('prompts.json')), reported = [];
  const rare = read('extras.json')[today[1].id].split(',').find((word) => !findAnswer(word, today[1], known));
  online = (name, values) => { if (name === 'record_wrong') reported.push(values.p_guess); return offline(); };
  t.after(() => { online = offline; });
  for (const guess of [rare, 'qqqq']) {
    $('answer').value = guess;
    $('box').all().find((node) => node.tag === 'form').onsubmit({ preventDefault() {} });
  }
  answer(today[1], saved('tok-alphabet-daily').run.lit);
  const shown = heading();
  arrive();
  await settle();
  assert.equal(heading(), shown, 'the climb started again');
  assert.deepEqual(reported, ['qqqq'], 'a right rare answer was reported as wrong');
});

test('a username can be changed in Customize, but not to one that is taken', async () => {
  define('localStorage', notebook());
  const mine = 'cd'.repeat(16), names = new Map([['fox', mine], ['owl.1', 'ef'.repeat(16)]]); // the pretend database
  online = (name, values) => {
    if (name.startsWith('wrong_answers')) return [];
    const current = () => [...names].find(([, ticket]) => ticket === values.p_ticket)[0];
    if (name === 'player_sync') return { name: current(), climbs: 0, streak: 0, day: null, skin: null, best: 0 };
    if (name !== 'leaderboard_join') return offline();
    if ((names.get(values.p_name) ?? values.p_ticket) !== values.p_ticket) return { error: 'taken' };
    names.delete(current());
    names.set(values.p_name, values.p_ticket);
    return { ticket: values.p_ticket };
  };
  localStorage.setItem('tok-player', JSON.stringify({ name: 'fox', ticket: mine, skin: null }));
  localStorage.setItem('tok-party-name', '"fox"');
  const rename = async (name) => {
    $('name').value = name;
    $('box').all().find((node) => node.tag === 'form').onsubmit({ preventDefault() {} });
    await settle();
  };
  await load();
  await press('Customize');
  await press('Change username');
  assert.equal($('name').value, 'fox');
  for (const bad of ['', 'two words', 'a'.repeat(16), mine]) {
    await rename(bad);
    assert.match($('box').textContent, /Use 1 to 15 letters/);
  }
  await rename('owl.1');
  assert.match($('box').textContent, /already has that name/);
  const back = online;
  online = offline;
  await rename('Mr.Fox?');
  assert.match($('box').textContent, /couldn’t reach/);
  assert.equal(saved('tok-player').name, 'fox');
  online = back;
  await rename('Mr.Fox?');
  assert.match($('box').textContent, /Signed in as Mr\.Fox\?/);
  assert.deepEqual([saved('tok-player').name, saved('tok-player').ticket, saved('tok-party-name')], ['Mr.Fox?', mine, 'Mr.Fox?']);
  assert.deepEqual([...names.keys()], ['owl.1', 'Mr.Fox?']);
  online = offline;
});

test('a prompt you can not win with your last letter is replaced, and a refresh keeps the new one', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: new Date(2026, 11, 23, 12) });
  define('localStorage', notebook());
  const today = dailyPrompts(prompts, '2026-12-23');
  const has = (prompt, letter) => prompt.answers.some((a) => a.spellings[0].includes(letter));
  const impossible = prompts.find((prompt) => !has(prompt, 'q'));
  const ids = [impossible, ...today.filter((prompt) => prompt !== impossible)].slice(0, 7).map((prompt) => prompt.id);
  localStorage.setItem('tok-alphabet-daily', JSON.stringify({ date: '2026-12-23', run: { mode: 'daily', date: '2026-12-23', ids, results: [], height: 0, misses: 0, lit: 'abcdefghijklmnoprstuvwxyz', end: 0, done: false } }));
  await load();
  await press('Daily climb');
  const shown = heading(), prompt = prompts.find((other) => other.text === shown);
  assert.notEqual(shown, impossible.text);
  assert.ok(has(prompt, 'q'), shown);
  assert.equal(saved('tok-alphabet-daily').run.ids[0], prompt.id);
  await load();
  await press('Daily climb');
  assert.equal(heading(), shown);
  answer(prompt, 'abcdefghijklmnoprstuvwxyz');
  assert.match($('box').textContent, /lit your last letter/);
});

test('both party games replace a prompt that someone can not win', async (t) => {
  t.after(() => { online = offline; });
  // Maya lights every letter except q in six rounds, and then a prompt without any q comes up.
  const fresh = (answer, lit) => new Set([...answer].filter((c) => /[a-z]/.test(c) && !lit.includes(c))).size;
  const ways = (prompt, lit) => prompt.answers.filter((a) => fresh(a.spellings[0], lit)).length;
  const deal = [], said = [];
  let lit = '';
  while (deal.length < 6) {
    const [prompt, word] = prompts.filter((p) => !deal.includes(p))
      .flatMap((p) => p.answers.filter((a) => !a.spellings[0].includes('q')).map((a) => [p, a.spellings[0]]))
      .reduce((best, next) => (fresh(next[1], lit) > fresh(best[1], lit) ? next : best));
    deal.push(prompt);
    said.push(word);
    lit = [...new Set(lit + word.replace(/[^a-z]/g, ''))].join('');
  }
  const impossible = prompts.find((p) => !deal.includes(p) && !ways(p, lit));
  deal.push(impossible);

  for (const [game, need] of [['climb', 1], ['potato', 2]]) {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: new Date(2026, 11, 17, 12) });
    sessionStorage.setItem('tok-party', 'null');
    let begun = false;
    online = (name) => {
      if (name.startsWith('wrong_answers')) return [];
      if (name === 'party_create') return { code: 'KQXT' };
      if (name === 'party_start') begun = true;
      if (name === 'party_leave') return null;
      if (!name.startsWith('party_')) return offline();
      const player = (seat, name, answers) => ({ seat, name, skin: 'scarf', away: false, left: false, answered: false, answers: begun ? answers : [] });
      return { game, round: begun ? 6 : 0, seat: 0, leader: 0, up: begun ? 0 : null, typing: '', startsIn: begun ? -1 : null,
        turns: begun ? said.map((answer, round) => ({ round, seat: 0, answer, hit: true })) : [],
        prompts: begun ? deal.map((p) => p.id) : null, players: [player(0, 'Maya', said), player(1, 'Theo', said.map(() => ''))] };
    };
    await load();
    await press('Multiplayer');
    $('name').value = 'Maya';
    await press(game === 'climb' ? 'Race' : 'Climbathon');
    await press('Start the game');
    for (let i = 0; i < 30; i++) { t.mock.timers.tick(100); await settle(); }
    const prompt = prompts.find((p) => p.text === heading());
    assert.ok(prompt, `${game}: no prompt but "${heading()}"`);
    assert.notEqual(prompt, impossible);
    assert.ok(ways(prompt, lit) >= need, `${game}: ${prompt.text}`);
    t.mock.timers.reset();
  }
});
