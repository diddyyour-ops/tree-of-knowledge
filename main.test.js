// Run with:  node --test
// Plays a daily climb in main.js on a pretend page, because that is where saving, quitting and the
// change of day happen. The page has only the parts main.js uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dailyPrompts, bestAnswer, loadPrompts } from './rules.js';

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
  get isConnected() { return this === document.body || Boolean(this.parent?.isConnected); }
  all() { return this.children.flatMap((child) => (child instanceof Element ? [child, ...child.all()] : [])); }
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
// The answers load, and everything online fails, as it does without internet.
define('fetch', async (address) => {
  if (!address.endsWith('.json')) throw new Error('offline');
  return { ok: true, status: 200, json: async () => read(address) };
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
