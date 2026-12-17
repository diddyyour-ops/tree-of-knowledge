// mountain.js: the second map, a cliff with a monastery where ninjas train. It has the same parts
// as the tree in art.js, which says what each part is for.
// `up` is the height in art pixels, and `put(x, up, color)` sets one pixel of the slice.

import { clamp, mix, hash, noise, glow, pixelBuffer, shade, clump, rect, strip } from './pixels.js';

const ROCK = ['#15132b', '#232042', '#37325c', '#524a73', '#736689', '#9a86a0', '#c9aeb4'];
const SNOW = ['#7d86bd', '#a9b4e0', '#d3dcf7', '#f4f8ff'];
const MOSS = ['#1c3b3a', '#2c5c48', '#4a8358', '#7fae6a'];
const PINE = ['#0d1f2b', '#143239', '#1d4a47', '#2d6a56', '#4c8f66', '#8fc48a'];
const BLOSSOM = ['#4a1f45', '#7d2f5c', '#b84a77', '#e57a9a', '#ffadc0', '#ffe0e6'];
const WOOD = ['#2b1a24', '#4b2c2c', '#73452f', '#a06a3c', '#cf9a58'];
const RED = '#d8403a', DARK_RED = '#8a2036', GOLD = '#f0b44c', LAMP = '#ffd98a', WALL = '#3a2438';
const TILE = '#2b7f86', DARK_TILE = '#175059', LIGHT_TILE = '#63c2b8';
const FLAGS = ['#4f8fe8', '#f4f0e6', '#e0453c', '#4fae62', '#f2c14a'];

const SUMMIT = 2262; // where the rock ends on a normal climb
const SHELF = 46;    // the rock lies in layers this thick
const snowiness = (up) => clamp((up - 1150) / 800, 0, 1);

// Half the width of the cliff. It narrows to a peak, except in endless climbs. For Climbathon
// `endless` is 'wide': the same cliff, but with room for five players next to each other.
function half(up, W, endless) {
  if (endless === 'wide') return Math.min(W * 0.5, 250);
  const taper = endless ? 1 : clamp((SUMMIT + 30 - up) / 650, 0.12, 1);
  return Math.min(W * 0.34, 128) * taper + 34 * Math.exp(-Math.max(0, up) / 50);
}

// ---------- what stands on the cliff ----------

// A temple roof with tips that curl up. The middle is flat, out to `ridge` (0 to 1).
function roof(put, x, up, wide, tall, ridge = 0.2) {
  for (let dx = -wide; dx <= wide; dx++) {
    const out = Math.abs(dx) / wide;
    const curl = Math.max(0, out - 0.75) * 18;
    const top = Math.round(tall * (1 - clamp((out - ridge) / (1 - ridge), 0, 1)) ** 1.5 + curl);
    const low = Math.round(curl) - 1;
    for (let o = low; o <= top; o++) {
      put(x + dx, up + o, o === low ? GOLD : o === top ? LIGHT_TILE : dx % 4 ? TILE : DARK_TILE);
    }
  }
}

// A wall with red pillars and paper windows that glow. `up` is its bottom.
function wall(put, x, up, wide, tall) {
  rect(put, x - wide, up, wide * 2 + 1, tall, WALL);
  for (let dx = -wide + 5; dx < wide - 4; dx += 8) {
    rect(put, x + dx, up + 3, 5, tall - 6, LAMP);
    rect(put, x + dx + 2, up + 3, 1, tall - 6, '#a8643c');
    rect(put, x + dx, up + (tall >> 1), 5, 1, '#a8643c');
  }
  for (const dx of [-wide, -1, wide - 2]) {
    rect(put, x + dx, up, 3, tall, RED);
    rect(put, x + dx + 2, up, 1, tall, DARK_RED);
  }
}

function temple(put, x, up, wide, floors) {
  rect(put, x - wide - 5, up - 4, wide * 2 + 11, 4, ROCK[4]);
  rect(put, x - wide - 5, up - 5, wide * 2 + 11, 1, ROCK[1]);
  for (let floor = 0; floor < floors; floor++) {
    wall(put, x, up, wide - floor * 5, 14);
    roof(put, x, up + 14, wide - floor * 5 + 8, 9);
    up += 22;
  }
  rect(put, x, up + 2, 1, 6, GOLD);
  rect(put, x - 1, up + 4, 3, 1, GOLD);
}

