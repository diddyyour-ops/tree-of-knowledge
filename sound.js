// sound.js: every sound is made from scratch with the browser's Web Audio tools,
// so there are no audio files to load.
//
// Web Audio works like guitar pedals: a sound source is plugged into a volume knob, which is
// plugged into the next box, and the last box is plugged into the speakers.

let audio = null; // browsers only allow sound after the player has clicked or typed
let master;       // the main volume knob: every sound goes through it
let out;          // what the sounds made right now are plugged into: `master`, or the knob of the music
let echo;         // sounds sent in here come back a few times, quieter each time
let hiss;         // five seconds of random noise, the raw material for whooshes, crashes, wind and rain
const QUIET = 0.5; // how loud the background is: the ticking clock must stay easy to hear
let loudness = 1;  // of the sounds made right now
let muted = false;
try { muted = localStorage.getItem('tok-muted') === 'yes'; } catch { /* sound stays on */ }

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem('tok-muted', muted ? 'yes' : 'no'); } catch { /* not saved */ }
  if (master) master.gain.value = muted ? 0 : 1; // also cuts off a fanfare that is still playing
  if (!muted) click();
  playBackground();
  playMusic();
}

function setUp() {
  audio = new AudioContext();
  // The limiter turns the volume down for a moment whenever many sounds pile up. That keeps
  // the big fanfares loud without the crackle you get from going over the maximum.
  const limiter = new DynamicsCompressorNode(audio, { threshold: -10, knee: 6, ratio: 12, attack: 0.002, release: 0.15 });
  master = new GainNode(audio);
  master.connect(limiter).connect(audio.destination);
  out = master;

  // The echo feeds a part of its own sound back into itself.
  echo = new DelayNode(audio, { delayTime: 0.21 });
  const again = new GainNode(audio, { gain: 0.38 });
  echo.connect(again).connect(echo);
  again.connect(master);

  hiss = audio.createBuffer(1, audio.sampleRate * 5, audio.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
}

// Plugs `source` into a fading volume knob and plays it. `wait` delays the start (seconds),
// `rise` is how long it takes to swell up, and `echoes` is how much goes into the echo.
function play(source, length, { volume, wait = 0, rise = 0.004, echoes = 0 }, start = audio.currentTime + wait) {
  volume *= loudness;
  const knob = new GainNode(audio, { gain: 0 });
  knob.gain.setValueAtTime(0.0001, start);
  knob.gain.exponentialRampToValueAtTime(volume, start + rise);
  knob.gain.exponentialRampToValueAtTime(volume * 0.03, start + length * 0.95); // ring out
  knob.gain.linearRampToValueAtTime(0, start + length); // all the way to silence, or it pops
  source.connect(knob).connect(out);
  if (echoes) knob.connect(new GainNode(audio, { gain: echoes })).connect(echo);
  return start;
}

// May we make noise? Also wakes the sound system up the first time.
function ready() {
  if (muted) return false;
  if (!hiss) { // the last thing setUp makes
    // Some browsers have no Web Audio. The game must go on without it, because every button clicks.
    try { setUp(); } catch (problem) { console.warn(problem); muted = true; return false; }
  }
  if (audio.state !== 'running') audio.resume(); // an iPhone also stops it for phone calls
  playBackground();
  playMusic();
  return true;
}

// Plays one note. `slide` is the pitch it glides to. `thick` adds two copies that are very
// slightly out of tune, which makes one note sound like a whole section playing it.
function note(pitch, length, { wave = 'square', volume = 0.05, slide = pitch, thick = false, ...rest } = {}) {
  if (!ready()) return;
  for (const detune of thick ? [-9, 0, 9] : [0]) {
    const tone = new OscillatorNode(audio, { type: wave, frequency: pitch, detune });
    const start = play(tone, length, { volume: thick ? volume / 2 : volume, ...rest });
    tone.frequency.setValueAtTime(pitch, start);
    tone.frequency.exponentialRampToValueAtTime(slide, start + length);
    tone.start(start);
    tone.stop(start + length);
  }
}

// Plays filtered noise: a low `from` rumbles, a high one hisses, and moving from one to the
// other is a whoosh.
function noise(length, { from, to = from, volume, ...rest }) {
  if (!ready()) return;
  const source = new AudioBufferSourceNode(audio, { buffer: hiss, loop: true });
  const filter = new BiquadFilterNode(audio, { type: 'bandpass', frequency: from, Q: 0.8 });
  source.connect(filter);
  const start = play(filter, length, { volume, ...rest });
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + length);
  source.start(start, Math.random() * 4); // a random starting point, so no two sound the same
  source.stop(start + length);
}

