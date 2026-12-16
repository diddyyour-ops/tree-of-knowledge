// Run with:  node --test
// Plays a daily climb and a party in main.js on a pretend page, because that is where saving, quitting,
// the change of day and the party's steps happen. The page has only the parts main.js uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dailyPrompts, bestAnswer, loadPrompts, scoreAll } from './rules.js';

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
  before(node) { node.parent = this.parent; this.parent.children.push(node); }
  get isConnected() { return this === document.body || Boolean(this.parent?.isConnected); }
  all() { return this.children.flatMap((child) => (child instanceof Element ? [child, ...child.all()] : [])); }
  querySelector(name) { return this.all().find((node) => node.classList.contains(name.slice(1))) ?? null; } // only '.name'
  getContext() { return pen; }
  getBoundingClientRect() { return { top: 300, bottom: 600 }; }
  setAttribute() {}
  focus() {}
  select() {}
}

const IDS = ['scene', 'hud', 'height', 'progress', 'quit', 'sound', 'zone', 'cheer', 'title', 'box'];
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
define('fetch', async (address, options) => {
  const reply = address.endsWith('.json') ? read(address) : online(address.split('/').pop(), options.body && JSON.parse(options.body));
  return { ok: true, status: 200, json: async () => reply };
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

  t.mock.timers.tick(26000); // the clock runs out
  assert.equal(heading(), 'Out of time');
  for (let i = 4; i < 7; i++) {
    await press('Next prompt');
    answer(today[i], saved('tok-alphabet-daily').run.lit);
  }
  await press('See results');
  if (find('Maybe later')) await press('Maybe later'); // the first climb unlocks a climber
  assert.match(heading(), /^You climbed/);
  assert.equal(saved('tok-streak').total, 1);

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
    if (name === 'party_create') { assert.equal(values.p_name, 'Maya'); return { code: 'KQXT' }; }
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
  await press('Create a party');
  assert.match($('box').textContent, /First type your name/);
  assert.ok(!sent.includes('party_create'), 'a player without a name made a party');
  $('name').value = 'Maya';
  await press('Create a party');
  assert.equal(find('Start the climb').disabled, true, 'a party of one can start');
  room.friend = true;
  await pass(1);
  assert.equal(find('Start the climb').disabled, false);
  await press('Start the climb');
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

  // A refresh leads straight back to the party, at the same height.
  const now = Date.now();
  t.mock.timers.reset();
  timers(now);
  room.startsIn = -1;
  await load();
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
