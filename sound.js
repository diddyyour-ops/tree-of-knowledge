// sound.js: every sound is made from scratch with the browser's Web Audio tools,
// so there are no audio files to load.
//
// Web Audio works like guitar pedals: a sound source is plugged into a volume knob, which is
// plugged into the next box, and the last box is plugged into the speakers.

let audio = null; // browsers only allow sound after the player has clicked or typed
let master;       // the main volume knob: every sound goes through it
let echo;         // sounds sent in here come back a few times, quieter each time
let hiss;         // one second of random noise, the raw material for whooshes and crashes
let muted = false;
try { muted = localStorage.getItem('tok-muted') === 'yes'; } catch { /* sound stays on */ }

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem('tok-muted', muted ? 'yes' : 'no'); } catch { /* not saved */ }
  if (master) master.gain.value = muted ? 0 : 1; // also cuts off a fanfare that is still playing
  if (!muted) click();
}

function setUp() {
  audio = new AudioContext();
  // The limiter turns the volume down for a moment whenever many sounds pile up. That keeps
  // the big fanfares loud without the crackle you get from going over the maximum.
  const limiter = new DynamicsCompressorNode(audio, { threshold: -10, knee: 6, ratio: 12, attack: 0.002, release: 0.15 });
  master = new GainNode(audio);
  master.connect(limiter).connect(audio.destination);

  // The echo feeds a part of its own sound back into itself.
  echo = new DelayNode(audio, { delayTime: 0.21 });
  const again = new GainNode(audio, { gain: 0.38 });
  echo.connect(again).connect(echo);
  again.connect(master);

  hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
}

// Plugs `source` into a fading volume knob and plays it. `wait` delays the start (seconds),
// `rise` is how long it takes to swell up, and `echoes` is how much goes into the echo.
function play(source, length, { volume, wait = 0, rise = 0.004, echoes = 0 }, start = audio.currentTime + wait) {
  const knob = new GainNode(audio, { gain: 0 });
  knob.gain.setValueAtTime(0.0001, start);
  knob.gain.exponentialRampToValueAtTime(volume, start + rise);
  knob.gain.exponentialRampToValueAtTime(volume * 0.03, start + length * 0.95); // ring out
  knob.gain.linearRampToValueAtTime(0, start + length); // all the way to silence, or it pops
  source.connect(knob).connect(master);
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
  source.start(start, Math.random()); // a random starting point, so no two sound the same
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
export const zone = () => [392, 523, 659, 784].forEach((p, i) =>
  note(p, 0.5, { wave: 'triangle', volume: 0.12, wait: 0.35 + i * 0.1, echoes: 0.4 }));
export const finish = () => [523, 659, 784, 1047].forEach((p, i) =>
  note(p, 0.45, { wave: 'triangle', volume: 0.2, wait: i * 0.12, echoes: 0.4 }));