// Notes from one five-note scale always sound good together.
const SCALE = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093];

// ---------- menus and the clock ----------

export const click = () => note(660, 0.05, { volume: 0.04 });
export const tick = () => note(880, 0.04, { volume: 0.04 });

// ---------- the climb ----------

// Take-off. Every new letter rings one step higher, at the same pace as the leaves light up
// on screen, so you HEAR how many letters you found. Good climbs add a whoosh that builds
// up until the landing.
export function launch(level, letterCount) {
  note(180, 0.3, { wave: 'triangle', volume: 0.2, slide: 720 });
  for (let i = 0; i < letterCount; i++) {
    note(SCALE[Math.min(i, SCALE.length - 1)], 0.14, { volume: 0.07, wait: 0.05 + i * 0.07, echoes: level >= 3 ? 0.4 : 0 });
  }
  if (level >= 2) noise(1.13, { from: 300, to: 1500 + level * 900, volume: 0.05 + level * 0.035, rise: 1, wait: 0 });
  if (level >= 4) note(98, 1.13, { wave: 'sawtooth', volume: 0.06, slide: 392, rise: 1, thick: true });
}

// Landing. Each level keeps everything from the one below and adds something new:
// 0 one solid knock        3 a full chord, a crash and fireworks
// 1 a second, higher note  4 a deep boom and a melody with echoes
// 2 a rising tune          5 a second, higher chord and a long shower of sparkles
export function land(level, sparkle) {
  knock(0.3 + level * 0.03);
  if (level < 2) {
    note(392, 0.16, { volume: 0.13 });
    if (level) note(587, 0.22, { volume: 0.13, wait: 0.1 });
  } else {
    const tune = [523, 659, 784, 1047, 1319, 1568].slice(0, level + 1);
    tune.forEach((p, i) => note(p, 0.24, { volume: 0.1, wait: i * 0.08, thick: level >= 3, echoes: level >= 3 ? 0.35 : 0 }));
  }
  if (level >= 3) {
    noise(0.5 + level * 0.25, { from: 7000, to: 2500, volume: 0.12 + level * 0.03 }); // crash
    chord([262, 392, 523, 659], 0.9 + level * 0.1, 0.32);
    // Firework bangs, at the moments art.js sets them off.
    for (let i = 0; i < [2, 5, 9][level - 3]; i++) firework(0.25 + i * 0.17);
  }
  if (level >= 4) {
    note(150, 1.1, { wave: 'sine', volume: 0.5, slide: 32 }); // the boom you feel more than hear
    [784, 880, 1047, 1319].forEach((p, i) => note(p, 0.3, { wave: 'triangle', volume: 0.16, wait: 0.62 + i * 0.12, echoes: 0.6 }));
  }
  if (level >= 5) {
    knock(0.45, 1.1);
    noise(1.6, { from: 8000, to: 2000, volume: 0.25, wait: 1.1 });
    chord([349, 523, 698, 880], 0.5, 1.1);
    chord([392, 587, 784, 1175, 1568], 1.7, 1.45);
    for (let i = 0; i < 16; i++) note(SCALE[(i * 3) % 11] * 3, 0.2, { wave: 'sine', volume: 0.06, wait: 1.5 + i * 0.06, echoes: 0.6 });
  }
  // Lighting J, Q, X or Z (the rainbow letters) adds a twinkle on top, at any level.
  if (sparkle) [1319, 1568, 2093, 2637].forEach((p, i) => note(p, 0.2, { wave: 'sine', volume: 0.11, wait: 0.1 + i * 0.06, echoes: 0.5 }));
}

// Feet on a branch: a low thump, like a drum.
const knock = (volume, wait = 0) => note(170, 0.2, { wave: 'triangle', volume, wait, slide: 50 });
// Several notes held together.
const chord = (pitches, length, wait) =>
  pitches.forEach((p) => note(p, length, { wave: 'sawtooth', volume: 0.04 + length * 0.02, wait, rise: 0.03, thick: true, echoes: 0.3 }));
function firework(wait) {
  note(120, 0.18, { wave: 'sine', volume: 0.2, wait, slide: 45 });
  noise(0.35, { from: 3500 + Math.random() * 2500, to: 900, volume: 0.16, wait, echoes: 0.3 });
}

// ---------- everything else ----------

