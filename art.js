// art.js: paints the tree, the sky and the climber. Everything is drawn by code on a
// small canvas that CSS stretches to fill the window, which is what makes big pixels.
//
// Two kinds of height are used:
//   metres = the score, as shown to the player
//   "up"   = art pixels above the ground (METRES_PER_PIXEL metres each)

import { TIERS } from './rules.js';

const METRES_PER_PIXEL = 4;
const CHUNK = 256;        // the tree is painted in slices this tall, only when needed
const TREE_TOP = 2260;    // where the trunk ends on a normal climb
const CROWN = 1480;       // where the thick glowing canopy begins

const BARK = ['#0d0b24', '#17133a', '#241b57', '#35277a', '#4a3aa3', '#6353cc', '#8a7bf0'];
const BLUE_LEAF = ['#10184a', '#1b2f7d', '#2452b8', '#2f86e0', '#5cc8ff', '#c4f6ff'];
const PURPLE_LEAF = ['#1d0f45', '#3a1a78', '#6527b0', '#9a3fe0', '#cf7bff', '#f6d4ff'];
const FAR_LEAF = ['#0f0e38', '#13124a', '#17175a', '#1b1d68', '#1f2476', '#232a82'];
const CLOUD = ['#1c1d5c', '#2b2f85', '#4450b5', '#7686e0', '#a9b8ff', '#dfe8ff'];
const SKY = ['#1d2270', '#171958', '#120f42', '#0e0b33', '#0a0825', '#07061a', '#05040f'];
const SOIL = ['#07061a', '#0c0a26', '#120f35', '#1a1647'];

// The climber. Each letter is one pixel; '.' is see-through.
const SPRITE_COLORS = {
  k: '#0b0a1e', c: '#8a5a3c', C: '#d19a5c', g: '#7ff6ff', s: '#f2b98f', S: '#c98060',
  r: '#ff3b5c', R: '#b01b44', b: '#3a4fb0', B: '#6f90f5', p: '#2a2350', o: '#7a4a30', y: '#dfe8ff',
};
const GHOST_COLORS = { // a friend's climber wears violet
  ...SPRITE_COLORS, r: '#cf7bff', R: '#6527b0', b: '#6a3fb0', B: '#a77bff', c: '#6527b0', C: '#cf7bff',
};
const STAND = [
  '....kkkkkk....',
  '...kcCCCcck...',
  '..kcCCccccck..',
  '..kggkggggck..',
  '..kcssssssck..',
  '..kssksskssk..',
  '..kssssssSSk..',
  '...krrrrrrk...',
  '..krrRrrRRrk..',
  '..kbBBbbbbbk..',
  '.kbBkbbbbkbbk.',
  '.kskbBbbbbksk.',
  '..kkbBbbbbkk..',
  '...kppppppk...',
  '...kppkkppk...',
  '...kpk..kpk...',
  '..kook..kook..',
  '..kkkk..kkkk..',
];
const LEAP = [
  '...........yy.',
  '....kkkkkk.ksk',
  '...kcCCCcckksk',
  '..kcCCcccckkbk',
  '..kggkggggkkbk',
  '..kcsssssskbbk',
  '..kssksskskbk.',
  '..kssssssSbbk.',
  '...krrrrrrbk..',
  '..krrRrrRRk...',
  '.kbBBbbbbbk...',
  '.kbkBbbbbk....',
  '.kskbBbbbk....',
  '..kkbBbbbk....',
  '...kppppppk...',
  '..kpppkkpppk..',
  '.kookk..kpok..',
  '.kkk.....kook.',
  '..........kkk.',
];

// ---------- small helpers ----------

const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const mix = (a, b, t) => a + (b - a) * t;

// A fixed "random" number from 0 to 1 for each grid square, so the tree never changes shape.
function hash(x, y = 0) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Value noise: blends neighbouring hash values into smooth blobs.
function noise(x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return mix(
    mix(hash(x0, y0), hash(x0 + 1, y0), sx),
    mix(hash(x0, y0 + 1), hash(x0 + 1, y0 + 1), sx), sy);
}

