// titan.js: the fourth map, Atlantis: a bronze giant who sleeps standing on the sea floor. The climb goes from
// his toes to the surface, where the top of his head turns out to be somebody's desert island. He
// wakes up on the way. It has the same parts as the tree in art.js, which says what each part is for.
// `up` is the height in art pixels, and `put(x, up, color)` sets one pixel of the slice.

import { clamp, mix, hash, noise, glow, drawSprite, pixelBuffer, shade, clump, rect, strip } from './pixels.js';

const BRONZE = ['#150f26', '#2e1a33', '#552d38', '#874b33', '#bd793d', '#e8b25b', '#ffe9a8'];
const PATINA = ['#0a1a2e', '#103242', '#1a5352', '#2c7a69', '#57a98a', '#9bdab2', '#dcf9d4'];
const SAND = ['#070a20', '#0d1433', '#1a2148', '#31305c', '#54456d'];
const BEACH = ['#8a6a4c', '#b8925c', '#e3c283', '#fbe9b4'];
const CLIFF = ['#3d3550', '#5c4d62', '#85706f', '#b3977f', '#dcc49c'];
const GRASS = ['#1d5a45', '#2f8450', '#57b355', '#a0da64', '#e0f59a'];
const CORALS = [
  ['#3a0f3a', '#7a1c50', '#c23566', '#ff6b7d', '#ffa796', '#ffe0c8'],
  ['#3d1a22', '#8a3522', '#d9622b', '#ff9a3d', '#ffc966', '#fff0b0'],
  ['#1c1450', '#3b2490', '#6b3fd0', '#a06cf5', '#cfa5ff', '#f3e2ff'],
];
const DAY = ['#fff6cf', '#ffe9ac', '#d3efc6', '#8fe0d8', '#55c3e4', '#3c97da', '#2f73c8'];
const CLOUD = ['#8fb9dc', '#b5d4ea', '#d8ebf5', '#f4fbff', '#ffffff', '#ffffff'];
const WOOD = ['#1d1420', '#3c2630', '#664033', '#98683f', '#cf9d5c'];
const EMBER = '#ff8a3c', GOLD = '#ffd75e', INK = '#0a0a1e', FOAM = '#f2ffff', LAMP = '#ffe08a';

const BELT = 690, HEART = 1120, CHEST = 1250, EYES = 1695, SEA = 1900, PEAK = 2262;

// The giant's own size: everything across him is measured in this, so he fits every screen.
const sizeOf = (W) => Math.round(Math.min(W * 0.3, 104));
// In an endless climb his body goes on and on: after the chest comes the next belt.
const bodyUp = (up, endless) => (endless && up > BELT ? BELT + (up - BELT) % (CHEST - BELT) : up);

// Half his width at some heights, in between it changes smoothly.
const SHAPE = [[0, 1.1], [60, 0.95], [90, 0.8], [220, 0.86], [330, 0.8], [429, 0.84], [430, 1.12], [689, 0.88], [690, 0.94],
  [740, 0.94], [741, 0.84], [900, 0.8], [1120, 0.98], [1290, 1.06], [1370, 0.8], [1440, 0.46], [1500, 0.5], [1560, 0.78], [1700, 0.86],
  [1830, 0.88], [1890, 1.18], [1915, 1.1], [2010, 0.84], [2100, 0.6], [2190, 0.4], [PEAK, 0.22]];
function shapeAt(u) {
  const next = SHAPE.findIndex(([from]) => from > u);
  if (next < 1) return next ? SHAPE.at(-1)[1] : SHAPE[0][1];
  const [a, wideA] = SHAPE[next - 1], [b, wideB] = SHAPE[next];
  return mix(wideA, wideB, (u - a) / (b - a));
}
const half = (up, W, endless) => shapeAt(bodyUp(up, endless)) * sizeOf(W);

// ---------- the giant ----------

// Old bronze, green in patches. The deeper, the darker.
function metal(value, x, up, green = 0) {
  const old = noise(x / 19 + 7, up / 27) * 0.7 + noise(x / 5, up / 6 + 60) * 0.3 + (value < 2.2 ? 0.1 : 0) + green;
  const dim = clamp(1 - up / 1300, 0, 1) * 1.1;
  return shade(old > 0.53 ? PATINA : BRONZE, value - dim + (noise(x / 3, up / 3 + 90) - 0.5) * 1.1, x, up);
}

const KEY = ['#######.', '#.....#.', '#.###.#.', '#.#...#.', '#.#####.', '#.......', '########']; // a Greek pattern

// A ball that light falls on from the upper left. `x` and `y` go from -1 to 1.
const ball = (x, y) => 3.4 - x * 1.5 + y * 1.5 - (x * x + y * y) ** 2 * 1.6;

function feet(dx, u, s) {
  const x = Math.abs(dx) / s, way = Math.sign(dx);
  for (let toe = 0; toe < 5; toe++) { // the big one is on the inside
    const tall = (0.17 - toe * 0.02) * s, wide = (0.125 - toe * 0.009) * s;
    const tx = (x * s - (0.2 + toe * 0.2) * s) / wide, ty = (u - tall * 0.8) / tall;
    if (tx * tx + ty * ty > 1) continue;
    if (Math.hypot(tx * 1.7, ty * 1.9 - 0.2) < 0.9) return 5.6 - tx * way; // the nail
    return ball(tx * way, ty) + 0.5;
  }
  const t = (x - 0.6) / 0.5;
  if (Math.abs(t) >= 1 || u > 14 + 70 * Math.sqrt(1 - t * t)) return null;
  const strap = Math.abs(u - 46 - t * 9) < 6 || Math.abs(t * 22 + u - 40) < 4; // sandals
  return 2.7 - t * way * 1.2 + u / 60 - t ** 4 + (strap ? 1.5 : 0);
}

function legs(dx, u, s) {
  const side = Math.sign(dx) || 1, t = (Math.abs(dx) - 0.46 * s) / (Math.min(shapeAt(u) - 0.46, 0.4) * s);
  const ring = Math.hypot(Math.abs(dx) - 0.46 * s, u - 376) / (0.36 * s);
  if (ring < 1) { // a sun on each knee
    if (ring < 0.45) return ball((Math.abs(dx) - 0.46 * s) * side / (0.45 * 0.36 * s), (u - 376) / (0.45 * 0.36 * s)) + 0.8;
    return ring > 0.9 ? 5 : ring < 0.52 ? 1 : 3.2 + Math.sin(Math.atan2(u - 376, Math.abs(dx) - 0.46 * s) * 14) * 1.5;
  }
  if (Math.abs(t) > 1) return null;
  let value = 3.4 - t * side * 1.3 - t ** 4 * 2;
  const band = u % 62;
  if (band < 2) value -= 1.8;
  else if (band < 5) value += 1.2;
  else if (band < 24 && Math.abs(band - 14 - 5 * Math.sin(dx / 3.4)) < 1.4) value += 1.7; // waves
  else if (band > 27 && Math.abs(t) < 0.1) value += t * side < 0 ? 1.4 : -1.4; // the shin
  return u > 400 ? value - 1.4 : value; // in the shadow of the skirt
}

