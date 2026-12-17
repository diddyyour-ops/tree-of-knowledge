// galaxy.js: the fifth map, a climb through outer space from a moon base to a black hole. Nothing holds
// up what you land on: meteors fly in under your feet, and now and then a small moon or planet. It has
// the same parts as the tree in art.js, which says what each part is for.
// `up` is the height in art pixels, and `put(x, up, color)` sets one pixel. An empty color is skipped.

import { clamp, mix, hash, noise, glow, drawSprite, pixelBuffer, shade, rect } from './pixels.js';

const INK = '#07061a', STEEL = ['#181a38', '#2c3157', '#4c5583', '#7d89b3', '#b7c3de', '#f0f6ff'];
const CYAN = '#5ff0ff', GOLD = '#ffd75e', EMBER = '#ff8a3c', RED = '#ff5c78', LAMP = '#ffe9a8';
const DUST = ['#191638', '#2a2552', '#453d73', '#6d6496', '#9c93b8', '#d3cbe0'];
const ROCKS = [
  ['#170f22', '#33202f', '#5c3740', '#8f5a4c', '#c48a62', '#f3c890'],
  ['#12122c', '#262650', '#434579', '#6b70a5', '#9fa8d2', '#dfe6ff'],
  ['#0c1a2a', '#173447', '#285a68', '#478a8c', '#7dbcae', '#cdf2d8'],
];
// Gas between the stars. The empty first colors let the sky through.
const GAS = [
  [null, null, '#1b2468', '#27459c', '#3a7fd0', '#7cd4f2', '#e6fbff'],
  [null, null, '#321a66', '#5b2a9c', '#9a45cf', '#e07fea', '#ffe1fb'],
  [null, null, '#4a1650', '#8e2560', '#d9486c', '#ff9a76', '#fff0bd'],
];
const PLANETS = {
  moon: ['#1b1b3a', '#35355c', '#5b5c87', '#8b8eb3', '#bfc3da', '#f4f5ff'],
  sea: ['#0a1140', '#14267a', '#1f4fb8', '#2f86e0', '#66c6f5', '#d5f7ff'],
  land: ['#0c2334', '#14483f', '#22794a', '#4fb054', '#a3dc68', '#f0f7ad'],
  gas: ['#2a1238', '#5a2348', '#9c4650', '#d97f55', '#f5b975', '#fff0c4'],
  storm: ['#1c1450', '#352a8c', '#5a50c8', '#8d84ee', '#c3b5ff', '#f4ecff'],
  ice: ['#122450', '#23508c', '#3f8cc0', '#74c8e0', '#b8f0f2', '#ffffff'],
  lava: ['#12060f', '#240d18', '#3f1822', '#63262a', '#8c3a30', '#c05a3c'],
};

const TOP = 2320; // the black hole on a normal climb
const sizeOf = (W) => Math.min(W * 0.22, 66); // everything big is measured in this
const streamX = (up, W) => W / 2 + Math.sin(up / 90) * W * 0.05;
const half = (up, W) => sizeOf(W) * (0.75 + Math.sin(up / 57) * 0.15); // the river of stars in the middle

// ---------- moons, planets and rocks ----------

// The color of a planet. `x` and `y` go from -1 to 1, and `light` from dark to bright.
function surface(kind, x, y, light, seed, px, py) {
  if (kind === 'moon') {
    for (let i = 0; i < 11; i++) {
      const size = 0.08 + hash(seed + i, 801) * 0.2, cx = (hash(seed + i, 802) - 0.5) * 1.7, cy = (hash(seed + i, 803) - 0.5) * 1.7;
      const ring = Math.hypot(x - cx, (y - cy) * 1.1) / size;
      if (ring < 0.8) light += (x - cx - (y - cy)) / size * 0.9 - 0.8;
      else if (ring < 1.05) light += 0.8;
    }
    return shade(PLANETS.moon, light + (noise(x * 3 + seed, y * 3) - 0.5) * 1.8, px, py);
  }
  if (kind === 'earth') {
    if (noise(x * 3.2 + seed + 9, y * 8 + 4) > 0.68) return shade(PLANETS.ice, light + 1.2, px, py); // clouds
    const land = noise(x * 2.3 + seed, y * 2.3 + 20) * 0.7 + noise(x * 7 + seed, y * 7) * 0.3;
    return shade(Math.abs(y) > 0.86 ? PLANETS.ice : land > 0.52 ? PLANETS.land : PLANETS.sea, light + (land > 0.52 ? 0.3 : 0), px, py);
  }
  if (kind === 'gas' || kind === 'storm') {
    const spot = Math.hypot((x - 0.3) / 0.3, (y + 0.28) / 0.15); // a storm that never stops
    if (spot < 1) return shade(PLANETS[kind], light + (spot < 0.55 ? 1.4 : -0.9), px, py);
    const band = Math.sin(y * 13 + noise(x * 2.4 + seed, y * 6) * 2.6) * 1.1 + Math.sin(y * 29 + seed) * 0.4;
    return shade(PLANETS[kind], light + band, px, py);
  }
  const crack = Math.abs(noise(x * 3.4 + seed + 30, y * 3.4 + 9) - 0.5);
  if (kind === 'lava' && crack < 0.07) return crack < 0.025 ? LAMP : crack < 0.045 ? GOLD : EMBER;
  return shade(PLANETS[kind], light + (crack < 0.035 ? -1.6 : 0) + (noise(x * 6, y * 6 + seed) - 0.5) * 1.4, px, py);
}