// Dithering: a repeating 4x4 pattern that fakes in-between shades using few colors,
// the way 16-bit consoles did.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47;
const shade = (palette, value, x, y) =>
  palette[clamp(Math.round(value + dither(x, y) * 0.9), 0, palette.length - 1)];

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// Lets us set single pixels quickly, then turns them into a picture.
function pixelBuffer(width, height) {
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(width, height);
  const set = (x, y, hex) => {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 4;
    const n = parseInt(hex.slice(1), 16);
    image.data[i] = n >> 16;
    image.data[i + 1] = (n >> 8) & 255;
    image.data[i + 2] = n & 255;
    image.data[i + 3] = 255;
  };
  return { set, finish: () => { ctx.putImageData(image, 0, 0); return canvas; } };
}

// A round clump of leaves (or cloud), lit from the upper left.
function clump(set, cx, cy, radius, palette, seed, squash = 1) {
  const ry = radius * squash;
  for (let y = -Math.ceil(ry); y <= ry; y++) {
    for (let x = -Math.ceil(radius); x <= radius; x++) {
      const nx = x / radius, ny = y / ry;
      const edge = Math.hypot(nx, ny) + (noise(x / 5 + seed * 9, y / 4 + seed * 5) - 0.5) * 0.7;
      if (edge > 0.92) continue;
      // Small overlapping scales read as leaves.
      const rowIndex = Math.floor((y + 200) / 3);
      const along = x + 200 + (rowIndex % 2) * 2;
      const leaf = hash(Math.floor(along / 4) + seed * 31, rowIndex) * 1.4
        + (along % 4 < 2 ? 0.5 : -0.3) + ((y + 200) % 3 === 0 ? 0.4 : -0.2);
      const light = 2.1 - ny * 1.5 - nx * 0.9 - Math.max(0, edge - 0.6) * 3;
      set(cx + x, cy + y, shade(palette, light + leaf - 0.5, x, y));
    }
  }
}

// ---------- the world ----------

const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)'); // some people get motion sick

let W, H;                  // canvas size in art pixels
let chunks = new Map();    // painted slices of tree, by slice number
let sky, farTrees, clouds; // pre-painted pictures
let endless = false;       // endless trees never reach a top
let camera = 0;            // which "up" sits at the climber's line on screen
let rings;                 // glowing rings from rare landings
let climber, ghost, trail, leaves, jump; // a `spot` in the trail is one landing branch

const footLine = () => Math.round(H * (W < 250 ? 0.44 : 0.5)); // screen row for the feet
const toUp = (metres) => metres / METRES_PER_PIXEL;
const screenY = (up) => Math.round(footLine() + camera - up);

const trunkX = (up) => W / 2 + Math.sin(up / 70) * 6 + Math.sin(up / 31) * 2;
function trunkHalf(up) {
  const taper = endless ? 1 : clamp(1 - (up - 900) / 1900, 0.2, 1);
  return 33 * taper + 46 * Math.exp(-Math.max(0, up) / 42);
}
// The climber stands on a branch this far out from the bark.
const reach = () => (W < 250 ? 18 : 28);
const perchX = (up, side) => Math.round(trunkX(up) + side * (trunkHalf(up) + reach()));

function branch(index) {
  const up = 95 + index * 56 + hash(index, 1) * 22;
  return {
    up,
    side: index % 2 ? 1 : -1,
    length: 55 + hash(index, 2) * 75,
    rise: 12 + hash(index, 3) * 34,
    thick: 5 + hash(index, 4) * 5,
    palette: hash(index, 5) < 0.5 ? BLUE_LEAF : PURPLE_LEAF,
    leafSize: 10 + clamp(up / 110, 0, 11) + hash(index, 6) * 5,
  };
}