// Two rows of bronze strips.
function skirt(dx, u, s) {
  const a = dx / (shapeAt(u) * s);
  if (Math.abs(a) > 1) return null;
  for (const [from, shift] of [[556, 0], [432, 0.5]]) {
    const place = (a + 1) * 4.5 + shift, t = (place - Math.floor(place)) * 2 - 1, end = from + t * t * 14;
    if (u < end) continue;
    const stud = Math.hypot(t * s * 0.1, u - from - 20) < 0.045 * s;
    const shadow = from < 500 && u > 540 ? 1.5 : 0;
    return 3.3 - a * 1.3 - t ** 4 * 2.2 - shadow + (stud ? 2.2 : 0) + (u < end + 3 ? 1.2 : 0) + (Math.abs(Math.abs(t) - 0.55) < 0.1 ? -0.8 : 0);
  }
  return null;
}

function belt(dx, u, s) {
  const ring = Math.hypot(dx, u - 715), big = 0.32 * s + 5;
  if (ring < big) return ring > big - 3 ? 5.4 : 3 + Math.sin(Math.atan2(u - 715, dx) + ring * 0.55) * 1.9; // a sea shell
  const row = Math.floor((u - 701) / 4);
  const key = row >= 0 && row < 7 && KEY[6 - row][Math.floor((dx + 800) / 3) % 8] === '#';
  return 2.9 - dx / s * 1.3 + (key ? 1.8 : 0) + (u < 693 || u > 737 ? 1.7 : 0);
}

function torso(dx, u, s) {
  const a = dx / s, side = Math.abs(a), wide = shapeAt(u);
  let value = 3.7 - a * 1.4 - (a / wide) ** 6 * 1.6;
  if (u < 1010) { // the belly
    const row = (u - 741 - side * 22 + 62) % 62;
    if (side < 0.46) value += (row < 3 ? -1.5 : row < 6 ? 1 : 0) - (side < 0.025 ? 1.5 : 0);
    else if (side < 0.49) value -= 1.4;
  } else { // the chest
    const e = Math.hypot((side - 0.46) / 0.46, (u - 1150) / 92);
    if (e < 1) value += 0.9 - e * 0.8;
    else if (e < 1.07) value -= 1.5;
  }
  return value;
}

// Where the chest is broken open. Hot cracks run out from it.
function wound(dx, u, s) {
  const ring = Math.hypot(dx, u - HEART), angle = Math.atan2(u - HEART, dx), edge = s * (0.33 + (noise(angle * 2.5 + 9, 3) - 0.5) * 0.16);
  if (ring < edge - 2) return shade(['#12060f', '#2c0a18', '#5a1520', '#99301f'], 0.2 + (ring / edge) ** 2 * 2.6 + (Math.abs(dx) % 9 < 2 ? 0.7 : 0), dx, u);
  if (ring < edge) return BRONZE[6];
  if (ring < edge * 2.1 && Math.abs(noise(angle * 2.7 + 20, ring / 22) - 0.5) < 0.05 * (2.2 - ring / edge)) return ring < edge * 1.5 ? GOLD : EMBER;
  return null;
}

// How wide the beard is, from its tip on the chest up to the ears.
const beardHalf = (u) => (u < 1400 ? mix(0.05, 0.5, clamp((u - 1225) / 175, 0, 1)) : mix(0.5, 0.82, clamp((u - 1400) / 150, 0, 1)));

function head(dx, u, s) {
  const a = dx / s, side = Math.abs(a), wide = shapeAt(u);
  const moustache = Math.hypot((side - 0.2) / 0.25, (u - 1604 + side * 34) / 12);
  if (moustache < 1) return [3.6 + Math.sin(u / 2.2 + side * 16) * 1.3 - a, 0.5];
  if (u < 1572 + clamp((side - 0.4) / 0.4, 0, 1) * 130) {
    if (Math.abs(u - 1580) < 4 && side < 0.2) return [0.3, 0];
    return [3 + Math.sin(dx / (s * 0.05) + Math.sin(u / 19) * 1.9) * 1.3
      + Math.sin(dx / (s * 0.017) + Math.sin(u / 11 + side * 3) * 2.2) * 0.9 - a * 1.2, 0.5]; // curls, always green
  }
  let value = 4.1 - a * 1.5 - (a / wide) ** 6 * 2;
  if (Math.abs(u - 1580) < 4 && side < 0.2) return [0.3, 0];
  const nose = mix(0.17, 0.07, clamp((u - 1622) / 76, 0, 1));
  if (u > 1618 && u < 1722 && side < nose) return [u < 1624 && side > 0.05 ? 0.6 : 4.6 - (a / nose) * 1.7, -0.1];
  const e = Math.hypot((side - 0.4) / 0.23, (u - EYES) / 15);
  if (e < 1) return [u < EYES - 8 ? 1 : 4.3 - a * 0.8 + (u - EYES) / 14, -0.1]; // the lid is down
  if (e < 1.5) value -= 1.9;
  const brow = u - 1728 + (side - 0.35) ** 2 * 70;
  if (Math.abs(brow) < 6 && side > 0.08 && side < 0.72) value += brow > 0 ? 1.6 : -0.4;
  if (side < 0.5 && u > 1738 && u < 1762 && (u + Math.round(side * 10)) % 9 < 1.5) value -= 1.3; // the frown
  return [value, 0];
}

function crown(dx, u, s) {
  const a = dx / s;
  if (u < 1812) { // the band, with a jewel in every field
    if (Math.abs(a) > 0.98) return null;
    const field = (dx + 900) / (s * 0.28), t = (field % 1) * 2 - 1, jewel = Math.hypot(t * s * 0.14, u - 1787) < 0.075 * s + 1;
    if (jewel) return CORALS[Math.floor(field) % 3][clamp(Math.round(3.4 - t * 1.6 + (u - 1787) / 5), 1, 5)];
    return metal(u < 1766 || u > 1808 ? 5.8 : 3.7 - a * 1.2 - (Math.abs(t) > 0.9 ? 1.5 : 0), dx, u, -0.15);
  }
  const spike = ((a + 0.9) / 0.3) % 1 * 2 - 1, tall = 1 - Math.abs(spike);
  if (Math.abs(a) > 0.88 || u > 1812 + tall * 142) return null; // the tips reach out of the water
  return metal(4.4 - spike * 1.5, dx, u, -0.1);
}