// Two rising notes: not right yet, but nearly.
export const almost = () => [440, 554].forEach((p, i) =>
  note(p, 0.16, { wave: 'triangle', volume: 0.26, wait: i * 0.1 }));

// The keys of the keyboard flipping back, then a bright chord as the bonus lands (see #reset in style.css).
export function reset() {
  if (!ready()) return;
  for (let i = 0; i < 10; i++) note(SCALE[i + 4], 0.1, { volume: 0.1, wait: 0.9 + i * 0.08, echoes: 0.3 });
  chord([523, 659, 784, 1047, 1319], 1.4, 1.95);
}

// Wrong: two plain, low notes going down. As loud as a small climb, but with nothing added.
export function miss() {
  note(196, 0.13, { volume: 0.17 });
  note(131, 0.24, { volume: 0.2, wait: 0.14 });
}
// The last slip: a whistle that drops for as long as the fall in art.js, then the thud.
export function fall() {
  miss();
  note(1400, 1.3, { wave: 'triangle', volume: 0.14, wait: 0.5, slide: 160, rise: 0.1 });
}
export function thud() {
  knock(0.45);
  noise(0.35, { from: 500, to: 120, volume: 0.3 });
}
// Climbathon: two quick notes when it is your turn.
export const yourTurn = () => [784, 1047].forEach((p, i) => note(p, 0.14, { wave: 'triangle', volume: 0.24, wait: i * 0.09 }));
export const zone = () => [392, 523, 659, 784].forEach((p, i) =>
  note(p, 0.5, { wave: 'triangle', volume: 0.12, wait: 0.35 + i * 0.1, echoes: 0.4 }));
export const finish = () => [523, 659, 784, 1047].forEach((p, i) =>
  note(p, 0.45, { wave: 'triangle', volume: 0.2, wait: i * 0.12, echoes: 0.4 }));

// ---------- the background of each map ----------

// Each map has a `bed`, which never stops, and `now`: little sounds that come by now and then, as
// [about how many seconds apart, sound]. They are quiet, so that the climb stays easy to hear.
// A layer of the bed is a note of `pitch`, or noise without one. It goes through a filter that only
// lets through what is near `from` (a higher `q` lets through less), and `swing` is how far it swells
// and fades (0 to 1), `sway` times a second.
const any = (low, high) => low + Math.random() * (high - low);
// A struck bell or gong: its higher tones die out first.
const strike = (pitch, length, volume) => [1, 2.01, 2.76, 4.1].forEach((times, i) =>
  note(pitch * times, length / (1 + i * 0.6), { wave: 'sine', volume: volume / (1 + i * 0.7), echoes: 0.3 }));