// A ball in the light of a sun on the upper left. `keep` can leave pixels out.
function globe(put, cx, cy, r, kind, seed, keep = null) {
  for (let dy = -Math.ceil(r); dy <= r; dy++) {
    for (let dx = -Math.ceil(r); dx <= r; dx++) {
      const x = dx / r, y = dy / r, deep = 1 - x * x - y * y;
      if (deep < 0 || keep && !keep(dx, dy)) continue;
      const light = (y - x) * 1.7 + Math.sqrt(deep) * 3.2 + 0.4;
      const air = kind === 'earth' && deep < 0.14 && light > 1.5;
      put(cx + dx, cy + dy, air ? '#9be8ff' : surface(kind, x, y, light, seed, dx, dy));
    }
  }
}

// A tilted ring. One half goes behind the planet and the other in front.
function ring(put, cx, cy, r, palette, front) {
  const far = Math.ceil(r * 1.95), cos = Math.cos(0.24), sin = Math.sin(0.24);
  for (let dy = -Math.ceil(far * 0.5); dy <= far * 0.5; dy++) {
    for (let dx = -far; dx <= far; dx++) {
      const along = dx * cos + dy * sin, over = (dy * cos - dx * sin) / 0.27, away = Math.hypot(along, over) / r;
      if (over < 0 !== front || away < 1.28 || away > 1.92 || away > 1.58 && away < 1.65) continue;
      put(cx + dx, cy + dy, shade(palette, 3.6 - along / r * 0.9 + Math.sin(away * 34) * 1.1, dx, dy));
    }
  }
}

// A rock with craters. `flat` gives it a top to stand on, at exactly `cy + ry`.
function rock(put, cx, cy, rx, ry, seed, flat = false) {
  const palette = ROCKS[Math.floor(hash(seed, 810) * 3)];
  for (let dx = -Math.ceil(rx); dx <= rx; dx++) {
    const x = dx / rx, round = Math.sqrt(Math.max(0, 1 - x * x));
    const top = flat ? ry * (1 - 0.5 * Math.abs(x) ** 5) - (Math.abs(x) > 0.85 ? noise(dx / 2, seed) * 5 : 0) : ry * round * (0.75 + noise(dx / 4, seed) * 0.4);
    const low = -ry * round * (0.65 + noise(dx / 5, seed + 40) * 0.7);
    for (let dy = Math.round(low); dy <= Math.round(top); dy++) {
      const y = dy / ry;
      let light = 2.6 + (y - x) * 1.3 + (noise(dx / 4 + seed, dy / 4) - 0.5) * 2.6;
      for (let i = 0; i < 4; i++) {
        const size = 0.16 + hash(seed + i, 811) * 0.16, ox = x - (hash(seed + i, 812) - 0.5) * 1.4, oy = (y - (hash(seed + i, 813) - 0.6) * 1.1) * ry / rx;
        const hole = Math.hypot(ox, oy) / size;
        if (hole < 0.8) light += (ox - oy) / size - 1.1;
        else if (hole < 1.1) light += 0.9;
      }
      put(cx + dx, cy + dy, shade(palette, light, dx, dy));
    }
  }
}

// ---------- what you land on ----------