// The island. Nobody who lives here knows what it is.
function island(dx, u, s) {
  const wide = shapeAt(u) * s + (noise(u / 9, 55) - 0.5) * 9;
  if (Math.abs(dx) > wide) return null;
  const a = dx / wide;
  if (u < SEA + 17 + noise(dx / 11, 4) * 9) return shade(BEACH, 2 - a * 0.8 + (noise(dx / 7, u / 3) - 0.5) * 1.5 - (u < SEA ? 1.2 : 0), dx, u);
  const layer = (u + Math.floor(noise(dx / 12, 5) * 6) * 8 + noise(dx / 4, 6) * 3) % 47; // terraces with grass on top
  if (layer > 25 + noise(dx / 3, 8) * 12) return shade(GRASS, 0.6 + (layer - 25) / 7.5 - a * 0.7 + (hash(dx, u) - 0.5), dx, u);
  return shade(CLIFF, 2.6 - a * 1.5 + (noise(dx / 9, u / 12) - 0.5) * 3 - (layer > 20 ? 1.4 : 0), dx, u);
}

function bodyColor(dx, u, up, s, whole) {
  if (whole && u > 1860) {
    const color = crown(dx, u, s);
    if (color && u < 1954) return color;
    return island(dx, u, s);
  }
  let value, green = 0;
  if (u < BELT) {
    value = u >= 430 ? skirt(dx, u, s) : null;
    value ??= u < 85 ? feet(dx, u, s) : null;
    value ??= u > 50 ? legs(dx, u, s) : null;
    if (value === null) return null;
  } else {
    if (whole && u > 1765) return crown(dx, u, s) ?? island(dx, u, s);
    if (whole && u > 1225 && Math.abs(dx) < beardHalf(u) * s + Math.sin(u / 7) * 2 && u < 1720) [value, green] = head(dx, u, s);
    else if (whole && u > 1500) { if (Math.abs(dx) < shapeAt(u) * s) [value, green] = head(dx, u, s); else return null; }
    else {
      if (whole) { // plates on the shoulders, over the edge of the body
        const px = (Math.abs(dx) - s) / (s * 0.42), py = (u - 1300) / 74, ring = Math.hypot(px, py);
        if (ring < 1) return metal(ball(px * Math.sign(dx), py) + (ring * 5 % 1 < 0.16 ? -1.6 : ring * 5 % 1 < 0.32 ? 1 : 0), dx, up);
      }
      if (Math.abs(dx) > shapeAt(u) * s) return null;
      const hot = wound(dx, u, s);
      if (hot) return hot;
      value = u < 741 ? belt(dx, u, s) : torso(dx, u, s);
    }
  }
  return metal(value, dx, up, green);
}

// A round limb from one point to another, with rings around its wrist.
function limb(put, fromX, fromUp, toX, toUp, thick, bottom, top) {
  const longX = toX - fromX, longUp = toUp - fromUp, long = longX * longX + longUp * longUp;
  for (let up = Math.max(bottom, Math.floor(Math.min(fromUp, toUp) - thick)); up <= Math.min(top, Math.max(fromUp, toUp) + thick); up++) {
    for (let x = Math.floor(Math.min(fromX, toX) - thick); x <= Math.max(fromX, toX) + thick; x++) {
      const t = clamp(((x - fromX) * longX + (up - fromUp) * longUp) / long, 0, 1);
      const ox = (x - fromX - longX * t) / thick, oy = (up - fromUp - longUp * t) / thick;
      if (ox * ox + oy * oy > 1) continue;
      const cuff = t > 0.72 && t < 0.95 ? (t * 40 % 2 < 1 ? 1.4 : 0.2) : 0;
      put(x, up, metal(ball(ox, oy) + cuff, x, up));
    }
  }
}

// ---------- who moved in ----------

function trident(put, W, x, bottom, top, endless) {
  const shaft = endless ? Infinity : 2010, spread = Math.min(22, W / 2 - Math.abs(x - W / 2) - 4);
  for (let up = Math.max(bottom, -14); up < Math.min(top, shaft); up++) {
    for (let o = -3; o <= 3; o++) put(x + o, up, metal(up % 90 < 7 ? 5.5 - o * 0.5 : 3.6 - o * 0.8, x + o, up));
    const weed = Math.round(Math.sin(up / 12) * 4); // seaweed winds around it
    if (up < SEA && Math.cos(up / 12) > -0.2) rect(put, x + weed - 1, up, 3, 1, GRASS[up % 5 ? 1 : 2]);
  }
  if (endless || top < 1990) return;
  for (let o = -spread; o <= spread; o++) for (let k = 0; k < 6; k++) put(x + o, 2008 + k + Math.round((o / spread) ** 2 * 10), metal(5 - k * 0.6, x + o, 2008 + k, -0.2));
  for (const side of [-1, 0, 1]) {
    const tall = side ? 66 : 92;
    for (let k = 0; k < tall; k++) {
      const left = tall - k, wide = left < 18 ? Math.min(left * 0.4, 5) * (left > 13 ? (18 - left) / 5 : 1) + 0.5 : 1.5;
      for (let o = -Math.ceil(wide); o <= wide; o++) put(x + side * (spread - 2) + o, 2014 + (side ? 8 : 0) + k, metal(5.2 - o * 0.6, x + o, 2014 + k, -0.3));
    }
  }
}

function coral(put, x, up, seed, tall = 15) {
  const colors = CORALS[Math.floor(hash(seed, 600) * 3)], kind = hash(seed, 601);
  if (kind < 0.4) { // a brain coral
    clump((px, py, hex) => put(px, -py, hex), x, -up - 4, 6 + (hash(seed, 602) * 6 | 0), colors, seed, 0.7);
    return;
  }
  for (let arm = 0; arm < 5; arm++) { // fingers or tubes
    const lean = (arm - 2) * 0.42, high = tall * (0.6 + hash(seed, arm + 603) * 0.7);
    for (let o = 0; o < high; o++) {
      const middle = Math.round(x + lean * o + Math.sin(o / 3 + arm) * 1.2);
      rect(put, middle - 1, up + o, kind < 0.7 ? 2 : 4, 1, colors[clamp(Math.round(1 + o / high * 3.4), 0, 4)]);
    }
    if (kind >= 0.7) rect(put, Math.round(x + lean * high) - 1, Math.round(up + high), 4, 1, colors[0]);
    else rect(put, Math.round(x + lean * high + Math.sin(high / 3 + arm) * 1.2) - 1, Math.round(up + high), 3, 2, colors[5]);
  }
}