const BACKGROUNDS = {
  tree: { // a forest at night: leaves, crickets, an owl, and the glowing sap
    bed: [{ from: 480, q: 0.6, volume: 0.008, sway: 0.07, swing: 0.7 }, { from: 2600, q: 0.6, volume: 0.0025, sway: 0.11, swing: 0.9 }],
    now: [
      [2.2, () => { const pitch = any(3900, 4500); for (let i = 0; i < 6; i++) note(pitch, 0.04, { wave: 'sine', volume: 0.016, wait: i * 0.055 + (i > 2 ? 0.2 : 0) }); }],
      [15, () => [0, 0.5, 0.68, 1.1].forEach((wait, i) => note(i === 3 ? 350 : 392, i % 3 ? 0.16 : 0.42, { wave: 'triangle', volume: 0.05, wait, rise: 0.06, slide: 340, echoes: 0.6 }))],
      [10, () => [0, 2, 4].forEach((step, i) => note(SCALE[8 + step], 1.2, { wave: 'sine', volume: 0.022, wait: i * 0.16, rise: 0.05, echoes: 0.7 }))],
    ],
  },
  mountain: { // a monastery in the wind: a gong, a wooden block, a bamboo flute and wind chimes
    bed: [{ from: 420, q: 2, volume: 0.013, sway: 0.06, swing: 0.8 }, { from: 1050, q: 10, volume: 0.007, sway: 0.09, swing: 0.9 }],
    now: [
      [21, () => strike(131, 5, 0.06)],
      [12, () => { for (let i = 0; i < 7; i++) note(880, 0.07, { wave: 'triangle', volume: 0.045, wait: 1.5 * (1 - 0.72 ** i), slide: 560, echoes: 0.3 }); }],
      [14, () => { // a few notes of a tune, each with a breath before it
        let step = 3 + Math.floor(any(0, 3));
        for (let i = 0; i < 4; i++) {
          const wait = i * 0.75, length = i === 3 ? 1.8 : 0.8;
          note(SCALE[step], length, { wave: 'triangle', volume: 0.04, wait, rise: 0.14, slide: SCALE[step] * 0.985, echoes: 0.5 });
          noise(0.25, { from: SCALE[step] * 3, volume: 0.02, wait, rise: 0.05 });
          step = Math.max(1, Math.min(9, step + Math.round(any(-2, 2))));
        }
      }],
      [9, () => { for (let i = 0; i < 5; i++) note(SCALE[9 + Math.floor(any(0, 6))] * 1.5, 0.9, { wave: 'sine', volume: 0.012, wait: any(0, 1.2), echoes: 0.4 }); }],
    ],
  },
  city: { // rain on the street, the hum of the neon signs, and cars flying by
    bed: [{ from: 5200, q: 0.5, volume: 0.028, sway: 0.05, swing: 0.3 }, { from: 260, q: 0.8, volume: 0.1, sway: 0.08, swing: 0.5 },
      { pitch: 110, from: 440, q: 1.5, volume: 0.016, sway: 0.13, swing: 0.3 }],
    now: [
      [8, () => { // it sounds lower once it has passed
        const pitch = any(150, 230);
        note(pitch, 3, { wave: 'sawtooth', volume: 0.018, slide: pitch * 0.6, rise: 1.2 });
        noise(3, { from: 1300, to: 320, volume: 0.07, rise: 1.2 });
      }],
      [6, () => { for (let i = 0; i < 5; i++) note(240, any(0.03, 0.09), { wave: 'sawtooth', volume: 0.02, wait: any(0, 0.7) }); }], // a broken sign
      [11, () => { const from = Math.floor(any(5, 9)); for (let i = 0; i < 8; i++) note(SCALE[from + [0, 2, 4, 2][i % 4]], 0.09, { volume: 0.012, wait: i * 0.11, echoes: 0.6 }); }],
      [32, () => { for (let i = 0; i < 4; i++) note(i % 2 ? 620 : 466, 0.6, { wave: 'triangle', volume: 0.016, wait: i * 0.55, rise: 0.1, echoes: 0.7 }); }], // a siren, far away
    ],
  },
  titan: { // deep water: bubbles, whales, creaking bronze, and the giant's heart
    bed: [{ from: 170, q: 0.8, volume: 0.16, sway: 0.05, swing: 0.6 }, { from: 560, q: 1.6, volume: 0.06, sway: 0.08, swing: 0.8 }],
    now: [
      [3, () => { for (let i = any(2, 8); i > 0; i--) { const pitch = any(380, 900); note(pitch, 0.09, { wave: 'sine', volume: 0.035, wait: i * any(0.07, 0.12), slide: pitch * 1.9 }); } }],
      [16, () => {
        const pitch = any(260, 360);
        note(pitch, 2.4, { wave: 'triangle', volume: 0.045, slide: pitch * 1.7, rise: 0.8, echoes: 0.8 });
        note(pitch * 1.7, 2.6, { wave: 'triangle', volume: 0.04, wait: 2, slide: pitch * 0.8, rise: 0.5, echoes: 0.8 });
      }],
      [5, () => [0, 0.32].forEach((wait, i) => note(150, 0.28, { wave: 'triangle', volume: 0.12 - i * 0.04, wait, slide: 60 }))],
      [19, () => note(190, 1.6, { wave: 'sawtooth', volume: 0.016, slide: 128, rise: 0.5, thick: true, echoes: 0.7 })],
    ],
  },
  galaxy: { // empty space: a deep hum, glassy notes, radio signals, and meteors
    bed: [{ pitch: 131, from: 260, q: 1, volume: 0.03, sway: 0.04, swing: 0.5 }, { pitch: 196.5, from: 520, q: 2, volume: 0.022, sway: 0.07, swing: 0.8 },
      { from: 1500, q: 7, volume: 0.035, sway: 0.03, swing: 0.95 }],
    now: [
      [6, () => note(SCALE[6 + Math.floor(any(0, 8))], 3.5, { wave: 'sine', volume: 0.03, rise: 1.2, echoes: 0.8 })],
      [13, () => { for (let i = 0; i < 6; i++) if (i % 4 !== 2) note(1760, i % 3 ? 0.05 : 0.14, { wave: 'sine', volume: 0.018, wait: i * 0.17, echoes: 0.5 }); }],
      [11, () => noise(2.4, { from: 4200, to: 260, volume: 0.07, rise: 0.8, echoes: 0.4 })],
      [23, () => note(880, 2.8, { wave: 'sine', volume: 0.018, slide: 220, rise: 0.3, echoes: 0.8 })],
    ],
  },
  heaven: { // a choir that never needs to breathe, a harp, bells and doves
    bed: [[262, 0.05], [330, 0.07], [392, 0.06], [523, 0.09]].map(([pitch, sway]) => ({ pitch, from: 780, q: 2.2, volume: 0.016, sway, swing: 0.7 }))
      .concat({ from: 3200, q: 0.6, volume: 0.0013, sway: 0.06, swing: 0.8 }),
    now: [
      [9, () => { const from = Math.floor(any(0, 4)), down = any(0, 1) < 0.4; for (let i = 0; i < 9; i++) note(SCALE[from + (down ? 8 - i : i)], 0.9, { wave: 'triangle', volume: 0.035, wait: i * 0.085, echoes: 0.5 }); }],
      [14, () => strike(SCALE[7 + Math.floor(any(0, 4))], 2.6, 0.022)],
      [12, () => [0, 0.34, 0.9].forEach((wait, i) => note(480, i === 1 ? 0.5 : 0.26, { wave: 'sine', volume: 0.03, wait, slide: i === 1 ? 560 : 440, rise: 0.08, echoes: 0.3 }))],
      [17, () => [[659, 0], [784, 1.3], [880, 2.6], [784, 4]].forEach(([pitch, wait]) => note(pitch, 2, { wave: 'triangle', volume: 0.022, wait, rise: 0.7, thick: true, echoes: 0.6 }))],
    ],
  },
};

