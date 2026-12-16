// Run with:  node --test
// Plays every skin's jump and landing on a pretend canvas. It can't tell whether the result
// looks good, but it fails if the game would not start, crashes, or draws at a broken position.
import test from 'node:test';
import assert from 'node:assert/strict';

let nextFrame;
let drawn = 0;
// Accepts every drawing command and checks that its numbers are real ones.
const pen = new Proxy({}, {
  get: (_, name) => (...values) => {
    for (const value of values) if (typeof value === 'number') assert.ok(Number.isFinite(value), `${name}(${values})`);
    drawn++;
    if (name === 'createImageData') return { data: new Uint8ClampedArray(values[0] * values[1] * 4) };
    if (name === 'createPattern') return {};
    if (name.endsWith('Gradient')) return { addColorStop() {} };
  },
  set: (_, name, value) => { assert.ok(value !== undefined && !Number.isNaN(value), name); return true; },
});
const canvas = () => ({ clientWidth: 390, clientHeight: 664, width: 0, height: 0, getContext: () => pen });
globalThis.document = { getElementById: canvas, createElement: canvas };
globalThis.matchMedia = () => ({ matches: false });
globalThis.addEventListener = () => {};
globalThis.requestAnimationFrame = (frame) => { nextFrame = frame; };

const art = await import('./art.js');
const { SKINS } = await import('./skins.js');

let clock = 0;
const play = (seconds) => { for (let i = 0; i < seconds * 30; i++) nextFrame(clock += 1000 / 30); };

test('every skin can stand, jump and land, as you and as your rival', () => {
  for (const { id } of SKINS) {
    assert.equal(art.wearSkin(id), id);
    art.dressRival(id);
    art.resetScene({ hasRival: true });
    let landed = 0;
    for (const height of [300, 1500, 6500]) {
      art.climbTo(height, 5, () => landed++);
      art.setRival(height + 100);
      play(3);
    }
    art.slip();
    play(1);
    assert.equal(landed, 3, id);
  }
  assert.ok(drawn > 1000);
});

test('a quick player finishes the last jump at once, and endless trees keep growing', () => {
  art.resetScene({ isEndless: true });
  let landed = 0;
  for (let height = 1000; height <= 30000; height += 1000) art.climbTo(height, 0, () => landed++);
  assert.equal(landed, 29);
  play(3);
  assert.equal(landed, 30);
});

test('an unknown skin becomes the red scarf, and harder skins come later', () => {
  assert.equal(art.wearSkin('no-such-skin'), 'scarf');
  assert.equal(new Set(SKINS.map((skin) => skin.id)).size, SKINS.length);
  for (let i = 1; i < SKINS.length; i++) assert.ok(SKINS[i].climbs > SKINS[i - 1].climbs);
  for (const skin of SKINS) assert.match(skin.id, /^[a-z]{1,20}$/); // what the database accepts
});