const WORLDS = ['moon', 'earth', 'gas', 'moon', 'storm', 'ice', 'moon', 'lava'];
function paintPerch(side, color, stand, up, standRow) {
  const seed = Math.round(up), isWorld = hash(seed, 820) < 0.3;
  const kind = WORLDS[Math.floor(hash(seed, 821) * WORLDS.length)], ringed = kind === 'gas' || kind === 'storm';
  const r = isWorld ? stand + (ringed ? 0 : 7) : stand - 2;
  const wide = Math.ceil(ringed && isWorld ? r * 2 : r + 2), width = wide * 2 + 1;
  const { set, finish } = pixelBuffer(width, standRow + r * 2 + 8);
  const put = (x, y, hex) => { if (hex) set(Math.round(x), Math.round(standRow - y), hex); }; // here `y` goes up from the feet
  if (isWorld) {
    const colors = PLANETS[kind === 'gas' ? 'storm' : 'gas'];
    if (ringed) ring(put, wide, -r, r, colors, false);
    globe(put, wide, -r, r, kind, seed);
    if (ringed) ring(put, wide, -r, r, colors, true);
  } else {
    const deep = Math.round(r * 0.72);
    rock(put, wide, -deep, r, deep, seed, true);
    for (let i = 0; i < 7; i++) { // crystals hang underneath, still warm from the trip
      const x = Math.round((hash(seed + i, 822) - 0.5) * r * 1.2), long = 4 + hash(seed + i, 823) * 8, from = -deep * 1.45 + Math.abs(x) * 0.3;
      for (let o = 0; o < long; o++) rect(put, wide + x, from - o, o < long * 0.6 ? 2 : 1, 1, o < 2 ? LAMP : i % 2 ? color : EMBER);
    }
  }
  for (let dx = -12; dx <= 12; dx++) {
    const y = isWorld ? Math.round(Math.sqrt(r * r - dx * dx) - r) : 0;
    put(wide + dx, y, (dx + 12) % 6 === 1 ? '#ffffff' : color);
    if (hash(dx, 9) < 0.6) put(wide + dx, y - 1, color);
  }
  return finish();
}

// ---------- sights along the way ----------

// A river of stars and gas runs up the middle, where the other maps have something solid.
function paintStream(put, bottom, top, W) {
  for (let up = Math.max(bottom, 0); up < top; up++) {
    const middle = streamX(up, W), wide = half(up, W);
    for (let x = Math.floor(middle - wide * 1.5); x <= middle + wide * 1.5; x++) {
      const t = (x - middle) / wide, curl = noise(x / 17 + Math.sin(up / 35) * 1.5, up / 34) * 0.65 + noise(x / 5, up / 8 + 50) * 0.35;
      const color = GAS[Math.floor(up / 400 + noise(x / 11, up / 13 + 9) * 0.3 + hash(x, up + 835) * 0.15) % 3]; // they run into each other
      put(x, up, hash(x, up + 830) < 0.012 * (1.5 - Math.abs(t)) ? '#ffffff' : shade(color, Math.exp(-t * t * 2) * curl * 8.4 - 0.4, x, up));
    }
  }
}

function station(put, W, up) {
  const x = Math.round(W / 2), s = Math.round(sizeOf(W));
  for (const side of [-1, 1]) { // solar panels on long arms
    for (const row of [-22, 8]) {
      for (let dx = 14; dx < s * 1.45; dx++) {
        for (let o = 0; o < 17; o++) put(x + side * dx, up + row + o, o % 8 === 0 || dx % 9 === 5 ? STEEL[4] : shade(['#101a52', '#1d3590', '#3360cc', '#6ea8f2'], 1.2 + (o - dx / 5) / 8 + noise(dx / 5, o / 4), dx, o));
      }
    }
    for (let dx = 8; dx < s * 1.5; dx++) rect(put, x + side * dx, up, 1, 3, STEEL[dx % 5 ? 3 : 1]);
  }
  for (const [from, tall, wide] of [[-46, 24, 7], [-20, 40, 10], [22, 20, 7], [42, 8, 4]]) { // the rooms
    for (let o = 0; o < tall; o++) for (let dx = -wide; dx <= wide; dx++) put(x + dx, up + from + o, o < 2 ? STEEL[1] : shade(STEEL, 4.2 - dx / wide * 1.6 - (o % 11 === 10 ? 1.4 : 0), dx, o));
  }
  for (const [dx, o] of [[-5, -10], [2, -10], [-5, 4], [2, 4], [-2, 29], [-2, -36]]) rect(put, x + dx, up + o, 4, 4, LAMP);
  rect(put, x - 10, up + 13, 21, 2, RED);
  rect(put, x, up + 50, 1, 16, STEEL[4]);
}

function bigMoon(put, W, up) {
  const x = Math.round(W / 2);
  globe(put, x, up, sizeOf(W) * 1.15, 'moon', 3);
  rect(put, x + 6, up + 12, 1, 13, STEEL[5]); // somebody was here before
  rect(put, x + 7, up + 19, 9, 6, RED);
  rect(put, x + 7, up + 21, 9, 2, '#ffffff');
}

function belt(put, W, up) {
  for (let i = 0; i < 12 + W / 16; i++) {
    const size = 3 + hash(i, 840) ** 2 * 17, x = hash(i, 841) * W;
    rock(put, Math.round(x), Math.round(up + (hash(i, 842) - 0.5) * 190 + (x / W - 0.5) * 50), size, size * (0.6 + hash(i, 843) * 0.3), i + 50);
  }
}

function giant(put, W, up) {
  const x = Math.round(W / 2), r = sizeOf(W) * 0.9;
  ring(put, x, up, r, PLANETS.storm, false);
  globe(put, x, up, r, 'gas', 5);
  ring(put, x, up, r, PLANETS.storm, true);
}

