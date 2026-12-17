// heaven.js: the sixth map, a golden staircase that winds around a marble column, from a meadow of
// clouds up to the pearly gates. Angels fly around it all the way. It has the same parts as the tree
// in art.js, which says what each part is for.
// `up` is the height in art pixels, and `put(x, up, color)` sets one pixel of the slice.

import { mix, hash, noise, glow, pixelBuffer, shade, clump, rect, strip } from './pixels.js';

const GOLD = ['#6b3410', '#a85c14', '#dc8c20', '#ffc23d', '#ffe486', '#fffbe0'];
const MARBLE = ['#8488c0', '#b0b6e2', '#d6dcf6', '#f3f5ff', '#ffffff'];
const CLOUD = ['#93a9e6', '#bccdf6', '#dfe8ff', '#f6f9ff', '#ffffff', '#ffffff'];
const GRASS = ['#2c7a58', '#48a862', '#86d46c', '#d3f59a'];
const RAINBOW = ['#ff7a90', '#ffac6b', '#ffe27a', '#93ec9c', '#74dcf7', '#7fa4ff', '#c395ff'];
const GLASS = ['#ff5f8a', '#ffb13d', '#37c98b', '#36a8f0', '#8c62ee'];
const SUN = '#fff1b0', HAZE = '#b48cd8', LEAD = '#5b3a86';

const GATES = 1990; // where the stairs end on a normal climb
const TURN = 84;    // how much higher the stairs are after going around once
const STEPS = 24;   // in one turn
const sizeOf = (W) => Math.round(Math.min(W * 0.22, 54)); // half the width of the stairs

const puff = (put, x, up, size, seed, squash = 0.7) =>
  clump((px, py, hex) => put(px, -py, hex), Math.round(x), -Math.round(up), Math.round(size), CLOUD, seed, squash);
// A bank of clouds that `half` reaches to both sides.
function bank(put, x, up, half, size, seed) {
  for (let i = 0; i <= half * 2 / size; i++) puff(put, x - half + i * size, up + (hash(i, seed) - 0.5) * size * 0.6, size * (0.75 + hash(i, seed + 1) * 0.5), seed + i);
}

// ---------- the stairs ----------

// One turn passes in front of the column, rising to the right, and then behind it to the left.
function paintStairs(put, W, bottom, top, end) {
  const R = sizeOf(W), thin = Math.round(R * 0.36), middle = Math.round(W / 2);
  const ribbon = (front) => {
    for (let n = Math.floor((bottom - 40) / TURN); n <= (top + 40) / TURN; n++) {
      for (let dx = -R; dx <= R; dx++) {
        const angle = Math.asin(dx / R), step = Math.round(angle / (Math.PI * 2) * STEPS);
        const at = (part) => n * TURN + (front ? part : 0.5 - part) * TURN + (front ? -8 : 8) * Math.cos(part * Math.PI * 2);
        const tread = Math.round(at(step / STEPS)), rail = Math.round(at(angle / (Math.PI * 2))) + 11;
        if (tread < 0 || tread > end) continue;
        const light = (front ? 3.6 : 2) - dx / R * 1.1, next = Math.round(Math.asin(Math.min(1, (dx + 1) / R)) / (Math.PI * 2) * STEPS) !== step;
        for (let o = 1; o < 11; o++) put(middle + dx, tread - o, o === 10 ? GOLD[front ? 1 : 0] : o === 5 && front ? MARBLE[3] : shade(GOLD, light - o * 0.16 - (next ? 1.3 : 0), dx, o));
        put(middle + dx, tread, front ? GOLD[5] : GOLD[3]);
        if (front) put(middle + dx, tread + 1, GOLD[4]);
        if (next) for (let o = tread + 1; o < rail; o++) put(middle + dx, o, GOLD[front ? 3 : 1]);
        rect(put, middle + dx, rail, 1, 2, front ? GOLD[4] : GOLD[2]);
      }
    }
  };
  ribbon(false);
  for (let up = Math.max(0, bottom); up < Math.min(top, end); up++) {
    const ring = up % TURN;
    for (let dx = -thin; dx <= thin; dx++) {
      const t = dx / thin;
      put(middle + dx, up, ring < 5 ? shade(GOLD, 4.2 - t * 1.6 - (ring === 0 ? 1.5 : 0), dx, up)
        : shade(MARBLE, 2.5 - t * 1.7 - t ** 4 * 0.9 + Math.sin(dx * 1.5) * 0.7 + (noise(dx / 5 + up / 9, up / 13) > 0.74 ? -0.9 : 0), dx, up));
    }
  }
  ribbon(true);
}