// The red gate that says holy ground starts here.
function gate(put, x, up, wide, tall) {
  for (const side of [-1, 1]) {
    for (let o = 0; o < tall; o++) {
      const post = Math.round(x + side * (wide * 0.72 - o * 0.06));
      rect(put, post - 2, up + o, 4, 1, o < 4 ? ROCK[1] : RED);
      put(post + 1, up + o, o < 4 ? ROCK[0] : DARK_RED);
    }
  }
  rect(put, x - Math.round(wide * 0.8), up + tall - 11, Math.round(wide * 1.6), 4, RED);
  rect(put, x - 2, up + tall - 8, 5, 8, GOLD);
  for (let dx = -wide; dx <= wide; dx++) {
    const curl = Math.round((Math.abs(dx) / wide) ** 3 * 4);
    for (let o = 0; o < 6; o++) put(x + dx, up + tall + curl + o, o > 3 ? '#2b2340' : o ? RED : DARK_RED);
  }
}

// A wooden platform on struts, for the training gear.
function platform(put, x, up, wide) {
  for (let dx = -wide; dx <= wide; dx++) {
    for (let o = 0; o < 3; o++) put(x + dx, up - 1 - o, WOOD[dx % 7 === 0 ? 1 : 4 - o]);
  }
  for (const side of [-1, 1]) for (let o = 0; o < 9; o++) rect(put, x + side * (wide - 3 - o) - 1, up - 4 - o, 2, 1, WOOD[2]);
}

const star = (put, x, up) => { // a throwing star stuck in the wood
  rect(put, x - 2, up, 5, 1, '#dfe8ff');
  rect(put, x, up - 2, 1, 5, '#dfe8ff');
  put(x, up, '#37325c');
};

function targets(put, x, up, seed) {
  platform(put, x, up, 23);
  for (const side of [-1, 1]) {
    const middle = x + side * 12, high = up + 13 + hash(seed, side) * 5 | 0;
    rect(put, middle - 4, up, 1, high - up, WOOD[2]);
    rect(put, middle + 4, up, 1, high - up, WOOD[2]);
    for (let dy = -8; dy <= 8; dy++) {
      for (let dx = -8; dx <= 8; dx++) {
        const ring = Math.hypot(dx, dy);
        if (ring < 8.4) put(middle + dx, high + dy, ring > 7 ? WOOD[2] : ring < 2.4 || (ring > 4.4 && ring < 6) ? RED : '#ead9b0');
      }
    }
    star(put, middle + side * 2, high + (hash(seed, side + 5) * 7 | 0) - 3);
  }
}

// Wooden practice dummies, with pegs for arms.
function dummies(put, x, up) {
  platform(put, x, up, 23);
  for (const dx of [-15, 0, 15]) {
    const tall = dx ? 18 : 23;
    for (let o = 0; o < tall; o++) for (let w = -2; w <= 2; w++) put(x + dx + w, up + o, WOOD[w < 0 ? 4 : w < 2 ? 3 : 1]);
    rect(put, x + dx - 6, up + tall - 7, 13, 2, WOOD[4]);
    rect(put, x + dx - 5, up + tall - 13, 11, 2, WOOD[3]);
    rect(put, x + dx - 2, up + tall - 4, 5, 2, RED);
  }
}

// A golden statue sitting in a cave full of candles.
function shrine(put, x, up) {
  for (let dx = -17; dx <= 17; dx++) {
    const tall = Math.sqrt(1 - (dx / 17.5) ** 2) * 34;
    for (let o = 0; o < tall; o++) {
      const light = 1 - Math.hypot(dx, o - 13) / 24;
      put(x + dx, up + o, o > tall - 2 ? ROCK[5] : shade(['#120d1f', '#2b1730', '#5a2c3a', '#96502f'], light * 3.4, x + dx, o));
    }
  }
  const bodies = [[0, 4, 11], [4, 4, 8], [8, 6, 5], [14, 6, 3], [20, 2, 1]]; // from the lap to the top of the head
  for (const [from, tall, wide] of bodies) {
    for (let dx = -wide; dx <= wide; dx++) rect(put, x + dx, up + 2 + from, 1, tall, dx > wide * 0.4 ? '#b87a30' : dx < -wide * 0.4 ? '#ffe3a0' : GOLD);
  }
  for (const dx of [-14, 14]) {
    rect(put, x + dx, up, 2, 5, '#f4ead0');
    rect(put, x + dx, up + 5, 2, 2, LAMP);
  }
  rect(put, x - 19, up - 2, 39, 3, ROCK[5]);
}