// A galleon that ran into him long ago and never came loose.
function wreck(put, x, up) {
  const cos = Math.cos(0.34), sin = Math.sin(0.34);
  for (let dy = -60; dy < 100; dy++) {
    for (let dx = -72; dx < 72; dx++) {
      const along = dx * cos + dy * sin, high = -dx * sin + dy * cos; // in the ship's own directions
      const a = Math.abs(along);
      let color = null;
      const deck = 9 + (along / 46) ** 2 * 11 + (along < -27 ? 9 : 0), keel = -15 + (along / 46) ** 4 * 20;
      if (a < 46 && high < deck && high > keel) {
        const gone = noise(along / 6 + 3, high / 6) > 0.72;
        const port = Math.abs(high - 2) < 2.5 && (along + 60) % 13 < 5 && along > -34 && along < 34;
        color = gone ? INK : port ? (hash(Math.floor((along + 60) / 13), 620) < 0.6 ? '#6ff5d0' : INK)
          : high > deck - 2 ? WOOD[4] : WOOD[(Math.floor(high) + 60) % 4 === 0 ? 1 : high < -6 ? 2 : 3];
      }
      for (const [mast, tall] of [[-14, 72], [16, 58]]) {
        if (Math.abs(along - mast) < 1.3 && high >= deck && high < tall) color = WOOD[3];
        if (Math.abs(high - tall + 12) < 1 && Math.abs(along - mast) < 15) color = WOOD[4];
        const sail = tall - 13 - high; // in rags
        if (sail > 0 && sail < 26 + noise(along / 3, mast) * 16 - 8 && Math.abs(along - mast) < 13 + Math.sin(sail / 8) * 2
          && noise(along / 5, high / 5 + mast) < 0.66) color = shade(['#4a5578', '#8391ad', '#c4cfd6', '#eef2e6'], 2.3 - (along - mast) / 12, dx, dy);
      }
      if (color) put(x + dx, up + dy, color);
    }
  }
}

// Houses made of barnacles, with strings of lights between them.
function town(put, middle, up, s) {
  const homes = [];
  for (let i = 0; i < 12; i++) {
    homes.push({ x: Math.round(middle + ((i % 3) - 1) * s * 0.5 + (hash(i, 630) - 0.5) * s * 0.2), up: up + Math.floor(i / 3) * 58 + Math.round(hash(i, 631) * 22), size: 7 + Math.round(hash(i, 632) * s * 0.07) });
  }
  homes.forEach(({ x, up: from, size }, i) => {
    const next = homes[i + 1];
    if (!next || i % 3 === 2) return;
    for (let k = 0; k <= 40; k++) {
      const t = k / 40, px = Math.round(mix(x, next.x, t)), py = Math.round(mix(from + size, next.up + next.size, t) - Math.sin(t * Math.PI) * 9);
      put(px, py, INK);
      if (k % 6 === 3) rect(put, px, py - 2, 2, 2, [GOLD, '#ff7d8a', '#7df0ff'][k % 3 ? 1 : (k / 3 | 0) % 2 * 2]);
    }
  });
  homes.forEach(({ x, up: from, size }, i) => {
    for (let o = 0; o < size * 1.5; o++) {
      const wide = Math.round(size * (1 - o / (size * 1.5) * 0.6));
      for (let dx = -wide; dx <= wide; dx++) put(x + dx, from + o, Math.abs(dx) === wide ? INK : shade(['#5c5a7a', '#8f8da6', '#c9c4c6', '#f7efdc'], 2.4 - dx / size * 1.3 - (Math.round(dx * 9 / wide) % 3 ? 0 : 1.3), dx, o));
    }
    const top = from + Math.round(size * 1.5);
    rect(put, x - (size * 0.4 | 0), top, (size * 0.4 | 0) * 2 + 1, 1, INK);
    rect(put, x - size, from - 1, size * 2 + 1, 1, WOOD[3]);
    rect(put, x - 1, from, 3, 5, hash(i, 633) < 0.5 ? '#b5384a' : '#2d6f9c');
    for (const dx of size > 9 ? [-5, 4] : [4]) rect(put, x + dx, from + 5, 2, 3, LAMP);
  });
}

function palm(put, x, up, tall, lean) {
  for (let o = 0; o < tall; o++) rect(put, x + Math.round(lean * (o / tall) ** 2) - 1, up + o, 3, 1, WOOD[o % 4 ? 3 : 2]);
  const topX = x + lean, topUp = up + tall;
  for (let leaf = 0; leaf < 7; leaf++) {
    const way = (leaf - 3) / 3;
    for (let o = 0; o < 19; o++) {
      const px = topX + Math.round(way * o + Math.sign(way) * 1), py = topUp + Math.round((1 - Math.abs(way)) * o * 0.8 + o * 0.35 - o * o * 0.045);
      rect(put, px, py - (o > 3 && o % 2 ? 3 : 1), 1, o > 3 && o % 2 ? 4 : 2, GRASS[o % 2 ? 1 : 3]);
    }
  }
  for (const dx of [-2, 1]) rect(put, topX + dx, topUp - 3, 2, 3, WOOD[2]);
}

// Someone has been living up here for a while.
const HELP = ['#.#.###.#...##.', '#.#.#...#...#.#', '###.##..#...##.', '#.#.#...#...#..', '#.#.###.###.#..'];
function castaway(put, middle, s) {
  const stones = Math.round(middle - 15);
  rect(put, stones - 3, 1985, 37, 16, GRASS[2]);
  HELP.forEach((row, r) => [...row].forEach((dot, c) => { if (dot === '#') rect(put, stones + c * 2, 1996 - r * 2, 2, 2, '#fffbe8'); }));
  const x = Math.round(middle + s * 0.16), up = 2096; // the hut
  rect(put, x - 15, up - 3, 31, 3, WOOD[4]);
  for (const dx of [-13, 11]) rect(put, x + dx, up - 13, 2, 10, WOOD[2]);
  for (let dx = -11; dx <= 11; dx++) rect(put, x + dx, up, 1, 14, WOOD[dx % 4 ? 3 : 2]);
  rect(put, x - 8, up, 6, 10, INK);
  rect(put, x + 2, up + 4, 6, 6, LAMP);
  for (let o = 0; o < 13; o++) for (let dx = -16 + o; dx <= 16 - o; dx++) put(x + dx, up + 13 + o, BEACH[(dx * 3 + o * 2 + 99) % 5 > 2 ? 1 : 2]);
  palm(put, Math.round(middle - s * 0.62), SEA + 22, 44, -9);
  palm(put, Math.round(middle + s * 0.6), SEA + 30, 38, 10);
  palm(put, middle, PEAK - 3, 46, 6);
}

// ---------- the painting ----------

// The sky over the sea, with the sun right behind the island.
function paintAir(put, W, bottom, top) {
  const sunUp = 2215, size = W < 250 ? 46 : 70;
  for (let up = bottom; up < top; up++) {
    for (let x = 0; x < W; x++) {
      const ring = Math.hypot(x - W / 2, up - sunUp);
      let color = shade(DAY, (up - SEA) / 78 - Math.max(0, 1 - ring / (size * 2.6)) * 3, x, up);
      if (ring < size) color = ring < size - 4 ? '#fffdf0' : '#fff0a8';
      const far = 5 + noise(x / 13, 71) * 22 - 9; // other islands. Or are they?
      if (up - SEA < far) color = up - SEA < far - 3 ? '#7cb8c4' : '#a5d4c4';
      put(x, up, color);
    }
  }
}