// ---------- sights along the way ----------

// A lamp post with a star in it.
function lamp(put, x, up) {
  rect(put, x, up, 2, 24, GOLD[2]);
  rect(put, x, up, 1, 24, GOLD[4]);
  rect(put, x - 2, up, 6, 2, GOLD[1]);
  rect(put, x - 2, up + 24, 6, 7, SUN);
  rect(put, x - 1, up + 25, 4, 5, '#ffffff');
  rect(put, x - 3, up + 31, 8, 1, GOLD[2]);
  rect(put, x - 1, up + 32, 4, 2, GOLD[3]);
}

function meadow(put, W, bottom) {
  const middle = Math.round(W / 2), R = sizeOf(W);
  for (let i = 0; i < W / 17 + 1; i++) puff(put, i * 17, 1 + hash(i, 900) * 13, 12 + hash(i, 901) * 9, i + 3);
  for (const at of [0.1, 0.88]) lamp(put, Math.round(W * at), 4);
  for (let up = bottom; up < 0; up++) for (let x = 0; x < W; x++) put(x, up, shade(CLOUD, 3.6 + up / 60 + (noise(x / 14, up / 8) - 0.5) * 1.6, x, up));
  for (let row = 1; row * 19 < 20 - bottom; row++) { // fluffy all the way down
    for (let i = 0; i < W / 30 + 1; i++) puff(put, (i + hash(i, row + 920)) * 30, -row * 19 - 8 - hash(i, row + 940) * 12, 13 + hash(i, row + 960) * 8, i + row * 9, 0.6);
  }
  for (const [wide, up] of [[20, -4], [13, -1], [6, 2]]) { // the first steps
    for (let dx = -R - wide; dx <= R + wide; dx++) for (let o = 0; o < 4; o++) put(middle + dx, up + o, o === 3 ? MARBLE[4] : shade(MARBLE, 2.4 - dx / R * 0.8 - (o === 0 ? 1 : 0), dx, o));
  }
  for (let i = 0; i < W / 9; i++) { // lilies
    const x = Math.round((i + hash(i, 903)) * 9), from = -5 - Math.round(hash(i, 904) * 9), tall = 5 + Math.round(hash(i, 905) * 5);
    if (Math.abs(x - middle) < R + 22) continue;
    rect(put, x, from, 1, tall, GRASS[1]);
    put(x + 1, from + 2, GRASS[2]);
    const color = [GOLD[3], '#ff9ec4', '#ffffff'][i % 3];
    for (const dx of [-1, 1]) rect(put, x + dx, from + tall, 1, 3, color);
    rect(put, x, from + tall, 1, 2, GOLD[4]);
  }
}

// A golden organ as wide as the screen. The choir in drawLife sings with it.
function organ(put, W, up) {
  const wide = Math.max(7, Math.round(W / 26)), many = Math.min(6, Math.floor(W / 2 / wide) - 1);
  for (let i = -many; i <= many; i++) {
    const x = Math.round(W / 2 + i * wide), tall = 112 - Math.abs(i) * 11 + (i % 2 ? 9 : 0), r = (wide - 1) / 2;
    for (let o = 0; o < tall; o++) {
      for (let dx = -r; dx <= r; dx++) {
        const t = dx / r, mouth = o > 16 && o < 24 - Math.abs(t) * 3;
        put(x + dx, up - 50 + o, mouth ? GOLD[0] : shade(GOLD, 3.7 - t * 1.6 - t * t - (o > tall - 4 ? -1 : 0) - (o % 37 < 2 ? 1.3 : 0), x + dx, o));
      }
    }
  }
  const half = many * wide + 8;
  for (let dx = -half; dx <= half; dx++) for (let o = 0; o < 13; o++) put(W / 2 + dx, up - 62 + o, o === 12 ? GOLD[4] : o === 5 ? GOLD[2] : shade(MARBLE, 3 - dx / half - o % 6 * 0.2, dx, o));
  bank(put, W / 2, up - 66, half + 6, 15, 40);
}

function rainbow(put, W, up) {
  const far = Math.min(W * 0.48, 165);
  for (let dx = -Math.ceil(far); dx <= far; dx++) {
    for (let o = 0; o <= far; o++) {
      const band = (far - Math.hypot(dx, o)) / 4;
      if (band < 0 || band >= 7) continue;
      const edge = band % 1;
      put(W / 2 + dx, up - 70 + o, hash(dx, o) < 0.015 ? '#ffffff' : edge < 0.25 && (dx + o) % 2 && band >= 1 ? RAINBOW[Math.floor(band) - 1] : RAINBOW[Math.floor(band)]);
    }
  }
  for (const side of [-1, 1]) bank(put, W / 2 + side * (far - 14), up - 72, 24, 13, 60 + side);
}