// Paints one slice of the world, from up = index*CHUNK to (index+1)*CHUNK.
function paintChunk(index) {
  const { set, finish } = pixelBuffer(W, CHUNK);
  const bottom = index * CHUNK, top = bottom + CHUNK;
  const put = (x, up, hex) => set(Math.floor(x), top - 1 - Math.floor(up), hex);
  const foliage = (x, up, size, palette, seed) => clump(
    (px, py, hex) => set(px, py, hex),
    Math.round(x), Math.round(top - 1 - up), Math.round(size), palette, seed);

  const first = Math.max(0, Math.floor((bottom - 95 - 130) / 56));
  const last = Math.ceil((top - 95 + 130) / 56);
  const crown = !endless && top > CROWN - 80;

  // 1. Canopy leaves behind the trunk.
  if (crown) {
    for (let i = 0; i < 64; i++) {
      const up = CROWN + i * 13;
      if (up < bottom - 70 || up > top + 70 || up > TREE_TOP + 30) continue;
      const spread = 40 + 130 * Math.sin(clamp((up - CROWN + 60) / (TREE_TOP - CROWN + 130), 0, 1) * Math.PI);
      const x = trunkX(up) + (hash(i, 20) - 0.5) * 2 * spread;
      foliage(x, up, 24 + hash(i, 21) * 20, hash(i, 22) < 0.5 ? BLUE_LEAF : PURPLE_LEAF, i + 300);
    }
  }

  // 2. Soil and glowing roots under the ground.
  if (bottom < 0) {
    for (let up = bottom; up < 0; up++) {
      for (let x = 0; x < W; x++) {
        const depth = clamp(-up / 90, 0, 1);
        put(x, up, up > -3 - hash(x >> 1, 7) * 4
          ? BLUE_LEAF[1 + (hash(x, up) * 2 | 0)]
          : shade(SOIL, 3 - depth * 3 + noise(x / 9, up / 6) - 0.5, x, up));
      }
    }
    for (let k = -4; k <= 4; k++) {
      for (let d = 0; d < 170; d++) {
        const x = trunkX(0) + k * 15 + k * d * 0.45 + Math.sin(d / 13 + k * 2) * 7;
        const half = 6 * (1 - d / 170) + 0.5;
        for (let o = -half; o <= half; o++) put(x + o, 2 - d, shade(BARK, 3 - o / half * 1.6, x + o, d));
        if (d > 20) put(x, 2 - d, d % 9 < 6 ? '#5ff0ff' : '#2a7fd0');
      }
    }
  }

  // 3. Branches, then the trunk over their joints, then the leaves at their tips.
  const branches = [];
  for (let i = first; i <= last; i++) {
    const b = branch(i);
    if (endless || b.up < TREE_TOP - 200) branches.push([i, b]);
  }
  const along = (b, t) => ({
    x: trunkX(b.up) + b.side * (trunkHalf(b.up) * 0.6 + t * b.length),
    up: b.up + b.rise * t ** 1.5 + Math.sin(t * 7 + b.up) * 3,
  });
  for (const [, b] of branches) {
    for (let step = 0; step <= b.length; step++) {
      const t = step / b.length;
      const p = along(b, t);
      const half = (b.thick * (1 - t * 0.8) + (1 - t) ** 6 * 9) / 2 + 0.5;
      for (let o = -half; o <= half; o++) {
        put(p.x, p.up + o, shade(BARK, 3 + (o / half) * 2 + noise(p.x / 6, b.up + o) - 0.5, p.x, o + 50));
      }
    }
  }

  for (let up = Math.max(bottom, -6); up < top; up++) {
    if (!endless && up > TREE_TOP) break;
    const middle = trunkX(up), half = trunkHalf(up);
    for (let x = Math.floor(middle - half); x <= middle + half; x++) {
      if (up < 1 && up < -hash(x >> 1, 8) * 6) continue; // ragged where it meets the grass
      const across = (x - middle) / half; // -1 at the left edge, 1 at the right edge
      const warp = noise(x / 14, up / 40) * 9;
      const ridge = noise((x + warp) * 0.3, up * 0.045);
      const sap = Math.abs(noise((x + warp) * 0.045 + 40, up * 0.013) - 0.5);
      let value = Math.cos((across + 0.4) * 1.35) * 4.2 + (ridge - 0.5) * 3.4;
      if (ridge < 0.27) value -= 1.6;                  // deep cracks
      let color = shade(BARK, value, x, up);
      if (sap < 0.007) color = '#5ff0ff';              // glowing sap
      else if (sap < 0.022) color = '#2a7fd0';
      if (across > 0.9) color = ridge > 0.5 ? '#2fb8e6' : '#256fb5'; // rim light
      put(x, up, color);
    }
  }

  for (const [i, b] of branches) {
    for (const [t, scale] of [[0.62, 0.7], [0.82, 0.9], [1, 1]]) {
      const p = along(b, t);
      foliage(p.x, p.up + 4, b.leafSize * scale, b.palette, i * 3 + t);
    }
  }

  // 4. A few canopy leaves in front, so the climber pushes up through them.
  if (crown) {
    for (let i = 0; i < 46; i++) {
      const up = CROWN + 30 + i * 18;
      if (up < bottom - 50 || up > top + 50 || up > TREE_TOP + 20) continue;
      const side = i % 2 ? 1 : -1;
      foliage(trunkX(up) + side * (34 + hash(i, 30) * 60), up, 16 + hash(i, 31) * 14,
        i % 3 ? PURPLE_LEAF : BLUE_LEAF, i + 700);
    }
  }
  return finish();
}