function seabed(put, W, bottom) {
  const ground = (x) => Math.round(noise(x / 17, 80) * 9) - 3;
  for (let x = 0; x < W; x++) {
    for (let up = bottom; up < ground(x); up++) {
      const crack = Math.abs(noise(x / 23, up / 9 + 85) - 0.5) < 0.022 && up < -5 && noise(x / 40, up / 20 + 95) > 0.52;
      put(x, up, crack ? (hash(x, up) < 0.6 ? EMBER : GOLD) : shade(SAND, 3.4 + up / 26 + (noise(x / 8, up / 2) - 0.5) * 1.8 + (up > ground(x) - 2 ? 1 : 0), x, up));
    }
  }
  for (let i = 0; i < W / 26; i++) {
    const x = Math.round((i + hash(i, 640)) * 26);
    if (hash(i, 641) < 0.6) coral(put, x, ground(x) - 3, i + 50, 17);
    else for (let o = 0; o < 11; o++) rect(put, x - 6 + (o >> 1), ground(x) - 2 + o, 13 - (o >> 1) * 2, 1, o > 8 ? EMBER : SAND[1 + (o % 3 === 0)]); // a hot vent
  }
}

function paintChunk(index, size, W, endless) {
  const { set, finish } = pixelBuffer(W, size);
  const bottom = index * size, top = bottom + size, middle = Math.round(W / 2), s = sizeOf(W);
  const put = (x, up, hex) => set(Math.floor(x), top - 1 - Math.floor(up), hex);
  const near = (from, to) => top > from && bottom < to;

  if (!endless && top > SEA) paintAir(put, W, Math.max(bottom, SEA), top);
  trident(put, W, Math.round(middle - s * 1.36), bottom, top, endless);
  if (!endless && near(840, 1380)) { // his arms: one holds the trident
    limb(put, middle - s * 1.05, 1300, middle - s * 1.3, 1120, s * 0.2, bottom, top);
    limb(put, middle - s * 1.3, 1120, middle - s * 1.34, 985, s * 0.17, bottom, top);
    for (let finger = 0; finger < 4; finger++) limb(put, middle - s * 1.5, 984 - finger * 9, middle - s * 1.2, 982 - finger * 9, 5.5, bottom, top);
    limb(put, middle + s * 1.05, 1300, middle + s * 1.26, 1100, s * 0.2, bottom, top);
    limb(put, middle + s * 1.26, 1100, middle + s * 1.06, 900, s * 0.17, bottom, top);
    for (let finger = 0; finger < 4; finger++) limb(put, middle + s * (0.96 + finger * 0.08), 892, middle + s * (0.94 + finger * 0.075), 862 + Math.abs(finger - 1.4) * 5, 4.5, bottom, top);
  }
  for (let up = Math.max(bottom, 0); up < top && (endless || up <= PEAK); up++) {
    const u = bodyUp(up, endless), wide = Math.ceil(s * 1.45);
    for (let dx = -wide; dx <= wide; dx++) {
      const color = bodyColor(dx, u, up, s, !endless);
      if (color) put(middle + dx, up, color);
    }
  }
  for (let i = Math.max(0, Math.floor((bottom - 110) / 47)); 70 + i * 47 < top + 30; i++) { // coral along his edges
    const up = 70 + i * 47 + Math.round(hash(i, 650) * 20), side = i % 2 ? 1 : -1;
    if (!endless && up > 1440) break;
    coral(put, Math.round(middle + side * (half(up, W, endless) - 5 - hash(i, 651) * 9)), up, i);
  }
  if (near(480, 680)) wreck(put, Math.round(middle + s * 0.62), 552);
  if (!endless && near(760, 1010)) town(put, middle, 768, s);
  if (endless) for (let up = 768; up < top; up += CHEST - BELT) if (near(up, up + 240)) town(put, middle, up, s);
  if (bottom <= 0) seabed(put, W, bottom);
  if (!endless && top > SEA) castaway(put, middle, s);
  return finish();
}

// ---------- what you land on ----------

function paintPerch(side, color, stand, up, standRow, endless) {
  const width = stand * 2 + 1, kind = hash(Math.round(up), 677);
  const { set, finish } = pixelBuffer(width, 58);
  const put = (x, y, hex) => set(side > 0 ? x : width - 1 - x, standRow - y, hex); // here `y` goes up from the feet
  if (!endless && up > SEA - 20) { // out of the water: planks from the wreck, tied together
    for (let x = 0; x < width; x++) {
      for (let o = 0; o < 5; o++) put(x, -o, WOOD[x % 9 === 0 ? 1 : 4 - (o >> 1)]);
      const strut = Math.round(21 - x * 0.75);
      if (strut > 4) rect(put, x, -strut - 2, 1, 3, WOOD[2]);
    }
    for (const x of [6, width - 7]) rect(put, x, -7, 3, 8, BEACH[3]);
  } else if (kind < 0.4) { // a giant clam that holds on to him, with a pearl
    for (let x = 0; x < width; x++) {
      const a = (x - stand) / (stand + 1), deep = Math.sqrt(1 - a * a);
      const lip = Math.round(Math.abs(Math.sin(x / 3.4)) * 3);
      for (let o = 0; o < 5 * deep + 1; o++) put(x, -o, shade(CORALS[2], 4.6 - o * 0.5 - a, x, o));
      for (let o = 5; o < 9 - lip; o++) put(x, -o, '#2a0f3c');
      for (let o = 9 - lip; o < 21 * deep; o++) put(x, -o, shade(['#6a5a86', '#a596ad', '#e0d2cc', '#fff6e2'], 3 - (o / 21) * 2.6 - a * 0.8 - (x % 7 < 2 ? 1 : 0), x, o));
    }
    rect(put, stand + 4, -8, 4, 4, '#fff6fb');
    rect(put, stand + 5, -8, 3, 1, '#c9a8e0');
  } else if (kind < 0.7) { // a shelf of coral
    const colors = CORALS[kind < 0.55 ? 0 : 1];
    for (let x = 0; x < width; x++) {
      const out = x / width, thick = mix(17, 5, out) + noise(x / 3, up) * 6 - Math.max(0, out - 0.88) * 45;
      for (let o = 0; o < thick; o++) put(x, -o, shade(colors, 5 - (o / thick) * 4.4 + noise(x / 3, o / 2 + up) - 0.5, x, o));
      if (x % 5 === 2) rect(put, x, -Math.round(thick) - 3 - (hash(x, 13) * 5 | 0), 2, 4, colors[3]);
    }
  } else { // one of his own plates, with waves on it and a lamp underneath
    for (let x = 0; x < width; x++) {
      const out = x / width, thick = Math.round(13 - out * 5);
      for (let o = 0; o < thick; o++) {
        const wave = Math.abs(o - 5 - 2 * Math.sin(x / 2.6)) < 0.9;
        put(x, -o, (wave ? GOLD : shade(noise(x / 6, o / 4 + up) > 0.5 ? PATINA : BRONZE, o === thick - 1 ? 1.2 : 5 - o * 0.25, x, o)));
      }
    }
    rect(put, width - 9, -13, 1, 5, INK);
    rect(put, width - 11, -19, 5, 6, BRONZE[4]);
    rect(put, width - 10, -18, 3, 4, '#8dfbe4');
  }
  strip(put, stand, color);
  return finish();
}