// An island in the air with a small temple on it, and water that falls off its edge.
function temple(put, W, x, up, half, seed) {
  for (let dx = -half; dx <= half; dx++) {
    const t = dx / half, deep = Math.sqrt(1 - t * t) * half * 0.75 + noise(dx / 3, seed) * 9;
    for (let o = 0; o < deep; o++) put(x + dx, up - o, o < 4 ? shade(GRASS, 3 - o * 0.6 - t * 0.5, dx, o) : shade(['#6a5a9c', '#9686c4', '#c6b8e4', '#f0e4f6'], 2.6 - o / deep * 2.6 - t * 0.7 + (noise(dx / 4, o / 3) - 0.5) * 1.8, dx, o));
  }
  const wide = Math.round(half * 0.66), tall = Math.round(half * 0.85);
  rect(put, x - wide - 2, up, wide * 2 + 5, 2, MARBLE[2]);
  rect(put, x - wide, up + 2, wide * 2 + 1, tall, '#7f78c4'); // the shade inside
  rect(put, x - 2, up + 2, 5, tall - 4, SUN);
  for (let i = 0; i < 4; i++) {
    const left = Math.round(x - wide + i * (wide * 2 - 3) / 3);
    for (let dx = 0; dx < 4; dx++) rect(put, left + dx, up + 2, 1, tall, MARBLE[4 - dx]);
    rect(put, left - 1, up + tall, 6, 2, GOLD[3]);
  }
  for (let o = 0; o < wide * 0.6; o++) { // the roof
    const reach = Math.round((wide + 3) * (1 - o / (wide * 0.6)));
    for (let dx = -reach; dx <= reach; dx++) put(x + dx, up + tall + 2 + o, o < 2 || reach - Math.abs(dx) < 2 ? shade(GOLD, 3.6 - dx / wide, dx, o) : shade(MARBLE, 2.8 - dx / wide * 0.8, dx, o));
  }
  bank(put, x, up - half * 0.75 - 4, half * 0.7, 9, seed);
}
// Where the two islands are, so drawLife can let their water fall: [x, height, half their width, side of the water].
function islands(W, up) {
  const half = Math.round(Math.min(W * 0.15, 44));
  return [[Math.round(W * 0.17), up + 52, half, 1], [Math.round(W * 0.83), up - 62, half, -1]];
}
const temples = (put, W, up) => islands(W, up).forEach(([x, at, half], i) => temple(put, W, x, at, half, 80 + i * 20));

// A round window of colored glass that hangs behind the stairs like a halo.
function roseWindow(put, W, up) {
  const far = Math.min(W * 0.47, 128);
  for (let dy = -Math.ceil(far); dy <= far; dy++) {
    for (let dx = -Math.ceil(far); dx <= far; dx++) {
      const away = Math.hypot(dx, dy) / far, angle = Math.atan2(dy, dx) / (Math.PI * 2) + 0.5;
      if (away > 1) continue;
      let color;
      if (away > 0.92) color = shade(GOLD, 3.6 + (dy - dx) / far * 1.3 + (away > 0.97 ? -1 : 0), dx, dy);
      else {
        const ring = away > 0.64 ? 0 : away > 0.36 ? 1 : 2, many = [16, 12, 8][ring];
        const place = angle * many, across = Math.abs(place % 1 - 0.5) * 2, along = (away - [0.64, 0.36, 0][ring]) / 0.28;
        const petal = across ** 2 + (along * 2 - 1) ** 4 * 0.9; // rounded at both ends
        color = petal > 0.9 ? GOLD[petal > 1.25 ? 2 : 3]
          : petal > 0.72 ? LEAD : shade(['#ffffff', GLASS[(Math.floor(place) + ring * 2) % 5], GLASS[(Math.floor(place) + ring * 2) % 5], LEAD], 0.9 + across * 0.9 + (noise(dx / 4, dy / 4) - 0.5) * 1.5 - (dy - dx) / far * 0.3, dx, dy);
      }
      put(W / 2 + dx, up + dy, color);
    }
  }
  bank(put, W / 2, up - far + 2, far * 0.6, 14, 110);
}