function bell(put, x, up) {
  platform(put, x, up, 20);
  for (const dx of [-14, 12]) rect(put, x + dx, up, 3, 26, RED);
  roof(put, x, up + 27, 22, 8);
  for (let o = 0; o < 14; o++) {
    const wide = o < 2 ? 7 : 6 - (o > 10 ? o - 10 : 0);
    for (let dx = -wide; dx <= wide; dx++) put(x + dx, up + 8 + o, o === 4 || o === 9 ? '#7a5a2c' : dx < -2 ? '#f2cf7c' : dx > 3 ? '#8a6430' : '#c99a48');
  }
  rect(put, x, up + 22, 1, 5, WOOD[1]);
}

function banner(put, x, up) {
  for (let o = 0; o < 34; o++) {
    for (let dx = -4; dx <= 4; dx++) {
      if (o > 30 && Math.abs(dx) < o - 30) continue; // a notch at the bottom
      const ring = Math.abs(Math.hypot(dx, o - 12) - 2.5) < 0.8;
      put(x + dx, up - o, ring ? GOLD : dx > 2 ? DARK_RED : RED);
    }
  }
  rect(put, x - 6, up, 13, 2, WOOD[3]);
}

// Colorful flags on a rope, which hang where the wind is strong.
function flags(put, x, up, wide) {
  for (let dx = -wide; dx <= wide; dx++) {
    const hang = up - Math.round((1 - (dx / wide) ** 2) * 12);
    put(x + dx, hang, '#d8cfe8');
    const place = dx + wide;
    if (place % 9 < 6) for (let o = 1; o < 8; o++) put(x + dx, hang - o, FLAGS[Math.floor(place / 9) % 5]);
  }
}

// A small tree that holds on to the rock: cherry blossoms low down, pines above.
function tree(put, x, up, side, seed) {
  const leafy = up < 420 && hash(seed, 201) < 0.6 ? BLOSSOM : PINE;
  for (let o = 0; o < 13; o++) rect(put, x + Math.round(side * o * 0.7) - 1, up + o, 3 - (o >> 3), 1, WOOD[o % 4 ? 1 : 2]);
  const leaves = (dx, dy, size) => clump((px, py, hex) => put(px, -py, hex),
    Math.round(x + side * dx), -Math.round(up + dy), size, leafy, seed + dx, 0.6);
  leaves(3, 12, 8);
  leaves(13, 13, 9);
  leaves(8, 19, 8);
  if (snowiness(up) > 0.1) for (let dx = -5; dx < 7; dx++) rect(put, x + side * 8 + dx, up + 23 - (Math.abs(dx) >> 1), 1, 2, SNOW[3]);
}

// ---------- the cliff ----------

function paintRock(put, W, up, endless) {
  const middle = W / 2, wide = half(up, W, endless), snow = snowiness(up);
  const jag = (side) => (noise(up / 24, side * 40) * 16 + noise(up / 6, side * 70) * 5) * Math.min(1, wide / 60);
  const left = Math.ceil(middle - wide + jag(1)), right = Math.floor(middle + wide - jag(2));
  for (let x = left; x <= right; x++) {
    if (up < 1 && up < -hash(x >> 1, 8) * 6) continue; // ragged where it meets the ground
    const step = Math.floor(noise(x / 13, 5) * 6) * 8 + noise(x / 5, 6) * 2; // flat ledges with drops between them
    const layer = (((up + step) % SHELF) + SHELF) % SHELF; // SHELF is its top
    if (layer > SHELF - snow * 13 * (0.35 + noise(x / 7, 1))) {
      put(x, up, shade(SNOW, 2.6 - (SHELF - layer) * 0.22, x, up));
      continue;
    }
    if (layer > SHELF - 3 && up < 900 && noise(x / 6, up / 50) > 0.45) {
      put(x, up, shade(MOSS, 1.4 + (layer - SHELF + 3) * 0.7, x, up));
      continue;
    }
    let value = 2.7 - ((x - middle) / wide) * 1.3 + (noise(x / 24 + 9, up / 32) - 0.5) * 3.6 + (noise(x / 5, up / 10) - 0.5) * 1.7;
    if (Math.abs(noise(x / 6, up / 80 + 30) - 0.5) < 0.04) value -= 1.6; // cracks
    if (layer > SHELF - 2) value += 1.5;
    else if (layer < 5) value -= 1.3; // the shadow at the back of a shelf
    put(x, up, x < left + 2 ? '#ffb98a' : shade(ROCK, value, x, up)); // the sun is low on the left
  }
}