// ---------- far away ----------

const FAR_TALL = 330;
const MURK = '#081a42';
// He is not the only one: more giants stand in the dark, above the roofs of a drowned city.
function paintFar(W) {
  const far = pixelBuffer(W, FAR_TALL);
  const put = (x, up, hex) => far.set(Math.round(x), FAR_TALL - 1 - Math.round(up), hex);
  for (const [place, tall, color, edge, eyes] of [[0.14, 250, '#0d2a5c', '#173f78', '#6fd8ff'], [0.87, 305, '#0b2350', '#14366b', '#4fa8d8']]) {
    const s = tall * 0.11, x = W * place;
    for (let up = 0; up < tall; up++) {
      const u = up / tall * 1860, wide = (u < 430 ? 0.8 : shapeAt(u)) * s + (u > 1240 && u < 1370 ? s * 0.35 : 0);
      for (let dx = -Math.round(wide); dx <= wide; dx++) if (u > 430 || Math.abs(dx) > 2) put(x + dx, up, dx < -wide + 1.5 ? edge : color);
    }
    for (let up = 0; up < tall * 1.12; up++) rect(put, x - s * 1.5, up, 2, 1, color);
    for (const side of [-1, 0, 1]) rect(put, x - s * 1.5 + side * 6, tall * 1.08 + (side ? 0 : 5), 2, 16, color);
    rect(put, x - s * 1.5 - 6, tall * 1.07, 14, 2, color);
    for (let spike = -2; spike <= 2; spike++) for (let o = 0; o < 16; o++) rect(put, x + spike * s * 0.36 - (15 - o) / 5, tall + o, (15 - o) / 2.5 + 1, 1, color);
    for (const side of [-1, 1]) rect(put, x + side * s * 0.4 - 1, tall * 0.911, 3, 1, eyes);
  }
  for (let i = 0; i * 19 < W + 19; i++) { // temples and towers
    const x = i * 19 + hash(i, 660) * 9, tall = Math.round(48 + hash(i, 661) * 52), wide = 11 + (hash(i, 662) * 7 | 0);
    const temple = hash(i, 663) < 0.5;
    for (let dx = 0; dx < wide; dx++) {
      const roof = temple ? Math.round((1 - Math.abs(dx / wide * 2 - 1)) * 7) : hash(dx >> 2, i) * 9;
      for (let up = 0; up < tall + roof; up++) {
        if (temple && dx % 4 > 1 && up < tall - 5 && up > 44) continue; // between the columns
        put(x + dx, up, !temple && dx % 4 === 1 && up % 7 < 3 && hash(i * 9 + dx, up / 7 | 0) < 0.16 ? '#4fd8c8' : dx === 0 ? '#12356b' : '#071a40');
      }
    }
  }
  for (let x = 0; x < W; x++) for (let up = 0; up < 60; up++) if (up < 34 + (hash(x, up) - 0.5) * 34 + noise(x / 20, 12) * 14) put(x, up, MURK);
  return far.finish();
}

// ---------- what moves ----------

const HEART_SHAPE = ['..rr...rr..', '.rwwr.rrrr.', 'rwwrrrrrrrr', 'rwrrrrrrrrd', 'rrrrrrrrrrd', '.rrrrrrrrd.', '..rrrrrrd..', '...rrrrd...', '....rrd....', '.....d.....'];
const HEART_COLORS = { r: '#ff6a3c', w: '#fff3b8', d: '#b8262f' };
const ANGLER = [ // these all swim to the right
  '...........kk.........',
  '.......kkkkkbkk.......',
  'k....kkbbbbbbbbkk.....',
  'bk..kbbbbbbbbbbbbk....',
  'kbkkbbbbkbbbbbbwwbk...',
  '.kbbbbbkbbbbbbbwkbbk..',
  'kbkkbbbbkbbbbbbbbbbbt.',
  'bk..kbbbbbbbbkkkktktk.',
  'k....kbbbbbbktktktkt..',
  '......kkbbbbbkkkkkbk..',
  '........kkkbbbbbkkk...',
];
const ANGLER_COLORS = { k: '#050818', b: '#1b2a55', w: '#eafcff', t: '#dff6ff' };
const SUB = [
  '........kkkk..........',
  '........kYYk..........',
  '.......kkYYkk.........',
  '.k..kkkkYYYYkkkkkk....',
  'ck.kYYYYYYYYYYYYYYkk..',
  'ckkyYkkYYkkYYkkYYYwwk.',
  'ckkyYggYYggYYggYYYwwwk',
  'ckkyyyyyyyyyyyyyyywwk.',
  'ck.kyyyyyyyyyyyyyykk..',
  '.k..kkkkkkkkkkkkkk....',
];
const SUB_COLORS = { k: INK, Y: '#ffd23d', y: '#d98f1f', g: '#8df3ff', w: '#f2ffff', c: '#cdd9e6' };

function whale(ctx, x, y, time, way) {
  for (let i = -38; i <= 38; i++) {
    const a = i / 38, body = a > -0.2 ? Math.sqrt(1 - ((a + 0.2) / 1.2) ** 4) * 12 : mix(2, 12, clamp((a + 1) / 0.8, 0, 1));
    const bend = Math.sin(time / 900 + i / 22) * (2 + (1 - a) * 2.4);
    const px = x + way * i, top = Math.round(y + bend - body), tall = Math.round(body * 2);
    ctx.fillStyle = '#2a4f8f';
    ctx.fillRect(px, top, 1, tall);
    ctx.fillStyle = '#4b7cc0';
    ctx.fillRect(px, top, 1, 2);
    ctx.fillStyle = i % 3 ? '#cfe4f2' : '#8fb3d6'; // the pleats on its belly
    if (a > -0.1) ctx.fillRect(px, top + Math.round(tall * 0.68), 1, Math.round(tall * 0.32));
  }
  const tail = Math.round(y + Math.sin(time / 900 - 2) * 7);
  ctx.fillStyle = '#2a4f8f';
  for (let o = 0; o < 11; o++) ctx.fillRect(x - way * (36 + o), tail - Math.round(o * 0.8), 1, 3 + (o < 5 ? o : 0)); // its flukes
  for (let o = 0; o < 14; o++) ctx.fillRect(x + way * (14 - o), Math.round(y + 8 + o * 0.7 + Math.sin(time / 900) * o * 0.3), 5, 1); // a fin
  ctx.fillStyle = INK;
  ctx.fillRect(x + way * 27, y + 1, 2, 2);
}