// The end: two marble towers with their golden gates wide open, and the sun behind them.
function gates(put, W) {
  const middle = Math.round(W / 2), out = Math.round(Math.min(W * 0.38, 118)), tall = 150, floor = GATES + 4;
  for (let dy = -60; dy <= 60; dy++) { // the sun
    for (let dx = -60; dx <= 60; dx++) {
      const away = Math.hypot(dx, dy), ray = Math.max(0, Math.cos(Math.atan2(dy, dx) * 8)), long = Math.max(0, Math.cos(Math.atan2(dy, dx) * 8 + Math.PI));
      if (away < 30) put(middle + dx, GATES + 330 + dy, away < 24 ? '#ffffff' : GOLD[5]);
      else if (away > 34 && away < 30 + ray ** 9 * 30 + long ** 9 * 18) put(middle + dx, GATES + 330 + dy, shade(GOLD, 5.4 - (away - 34) / 11, dx, dy));
    }
  }
  for (let dx = -out; dx <= out; dx++) { // the arch between the towers
    const curve = Math.sqrt(1 - (dx / out) ** 2) * out * 0.42;
    for (let o = 0; o < 15; o++) put(middle + dx, floor + tall - 12 + curve + o, o < 2 || o > 12 ? shade(GOLD, 3.8 - dx / out, dx, o) : (dx + 400) % 12 < 1 ? MARBLE[1] : shade(MARBLE, 3 - dx / out, dx, o));
    if (Math.abs(dx) < 9) rect(put, middle + dx, floor + tall + 3 + curve, 1, Math.round(12 - Math.abs(dx)), GOLD[Math.abs(dx) < 3 ? 5 : 3]);
  }
  for (const side of [-1, 1]) {
    const x = middle + side * out, leaf = Math.round(out * 0.42);
    for (let dx = 2; dx < leaf; dx++) { // a gate, seen at an angle
      const high = Math.round(84 + Math.sin(dx / leaf * Math.PI / 2) * 24), at = x - side * (7 + dx);
      if (dx % 6 < 2) rect(put, at, floor, 1, high, GOLD[dx % 6 ? 2 : 4]);
      for (const o of [6, 40, 74]) rect(put, at, floor + o, 1, 3, GOLD[3]);
      rect(put, at, floor + high, 1, 3, GOLD[4]);
      const curl = Math.round(Math.sqrt(36 - (dx % 12 - 6) ** 2));
      for (const o of [24 - curl, 24 + curl, 58 - curl, 58 + curl]) put(at, floor + o, GOLD[4]);
    }
    for (let dx = -10; dx <= 10; dx++) {
      for (let o = 0; o < tall; o++) {
        const band = o < 8 || o > tall - 9 || Math.abs(o - 76) < 3;
        if (!band && Math.abs(dx) > 8) continue;
        put(x + dx, floor + o, band ? shade(GOLD, 3.9 - dx / 8, dx, o) : shade(MARBLE, 3 - dx / 7 + Math.sin(dx * 1.7) * 0.5, dx, o));
      }
    }
    for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) if (Math.hypot(dx, dy) < 9.4) put(x + dx, floor + tall + 9 + dy, shade(['#b48ad8', '#e6b4e0', '#ffe0ee', '#fffaf4', '#ffffff'], 2.4 + (dy - dx) / 7, dx, dy)); // a pearl
  }
  bank(put, middle, GATES - 5, W / 2 + 10, 17, 130);
}

const SIGHTS = [[530, organ], [885, rainbow], [1235, temples], [1620, roseWindow]];
const LAP = 1500; // in endless climbs the same sights come by again

function paintChunk(index, size, W, endless) {
  const { set, finish } = pixelBuffer(W, size);
  const bottom = index * size, top = bottom + size;
  const put = (x, up, hex) => { if (hex) set(Math.floor(x), top - 1 - Math.floor(up), hex); };
  for (const [from, paint] of SIGHTS) {
    const up = endless ? from + Math.max(0, Math.round((bottom + size / 2 - from) / LAP)) * LAP : from;
    if (up + 150 > bottom && up - 150 < top) paint(put, W, up);
  }
  if (!endless && top > GATES - 40) gates(put, W);
  if (bottom < 40) meadow(put, W, bottom);
  paintStairs(put, W, bottom, top, endless ? Infinity : GATES);
  for (let n = Math.floor(bottom / 130); n <= top / 130; n++) { // wisps that hold on to the stairs
    if (n < 1 || !endless && n * 130 > GATES - 60) continue;
    const side = n % 2 ? 1 : -1, x = W / 2 + side * sizeOf(W) * 1.05, up = n * 130 + hash(n, 910) * 40;
    for (let k = 0; k < 4; k++) puff(put, x + side * (k * 9 - 12), up + (hash(n, k + 911) - 0.5) * 5, 11 - k * 1.6, n * 5 + k);
  }
  return finish();
}