// Towers of dust where new stars are born.
function nursery(put, W, up) {
  const s = sizeOf(W);
  [[-0.75, 150, 0.36], [0.05, 215, 0.44], [0.8, 120, 0.32]].forEach(([shift, tall, thick], n) => {
    for (let o = 0; o < tall; o++) {
      const lean = W / 2 + shift * s + Math.sin(o / 27 + n * 2) * 7, t = o / tall;
      const wide = thick * s * (1.25 - t * 0.6) * Math.sqrt(Math.min(1, (1 - t) * 7)) + (noise(o / 6, n + 850) - 0.5) * 10;
      for (let dx = -Math.ceil(wide); dx <= wide; dx++) {
        const edge = Math.abs(dx) / wide, foggy = (1 - t) * 1.2 + hash(dx, o) * 0.25;
        if (foggy > 1.28) continue; // the foot fades into nothing
        put(lean + dx, up - 110 + o, edge > 0.86 || tall - o < 4 ? shade(['#ff7d6e', '#ffc27a', '#fff3c0'], 1 - dx / wide, dx, o)
          : shade(['#1a0c2c', '#33153c', '#5e2449', '#954052', '#cf7558'], 1.2 - dx / wide * 1.2 + (noise(dx / 7 + n * 9, o / 11) - 0.4) * 3.4, dx, o));
      }
    }
  });
  for (let i = 0; i < 12; i++) sparkle(put, W / 2 + (hash(i, 851) - 0.5) * s * 3, up - 60 + hash(i, 852) * 190, 2 + (hash(i, 853) * 4 | 0), [CYAN, GOLD, '#ffc4f4'][i % 3]);
}

function sparkle(put, x, up, long, color) {
  for (let o = -long; o <= long; o++) {
    put(x + o, up, Math.abs(o) < 2 ? '#ffffff' : color);
    put(x, up + o, Math.abs(o) < 2 ? '#ffffff' : color);
  }
}

// A world that came too close to the black hole. Its pieces are already on their way.
function shattered(put, W, up) {
  const x = Math.round(W / 2), r = sizeOf(W) * 0.95;
  const tear = (dy) => r * 0.1 + dy * 0.4 + (noise(dy / 5, 860) - 0.5) * 15;
  globe(put, x - 4, up, r, 'lava', 2, (dx, dy) => dx < tear(dy));
  globe(put, x + 7, up + 11, r, 'lava', 2, (dx, dy) => dx > tear(dy) + 2);
  for (let i = 0; i < 16; i++) {
    const t = i / 16, size = 2 + (1 - t) * 8 * hash(i, 861);
    rock(put, Math.round(x + r * 0.7 + Math.sin(t * 5) * r * 0.5 + (hash(i, 862) - 0.5) * 22), Math.round(up + r * 0.7 + t * 140), size, size * 0.8, i + 90);
  }
}

// Light bends around it, so the far side of its disk shows as an arch over the top.
function blackHole(put, W, up) {
  const x = Math.round(W / 2), r = sizeOf(W) * 0.5, far = Math.ceil(r * 3.6), fire = GAS[2].slice(2);
  for (let dy = -far; dy <= far; dy++) {
    for (let dx = -far; dx <= far; dx++) {
      const away = Math.hypot(dx, dy) / r, disk = Math.hypot(dx, dy / 0.2) / r, swirl = noise(disk * 5, dx / 19 + 3) * 2;
      let color = null;
      if (away < 1) color = '#000000';
      else if (away < 1.1) color = '#ffffff';
      else if (away < 1.75) color = shade([null, ...fire], 5.8 - (away - 1.1) * 8 + swirl - (dy < 0 ? 1.6 : 0), dx, dy);
      if (disk > 1.2 && disk < 3.5 && (dy <= 0 || away > 1)) color = shade([null, ...fire], 6 - (disk - 1.2) * 2.1 + swirl - dx / far, dx, dy) ?? color;
      if (color) put(x + dx, up + dy, color);
    }
  }
}

const SIGHTS = [[270, station], [540, bigMoon], [880, belt], [1178, giant], [1600, nursery], [2010, shattered]];
const LAP = 1830; // in endless climbs the same sights come by again

