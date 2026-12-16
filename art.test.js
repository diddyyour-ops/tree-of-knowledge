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
const { SKINS, SEAT_COLORS } = await import('./skins.js');
const { ZONES } = await import('./rules.js');

let clock = 0;
const play = (seconds) => { for (let i = 0; i < seconds * 30; i++) nextFrame(clock += 1000 / 30); };

// What main.js passes in for `count` rivals who all wear the same skin.
const rivals = (count, skin) => SEAT_COLORS.slice(0, count)
  .map((colors) => ({ skin, colors, tag: { style: {}, offsetWidth: 60, offsetHeight: 20 } }));

test('every skin can stand, jump and land, as you and as four rivals', () => {
  for (const { id } of SKINS) {
    assert.equal(art.wearSkin(id), id);
    const party = rivals(4, id);
    art.resetScene({ rivals: party });
    let landed = 0;
    for (const height of [300, 1500, 6500]) {
      art.climbTo(height, 5, () => landed++);
      for (let i = 0; i < 4; i++) art.setRival(i, height + 100);
      play(3);
    }
    art.slip();
    play(1);
    assert.equal(landed, 3, id);
    // Rivals at the same height: every name can still be read.
    assert.equal(new Set(party.map(({ tag }) => tag.style.transform)).size, 4, id);
    for (const { tag } of party) assert.doesNotMatch(tag.style.transform, /NaN/);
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

test('every skin falls to the ground once after the last slip, from any height', () => {
  for (const { id } of SKINS) {
    art.wearSkin(id);
    for (const height of [0, 3000, 100000]) {
      art.resetScene({ isEndless: true });
      let falls = 0;
      if (height) art.climbTo(height, 0); // still in the air when the fall starts
      art.fall(() => falls++);
      play(1.5);
      assert.equal(falls, 0, `${id} hit the ground too early`);
      play(2);
      assert.equal(falls, 1, `${id} from ${height}`);
    }
  }
  art.resetScene({ isEndless: true }); // "Climb again" in the middle of a fall
  art.fall(() => assert.fail('an old fall went on in a new climb'));
  play(1);
  art.resetScene({ isEndless: true });
  play(2);
});

test('every map can be climbed to the top, fallen down and swapped in the middle of a climb', () => {
  for (const { id, zones } of art.MAPS) {
    assert.equal(zones.length, ZONES.length, id);
    assert.ok(art.mapPicture(art.MAPS.find((map) => map.id === id)));
    for (const isEndless of [false, true]) {
      art.travelTo(id);
      art.resetScene({ isEndless, rivals: isEndless ? [] : rivals(1, 'scarf') });
      for (let height = 400; height <= 7000; height += 600) { // ledges, roofs and the summit
        art.climbTo(height, 2);
        if (!isEndless) art.setRival(0, height);
        play(1.5);
      }
      if (isEndless) art.fall();
      art.travelTo(id === 'tree' ? 'mountain' : 'tree');
      play(2.5);
    }
  }
  assert.equal(art.travelTo('no-such-map'), 'tree');
});

test('without Web Audio the game stays silent instead of crashing', async () => {
  const sound = await import('./sound.js'); // Node has no Web Audio either
  assert.equal(typeof AudioContext, 'undefined');
  sound.click();
  assert.equal(sound.isMuted(), true);
  sound.toggleMute(); // "Sound on" can't work, so it goes back to off
  assert.equal(sound.isMuted(), true);
  sound.land(5, true);
});

test('on the menu the climber stands where the page says, also while the box changes size', () => {
  let top = 250;
  art.resetScene();
  art.standOn(() => top);
  for (const { id } of art.MAPS) { art.travelTo(id); play(0.5); }
  top = null;
  play(0.5);
  top = -80; // pushed off the screen by a keyboard
  play(0.5);
  art.standOn(null);
  play(0.5);
});

test('an unknown skin becomes the red scarf, and harder skins come later', () => {
  assert.equal(art.wearSkin('no-such-skin'), 'scarf');
  assert.equal(new Set(SKINS.map((skin) => skin.id)).size, SKINS.length);
  for (let i = 1; i < SKINS.length; i++) assert.ok(SKINS[i].climbs > SKINS[i - 1].climbs);
  for (const skin of SKINS) assert.match(skin.id, /^[a-z]{1,20}$/); // what the database accepts
});