// ---------- what you land on ----------

function paintPerch(side, color, stand, up, standRow) {
  const wide = stand + 8, width = wide * 2 + 1, kind = hash(Math.round(up), 920);
  const { set, finish } = pixelBuffer(width, standRow + 34);
  const put = (x, y, hex) => set(Math.round(x), Math.round(standRow - y), hex); // here `y` goes up from the feet
  const deep = kind < 0.45 ? -8 : -15;
  for (let k = -3; k <= 3; k++) puff(put, wide + k * stand / 3.6, deep + (hash(k, 921) - 0.5) * 4, 12 - Math.abs(k) * 1.7, k + 9, 0.75);
  if (kind > 0.45) { // a slab of marble with a golden rim rides on the cloud
    const half = stand - 4;
    for (let dx = -half; dx <= half; dx++) {
      for (let o = 0; o < 9 - (Math.abs(dx) > half - 2 ? 3 : 0); o++) put(wide + dx, -o, o < 2 || o === 7 ? shade(GOLD, 4 - dx / half * 1.2 - o * 0.1, dx, o) : shade(MARBLE, 3 - dx / half - (dx % 9 === 4 ? 1 : 0), dx, o));
    }
    if (kind > 0.75) { // and this one has wings of its own
      for (const way of [-1, 1]) for (let f = 0; f < 4; f++) for (let o = 0; o < 13 - f * 2; o++) rect(put, wide + way * (half - 2 + o), -4 - f * 3 + Math.round(Math.sin(o / 4) * 5), 1, 3, o > 10 - f * 2 ? GOLD[4] : f % 2 ? '#e4ecff' : '#ffffff');
    }
  } else { // the cloud itself, packed flat by many feet
    for (let dx = -stand + 5; dx <= stand - 5; dx++) rect(put, wide + dx, -3, 1, 4, dx % 4 ? '#ffffff' : '#eaf1ff');
  }
  strip((x, y, hex) => put(x + wide - stand, y, hex), stand, color);
  return finish();
}

// ---------- far away ----------

// Towers of cloud with a golden city on them, in the first light of the day.
function paintFar(W) {
  const far = pixelBuffer(W, 330), put = (x, up, hex) => far.set(Math.floor(x), 329 - Math.floor(up), hex);
  const ROSE = ['#8a74cc', '#a984d4', '#c898d8', '#e4aed2', '#f7c6cc', '#ffe2cc'];
  for (let i = 0; i < W / 15; i++) {
    const x = i * 15 + hash(i, 930) * 8, tall = 112 + noise(i / 2.3, 931) * 70;
    if (hash(i, 932) < 0.5) { // a tower of the city
      const wide = 2 + Math.round(hash(i, 933) * 3), high = Math.round(tall + 22 + hash(i, 934) * 40);
      for (let dx = -wide; dx <= wide; dx++) {
        for (let up = 60; up < high; up++) put(x + dx, up, up % 11 === 4 && dx % 3 === 0 ? '#ffffff' : shade(['#d79ad0', '#f0b4b8', '#ffd2a6', '#ffe9b8'], 2 - dx / wide, dx, up));
        for (let o = 0; o < (wide + 1 - Math.abs(dx)) * 3; o++) put(x + dx, high + o, dx < 0 ? '#fff0b4' : '#ffcf6e');
      }
    }
  }
  for (let layer = 0; layer < 5; layer++) { // soft banks, the nearest ones last
    const top = (x) => 142 - layer * 31 + noise(x / 42, layer * 7 + 940) * 46;
    for (let x = 0; x < W; x++) for (let o = 0; o < top(x) - 6; o++) put(x, o, shade(ROSE, 2.2 + layer * 0.35 - (top(x) - o) / 60, x, o));
    for (let i = 0; i < W / 13 + 1; i++) {
      const cx = i * 13 + (layer % 2) * 6, cy = top(cx) - 8, r = 9 + hash(i, layer + 950) * 9;
      for (let dy = -Math.ceil(r); dy <= r; dy++) {
        for (let dx = -Math.ceil(r); dx <= r; dx++) {
          const away = Math.hypot(dx, dy) / r;
          if (away < 1 && (dy > -r * 0.5 || hash(dx, dy + i) < 0.5)) put(cx + dx, cy + dy, shade(ROSE, 2.9 + layer * 0.3 + (dy - dx * 0.6) / r * 1.6 - away * 0.5, cx + dx, cy + dy));
        }
      }
    }
  }
  for (let o = 0; o < 100; o++) { // fades into the haze below
    for (let x = 0; x < W; x++) {
      const color = shade([HAZE, null], o / 90, x, o);
      if (color) put(x, o, color);
    }
  }
  return far.finish();
}