function paintBackdrops() {
  // Sky: 4 pixels wide is enough, because the dither pattern repeats every 4.
  const skyHeight = H + 520;
  const strip = pixelBuffer(4, skyHeight);
  for (let y = 0; y < skyHeight; y++) {
    const value = (1 - y / skyHeight) * (SKY.length - 1);
    for (let x = 0; x < 4; x++) strip.set(x, y, shade(SKY, value, x, y));
  }
  sky = ctx.createPattern(strip.finish(), 'repeat-x');
  sky.height = skyHeight;

  // A dim forest far behind the great tree.
  const far = pixelBuffer(W, 330);
  for (let i = 0; i < W / 26 + 1; i++) {
    const x = i * 26 + hash(i, 40) * 18, tall = 90 + hash(i, 41) * 130;
    for (let up = 0; up < tall; up++) {
      for (let o = -3; o <= 3; o++) far.set(x + o, 329 - up, FAR_LEAF[o < -1 ? 2 : 1]);
    }
    for (let k = 0; k < 4; k++) {
      clump(far.set, Math.round(x + (hash(i, 50 + k) - 0.5) * 34), Math.round(329 - tall + k * 13 - 8),
        16 + hash(i, 60 + k) * 10 | 0, FAR_LEAF, i * 7 + k);
    }
  }
  farTrees = far.finish();

  clouds = [0, 1, 2].map((n) => {
    const puff = pixelBuffer(150, 56);
    for (let k = 0; k < 7; k++) {
      const size = 12 + hash(k, 70 + n) * 12 - Math.abs(k - 3) * 2;
      clump(puff.set, 24 + k * 17, Math.round(38 - size * 0.4), Math.round(Math.max(size, 8)) + 5, CLOUD, n * 10 + k, 0.65);
    }
    return puff.finish();
  });
}

function resize() {
  const scale = innerWidth < 600 ? 2 : Math.max(2, Math.round(innerHeight / 270));
  const width = Math.ceil(innerWidth / scale), height = Math.ceil(innerHeight / scale);
  if (width === W && height === H) return;
  const widthChanged = width !== W;
  // Keep everyone the same distance from the trunk, which stays in the middle.
  const shift = W ? (width - W) / 2 : 0;
  for (const spot of [climber, ghost, jump?.from, jump?.to, ...(trail ?? [])]) if (spot) spot.x += shift;
  W = canvas.width = width;
  H = canvas.height = height;
  if (widthChanged) chunks = new Map(); // a phone keyboard only changes the height
  paintBackdrops();
}

// ---------- drawing one frame ----------

function glow(x, y, radius, color, strength) {
  ctx.globalCompositeOperation = 'lighter'; // add light instead of covering
  ctx.globalAlpha = strength;
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, 'transparent');
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

function drawSprite(rows, x, y, colors, flip) {
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const color = colors[row[c]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x - 7 + (flip ? row.length - 1 - c : c), y - rows.length + r, 1, 1);
    }
  });
}

function drawScarf(x, y, time, flip, lift, colors) {
  const back = flip ? 1 : -1;
  for (let i = 0; i < 11; i++) {
    const wave = Math.sin(time / 140 - i * 0.7) * (i / 5);
    ctx.fillStyle = i % 4 === 3 ? colors.R : colors.r;
    ctx.fillRect(x + back * (4 + i * (1 - lift * 0.5)), Math.round(y - 10 + wave + i * lift * 1.3), 2, i < 8 ? 2 : 1);
  }
}