const GAP = 118; // between one thing on the cliff and the next
const BUILDS = [
  (put, x, up, i) => temple(put, x, up, 18, 2 + (i % 4 === 0)), targets, shrine,
  (put, x, up) => dummies(put, x, up), (put, x, up) => temple(put, x, up, 20, 1), (put, x, up) => bell(put, x, up),
];

function paintChunk(index, size, W, endless) {
  const { set, finish } = pixelBuffer(W, size);
  const bottom = index * size, top = bottom + size;
  const put = (x, up, hex) => set(Math.floor(x), top - 1 - Math.floor(up), hex);

  if (bottom < 0) { // packed earth, with the monastery's paving on top
    for (let up = bottom; up < 0; up++) {
      for (let x = 0; x < W; x++) {
        const stone = up > -7 ? ((x + (up < -3 ? 6 : 0)) % 13 === 0 || up === -4 ? ROCK[1] : ROCK[up === -1 ? 5 : 3]) : null;
        put(x, up, stone ?? shade(ROCK, 2.2 + up / 70 + (noise(x / 14, up / 5) - 0.5) * 2, x, up));
      }
    }
  }
  for (let up = Math.max(bottom, -6); up < top && (endless || up <= SUMMIT); up++) paintRock(put, W, up, endless);

  const roomy = (up) => endless || up < SUMMIT - 420; // not on the thin peak
  for (let i = Math.max(0, Math.floor((bottom - 60) / 74)); i * 74 < top + 60; i++) {
    const up = 40 + i * 74 + hash(i, 200) * 30, side = i % 2 ? 1 : -1;
    if (roomy(up) && snowiness(up) < 0.7) tree(put, Math.round(W / 2 + side * (half(up, W, endless) - 12)), Math.round(up), side, i);
  }
  if (endless === 'wide') return finish(); // no buildings, so the players stand out
  for (let i = Math.max(0, Math.floor((bottom - 260) / GAP)); 120 + i * GAP < top + 60; i++) {
    const up = Math.round(120 + i * GAP + hash(i, 210) * 24), wide = half(up, W, endless);
    if (!roomy(up)) break;
    BUILDS[i % BUILDS.length](put, Math.round(W / 2 + (hash(i, 211) - 0.5) * 16), up, i);
    if (up > 700 && i % 2) flags(put, Math.round(W / 2), up + 62, Math.round(wide * 0.8));
    if (wide > 100) for (const side of [-1, 1]) banner(put, Math.round(W / 2 + side * wide * 0.74), up + 20 + side * 14);
  }
  if (bottom <= 0) gate(put, Math.round(W / 2) - 4, 0, 30, 44);
  if (!endless && top > SUMMIT - 10) temple(put, Math.round(W / 2), SUMMIT, 9, 2);
  return finish();
}

// ---------- what you land on ----------

const isRoof = (up) => hash(Math.round(up), 77) < 0.3; // the others are ledges