function moonBase(put, W, bottom, top) {
  for (let x = 0; x < W; x++) { // hills behind, then the ground
    const hill = 8 + noise(x / 23, 870) * 26 + noise(x / 6, 871) * 4;
    for (let up = Math.max(0, bottom); up < Math.min(top, hill); up++) put(x, up, shade(DUST, up > hill - 2 ? 3 : 1.2 + noise(x / 7, up / 4) * 0.8, x, up));
    for (let up = bottom; up < 0; up++) {
      const hole = noise(x / 15 + 9, up / 5);
      put(x, up, shade(DUST, 4.4 + up / 26 - (hole > 0.66 ? 1.8 : hole > 0.6 ? -0.8 : 0) + (noise(x / 4, up / 3) - 0.5) * 1.6, x, up));
    }
  }
  [[0.13, 20, CYAN], [0.88, 17, GOLD]].forEach(([at, r, light], n) => { // glass houses
    const x = Math.round(W * at);
    for (let o = 0; o <= r; o++) {
      const wide = Math.round(Math.sqrt(r * r - o * o));
      for (let dx = -wide; dx <= wide; dx++) put(x + dx, o, o < 3 || Math.abs(dx) > wide - 1 || (dx + 40) % 10 === 0 ? STEEL[4] : shade(['#12325a', '#1d5f86', '#3aa6b8', '#b5f5ec'], 1.4 + (o - dx) / r * 1.5, dx, o));
      if (o > 2 && o < 10) for (const dx of [-9, 4]) rect(put, x + dx + Math.round(Math.sin(o + n)), o, 3, 1, o > 5 ? '#57d66b' : '#2c8a4d'); // with a garden inside
    }
    rect(put, x - 1, r, 2, 7, STEEL[3]);
    rect(put, x - 1, r + 7, 2, 2, light);
  });
  const x = Math.round(W / 2 + Math.min(W * 0.17, 44)); // a rocket, ready to go
  for (let o = 0; o < 100; o++) {
    const wide = o < 62 ? 11 : 11 * Math.sqrt(Math.max(0, 1 - ((o - 62) / 38) ** 2));
    for (let dx = -Math.round(wide); dx <= wide; dx++) put(x + dx, o + 8, o > 72 || o < 5 ? shade(['#5a1530', '#a82a48', RED, '#ffb0a8'], 2 - dx / 8, dx, o) : shade(STEEL, 4.5 - dx / 6, dx, o));
    if (o < 30) for (const side of [-1, 1]) rect(put, side > 0 ? x + 11 : x - 11 - Math.round((30 - o) / 3), o, Math.round((30 - o) / 3) + 1, 1, side > 0 ? '#a82a48' : RED);
  }
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) if (Math.hypot(dx, dy) < 6.5) put(x + dx, 60 + dy, Math.hypot(dx, dy) > 4.6 ? STEEL[2] : dx + 2 < dy ? '#c8fbff' : '#3aa6d8');
  for (let o = 0; o < 88; o++) { // and the tower that holds it
    put(x + 18, o, STEEL[3]);
    put(x + 25, o, STEEL[2]);
    put(x + 18 + (o % 14 < 7 ? o % 7 : 7 - o % 7), o, STEEL[2]);
    if (o === 40 || o === 78) rect(put, x + 11, o, 8, 2, GOLD);
  }
}

function paintChunk(index, size, W, endless) {
  const { set, finish } = pixelBuffer(W, size);
  const bottom = index * size, top = bottom + size;
  const put = (x, up, hex) => { if (hex) set(Math.floor(x), top - 1 - Math.floor(up), hex); };
  paintStream(put, bottom, endless ? top : Math.min(top, TOP - 30), W);
  for (const [from, paint] of SIGHTS) {
    const up = endless ? from + Math.max(0, Math.round((bottom + size / 2 - from) / LAP)) * LAP : from;
    if (up + 190 > bottom && up - 130 < top) paint(put, W, up);
  }
  if (!endless && top > TOP - 250) blackHole(put, W, TOP);
  if (bottom < 110) moonBase(put, W, bottom, top);
  return finish();
}

// ---------- far away ----------

// Two clouds of gas and another galaxy, seen from the side.
function paintFar(W) {
  const far = pixelBuffer(W, 330), wide = Math.min(W * 0.42, 130), gx = W * 0.7, gy = 105, cos = Math.cos(0.45), sin = Math.sin(0.45);
  for (let y = 0; y < 330; y++) {
    for (let x = 0; x < W; x++) {
      const gas = noise(x / 46 + 3, y / 34) * 0.65 + noise(x / 13, y / 11 + 7) * 0.35, edge = Math.sin(y / 330 * Math.PI);
      let color = shade([null, null, null, '#1c1250', '#2c1a70', '#472488'], gas * edge * 7.5, x, y);
      const dx = x - gx, dy = y - gy, a = (dx * cos + dy * sin) / wide, b = (dy * cos - dx * sin) / wide / 0.36, away = Math.hypot(a, b);
      if (away < 1) {
        const arm = Math.cos(Math.atan2(b, a) * 2 - away * 9); // two arms that wind around the middle
        const value = (1 - away) * 3.6 + arm * 1.5 * Math.min(1, away * 4) + (noise(x / 3, y / 3) - 0.5) * 2 + Math.exp(-away * 9) * 5;
        color = shade([null, '#2a1c78', '#4a35b0', '#8560dc', '#d79af0', '#ffdcd8', '#ffffff'], value, x, y) ?? color;
      }
      if (color) far.set(x, y, color);
    }
  }
  return far.finish();
}