// Paints the branch that grows out of the trunk to catch the climber. Its top is level
// where the feet go, and the moss there glows in the answer's rarity color.
const STAND_ROW = 22; // the row of the picture the feet rest on
function paintPerch(side, color) {
  const stand = reach() + 8, length = stand + 20;
  const width = length + 14;
  const { set, finish } = pixelBuffer(width, 56);
  const put = (x, y, hex) => set(side > 0 ? x : width - 1 - x, y, hex); // mirrored on the left
  const palette = side > 0 ? BLUE_LEAF : PURPLE_LEAF;
  clump(put, length - 9, STAND_ROW + 9, 7, palette, 901);
  for (let x = 0; x <= length; x++) {
    const bend = x < stand ? (1 - x / stand) ** 2 * 9 : -(((x - stand) / 20) ** 2) * 4;
    const thick = mix(9, 2, x / length) + (1 - x / length) ** 6 * 9;
    for (let o = 0; o <= thick; o++) {
      put(x, STAND_ROW + Math.round(bend) + o, shade(BARK, 5 - (o / thick) * 4 + noise(x / 5, o / 2) - 0.5, x, o));
    }
    if (Math.abs(x - stand) < 13) {
      put(x, STAND_ROW + Math.round(bend), x % 6 === 1 ? '#ffffff' : color);
      if (hash(x, 9) < 0.7) put(x, STAND_ROW + Math.round(bend) + 1, color);
      if (hash(x, 10) < 0.25) put(x, STAND_ROW + Math.round(bend) + 2, color);
    }
  }
  clump(put, length, STAND_ROW - 4, 9, palette, 902);
  return finish();
}

// `grown` goes from 0 (nothing) to 1 (full length): the branch slides out of the bark.
function drawPerch(spot, grown = 1) {
  const image = spot.perch, shown = Math.round(image.width * grown);
  if (!shown) return;
  const y = screenY(spot.up) - STAND_ROW;
  const root = Math.round(spot.x - spot.side * (reach() + 8)); // where it leaves the trunk
  if (spot.side > 0) ctx.drawImage(image, 0, 0, shown, image.height, root, y, shown, image.height);
  else ctx.drawImage(image, image.width - shown, 0, shown, image.height, root - shown + 1, y, shown, image.height);
}

function drawVine(from, to) { // twisted sap rope between two linked answers
  for (let up = from.up; up < to.up; up++) {
    const y = screenY(up);
    if (y < -2 || y > H + 2) continue;
    const t = (up - from.up) / (to.up - from.up);
    const x = mix(from.x, to.x, t);
    for (const turn of [0, Math.PI]) {
      const twist = Math.sin(up / 5 + turn);
      ctx.fillStyle = Math.cos(up / 5 + turn) > 0 ? '#c4f6ff' : '#2fb8e6';
      ctx.fillRect(Math.round(x + twist * 3), y, 2, 1);
    }
    if (up % 14 < 1) {
      ctx.fillStyle = '#5ff0ff';
      ctx.fillRect(Math.round(x) + (up % 28 < 14 ? 4 : -6), y - 1, 3, 2);
    }
  }
}

// Duels only: a tiny tree down the left side with both climbers' heads on it, because
// the two of them are often too far apart to fit on the screen together.
function drawRail() {
  const top = Math.round(H * 0.17), bottom = footLine();
  const row = (up) => Math.round(mix(bottom, top, up / TREE_TOP));
  ctx.fillStyle = '#35277a';
  ctx.fillRect(19, top, 3, bottom - top);
  ctx.fillStyle = '#5ff0ff';
  ctx.fillRect(20, top, 1, bottom - top);
  drawSprite(STAND.slice(0, 7), 11, row(climber.up) + 3, SPRITE_COLORS, false);
  drawSprite(STAND.slice(0, 7), 31, row(ghost.up) + 3, GHOST_COLORS, true);
}

function drawClouds(time, front) {
  for (let i = 0; i < 16; i++) {
    if ((i % 4 === 0) !== front) continue;
    let up = 720 + i * 27;
    if (endless) up += Math.round((camera - up) / 1500) * 1500; // the cloud band repeats
    const y = screenY(up);
    if (y < -60 || y > H + 60) continue;
    const span = W + 170;
    const x = (hash(i, 80) * span + time / (front ? 130 : 260)) % span - 160;
    ctx.globalAlpha = front ? 0.8 : 1;
    ctx.drawImage(clouds[i % 3], Math.round(x), y);
  }
  ctx.globalAlpha = 1;
}