// ---------- what moves ----------

const ANGEL = [ // it flies to the right
  '..........GGGG....',
  '.........G....G...',
  '..........GGGG....',
  '..........hhhh....',
  '........hhhhsss...',
  '.......hhhhsksk...',
  '........hhhssss...',
  '.........hhsss....',
  '........RRRRRsss..',
  '.......RRRRRR..ss.',
  '.....rRRRRRRr.....',
  '...rRRRRRggr......',
  '.rRRRRRRrr........',
  'rRRRRrr...........',
  '.srrs.............',
  '..ss..............',
];
const SINGER = [ // it looks at you
  '..GGGGG..',
  '.G.....G.',
  '..GGGGG..',
  '..hhhhh..',
  '.hhhhhhh.',
  '.hsssssh.',
  '.hsksksh.',
  '.hssmssh.',
  '..RsssR..',
  '.RRRRRRR.',
  'sRRgggRRs',
  'ssRRsRRss',
  '.RRRRRRR.',
  '.RRRRRRR.',
  'rRRRRRRRr',
  'rRRrRrRRr',
];
const TRUMPET = ['......o', 'ooooooo', '......o'], HARP = ['oo...o', 'o.o.oo', 'oy.yoo', 'oyyyo.', 'oyyo..', '.oo...'];
const BRASS = { o: '#e89a1c', y: '#fff6c8' };
const robes = (hair, skin, robe, fold) => ({ G: '#ffd24a', h: hair, s: skin, k: '#3a2a5c', R: robe, r: fold, g: '#ffbe32' });
const ANGELS = [
  robes('#ffc84d', '#ffdcc0', '#fff7e6', '#e2b98a'), robes('#4a2a24', '#a86a48', '#d8ecff', '#86aee6'),
  robes('#c4562c', '#ffd8bc', '#c6f4dc', '#62bf9e'), robes('#2c2038', '#e0a478', '#e8dcff', '#a88ae0'),
];

// Paints a small picture once, and puts a dark line around it so that it stands out in front of white.
const pictures = new Map();
function picture(name, wide, tall, flip, paint) {
  if (pictures.has(name)) return pictures.get(name);
  const dots = new Map(), { set, finish } = pixelBuffer(wide, tall);
  paint((x, y, hex) => { if (hex) dots.set(Math.round(y) * wide + Math.round(x), hex); });
  const show = (at, hex) => { const x = at % wide; set(flip ? wide - 1 - x : x, Math.floor(at / wide), hex); };
  for (const at of dots.keys()) for (const next of [at - 1, at + 1, at - wide, at + wide]) if (!dots.has(next)) show(next, '#5a4c9e');
  for (const [at, hex] of dots) show(at, hex);
  pictures.set(name, finish());
  return pictures.get(name);
}
const stamp = (put, rows, left, top, colors) => rows.forEach((row, y) => [...row].forEach((letter, x) => put(left + x, top + y, colors[letter])));
// A fan of feathers from the shoulder at `x`, `y`. `lift` is the angle of the highest one, and `way` the side.
function feathers(put, x, y, way, lift, long) {
  for (let f = 5; f >= 0; f--) {
    const angle = lift - f * 0.24, far = long - f * 1.6;
    for (let o = 0; o < far; o += 0.5) {
      const px = x + way * Math.cos(angle) * o, py = y - Math.sin(angle) * o - Math.sin(o / far * Math.PI) * 2;
      put(px, py, o > far - 3 ? '#b4c6f6' : f % 2 ? '#e6eeff' : '#ffffff');
      put(px, py + 1, o > far - 4 ? '#8fa6e6' : f % 2 ? '#d2defc' : '#f4f8ff');
    }
  }
}

