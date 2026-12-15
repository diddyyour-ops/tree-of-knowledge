// sound.js: every sound is made from scratch with the browser's Web Audio tools,
// so there are no audio files to load.

let audio = null; // browsers only allow sound after the player has clicked or typed
let muted = false;
try { muted = localStorage.getItem('tok-muted') === 'yes'; } catch { /* sound stays on */ }

export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem('tok-muted', muted ? 'yes' : 'no'); } catch { /* not saved */ }
  if (!muted) click();
}

// Plays one note. `slide` is the pitch it glides to, `wait` delays the start (seconds).
function note(pitch, length, { wave = 'square', volume = 0.05, wait = 0, slide = pitch } = {}) {
  if (muted) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
  const start = audio.currentTime + wait;
  const tone = audio.createOscillator();
  const loudness = audio.createGain();
  tone.type = wave;
  tone.frequency.setValueAtTime(pitch, start);
  tone.frequency.exponentialRampToValueAtTime(slide, start + length);
  loudness.gain.setValueAtTime(volume, start);
  loudness.gain.exponentialRampToValueAtTime(0.0001, start + length); // fade out, no pop
  tone.connect(loudness).connect(audio.destination);
  tone.start(start);
  tone.stop(start + length);
}

// Notes from one five-note scale always sound good together.
const SCALE = [262, 294, 330, 392, 440, 523, 587, 659, 784, 880, 1047];

export const click = () => note(660, 0.05, { volume: 0.025 });
export const tick = () => note(880, 0.04, { volume: 0.02 });
export const launch = () => note(180, 0.3, { wave: 'triangle', volume: 0.1, slide: 720 });

// Rarer tiers play a longer, higher tune. A Vine Link adds a sparkle on top.
export function land(tier, linked) {
  for (let i = 0; i <= tier + 1; i++) {
    note(SCALE[i * 2 % SCALE.length] * (i * 2 >= SCALE.length ? 2 : 1), 0.22, { wait: i * 0.075 });
  }
  note(110, 0.18, { wave: 'triangle', volume: 0.14, slide: 60 });
  if (linked) [1319, 1568, 2093].forEach((p, i) => note(p, 0.16, { wave: 'sine', volume: 0.05, wait: 0.1 + i * 0.06 }));
}
export function miss() {
  note(220, 0.22, { slide: 150 });
  note(160, 0.4, { wait: 0.16, slide: 70 });
}
export const zone = () => [392, 523, 659, 784].forEach((p, i) =>
  note(p, 0.5, { wave: 'triangle', volume: 0.06, wait: 0.35 + i * 0.1 }));
export const finish = () => [523, 659, 784, 1047].forEach((p, i) =>
  note(p, 0.35, { wave: 'triangle', volume: 0.07, wait: i * 0.12 }));