function draw(time) {
  // Sky and stars move slower than the tree, which makes them feel far away (parallax).
  const lift = Math.round(clamp(camera * 0.22, 0, 520));
  ctx.save();
  ctx.translate(0, lift - 520);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, sky.height);
  ctx.restore();

  for (let i = 0; i < 110; i++) {
    const y = (hash(i, 90) * (H + 40) + camera * 0.12) % (H + 40) - 20;
    const twinkle = Math.sin(time / 700 + i * 2.4);
    if (twinkle < -0.6) continue;
    ctx.fillStyle = i % 5 ? '#6f7fd8' : '#e6f3ff';
    ctx.fillRect(Math.floor(hash(i, 91) * W), Math.floor(y), i % 17 ? 1 : 2, i % 17 ? 1 : 2);
  }

  ctx.drawImage(farTrees, 0, Math.round(footLine() + camera * 0.55 - 318));
  drawClouds(time, false);

  // The tree: paint any slice we have not needed before, then stamp it down.
  const topIndex = Math.floor((camera + footLine()) / CHUNK);
  const bottomIndex = Math.floor((camera - (H - footLine())) / CHUNK);
  for (let i = Math.max(bottomIndex, -1); i <= topIndex; i++) {
    if (!chunks.has(i)) chunks.set(i, paintChunk(i));
    ctx.drawImage(chunks.get(i), 0, screenY((i + 1) * CHUNK));
  }

  // Fireflies.
  for (let i = 0; i < 26; i++) {
    const x = hash(i, 100) * W + Math.sin(time / 1300 + i) * 14;
    const y = (hash(i, 101) * H + camera * 0.9 + Math.cos(time / 1700 + i * 2) * 10) % H;
    if (Math.sin(time / 500 + i * 1.7) < 0) continue;
    ctx.fillStyle = i % 2 ? '#5ff0ff' : '#cf7bff';
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    glow(Math.round(x), Math.round(y), 5, i % 2 ? '#2a7fd0' : '#6527b0', 0.5);
  }

  // Your trail: every answer grew a branch, and links left a vine.
  trail.forEach((spot, i) => {
    if (spot.linked) drawVine(trail[i - 1], spot);
  });
  for (const spot of trail) {
    const y = screenY(spot.up);
    if (!spot.color || y < -30 || y > H + 30) continue;
    glow(spot.x, y, 30, spot.color, 0.45 + Math.sin(time / 600 + spot.up) * 0.1);
    drawPerch(spot);
  }

  if (ghost) {
    const y = screenY(ghost.up);
    drawPerch(ghost);
    drawScarf(ghost.x, y, time + 400, true, 0, GHOST_COLORS);
    drawSprite(STAND, ghost.x, y, GHOST_COLORS, true);
  }

  // The climber.
  const x = Math.round(climber.x), y = screenY(climber.up);
  if (jump) drawPerch(jump.to, clamp(jump.age / 0.4, 0, 1));
  if (jump && jump.hook) {
    const hookY = screenY(mix(climber.up + 18, jump.to.up, jump.hook));
    const handX = x + (jump.flip ? -5 : 5);
    const hookX = Math.round(mix(handX, jump.to.x, jump.hook));
    const steps = Math.max(1, y - 18 - hookY);
    for (let i = 0; i <= steps; i += 1) {
      ctx.fillStyle = i % 4 < 2 ? '#dfe8ff' : '#7686e0';
      ctx.fillRect(Math.round(mix(handX, hookX, i / steps)), y - 18 - i, 1, 1);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(hookX - 2, hookY, 5, 1);
    ctx.fillRect(hookX - 2, hookY + 1, 1, 2);
    ctx.fillRect(hookX + 2, hookY + 1, 1, 2);
  }
  glow(x, y - 9, 26, '#3a4fb0', 0.5);
  const flip = jump ? jump.flip : climber.side > 0;
  const shake = climber.slip > 0 ? Math.round(Math.sin(time / 22) * 2) : 0;
  const breathe = !jump && Math.sin(time / 450) > 0.5 ? 1 : 0;
  drawScarf(x + shake, y + breathe, time, flip, jump ? 1 : 0, SPRITE_COLORS);
  drawSprite(jump ? LEAP : STAND, x + shake, y, SPRITE_COLORS, flip);

  for (const ring of rings) {
    if (ring.age < 0) continue;
    const size = ring.age * 110, dots = 48;
    ctx.globalAlpha = 1 - ring.age / 0.8;
    ctx.fillStyle = ring.color;
    for (let i = 0; i < dots; i++) {
      const angle = (i / dots) * Math.PI * 2;
      ctx.fillRect(Math.round(ring.x + Math.cos(angle) * size), Math.round(screenY(ring.up) + Math.sin(angle) * size), 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  for (const leaf of leaves) {
    ctx.fillStyle = leaf.color;
    ctx.fillRect(Math.round(leaf.x), screenY(leaf.up), leaf.size, 1);
  }
  drawClouds(time, true);
  if (ghost) drawRail();

  // Painting a slice is slow enough to see, so while the climber rests, get the next
  // ones ready: one per frame, as high as the longest possible jump can reach.
  if (jump) return;
  for (let i = topIndex + 1; i <= topIndex + 2; i++) {
    if (!chunks.has(i)) { chunks.set(i, paintChunk(i)); break; }
  }
}

// ---------- movement ----------

let lastTime = 0;
function frame(time) {
  const seconds = Math.min(0.05, (time - lastTime) / 1000); // seconds since the last frame
  lastTime = time;

  if (jump) {
    jump.age += seconds;
    const HOOK = 0.28, FLY = 0.85;
    jump.hook = clamp(jump.age / HOOK, 0, 1);
    const t = clamp((jump.age - HOOK) / FLY, 0, 1);
    const eased = 1 - (1 - t) ** 3; // quick start, soft landing
    climber.up = mix(jump.from.up, jump.to.up, eased) + Math.sin(t * Math.PI) * 10;
    climber.x = mix(jump.from.x, jump.to.x, eased) + Math.sin(t * Math.PI) * 16 * jump.to.side;
    if (t === 1) land();
  }
  climber.slip = Math.max(0, climber.slip - seconds);

  for (const leaf of leaves) {
    leaf.age += seconds;
    leaf.x += leaf.vx * seconds;
    leaf.up += leaf.vy * seconds;
    leaf.vy -= 60 * seconds; // gravity
  }
  leaves = leaves.filter((leaf) => leaf.age < 1.3);
  for (const ring of rings) ring.age += seconds;
  rings = rings.filter((ring) => ring.age < 0.8);

  camera = calm.matches ? climber.up : mix(camera, climber.up, 1 - Math.exp(-seconds * 6));
  draw(calm.matches ? 0 : time);
  requestAnimationFrame(frame);
}

function land() {
  const spot = jump.to;
  Object.assign(climber, { up: spot.up, x: spot.x, side: spot.side });
  trail.push(spot);
  jump = null;
  spot.onLand?.();
  if (calm.matches) return;
  // Rarer answers land harder: more leaves, a camera bump and rings of light.
  const power = spot.tier + (spot.linked ? 1 : 0);
  camera -= 2 + power * 1.5;
  for (let i = 0; i < Math.max(0, spot.tier - 2); i++) {
    rings.push({ x: spot.x, up: spot.up + 8, age: -i * 0.14, color: spot.color });
  }
  for (let i = 0; i < 14 + power * 12; i++) {
    leaves.push({
      x: spot.x, up: spot.up, age: 0, size: i % 3 ? 2 : 1, color: i % 4 ? spot.color : '#ffffff',
      vx: (Math.random() - 0.5) * (90 + power * 25), vy: 15 + Math.random() * (45 + power * 12),
    });
  }
}

// ---------- what main.js can ask for ----------

// Puts the climber back on the ground. rivalMetres shows a friend's climber, if any.
export function resetScene({ isEndless = false, rivalMetres = null } = {}) {
  if (isEndless !== endless) chunks = new Map(); // the two trees have different shapes
  endless = isEndless;
  climber = { up: 0, x: Math.round(W / 2) - 4, side: -1, slip: 0 };
  trail = [{ up: 0, x: climber.x }];
  leaves = [];
  rings = [];
  jump = null;
  camera = 0;
  ghost = rivalMetres === null ? null : {
    up: toUp(rivalMetres), x: perchX(toUp(rivalMetres), 1), side: 1, perch: paintPerch(1, '#cf7bff'),
  };
}

// Sends the climber up to a new total height. onLand runs when the feet touch down.
export function climbTo(totalMetres, tierIndex, linked, onLand) {
  if (jump) land(); // finish the last jump at once if the player is very quick
  const up = toUp(totalMetres);
  // With a rival on the right-hand side, stay on the left so they never overlap.
  const side = ghost ? -1 : -climber.side;
  const color = TIERS[tierIndex].color;
  const to = { up, side, x: perchX(up, side), color, linked, onLand, tier: tierIndex, perch: paintPerch(side, color) };
  jump = { from: { up: climber.up, x: climber.x }, to, age: 0, hook: 0, flip: to.x < climber.x };
  if (calm.matches) land();
}

// A miss: the climber wobbles but stays where they are.
export function slip() { climber.slip = 0.5; }

resize();
resetScene();
addEventListener('resize', resize);
requestAnimationFrame(frame);