function paintPerch(side, color, stand, up, standRow) {
  const width = stand * 2 + 1;
  const { set, finish } = pixelBuffer(width, 58);
  const put = (x, y, hex) => set(side > 0 ? x : width - 1 - x, standRow - y, hex); // here `y` goes up from the feet
  if (isRoof(up)) {
    const wide = stand - 3;
    wall(put, stand, -30, wide - 8, 18);
    rect(put, stand - wide + 3, -33, wide * 2 - 5, 3, ROCK[4]);
    roof(put, stand, -11, wide, 11, 12 / wide);
  } else {
    for (let x = 0; x < width; x++) {
      const out = x / width;
      const thick = mix(19, 4, out) + noise(x / 4, up) * 7 - (out > 0.9 ? (out - 0.9) * 40 : 0);
      for (let o = 0; o < thick; o++) put(x, -o, shade(ROCK, 5.2 - (o / thick) * 5 + noise(x / 4, o / 3 + up), x, o));
      const cover = snowiness(up) > 0.1 ? SNOW : MOSS;
      rect(put, x, -2 - (hash(x, up) * 3 | 0), 1, 3, cover[2 + (hash(x, 12) < 0.5)]);
    }
    if (hash(Math.round(up), 78) < 0.5) { // a paper lantern under the tip
      const x = width - 9;
      rect(put, x, -14, 1, 6, WOOD[2]);
      rect(put, x - 2, -20, 5, 6, RED);
      rect(put, x - 1, -19, 3, 4, LAMP);
    }
  }
  strip(put, stand, color);
  return finish();
}

// A ledge for Climbathon, which hangs on the cliff by itself. The feet rest on its top row.
export function paintLedge(width, color, up) {
  const { set, finish } = pixelBuffer(width, 16);
  for (let x = 0; x < width; x++) {
    const out = Math.abs(x - (width - 1) / 2) / (width / 2);
    const thick = 13 * (1 - out ** 3) + noise(x / 4, up) * 3;
    for (let y = 0; y < thick; y++) set(x, y, shade(ROCK, 4.6 - (y / thick) * 4 - (x / width) * 0.8 + noise(x / 4, y / 3 + up), x, y));
    if (hash(x, up) < 0.5) set(x, 2, MOSS[2 + (hash(x, 12) < 0.5)]);
    set(x, 0, x % 6 === 1 ? '#ffffff' : color);
    if (hash(x, 9) < 0.7) set(x, 1, color);
  }
  return finish();
}

// ---------- far away ----------

const FAR_TALL = 330;
const MIST = '#b0677c';
// The sun, and three rows of peaks that stand in mist.
function paintFar(W) {
  const far = pixelBuffer(W, FAR_TALL);
  const sunX = Math.round(W * 0.15), sunUp = 168, size = W < 250 ? 22 : 34;
  for (let dy = -size; dy <= size; dy++) {
    for (let dx = -size; dx <= size; dx++) {
      if (Math.hypot(dx, dy) <= size) far.set(sunX + dx, FAR_TALL - sunUp - dy, shade(['#ff9d6b', '#ffc27e', '#ffe6a8'], 1 + dy / size, dx, dy));
    }
  }
  [['#6b4a83', 150, 120, 46], ['#553c75', 95, 100, 34], ['#8c5078', 50, 60, 22]].forEach(([color, low, rise, step], row) => {
    for (let x = 0; x < W; x++) {
      const peak = 1 - Math.abs(noise(x / step + row * 17, row) * 2 - 1); // sharp tops
      const tall = low + peak * rise * 0.8 + noise(x / 5, row + 9) * 6;
      for (let up = 0; up < tall; up++) {
        const capped = row < 2 && up > tall - 4 - peak * 14 * hash(x >> 1, row + 5) && peak > 0.6;
        const misty = up < 45 + (hash(x, up) - 0.5) * 26;
        far.set(x, FAR_TALL - 1 - up, misty ? MIST : capped ? '#d9a7b5' : color);
      }
    }
  });
  return far.finish();
}

// ---------- what moves ----------

// `flap` goes from -1 (wings down) to 1 (wings up). `size` is the length of one wing.
function bird(ctx, x, y, flap, color, size) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 1, y - 1, 3, 3);
  for (const side of [-1, 1]) {
    for (let i = 1; i <= size; i++) {
      const lift = flap * Math.min(i, size * 0.7) * 0.9 - Math.max(0, i - size * 0.7) * 0.6; // the tips hang
      ctx.fillRect(x + side * (1 + i), Math.round(y - lift), 1, i < size * 0.6 ? 2 : 1);
    }
  }
}