function jellyfish(ctx, x, y, time, seed) {
  const colors = CORALS[seed % 2 ? 0 : 2], squeeze = Math.sin(time / 420 + seed), wide = 8 + Math.round(squeeze * 1.5);
  glow(ctx, x, y, 24, colors[3], 0.55);
  ctx.globalAlpha = 0.85;
  for (let o = 0; o < 8; o++) {
    const across = Math.round(wide * Math.sqrt(1 - (o / 8.5) ** 2));
    ctx.fillStyle = colors[o > 5 ? 5 : o > 2 ? 4 : 3];
    ctx.fillRect(x - across, y - o, across * 2 + 1, 1);
  }
  for (let arm = -2; arm <= 2; arm++) {
    for (let o = 1; o < 18 - Math.abs(arm) * 3; o++) {
      ctx.fillStyle = colors[o % 4 ? 3 : 5];
      ctx.fillRect(Math.round(x + arm * 3 + Math.sin(time / 300 - o / 3 + arm) * (o / 7)), y + o, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

// His eyes open when you get close, and follow you past them.
function drawEyes(ctx, W, camera, screenY, time) {
  const open = clamp((camera - 1440) / 150, 0, 1) * (time % 5200 > 5040 ? 0.1 : 1);
  if (!open) return;
  const s = sizeOf(W), y = screenY(EYES), wide = s * 0.21, tall = 13 * open;
  const lookX = Math.sin(time / 1500) * wide * 0.25, lookY = clamp((EYES - camera) / 22, -5, 5) * open;
  for (const side of [-1, 1]) {
    const x = Math.round(W / 2 + side * s * 0.4);
    glow(ctx, x, y, wide * 2.4, '#3fd8ff', 0.6 * open);
    for (let o = -Math.floor(tall); o <= tall; o++) {
      const across = Math.round(wide * Math.sqrt(Math.max(0, 1 - (o / (tall + 0.5)) ** 2)));
      for (let dx = -across; dx <= across; dx++) {
        const ring = Math.hypot(dx - lookX, o - lookY), far = wide * 0.62;
        ctx.fillStyle = ring < far * 0.4 ? INK : ring < far * 0.62 ? '#eaffff' : ring < far ? (Math.round(ring) % 2 ? '#4fe3ff' : '#22a7e0') : '#10345c';
        ctx.fillRect(x + dx, y + o, 1, 1);
      }
    }
    ctx.fillStyle = '#ffffff';
    if (open > 0.5) ctx.fillRect(Math.round(x + lookX - wide * 0.3), Math.round(y + lookY - 4), 2, 2);
  }
}

function drawSurface(ctx, W, y, time) {
  for (let x = 0; x < W; x++) {
    const wave = Math.round(Math.sin(x / 11 + time / 520) * 2 + Math.sin(x / 5 - time / 340) * 1.2);
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = '#39c6dd';
    ctx.fillRect(x, y + wave, 1, 15 - wave);
    ctx.globalAlpha = 0.3;
    ctx.fillRect(x, y + 15, 1, 12);
    ctx.globalAlpha = 1;
    ctx.fillStyle = FOAM;
    ctx.fillRect(x, y + wave - 1, 1, hash(x >> 2, 690) < 0.4 ? 3 : 2);
    if (hash(x, Math.floor(time / 260)) < 0.06) ctx.fillRect(x, y + 5 + (hash(x, 691) * 8 | 0), 2, 1); // sparkles
  }
  // A message in a bottle.
  const x = Math.round(W * 0.84 + Math.sin(time / 2600) * 7), bob = y + Math.round(Math.sin(time / 520 + W * 0.076) * 2);
  ctx.fillStyle = '#7fe0a8';
  ctx.fillRect(x - 5, bob - 4, 9, 5);
  ctx.fillRect(x + 4, bob - 3, 3, 3);
  ctx.fillStyle = '#fff8dc';
  ctx.fillRect(x - 3, bob - 3, 5, 3);
  ctx.fillStyle = WOOD[2];
  ctx.fillRect(x + 7, bob - 3, 2, 3);
}

function drawLife(ctx, { W, H, camera, screenY, endless }, time) {
  const s = sizeOf(W), middle = Math.round(W / 2), surface = endless ? -Infinity : screenY(SEA);
  const seen = (y, room) => y > -room && y < H + room;
  // In endless climbs the same animals swim past again further up.
  const again = (up, span) => (endless ? up + Math.max(0, Math.round((camera - up) / span)) * span : up);
  const swim = (seed, speed, room) => { // across the screen and back around
    const span = W + room * 2;
    return Math.round((((hash(seed, 700) * span + time * speed) % span) + span) % span - room);
  };

  // Light falls in from above, stronger near the surface.
  const sunny = clamp((camera - 800) / 900, 0, 1);
  if (sunny && surface < H) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#7fe8ff';
    const from = Math.max(surface, 0);
    for (let i = 0; i < 6; i++) {
      const x = (hash(i, 701) * 1.5 - 0.1) * W + Math.sin(time / 2900 + i * 2) * 14, wide = 9 + hash(i, 702) * 22;
      ctx.globalAlpha = sunny * (0.07 + Math.sin(time / 1300 + i * 1.8) * 0.03);
      ctx.beginPath();
      ctx.moveTo(x, from);
      ctx.lineTo(x + wide, from);
      ctx.lineTo(x + wide * 2 - H * 0.35, H);
      ctx.lineTo(x - H * 0.35, H);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  // Kelp sways on the sea floor, and the vents blow smoke.
  if (seen(screenY(80), 130)) {
    for (let i = 0; i < 8; i++) {
      const x = (i % 2 ? 1 - hash(i, 703) * 0.17 : hash(i, 703) * 0.17) * W, tall = 70 + hash(i, 704) * 110;
      for (let o = 0; o < tall; o += 2) {
        const px = Math.round(x + Math.sin(o / 19 + time / 1100 + i) * (2 + o / 22));
        ctx.fillStyle = PATINA[o % 14 < 6 ? 2 : 3];
        ctx.fillRect(px, screenY(o), 2, 2);
        if (o % 10 === 0) ctx.fillRect(px + (o % 20 ? 2 : -4), screenY(o + 2), 4, 2);
      }
    }
    for (let i = 0; i < W / 26; i++) {
      if (hash(i, 641) < 0.6) continue; // the same places as in seabed()
      const x = Math.round((i + hash(i, 640)) * 26);
      glow(ctx, x, screenY(10), 17, EMBER, 0.6 + Math.sin(time / 300 + i) * 0.15);
      for (let k = 0; k < 7; k++) {
        const t = (time / 3800 + k / 7 + hash(i, 705)) % 1;
        ctx.globalAlpha = (1 - t) * 0.5;
        ctx.fillStyle = t < 0.2 ? EMBER : '#3a3a66';
        const big = 2 + Math.round(t * 6);
        ctx.fillRect(Math.round(x + Math.sin(t * 7 + k) * 5 * t) - (big >> 1), screenY(12 + t * 70), big, big);
      }
      ctx.globalAlpha = 1;
    }
  }

  // His heart, a double beat.
  const heartY = screenY(again(HEART, CHEST - BELT));
  if (seen(heartY, 90)) {
    const t = (time % 1250) / 1250, beat = Math.exp(-t * 9) + (t > 0.24 ? 0.7 * Math.exp((0.24 - t) * 9) : 0);
    glow(ctx, middle, heartY, s * (0.7 + beat * 0.4), '#ff5a2a', 0.55 + beat * 0.45);
    glow(ctx, middle, heartY, s * 0.35, GOLD, 0.4 + beat * 0.4);
    const big = W < 250 ? 1.5 : 3;
    ctx.save();
    ctx.translate(middle, heartY + 5 * big);
    ctx.scale(big * (1 + beat * 0.14), big * (1 + beat * 0.14));
    drawSprite(ctx, HEART_SHAPE, 0, 0, HEART_COLORS, false);
    ctx.restore();
  }
  if (!endless && seen(screenY(EYES), 70)) drawEyes(ctx, W, camera, screenY, time);

  // Lanterns of the deep.
  for (let i = 0; i < 2; i++) {
    const way = i ? -1 : 1, x = swim(i + 10, way * 0.013, 40), y = screenY(150 + i * 130) + Math.round(Math.sin(time / 900 + i) * 5);
    if (!seen(y, 50)) continue;
    const lureX = x + way * 15, lureY = y - 17 + Math.round(Math.sin(time / 400) * 2);
    drawSprite(ctx, ANGLER, x, y, ANGLER_COLORS, way < 0);
    ctx.fillStyle = '#31508c';
    for (let o = 0; o < 14; o++) ctx.fillRect(x + way * (o + 1), Math.round(mix(y - 11, lureY, Math.sin(o / 14 * Math.PI / 2))), 1, 1);
    glow(ctx, lureX, lureY, 30, '#4fe0ff', 0.65);
    ctx.fillStyle = '#f0ffff';
    ctx.fillRect(lureX - 1, lureY - 1, 3, 3);
  }

  for (let i = 0; i < 5; i++) {
    const y = screenY(again(400 + i * 285, 1425)) + Math.round(Math.sin(time / 1900 + i) * 12);
    if (seen(y, 30)) jellyfish(ctx, Math.round((i % 2 ? 0.86 : 0.13) * W + Math.sin(time / 2700 + i) * 9), y, time, i);
  }

  // Schools of fish.
  for (let i = 0; i < 9; i++) {
    const y = screenY(again(330 + i * 172, 1548)), way = i % 2 ? 1 : -1;
    if (!seen(y, 30)) continue;
    const lead = swim(i + 20, way * (0.022 + hash(i, 706) * 0.02), 70), colors = [[GOLD, '#ff9a3d'], ['#dff6ff', '#7fb4e0'], ['#ff8fa0', '#c23566']][i % 3];
    for (let k = 0; k < 11; k++) {
      const x = Math.round(lead + (hash(k, i + 707) - 0.5) * 58), fishY = Math.round(y + (hash(k, i + 720) - 0.5) * 28 + Math.sin(time / 350 + k) * 2);
      const tail = Math.sin(time / 90 + k) > 0 ? 1 : 0;
      ctx.fillStyle = colors[0];
      ctx.fillRect(x - 2, fishY, 5, 2);
      ctx.fillStyle = colors[1];
      ctx.fillRect(x - 1, fishY + 2, 3, 1);
      ctx.fillRect(way > 0 ? x - 4 : x + 3, fishY - 1 + tail, 2, 3);
      ctx.fillStyle = INK;
      ctx.fillRect(way > 0 ? x + 1 : x - 1, fishY, 1, 1);
    }
  }

  // A little submarine looks at the town.
  const subY = screenY(again(905, 1120)) + Math.round(Math.sin(time / 1200) * 6);
  if (seen(subY, 40)) {
    const x = swim(40, 0.016, 60);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#fff2a8';
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    ctx.moveTo(x + 10, subY - 4);
    ctx.lineTo(x + 70, subY - 18);
    ctx.lineTo(x + 70, subY + 18);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    drawSprite(ctx, SUB, x, subY, { ...SUB_COLORS, c: Math.sin(time / 50) > 0 ? '#cdd9e6' : '#5c6f8c' }, false);
  }

  const whaleY = screenY(again(1440, 1600));
  if (seen(whaleY, 50)) whale(ctx, swim(41, -0.014, 70), whaleY, time, -1);

  // Bubbles, which burst at the surface.
  for (let i = 0; i < 34; i++) {
    const y = H - (((hash(i, 730) * H + time * (0.018 + hash(i, 731) * 0.03) - camera * 0.9) % H) + H) % H;
    if (y < surface + 4) continue;
    const x = Math.round(hash(i, 732) * W + Math.sin(time / 420 + i) * 3), big = i % 6 === 0 ? 4 : i % 3 === 0 ? 2 : 1;
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = '#a8ecff';
    if (big < 4) ctx.fillRect(x, Math.round(y), big, big);
    else for (const [dx, dy, w, h] of [[1, 0, 2, 1], [1, 3, 2, 1], [0, 1, 1, 2], [3, 1, 1, 2]]) ctx.fillRect(x + dx, Math.round(y) + dy, w, h);
  }
  ctx.globalAlpha = 1;

  if (seen(surface, 40)) drawSurface(ctx, W, surface, time);
  if (endless || camera < 1750) return;
  for (let i = 0; i < 4; i++) { // gulls
    const angle = time / (2100 + i * 300) + i * 1.7, flap = Math.sin(time / 170 + i * 2);
    const x = Math.round(middle + Math.cos(angle) * W * (0.24 + i * 0.05)), y = screenY(2110 + i * 46) + Math.round(Math.sin(angle) * 12);
    for (let o = -6; o <= 6; o++) {
      ctx.fillStyle = Math.abs(o) > 4 ? '#3a4a6a' : '#ffffff';
      ctx.fillRect(x + o, y - Math.round(Math.abs(o) * flap * 0.6), 1, Math.abs(o) < 2 ? 3 : 2);
    }
    ctx.fillStyle = '#ff9a3d';
    ctx.fillRect(x + (Math.sin(angle) > 0 ? -2 : 2), y + 1, 1, 1);
  }
}

export const TITAN = {
  id: 'titan', name: 'Atlantis', climbs: 9,
  zones: ['the black trench', 'the bronze legs', 'the shipwreck', 'the barnacle town', 'the beating heart', 'the waking face', 'the lonely island'],
  sky: ['#03040f', '#050a22', '#08183f', '#0c3570', '#1262a2', '#2a9acb', '#78dce6'], // it gets lighter instead of darker
  cloud: CLOUD,
  clouds: { from: 2030, gap: 24, airOnly: true },
  farSpeed: 0.13, mist: MURK,
  stars: (camera) => clamp(1 - camera / 1000, 0, 1), // down here they are glowing plankton
  pictureFrom: 6, // his face
  half, paintChunk, paintPerch, paintFar, drawLife,
};