const BEATS = [1.65, 1.35, 0.95, 0.6, 0.95, 1.35]; // how high the wings are, again and again
function angel(ctx, i, x, y, time, way) {
  const beat = Math.floor(time / 95 + i * 1.7) % BEATS.length;
  glow(ctx, x, y, 24, SUN, 0.3);
  ctx.drawImage(picture(`angel ${i % 4} ${BEATS[beat]} ${way}`, 50, 46, way < 0, (put) => {
    feathers(put, 27, 22, -1, BEATS[beat] + 0.25, 17); // the far wing
    stamp(put, ANGEL, 17, 14, ANGELS[i % 4]);
    feathers(put, 25, 23, -1, BEATS[beat], 20);
    if (i % 4 === 1) stamp(put, TRUMPET, 33, 20, BRASS);
    if (i % 4 === 3) stamp(put, HARP, 33, 19, BRASS);
  }), x - 25, y - 23);
}
function singer(ctx, i, x, y, open) {
  const colors = ANGELS[i % 4];
  ctx.drawImage(picture(`singer ${i % 4} ${open}`, 50, 46, false, (put) => {
    for (const way of [-1, 1]) feathers(put, 25 + way * 3, 21, way, 1.05, 15);
    stamp(put, SINGER, 21, 11, { ...colors, m: open ? '#b03a5c' : colors.s });
    for (const [dx, size] of [[-11, 6], [11, 6], [-5, 8], [5, 8]]) clump(put, 25 + dx, 32, size, CLOUD, dx + 30, 0.7);
  }), x - 25, y - 30);
}

