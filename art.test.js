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
    for (const value of values) if (typeof value === 'number' && !Number.isFinite(value)) assert.fail(`${name}(${values})`);
    drawn++;
    if (name === 'createImageData') return { data: new Uint8ClampedArray(values[0] * values[1] * 4) };
    if (name === 'createPattern') return {};
    if (name.endsWith('Gradient')) return { addColorStop() {} };
  },
  set: (_, name, value) => { assert.ok(value !== undefined && !Number.isNaN(value), name); return true; },
});
const canvas = () => ({ clientWidth: 390, clientHeight: 664, width: 0, height: 0, getContext: () => pen });
const screen = canvas();
let turnPhone; // what the game does when the size changes
globalThis.document = { getElementById: () => screen, createElement: canvas };
globalThis.matchMedia = () => ({ matches: false });
globalThis.addEventListener = (name, action) => { if (name === 'resize') turnPhone = action; };
globalThis.requestAnimationFrame = (frame) => { nextFrame = frame; };

const art = await import('./art.js');
const { SKINS, SEAT_COLORS } = await import('./skins.js');
const { ZONES } = await import('./rules.js');

let clock = 0;
const play = (seconds) => { for (let i = 0; i < seconds * 20; i++) nextFrame(clock += 1000 / 20); }; // the game runs slower below 20 a second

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

test('climbathon: 2 to 5 players of every skin jump, miss and fall off the cliff, also while the phone turns', () => {
  const node = () => ({ style: {}, offsetWidth: 60, offsetHeight: 20 });
  for (const { id } of SKINS) {
    art.wearSkin(id);
    for (const count of id === SKINS[0].id ? [2, 5] : [5]) {
      const players = SEAT_COLORS.slice(0, count).map((colors, i) => ({ skin: id, colors, isYou: i === 1, steps: 0, lives: 3, tag: node(), bubble: node() }));
      art.startCliff(players);
      let landed = 0, fallen = 0;
      for (let lane = 0; lane < count; lane++) {
        art.setTurn(lane);
        art.hop(lane, 1, 3, () => landed++);
        Object.assign(screen, lane % 2 ? { clientWidth: 390, clientHeight: 664 } : { clientWidth: 664, clientHeight: 390 });
        turnPhone();
        play(3);
      }
      assert.equal(landed, count, id);
      // Everyone stands in their own lane, at the same height.
      const places = players.map(({ tag }) => tag.style.transform.match(/-?\d+/g).map(Number));
      for (let i = 1; i < count; i++) assert.ok(places[i][0] > places[i - 1][0], `${id}: ${places}`);
      assert.equal(new Set(places.map(([, top]) => top)).size, 1, id);
      for (const [left, top] of places) assert.ok(left >= 0 && left <= 604 && top > 0 && top < 664, `${id}: ${places}`);
      art.loseLife(0, 2);
      play(1);
      art.loseLife(1, 0, () => fallen++);
      play(4);
      assert.equal(fallen, 1, id);
      art.dropOff(0);
      play(4);
    }
  }
  Object.assign(screen, { clientWidth: 390, clientHeight: 664 });
  turnPhone();
  // A profile that arrives late may ask for another map. It has to wait until the cliff is gone.
  const { paintChunk } = art.MAPS[0];
  let trees = 0;
  art.MAPS[0].paintChunk = (...values) => { trees++; return paintChunk(...values); };
  art.travelTo('mountain');
  art.travelTo('tree');
  play(0.5);
  assert.equal(trees, 0, 'the mountain turned into the tree');
  art.resetScene(); // and back to the normal tree
  play(0.5);
  assert.ok(trees > 0);
  art.MAPS[0].paintChunk = paintChunk;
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
  for (let i = 1; i < SKINS.length; i++) assert.ok(SKINS[i].climbs >= SKINS[i - 1].climbs);
  for (const skin of SKINS) assert.match(skin.id, /^[a-z]{1,20}$/); // what the database accepts
});

test('every map has its own background sounds, which stop when you mute the game or look away', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const playing = new Set(); // what has started and was not told to stop
  let notes = 0;
  const real = (...values) => values.forEach((value) => assert.ok(Number.isFinite(value) && value >= 0, `a sound got ${value}`));
  const knob = () => ({ value: 0, setValueAtTime: real, linearRampToValueAtTime: real, setTargetAtTime: real,
    exponentialRampToValueAtTime: (value, at) => { real(value, at); assert.ok(value > 0); } });
  class Box { // any part of Web Audio
    constructor(_, options = {}) {
      for (const value of Object.values(options)) if (typeof value === 'number') assert.ok(Number.isFinite(value));
      Object.assign(this, { gain: knob(), frequency: knob() });
    }
    connect(next) { return next; }
    start() { playing.add(this); notes++; }
    stop() { playing.delete(this); }
  }
  const names = ['GainNode', 'DynamicsCompressorNode', 'DelayNode', 'BiquadFilterNode', 'OscillatorNode', 'AudioBufferSourceNode'];
  for (const name of names) globalThis[name] = Box;
  let phone;
  globalThis.AudioContext = class {
    constructor() { phone = this; Object.assign(this, { state: 'running', currentTime: 0, sampleRate: 100 }); }
    createBuffer(_, length) { return { getChannelData: () => new Float32Array(length) }; }
    resume() {}
  };
  try {
    const sound = await import('./sound.js?loud');
    sound.background('tree');
    assert.equal(playing.size, 0, 'a sound before the first click');
    sound.click();
    assert.ok(playing.size > 0);
    const sets = art.MAPS.map(({ id }) => {
      sound.background(id);
      const before = notes, bed = [...playing];
      sound.background(id); // opening the menu again must not start it again
      assert.deepEqual([...playing], bed, id);
      for (let i = 0; i < 120; i++) t.mock.timers.tick(1000);
      assert.ok(notes > before + 20, `${id} is too quiet`);
      assert.equal(playing.size, bed.length, `${id} has sounds that never end`);
      return bed;
    });
    assert.equal(new Set(sets.flat()).size, sets.flat().length, 'the last map went on playing');
    for (const [stop, go] of [[sound.toggleMute, sound.toggleMute], [() => sound.pause(true), () => sound.pause(false)]]) {
      stop();
      const before = notes;
      t.mock.timers.tick(60000);
      assert.deepEqual([playing.size, notes], [0, before]);
      go();
      assert.ok(playing.size > 0);
    }
    sound.background(null); // so that only the music makes notes
    let planned = notes;
    const isPlaying = () => { // two bars of music, while the clock of the sound goes on
      planned = notes;
      for (let i = 0; i < 7; i++) { phone.currentTime++; t.mock.timers.tick(1000); }
      return notes > planned + 15; // even without the drums
    };
    assert.ok(!isPlaying(), 'music without a menu');
    sound.music(true);
    for (let i = 0; i < 20; i++) assert.ok(isPlaying(), 'the music stopped by itself');
    sound.toggleMute();
    assert.ok(!isPlaying(), 'music while muted');
    sound.toggleMute();
    assert.ok(isPlaying());
    sound.music(false); // a climb starts
    assert.ok(!isPlaying(), 'music during a climb');
    sound.background('tree');
    phone.state = 'interrupted'; // a phone call
    const before = notes;
    for (let i = 0; i < 60; i++) t.mock.timers.tick(1000);
    assert.equal(notes, before, 'sounds piled up during a phone call');
  } finally {
    for (const name of [...names, 'AudioContext']) delete globalThis[name];
  }
});