let wanted = null;  // the id of the map on the screen
let away = false;   // the player looks at another tab or app
let bed = null;     // what plays now: { id, knob, sources }

export function background(id) { wanted = id; playBackground(); }
export function pause(hidden) {
  away = hidden;
  if (audio && !away && !muted) audio.resume();
  playBackground();
  playMusic();
}

// Starts, swaps or stops the background, if it isn't right already. Before the player's first
// click there is no sound at all, so `ready` calls this too.
function playBackground() {
  const id = muted || away || !hiss ? null : wanted;
  if ((bed?.id ?? null) === id) return;
  if (bed) { // fades out while the next one fades in
    const end = audio.currentTime + 1.5;
    bed.knob.gain.setTargetAtTime(0, audio.currentTime, 0.3);
    for (const source of bed.sources) source.stop(end);
  }
  bed = null;
  if (!id) return;
  const mine = bed = { id, knob: new GainNode(audio, { gain: 0 }), sources: [] };
  mine.knob.connect(master);
  mine.knob.gain.setTargetAtTime(QUIET, audio.currentTime, 0.8);
  for (const { pitch, from, q, volume, sway, swing } of BACKGROUNDS[id].bed) {
    const source = pitch ? new OscillatorNode(audio, { type: 'sawtooth', frequency: pitch }) : new AudioBufferSourceNode(audio, { buffer: hiss, loop: true });
    const filter = new BiquadFilterNode(audio, { type: 'bandpass', frequency: from, Q: q }), loud = new GainNode(audio, { gain: volume });
    source.connect(filter).connect(loud).connect(mine.knob);
    const wave = new OscillatorNode(audio, { type: 'sine', frequency: sway });
    wave.connect(new GainNode(audio, { gain: volume * swing })).connect(loud.gain);
    wave.connect(new GainNode(audio, { gain: from * swing * 0.3 })).connect(filter.frequency); // wind howls higher when it is strong
    mine.sources.push(source, wave);
    source.start(0, ...(pitch ? [] : [any(0, 4)]));
    wave.start();
  }
  for (const [seconds, sing] of BACKGROUNDS[id].now) {
    const again = (wait) => setTimeout(() => {
      if (bed !== mine) return;
      // A phone call stops the sound but not this timer, and then everything would play at once later.
      if (audio.state === 'running') { loudness = QUIET; sing(); loudness = 1; }
      again(any(0.6, 1.4) * seconds);
    }, wait * 1000);
    again(any(0.2, 1) * seconds);
  }
}

// ---------- the music of the menu ----------