function drawLife(ctx, { W, H, camera, screenY, endless }, time) {
  const seen = (y, room) => y > -room && y < H + room;
  const again = (up) => (endless ? up + Math.max(0, Math.round((camera - up) / LAP)) * LAP : up);
  const middle = Math.round(W / 2), R = sizeOf(W), ground = screenY(0);

  // Light falls in from above.
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = SUN;
  for (let i = 0; i < 5; i++) {
    const x = (hash(i, 960) * 1.3 - 0.05) * W + Math.sin(time / 3100 + i * 2) * 12, wide = 8 + hash(i, 961) * 18;
    ctx.globalAlpha = 0.08 + Math.sin(time / 1400 + i * 1.8) * 0.03;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + wide, 0);
    ctx.lineTo(x + wide * 2.2 - H * 0.3, H);
    ctx.lineTo(x - H * 0.3, H);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  // The sun behind the gates breathes.
  const sunY = screenY(GATES + 330);
  if (!endless && seen(sunY, 190)) glow(ctx, middle, sunY, 130 + Math.sin(time / 900) * 12, '#ffdf7a', 0.75);

  for (const at of [0.1, 0.88]) if (seen(ground, 60)) glow(ctx, Math.round(W * at) + 1, ground - 32, 18 + Math.sin(time / 400 + at * 9) * 2, '#ffd45e', 0.7);

  // Notes rise from the organ.
  const organY = screenY(again(530));
  if (seen(organY, 170)) {
    for (let i = 0; i < 9; i++) {
      const t = (time / 4200 + i / 9) % 1, x = Math.round(W * (0.08 + hash(i, 962) * 0.84) + Math.sin(t * 9 + i) * 4), y = Math.round(organY - 48 - t * 85);
      ctx.globalAlpha = Math.min(1, (1 - t) * 2);
      ctx.fillStyle = i % 2 ? '#7a3fc0' : '#ffffff';
      ctx.fillRect(x, y, 3, 2);
      ctx.fillRect(x + 2, y - 6, 1, 6);
      ctx.fillRect(x + 3, y - 6, 2, 1);
    }
    ctx.globalAlpha = 1;
  }

  // Water falls from the islands and turns into mist.
  for (const [x, up, half, side] of islands(W, again(1235))) {
    const y = screenY(up), left = x + side * Math.round(half * 0.8);
    if (!seen(y, 120)) continue;
    for (let o = -2; o < 78; o++) {
      const part = o / 78, flow = hash(Math.floor((o - time / 22) / 5), x);
      ctx.globalAlpha = 1 - part;
      ctx.fillStyle = flow < 0.35 ? '#ffffff' : flow < 0.7 ? '#bdf1ff' : '#7fcdf6';
      ctx.fillRect(left - (o >> 5), y + o, 4 + (o >> 4), 1);
    }
    ctx.globalAlpha = 1;
  }

  // The colored window shines.
  const windowY = screenY(again(1620));
  if (seen(windowY, 140)) for (let i = 0; i < 5; i++) {
    const angle = time / 2600 + i * Math.PI * 2 / 5, far = Math.min(W * 0.47, 128) * 0.76;
    glow(ctx, middle + Math.cos(angle) * far, windowY + Math.sin(angle) * far, 24, GLASS[i], 0.5);
  }

  // Singers on clouds of their own: a choir around the organ, and some alone.
  [[480, 0.13], [492, 0.87], [596, 0.2], [604, 0.8], [250, 0.86], [1010, 0.13], [1420, 0.86], [1850, 0.14]].forEach(([from, at], i) => {
    const x = Math.round(W * at), y = screenY(again(from)) + Math.round(Math.sin(time / 900 + i * 1.3) * 3);
    if (!seen(y, 40)) return;
    singer(ctx, i + 1, x, y, Math.sin(time / 300 + i) > 0);
  });

  // Doves.
  for (let i = 0; i < 7; i++) {
    const way = i < 4 ? 1 : -1, span = W + 80, lead = ((time * 0.026 * way + (i < 4 ? 0 : 150)) % span + span) % span - 40;
    const row = i < 4 ? i : i - 4, x = Math.round(lead - way * Math.ceil(row / 2) * 11);
    const y = Math.round(H * (i < 4 ? 0.2 : 0.62) + (row % 2 ? 1 : -1) * Math.ceil(row / 2) * 7 + Math.sin(time / 700 + i) * 3), flap = Math.sin(time / 95 + i * 1.4);
    if (y > ground - 14) continue;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 2, y, 5, 2);
    ctx.fillRect(x + way * 3, y - 1, 2, 2);
    for (let o = 1; o < 5; o++) ctx.fillRect(x - way * (o >> 1), y - Math.round(o * flap), 2, 1);
    ctx.fillStyle = '#ffac3d';
    ctx.fillRect(x + way * 5, y, 1, 1);
  }

  // Angels circle the stairs, in front of them and then behind them.
  for (let i = 0; i < 5; i++) {
    const turn = (i % 2 ? -1 : 1) * time / (3300 + i * 420) + i * 1.9 + 0.5, near = Math.sin(turn);
    const x = Math.round(middle + Math.cos(turn) * Math.min(W * 0.4, 165));
    const room = H + 90, y = Math.round((i * room / 5 + camera * 0.85) % room - 30 + near * 9 + Math.sin(time / 600 + i) * 4);
    if (y > ground - 24) continue;
    ctx.save();
    if (near < 0) { // the stairs are in the way
      ctx.beginPath();
      ctx.rect(0, 0, middle - R, H);
      ctx.rect(middle + R, 0, W, H);
      ctx.clip();
    }
    angel(ctx, i, x, y, time, (i % 2 ? 1 : -1) * Math.sign(near) || 1);
    ctx.restore();
  }

  // Feathers drift down, and gold dust rises.
  for (let i = 0; i < 9; i++) {
    const y = Math.round((hash(i, 963) * H + time * (0.009 + hash(i, 964) * 0.008) + camera) % (H + 20)) - 10, sway = Math.sin(time / 700 + i * 2);
    const x = Math.round(hash(i, 965) * W + sway * 9);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 2, y + Math.round(sway), 3, 1);
    ctx.fillRect(x, y, 3, 1);
    ctx.fillStyle = '#a9bdf0';
    ctx.fillRect(x - 1, y + 1, 3, 1);
  }
  for (let i = 0; i < 26; i++) {
    const t = (time / 5200 + hash(i, 966)) % 1, x = Math.round(middle + (hash(i, 967) - 0.5) * R * 3.2 + Math.sin(time / 800 + i) * 4);
    const y = Math.round(mix(H, 0, (t + hash(i, 968)) % 1)), bright = Math.sin(t * Math.PI);
    if (bright < 0.3) continue;
    ctx.fillStyle = i % 3 ? '#fff3b0' : '#ffffff';
    ctx.fillRect(x, y, 1, 1);
    if (i % 4 || bright < 0.75) continue; // some of it twinkles
    ctx.fillRect(x - 1, y, 3, 1);
    ctx.fillRect(x, y - 1, 1, 3);
  }
}

export const HEAVEN = {
  id: 'heaven', name: 'Stairway to Heaven', climbs: 14,
  zones: ['the cloud meadow', 'the golden stairs', 'the angel choir', 'the rainbow', 'the floating temples', 'the window of light', 'the pearly gates'],
  sky: ['#ffd2a0', '#ffac9c', '#e78fbc', '#a688e4', '#6d90ee', '#4787ec', '#3672de'], // from dawn to bright day
  cloud: CLOUD,
  clouds: { from: 170, gap: 118 }, // all the way up
  farSpeed: 0.13, mist: HAZE,
  stars: () => 0,
  floats: true,
  half: (up, W) => sizeOf(W),
  paintChunk, paintPerch, paintFar, drawLife,
};