function drawLife(ctx, { W, H, camera, screenY }, time) {
  // Cranes fly past in small groups, and eagles circle higher up.
  for (let i = 0; i < 6; i++) {
    const high = 330 + i * 190;
    const up = high + Math.max(0, Math.round((camera - high) / 1140)) * 1140; // the same birds again further up
    const eagle = up > 1300, y = screenY(up);
    if (y < -50 || y > H + 50) continue;
    if (eagle) {
      const angle = time / 1900 + i * 2;
      bird(ctx, Math.round(W * (0.2 + hash(i, 301) * 0.6) + Math.cos(angle) * 46), Math.round(y + Math.sin(angle) * 14),
        0.35 + Math.sin(time / 500 + i) * 0.2, '#e9c79a', 10);
      continue;
    }
    const span = W + 120, way = i % 2 ? 1 : -1;
    const lead = (((hash(i, 300) * span + way * time / 34) % span) + span) % span - 60;
    for (let k = 0; k < 5; k++) {
      const row = Math.ceil(k / 2);
      bird(ctx, Math.round(lead - way * row * 15), Math.round(y + (k % 2 ? 1 : -1) * row * 8 + Math.sin(time / 600 + k) * 2),
        Math.sin(time / 130 + k), '#fff4ea', 5);
    }
  }

  // Now and then a ninja in training dashes across the cliff in three leaps.
  const run = (time % 9000) / 1900;
  if (time && run < 1) {
    const turn = Math.floor(time / 9000), way = turn % 2 ? 1 : -1;
    const x = Math.round(W / 2 + way * (run - 0.5) * (W + 30));
    const y = Math.round(H * (0.2 + hash(turn, 310) * 0.12) - Math.abs(Math.sin(run * Math.PI * 3)) * 22);
    ctx.fillStyle = '#0d0b1d';
    ctx.fillRect(x - 2, y - 9, 5, 4);
    ctx.fillRect(x - 2, y - 5, 4, 4);
    ctx.fillRect(x - way * 5, y - 2, 4, 2);
    ctx.fillRect(x + way * 2, y - 1, 3, 2);
    ctx.fillStyle = RED;
    ctx.fillRect(x - 2, y - 8, 5, 1);
    for (let i = 0; i < 6; i++) ctx.fillRect(x - way * (3 + i), y - 8 + Math.round(Math.sin(time / 60 + i)), 1, 1);
  }

  // Cherry petals low down, then snow on a stronger and stronger wind.
  const petals = clamp(1 - (camera - 450) / 400, 0, 1), snow = clamp((camera - 1000) / 600, 0, 1);
  for (let i = 0; i < 60; i++) {
    const low = i < 22;
    ctx.globalAlpha = low ? petals : snow;
    if (!ctx.globalAlpha) continue;
    const speed = low ? 1 : 2.5 + hash(i, 322);
    const x = (hash(i, 320) * W + time / 60 * speed + Math.sin(time / 700 + i) * 8) % (W + 10) - 5;
    const y = (((hash(i, 321) * H + camera * 0.9 + time / 45 * (low ? 0.7 : 1)) % H) + H) % H;
    ctx.fillStyle = low ? BLOSSOM[3 + i % 3] : SNOW[2 + i % 2];
    ctx.fillRect(Math.round(x), Math.round(y), low || i % 4 === 0 ? 2 : 1, 1);
  }
  ctx.globalAlpha = 1;
}

export const MOUNTAIN = {
  id: 'mountain', name: 'Monk Mountain', climbs: 3,
  zones: ['the monastery gate', 'the training grounds', 'the cliff temples', 'the cloud line', 'the eagle heights', 'the snowy peak', 'the summit shrine'],
  sky: ['#e8895f', '#c9636c', '#93507f', '#5f4585', '#3a3d78', '#222d60', '#131a42'],
  cloud: ['#5b3f78', '#875280', '#b9708a', '#e09a98', '#f6c5ae', '#ffead2'],
  clouds: { from: 520, gap: 100 },
  farSpeed: 0.13, mist: MIST,
  stars: (camera) => clamp((camera - 700) / 900, 0, 1),
  half, paintChunk, paintPerch, paintFar, drawLife,
};