// ---------- what moves ----------

const ASTRONAUT = [
  '...wwwww...',
  '..wWWWWWw..',
  '.wWkkkkkWw.',
  '.wWkcCkkWw.',
  '.wWkkkkkWw.',
  '..wWWWWWw..',
  '.wwwrrrwwww',
  'wWwWWWWWwWw',
  'ww.WgbWW.ww',
  '...WWWWW...',
  '..wWw.wWw..',
  '..wWw.wWw..',
  '..ggg.ggg..',
];
const ASTRONAUT_COLORS = { w: '#8f9cc4', W: '#f4f8ff', k: '#1b2b66', c: CYAN, C: '#ffffff', r: RED, g: '#5a6696', b: GOLD };
const UFO = [
  '.......ccccc.......',
  '.....ccCCgccc......',
  '.....cCcgkgcc......',
  '.....cccgggcc......',
  '...SSSSSSSSSSSSS...',
  '.SSsssssssssssssSS.',
  'sslssslsssslssslsss',
  '..kkkkkkkkkkkkkkk..',
  '.....kkkkkkkkk.....',
];
const UFO_COLORS = { c: '#3aa6b8', C: '#e6ffff', g: '#8dff7a', k: '#262650', S: '#d4dcf5', s: '#7d89b3' };
const SATELLITE = [
  '.........w.........',
  '........www........',
  'bBbBb...SSS...bBbBb',
  'BbBbBsssSgSsssBbBbB',
  'bBbBb...SSS...bBbBb',
  '.........s.........',
];
const SATELLITE_COLORS = { b: '#2348a8', B: '#4f86e8', S: '#e8eefc', s: '#7d89b3', w: '#b7c3de', g: GOLD };
const SHIP = [ // it flies to the right
  'rr...............',
  'rrr..............',
  '.rWWWWWWWWWW.....',
  '.sWWWWWWkccWWr...',
  '.sWWWWWWkCcWWWrr.',
  '.swwwwwwwwwwwr...',
  'rrr..............',
  'rr...............',
];
const SHIP_COLORS = { r: RED, W: '#f4f8ff', w: '#9ca8d0', s: '#4c5583', k: '#262650', c: '#3aa6d8', C: '#ffffff' };
// Pictures in the stars: where the stars are, and which ones are joined.
const SHAPES = [
  [[[0, 10], [13, 4], [26, 9], [38, 3], [47, 16], [63, 20], [66, 6]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]]], // a ladle
  [[[10, 0], [28, 0], [14, 19], [20, 20], [26, 21], [8, 40], [31, 38]], [[0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [0, 1]]], // a hunter
  [[[0, 14], [12, 0], [20, 12], [32, 0], [44, 14], [22, 34]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]]], // a heart
];

// A line of light that gets weaker towards its end.
function tail(ctx, x, y, wayX, wayY, long, colors, strength = 1) {
  for (let o = 0; o < long; o++) {
    ctx.globalAlpha = strength * (1 - o / long);
    ctx.fillStyle = colors[Math.floor(o / long * colors.length)];
    const thick = o < long * 0.3 ? 2 : 1;
    ctx.fillRect(Math.round(x + wayX * o), Math.round(y + wayY * o), thick, thick);
  }
  ctx.globalAlpha = 1;
}