// A slow tune with soft drums. Eight chords go round, one a bar: [the bass, the notes above it].
// Notes are numbered as on a piano, where 60 is the middle C and 69 is 440 Hz.
const CHORDS = [[41, [57, 60, 64, 67]], [40, [59, 62, 64, 67]], [38, [53, 57, 60, 64]], [36, [52, 55, 59, 62]],
  [41, [57, 60, 64, 67]], [40, [59, 62, 64, 67]], [45, [55, 59, 60, 64]], [43, [53, 57, 60, 62]]];
// The melody over each chord: [beat, note, how many beats it rings].
const TUNE = [[[0.5, 76, 1], [1.5, 79, 0.6], [2, 81, 2]], [[0.5, 79, 1], [1.5, 76, 0.6], [2, 74, 2]],
  [[0.5, 72, 0.6], [1, 74, 0.6], [1.5, 76, 1], [2.5, 69, 1.5]], [[0.5, 74, 0.6], [1, 76, 3]],
  [[0.5, 76, 1], [1.5, 79, 0.6], [2, 84, 2]], [[0.5, 83, 1], [1.5, 79, 1], [2.5, 74, 1.5]],
  [[0.5, 76, 0.6], [1, 79, 0.6], [1.5, 76, 1], [2.5, 72, 1.5]], [[1, 74, 3]]];
const BEAT = 60 / 74; // seconds
const pitchOf = (key) => 440 * 2 ** ((key - 69) / 12);

// Plays one bar, `wait` seconds from now.
function playBar(bar, wait) {
  // Half beats come a little late, which makes it swing, and nothing is ever exactly on time.
  const at = (beat) => wait + (Math.floor(beat) + (beat % 1 ? 0.6 : 0)) * BEAT + any(0, 0.012);
  const key = (number, beat, length, volume, wave = 'triangle') => note(pitchOf(number), length * BEAT, { wave, volume, wait: at(beat), rise: 0.015 });
  const [bass, notes] = CHORDS[bar % 8], part = bar % 32;
  notes.forEach((number, i) => {
    key(number, 0, 3, 0.055);
    key(number + 12, 0, 1.6, 0.028, 'sine'); // the ring of an electric piano
    if (i) key(number, 2.5, 1.6, 0.032);
  });
  key(bass, 0, 2.2, 0.09);
  key(bass + (bar % 2 ? 7 : 12), 2.5, 1.3, 0.055);
  // The melody rests every third time around, and leaves out a note here and there.
  if (part < 16 || part > 23) for (const [beat, number, length] of TUNE[bar % 8]) if (any(0, 1) > 0.12) {
    key(number, beat, length + 0.5, 0.075, 'sine');
    key(number, beat, length * 0.5, 0.022);
  }
  if (part < 2 || part > 29) return; // the drums take a break
  for (const [beat, volume] of [[0, 0.15], [2.5, 0.1]]) note(125, 0.26, { wave: 'sine', volume, wait: at(beat), slide: 44 });
  for (const beat of [1, 3]) noise(0.2, { from: 1700, to: 1100, volume: 0.17, wait: at(beat) });
  for (let beat = 0; beat < 4; beat += 0.5) noise(0.05, { from: 7500, volume: any(0.1, 0.18) * (beat % 1 ? 1 : 0.6), wait: at(beat) });
}

let inMenu = false;
let song = null; // the knob of the music that plays now

export function music(on) { inMenu = on; playMusic(); }

// Starts or stops the music, if it isn't right already.
function playMusic() {
  const on = inMenu && !muted && !away && !!hiss;
  if (on === !!song) return;
  if (!on) { // also silences the notes that are already planned
    song.gain.setTargetAtTime(0, audio.currentTime, 0.25);
    song = null;
    return;
  }
  // Everything goes through a filter that takes the sharp edges off, and a soft echo of its own.
  const mine = song = new GainNode(audio, { gain: 0.42 });
  const soft = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 3600, Q: 0.3 });
  const late = new DelayNode(audio, { delayTime: BEAT * 0.6 }), again = new GainNode(audio, { gain: 0.25 });
  mine.connect(soft).connect(master);
  soft.connect(late).connect(again).connect(late);
  again.connect(master);
  let bar = 0, next = audio.currentTime + 0.3;
  const plan = () => { // always a little ahead, so that a busy page can't make it stumble
    if (song !== mine) return;
    if (next < audio.currentTime + 1.5) {
      next = Math.max(next, audio.currentTime + 0.05);
      out = mine;
      playBar(bar++, next - audio.currentTime);
      out = master;
      next += 4 * BEAT;
    }
    setTimeout(plan, 400);
  };
  plan();
}