function drawLife(ctx, { W, H, camera, screenY, endless }, time) {
  const seen = (y, room) => y > -room && y < H + room;
  const again = (up) => (endless ? up + Math.max(0, Math.round((camera - up) / LAP)) * LAP : up);
  const middle = Math.round(W / 2), s = sizeOf(W);

  const ground = screenY(0);

  // Bright stars with rays, and star pictures far behind everything.
  for (let i = 0; i < 16; i++) {
    const x = Math.floor(hash(i, 880) * W), y = Math.floor((hash(i, 881) * (H + 40) + camera * 0.2) % (H + 40) - 20), big = Math.sin(time / 600 + i * 2) > 0.2 ? 3 : 1;
    if (y > ground - 40) continue;
    ctx.fillStyle = [CYAN, '#ffc4f4', GOLD, '#b8c8ff'][i % 4];
    ctx.fillRect(x - big, y, big * 2 + 1, 1);
    ctx.fillRect(x, y - big, 1, big * 2 + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, 1, 1);
  }
  SHAPES.forEach(([stars, lines], i) => {
    const left = Math.round(W * [0.06, 0.74, 0.1][i]), y = Math.round((i * 290 + 20 + camera * 0.3) % 870 - 60);
    if (!seen(y, 60) || y > ground - 75) return;
    ctx.fillStyle = '#8fa4ff';
    ctx.globalAlpha = 0.3 + Math.sin(time / 1500 + i) * 0.12;
    for (const [a, b] of lines) {
      for (let k = 0; k < 14; k++) ctx.fillRect(Math.round(left + mix(stars[a][0], stars[b][0], k / 14)), Math.round(y + mix(stars[a][1], stars[b][1], k / 14)), 1, 1);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    for (const [dx, dy] of stars) ctx.fillRect(left + dx - 1, y + dy - 1, 2, 2);
  });

  // The rocket on its pad lets off steam.
  if (seen(screenY(0), 20)) {
    const x = middle + Math.min(W * 0.17, 44);
    for (let k = 0; k < 14; k++) {
      const t = (time / 1900 + k / 14) % 1, way = k % 2 ? 1 : -1, big = 2 + Math.round(t * 5);
      ctx.globalAlpha = (1 - t) * 0.5;
      ctx.fillStyle = k % 3 ? '#d3cbe0' : '#ffffff';
      ctx.fillRect(Math.round(x + way * (4 + t * 24)), screenY(3 + Math.sin(t * 3 + k) * 4) - big, big, big);
    }
    ctx.globalAlpha = 1;
  }

  // Around the station: a blinking light and a satellite.
  const stationY = screenY(again(270));
  if (seen(stationY, 80)) {
    if (Math.floor(time / 600) % 2) glow(ctx, middle, stationY - 66, 11, RED, 1);
    const trip = (time / 15000) % 1;
    drawSprite(ctx, SATELLITE, Math.round(mix(-20, W + 20, trip)), stationY + 78 - Math.round(Math.sin(trip * Math.PI) * 18), SATELLITE_COLORS, false);
  }

  // Astronauts out for a walk, tied to a rope.
  [[205, 0.15], [690, 0.85], [1430, 0.14]].forEach(([from, at], i) => {
    const y = screenY(again(from)) + Math.round(Math.sin(time / 1400 + i) * 7);
    if (!seen(y, 40)) return;
    const x = Math.round(W * at + Math.cos(time / 1900 + i) * 5), way = at < 0.5 ? 1 : -1;
    ctx.fillStyle = '#b7c3de';
    for (let o = 0; o < 34; o++) ctx.fillRect(x + way * (4 + o), Math.round(y - 5 + Math.sin(o / 6 + time / 700) * o / 7), 1, 1);
    drawSprite(ctx, ASTRONAUT, x, y, ASTRONAUT_COLORS, way < 0);
  });

  // Visitors look at rocks with a beam of light.
  [[800, 0.8], [1330, 0.22], [1800, 0.78]].forEach(([from, at], i) => {
    const y = screenY(again(from)) + Math.round(Math.sin(time / 500 + i) * 3), x = Math.round(W * at + Math.sin(time / 2300 + i * 2) * W * 0.1);
    if (!seen(y, 60)) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#8dff7a';
    ctx.globalAlpha = 0.3 + Math.sin(time / 260) * 0.06;
    for (let o = 0; o < 38; o++) ctx.fillRect(x - 4 - (o >> 2), y + o, 9 + (o >> 2) * 2, 1);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    drawSprite(ctx, UFO, x, y, { ...UFO_COLORS, l: Math.floor(time / 220) % 2 ? GOLD : RED }, false);
    glow(ctx, x, y - 3, 17, '#57d6c8', 0.5);
  });

  // Little moons go around the giant, and behind it.
  const giantY = screenY(again(1178));
  if (seen(giantY, 120)) {
    for (let i = 0; i < 3; i++) {
      const angle = time / (2600 + i * 900) + i * 2, x = Math.cos(angle) * s * (1.5 + i * 0.28), y = Math.sin(angle) * s * 0.4 - x * 0.24;
      if (Math.sin(angle) < 0 && Math.hypot(x, y) < s * 0.95) continue;
      const left = Math.round(middle + x), top = Math.round(giantY + y);
      ctx.fillStyle = ['#8b8eb3', '#74c8e0', '#d97f55'][i];
      ctx.fillRect(left - 2, top - 1, 5, 3);
      ctx.fillRect(left - 1, top - 2, 3, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(left - 1, top - 1, 1, 1);
    }
  }

  // New stars shine in the nursery.
  const nurseryY = screenY(again(1600));
  if (seen(nurseryY, 150)) {
    for (let i = 0; i < 4; i++) glow(ctx, middle + (hash(i, 851) - 0.5) * s * 3, nurseryY + 60 - hash(i, 852) * 190, 18 + Math.sin(time / 500 + i * 2) * 5, [CYAN, GOLD, '#e07fea'][i % 3], 0.7);
  }

  // A pulsar sweeps its two beams around, like a lighthouse.
  const pulsarY = screenY(again(1800));
  if (seen(pulsarY, 110)) {
    const x = Math.round(W * 0.2), angle = time / 900;
    for (const way of [-1, 1]) for (const lean of [-0.05, 0, 0.05]) tail(ctx, x, pulsarY, Math.cos(angle + lean) * way, Math.sin(angle + lean) * way, 90, ['#ffffff', CYAN, '#3a5fd8'], lean ? 0.35 : 0.8);
    glow(ctx, x, pulsarY, 20 + Math.sin(time / 90) * 3, CYAN, 0.9);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 2, pulsarY - 2, 5, 5);
  }

  // The disk of the black hole spins, and stars fall in.
  const holeY = screenY(TOP);
  if (!endless && seen(holeY, 200)) {
    const r = s * 0.5;
    for (let i = 0; i < 46; i++) {
      const away = 1.3 + hash(i, 890) * 2.1, angle = hash(i, 891) * 6.3 + time / (260 * away), y = Math.sin(angle) * r * away * 0.2;
      if (y < 0 && Math.abs(Math.cos(angle)) * away < 1.1) continue; // behind it
      ctx.fillStyle = i % 3 ? LAMP : '#ffffff';
      ctx.fillRect(Math.round(middle + Math.cos(angle) * r * away), Math.round(holeY + y), i % 4 ? 2 : 3, 1);
    }
    for (let i = 0; i < 22; i++) {
      const t = (time / 5200 + hash(i, 892)) % 1, away = r * (1.2 + (1 - t) ** 1.5 * 6), angle = hash(i, 893) * 6.3 + t * t * 5;
      ctx.globalAlpha = Math.min(1, t * 4);
      ctx.fillStyle = i % 2 ? CYAN : '#ffc4f4';
      ctx.fillRect(Math.round(middle + Math.cos(angle) * away), Math.round(holeY + Math.sin(angle) * away), 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  if (!time) return; // without motion nothing flies by
  // Comets take their time.
  for (let i = 0; i < 2; i++) {
    const trip = (time / (17000 + i * 6000) + i * 0.5) % 1, way = i ? -1 : 1;
    const x = W / 2 + way * (trip - 0.5) * (W + 200), y = H * (0.12 + i * 0.16) + trip * 34;
    for (const lean of [-0.1, 0, 0.1]) tail(ctx, x, y, -way, -0.3 + lean, 58, ['#ffffff', '#9be8ff', '#4f7fe8', '#5b2a9c'], lean ? 0.4 : 0.8);
    glow(ctx, Math.round(x), Math.round(y), 12, CYAN, 0.9);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 4, 4);
  }
  // Shooting stars don't.
  for (let i = 0; i < 3; i++) {
    const clock = time / 2900 + i * 0.37, turn = Math.floor(clock), t = (clock - turn) / 0.22;
    if (t > 1) continue;
    const x = hash(turn, 900 + i) * W * 1.2 - t * 110, y = hash(turn, 910 + i) * H * 0.5 + t * 64;
    tail(ctx, x, y, 0.86, -0.5, 34, ['#ffffff', LAMP, '#ffb0c8'], Math.sin(t * Math.PI));
  }
  // A ship passes now and then.
  const flight = (time % 16000) / 4600;
  if (flight < 1 && camera > 150) {
    const turn = Math.floor(time / 16000), way = turn % 2 ? -1 : 1;
    const x = Math.round(W / 2 + way * (flight - 0.5) * (W + 130)), y = Math.round(H * (0.2 + hash(turn, 920) * 0.16) - flight * 24);
    for (const o of [-1, 1]) tail(ctx, x - way * 9, y - 4 + o, -way, 0.12, 26 + Math.sin(time / 30) * 5, ['#ffffff', GOLD, EMBER, RED]);
    drawSprite(ctx, SHIP, x, y, SHIP_COLORS, way < 0);
  }
}

export const GALAXY = {
  id: 'galaxy', name: 'Meteor Galaxy', climbs: 11,
  zones: ['the moon base', 'low orbit', 'the cratered moon', 'the asteroid belt', 'the outer planets', 'the star nursery', 'the black hole'],
  sky: ['#3c1a63', '#2c1556', '#1e1146', '#140c36', '#0c0828', '#070519', '#04030f'],
  cloud: ['#23124e', '#3b1a72', '#62299a', '#9747bd', '#d27fdc', '#ffd3f4'],
  clouds: { from: 1400, gap: 32 }, // gas around the nursery
  farSpeed: 0.1,
  stars: () => 1,
  pictureFrom: 4, pictureWide: 130, // the giant, small enough to see its ring
  floats: true,   // what you land on flies in instead of growing from the middle
  half, paintChunk, paintPerch, paintFar, drawLife,
};
