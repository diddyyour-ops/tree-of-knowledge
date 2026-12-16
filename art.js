// art.js: paints the tree, the sky and the climber. Everything is drawn by code on a
// small canvas that CSS stretches to fill the window, which is what makes big pixels.
//
// Two kinds of height are used:
//   metres = the score, as shown to the player
//   "up"   = art pixels above the ground (METRES_PER_PIXEL metres each)

import { LEVELS } from './rules.js';

const METRES_PER_PIXEL = 2.92; // puts a full alphabet (6,500 m) at the treetop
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

// The four climbers you unlock. Only the left half of each is drawn here: `mirror` makes the
// right half, and `leapOf` raises an arm and spreads the legs for the jump.
// The longer a skin takes to unlock, the more detailed it is, and the more goes on around
// it. Keep to that order when adding one.
const SAINT = [
  '..hh....',
  '.hH.....',
  '.hHk.kkk',
  '.khhkrrr',
  '..khrrrR',
  '..krrRrr',
  '.krrRrru',
  '.krRruRu',
  '.krRuuuu',
  '.krReqeu',
  '.krruuuU',
  '.kRrkuuu',
  '..krkyYy',
  '.kDkdDyY',
  '.kDDdDdy',
  'kDdkdDdY',
  'kuukvDdy',
  '.kkkvdDy',
  '..kDvDdY',
  '..kDvdDy',
  '.kyyyyyY',
  '..kkkkkk',
];
const SKULL = [
  '....kkkkk',
  '...kwwwww',
  '..kwwwwww',
  '..kwwwVww',
  '..kwkkkww',
  '..kWkEkkw',
  '..kWkkkWw',
  '..kVwwwWk',
  '...kWwwwk',
  '...kVkwkw',
  '....kkkkk',
  '..kkDLxxt',
  '.kDDdLLxt',
  '.kDdddLxT',
  'kDdkdgLLt',
  'kDdkdddLk',
  'kDdkdDddg',
  'kxxkddddk',
  'kwwkdDddk',
  '.kkkdDdkk',
  '...kdDdk.',
  '...kdDdk.',
  '..ksSddk.',
  '..kkkkkk.',
];
const ICE = [
  '......kkkkk',
  '....kkgGGGg',
  '...kgGffffI',
  '..kgGfIffII',
  '..kgffIIfIi',
  '.kgGfIIiIii',
  '.kgfIIiiiii',
  '.kgfInniiii',
  '.kgfinEnnij',
  '.kgfjinnnij',
  '.kgffiiiiij',
  '..kgfjiinnn',
  'I.kggfjjiii',
  'IIkkMMcMMcM',
  'kIIkkmmmmmm',
  'IiIIkIiijcc',
  'kIiIkIijcCC',
  'kIiijkIijcC',
  '.kIijkIiijc',
  '.kiIjkjIiij',
  'kIijkkkIiij',
  'kIiijkkmMMc',
  '.kIjkkIijjk',
  '..kkkkIiijk',
  '....kIiijk.',
  '...kIiijk..',
  '...kMmMmk..',
  '...kkkkkk..',
];
const ARMOUR = [
  '.....B....',
  '....kBk.k.',
  '....kAkkBk',
  '....kaAkAB',
  '.....kBAap',
  '....kBAaap',
  '....kAppaa',
  '....kAEEpa',
  '....kAaEEk',
  '....kAaaaa',
  '.....kAaaA',
  '.B...kpppp',
  'kBkkkkAaaa',
  'kCBAkpBAaa',
  'kBAapkBAaa',
  'kAappkApEE',
  '.kppkkAapE',
  '.kBAkkAaaa',
  '.kBAk.kAap',
  '.kppkkkppp',
  '.kBAkkBAak',
  '.kBkakBAak',
  '..k.kkpppk',
  '....kCAak.',
  '....kpAak.',
  '....kkkkk.',
];

// `darker` swaps colors on the right half, as if light falls from the left: 'BA' turns B into A.
const mirror = (half, darker) => half.map((row) => row + [...row].reverse()
  .map((c) => darker.split(' ').find((swap) => swap[0] === c)?.[1] ?? c).join(''));

// `arm` is the first row, last row and width of the hanging arm, and the row where the hand
// ends up. Rows from `legs` down are the legs. The result is 2 pixels wider on each side.
function leapOf(rows, [from, to, width, hand], legs) {
  const wide = rows[0].length;
  const grid = Array.from({ length: rows.length + 1 }, () => Array(wide + 4).fill('.'));
  const put = (r, c, letter) => { if (letter !== '.' && grid[r]?.[c + 2]) grid[r][c + 2] = letter; };
  const isArm = (r, c) => r >= from && r <= to && c >= wide - width;
  const each = (action) => rows.forEach((row, r) => [...row].forEach((letter, c) => action(r, c, letter)));
  each((r, c, letter) => {
    if (isArm(r, c)) return;
    const step = r < legs || (c < width && r <= to) ? 0 : c < wide / 2 ? -1 : 1;
    put(r + step, c + step * 2, letter);
  });
  each((r, c, letter) => { if (isArm(r, c)) put(hand + to - r, c + 1, letter); }); // upside down
  return grid.map((row) => row.join(''));
}
function makeSkin({ half, darker, arm, legs, ...rest }) {
  const stand = mirror(half, darker);
  const leap = leapOf(stand, arm, legs);
  // Where the rope leaves the hand: pixels from the middle, and pixels above the feet.
  return { ...rest, stand, leap, hand: [Math.round(stand[0].length / 2 - arm[2] / 2) + 1, leap.length - arm[3]] };
}

// What the player can wear. `head` is how many rows of `stand` are the head. `trail` is how
// many pixels above the feet the scarf (or long hair) streams from; its colors are r and R.
// `climbs` is how many daily climbs unlock it. Pixels marked E shine with the `light` color,
// and `aura` is the soft light around the whole climber (blue if left out).
export const SKINS = [
  { id: 'scarf', name: 'Red Scarf', colors: SPRITE_COLORS, stand: STAND, leap: LEAP, head: 7, trail: 10, hand: [5, 18], climbs: 0 },
  makeSkin({ id: 'saint', name: 'Crimson Saint', climbs: 5, half: SAINT, darker: 'rR Dd hH', arm: [13, 17, 3, 6], legs: 99,
    head: 12, trail: 13, strands: 3, leaps: leapWind, lands: landWind, colors: {
      k: '#0b0a1e', h: '#ffe9b8', H: '#b98d4f', r: '#f8f9ff', R: '#b4bfe2', u: '#e23a47', U: '#9c1c36',
      e: '#ffe27a', q: '#4a0012', y: '#d99a2b', Y: '#ffe08a', d: '#33264f', D: '#5d4a8a', v: '#1d1533',
    } }),
  makeSkin({ id: 'ghostfire', name: 'Ghostfire', climbs: 7, half: SKULL, darker: 'wW DD Ld', arm: [12, 19, 3, 4], legs: 20,
    head: 11, light: '#12b04a', aura: '#1fa04a', effect: drawFire, leaps: leapFire, lands: landFire, marks: scorch, colors: {
      k: '#08070f', w: '#f6f9e4', W: '#c3d0a8', V: '#87996f', E: '#b8ffb0', g: '#4dff7c', x: '#ffffff',
      t: '#0b0a14', T: '#34344a', d: '#191924', D: '#35354a', L: '#50506a', s: '#6c6c8c', S: '#2c2c3e',
    } }),
  makeSkin({ id: 'frost', name: 'Deep Freeze', climbs: 10, half: ICE, darker: 'Ii ij Gg', arm: [15, 23, 4, 6], legs: 24,
    head: 13, light: '#e00000', aura: '#2c8fe0', effect: drawFrost, leaps: leapIce, lands: landIce, marks: frostbite, colors: {
      k: '#071026', g: '#7fb6e6', G: '#f4fdff', f: '#142a55', i: '#3f9be6', I: '#b9efff', j: '#1f5fae', n: '#0a1534',
      E: '#ff1020', m: '#4a5478', M: '#b6c2e0', c: '#62f4ff', C: '#eaffff',
    } }),
  makeSkin({ id: 'armour', name: 'Void Armour', climbs: 14, half: ARMOUR, darker: 'CB BA Aa', arm: [16, 22, 4, 5], legs: 20,
    head: 11, light: '#4a10a8', aura: '#7a2be0', effect: drawVoid, pulse: true, sinks: true, leaps: leapVoid, lands: landVoid, marks: cracks, colors: {
      k: '#040308', a: '#13111b', A: '#262332', B: '#454054', C: '#857d9e', p: '#9a2cf5', E: '#efc9ff',
    } }),
];
const VIOLET_SCARF = { ...SKINS[0], colors: GHOST_COLORS }; // a rival in the red scarf
let skin = SKINS[0], rivalSkin = VIOLET_SCARF;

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
let rings;                 // glowing rings from big landings
let fireworks;             // bursts waiting to go off: { wait, x, up, color }
let show = null;           // the light show after a landing: { age, level, color, x, up }
let leaves;
// `climber` is you and `ghost` is the rival in a duel. Each has { up, x, side }, plus a `jump`
// while in the air and a `landing` for a moment after it.
let climber, ghost;
let trail;                 // every branch either of them has landed on

const footLine = () => Math.round(H * (W < 250 ? 0.44 : 0.5)); // screen row for the feet
// Scores past the top of the tree stay at its tip.
const toUp = (metres) => Math.min(metres / METRES_PER_PIXEL, endless ? Infinity : TREE_TOP - 20);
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
  // The canvas is measured, not the window, because an iPhone keyboard can shrink only the window.
  const { clientWidth, clientHeight } = canvas;
  const scale = clientWidth < 600 ? 2 : Math.max(2, Math.round(clientHeight / 270));
  const width = Math.ceil(clientWidth / scale), height = Math.ceil(clientHeight / scale);
  if (width === W && height === H) return;
  const widthChanged = width !== W;
  // Keep everyone the same distance from the trunk, which stays in the middle.
  const shift = W ? (width - W) / 2 : 0;
  for (const spot of [climber, ghost].flatMap((who) => [who, who?.landing, who?.jump?.from, who?.jump?.to]).concat(trail)) if (spot) spot.x += shift;
  W = canvas.width = width;
  H = canvas.height = height;
  if (widthChanged) chunks = new Map(); // a phone keyboard only changes the height
  paintBackdrops();
}

// ---------- drawing one frame ----------

function glow(x, y, radius, color, strength, on = ctx) {
  on.globalCompositeOperation = 'lighter'; // add light instead of covering
  on.globalAlpha = strength;
  const light = on.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, 'transparent');
  on.fillStyle = light;
  on.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  on.globalAlpha = 1;
  on.globalCompositeOperation = 'source-over';
}

function drawSprite(ctx, rows, x, y, colors, flip) {
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const color = colors[row[c]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x - row.length / 2 + (flip ? row.length - 1 - c : c), y - rows.length + r, 1, 1);
    }
  });
}

function drawScarf(ctx, x, y, time, flip, lift, colors) {
  const back = flip ? 1 : -1;
  for (let i = 0; i < 11; i++) {
    const wave = Math.sin(time / 140 - i * 0.7) * (i / 5);
    ctx.fillStyle = i % 4 === 3 ? colors.R : colors.r;
    ctx.fillRect(x + back * (4 + i * (1 - lift * 0.5)), Math.round(y + wave + i * lift * 1.3), 2, i < 8 ? 2 : 1);
  }
}

// ---------- what surrounds the unlocked skins ----------
// Each is drawn twice, behind the climber and then in front (`front`). `y` is where the feet are.

// Counts up from 0 to 1 over and over, each `i` at its own moment.
const cycle = (time, ms, i) => (time / ms + hash(i, 70)) % 1;

// Ghostfire: flames around the skull, darkest at the tips and nearly white by the bone.
// Each column flickers on its own, and embers float up out of them.
const FIRE = ['#0b7a3c', '#1fc95a', '#7dff6a', '#e2ffb0'];
function drawFire(ctx, x, y, time, flip, lift, front) {
  const back = flip ? 1 : -1;
  if (front) {
    for (let i = 0; i < 8; i++) {
      const t = cycle(time, 1500, i);
      ctx.fillStyle = FIRE[t < 0.3 ? 3 : t < 0.6 ? 2 : 1];
      ctx.fillRect(Math.round(x + (hash(i, 71) - 0.5) * 18 + Math.sin(time / 260 + i) * 2 + back * lift * t * 10), Math.round(y - 22 - t * 22), 1, 1);
    }
    return;
  }
  for (let c = -9; c <= 8; c++) {
    const middle = 1 - Math.abs(c + 0.5) / 9.5;
    const tall = Math.round(6 + middle * 12 + noise(c / 1.6 + 50, time / 110 + 50) * 9);
    for (let i = 0; i < tall; i++) {
      const heat = (1 - i / tall) * 2.6 + middle * 1.2;
      const lean = Math.round(back * lift * (i / 4) + Math.sin(time / 120 + i / 3) * (i / 12));
      ctx.fillStyle = FIRE[clamp(Math.floor(heat), 0, 3)];
      ctx.fillRect(x + c + lean, y - 14 - i, 1, 1);
    }
  }
}

// Deep Freeze: crystals jut out behind the shoulders, and snow falls all around.
const CRYSTALS = [[-13, 18, -3], [-8, 26, -2], [7, 26, 2], [12, 18, 3]]; // x, height, lean
function drawFrost(ctx, x, y, time, flip, lift, front) {
  if (!front) {
    for (const [from, tall, lean] of CRYSTALS) {
      for (let i = 0; i < tall; i++) {
        const half = Math.max(0, Math.round(Math.min(2.4, (tall - i) / 3)));
        const left = Math.round(x + from * 0.6 + (from * 0.4 + lean) * (i / tall)) - half;
        ctx.fillStyle = '#0c2a5c';
        ctx.fillRect(left - 1, y - 6 - i, half * 2 + 3, 1);
        ctx.fillStyle = '#1f5fae';
        ctx.fillRect(left, y - 6 - i, half * 2 + 1, 1);
        ctx.fillStyle = (i + Math.floor(time / 90)) % 46 < 3 ? '#ffffff' : '#5cb4ee'; // a glint runs up
        ctx.fillRect(left, y - 6 - i, Math.max(1, half), 1);
      }
    }
    return;
  }
  for (let i = 0; i < 16; i++) {
    const t = cycle(time, 2600, i);
    const px = Math.round(x + (hash(i, 72) - 0.5) * 44 + Math.sin(time / 500 + i * 2) * 3);
    const py = Math.round(y - 38 + t * 38);
    ctx.fillStyle = i % 3 ? '#d9f7ff' : '#7fd0ff';
    ctx.fillRect(px, py, 1, 1);
    if (i % 5) continue; // every fifth is a proper snowflake
    ctx.fillRect(px - 1, py, 3, 1);
    ctx.fillRect(px, py - 1, 1, 3);
  }
  if (!lift) for (const side of [-8, 0, 8]) glow(x + side, y, 9, '#4fb8ff', 0.35 + Math.sin(time / 700 + side) * 0.1, ctx); // cold mist
}

// Void Armour: a turning ring of light behind it, and shards in orbit that pass in front and
// then behind.
function drawVoid(ctx, x, y, time, flip, lift, front) {
  const middle = y - 14;
  for (let i = 0; i < 6; i++) {
    const angle = time / 900 + (i / 6) * Math.PI * 2;
    if (Math.sin(angle) > 0 !== front) continue;
    const px = Math.round(x + Math.cos(angle) * 17), py = Math.round(y - 10 + Math.sin(angle) * 5 + Math.sin(time / 400 + i * 2) * 2);
    ctx.fillStyle = '#b04dff';
    ctx.fillRect(px - 1, py - 1, 3, 3);
    ctx.fillRect(px, py - 3, 1, 7);
    ctx.fillStyle = '#08060e';
    ctx.fillRect(px, py - 1, 1, 3);
  }
  if (front) {
    for (let i = 0; i < 14; i++) { // sparks rising from the ground
      const t = cycle(time, 1900, i);
      ctx.fillStyle = t < 0.5 ? '#f0ccff' : '#b04dff';
      ctx.fillRect(Math.round(x + (hash(i, 73) - 0.5) * 32 + Math.sin(time / 300 + i) * 2), Math.round(y - t * 34), 1, t < 0.4 ? 2 : 1);
    }
    return;
  }
  glow(x, middle, 24, '#5a18c8', 0.6 + Math.sin(time / 500) * 0.15, ctx);
  for (let i = 0; i < 180; i++) { // the ring: three long arcs, each brightest at its leading end
    const part = i % 60;
    if (part > 46) continue;
    const angle = (i / 180) * Math.PI * 2 - time / 1600;
    ctx.fillStyle = part < 4 ? '#ffffff' : part < 20 ? '#dc9bff' : '#8a2be2';
    const size = part < 20 ? 2 : 1;
    ctx.fillRect(Math.round(x + Math.cos(angle) * 18), Math.round(middle + Math.sin(angle) * 18), size, size);
  }
}

// ---------- how each unlocked skin jumps and lands ----------
// The longer a skin takes to unlock, the grander these are. A skin can have three of
// them. Like `effect`, the first two are drawn behind and in `front`.
//   leaps(ctx, move, front)            while in the air. `move` is described in draw().
//   lands(ctx, x, y, age, time, front) for the first 1.6 seconds on the new branch
//   marks(ctx, x, y)                   what stays behind on that branch, only around the feet

// Crimson Saint: a cyclone lifts him, then is squashed flat against the branch and bursts.
const WIND = ['#ffffff', '#cfe4ff', '#9dbcf5', '#e6f0ff'];
function cyclone(ctx, x, bottom, height, low, high, time, front) {
  for (let i = 0; i < height; i++) {
    const part = i / height, half = mix(low, high, part);
    const middle = x + Math.sin(time / 90 + i / 6) * 2.5 * (1 - part);
    if (!front) {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#cfe4ff';
      ctx.fillRect(Math.round(middle - half), Math.round(bottom - i), Math.round(half * 2), 1);
      ctx.globalAlpha = 1;
    }
    for (let strand = 0; strand < 4; strand++) {
      const angle = time / 70 - i * 0.28 + strand * Math.PI / 2;
      if (Math.sin(angle) > 0 !== front) continue;
      const length = 2 + Math.round(Math.abs(Math.sin(angle)) * half * 0.3);
      ctx.fillStyle = WIND[strand];
      ctx.fillRect(Math.round(middle + Math.cos(angle) * half - length / 2), Math.round(bottom - i), length, 1);
    }
  }
}
function leapWind(ctx, { x, y, charge, t, time }, front) {
  const below = 42 * Math.min(1, t * 5, (1 - t) * 5); // how far it reaches down from the feet
  cyclone(ctx, x, y + below, below + 6 + charge * 14, 4, 5 + charge * 9, time, front);
}
function landWind(ctx, x, y, age, time, front) {
  const squash = age / 0.22;
  if (squash < 1) {
    cyclone(ctx, x, y, mix(20, 3, squash), mix(4, 32, squash), mix(14, 32, squash), time, front);
    return;
  }
  const burst = clamp((age - 0.22) / 0.6, 0, 1), out = Math.sqrt(burst);
  ctx.globalAlpha = 1 - burst;
  for (let i = 0; i < 40; i++) { // the flat ring races outwards
    const angle = (i / 40) * Math.PI * 2;
    if (Math.sin(angle) > 0 !== front || i % 5 === 4) continue;
    ctx.fillStyle = WIND[i % 4];
    ctx.fillRect(Math.round(x + Math.cos(angle) * (32 + out * 26)), Math.round(y - 1 + Math.sin(angle) * (3 + out * 5)), 3, 1);
  }
  if (front) {
    for (let i = 0; i < 12; i++) { // curls of wind thrown up and away
      const angle = Math.PI * (0.06 + 0.88 * (i / 11)), far = 14 + out * (26 + hash(i, 75) * 16);
      const px = Math.round(x + Math.cos(angle) * far), py = Math.round(y - 4 - Math.sin(angle) * far * 0.7);
      const away = Math.cos(angle) < 0 ? -1 : 1;
      ctx.fillStyle = WIND[i % 4];
      ctx.fillRect(px - 2, py, 5, 1);
      ctx.fillRect(px + away * 3, py - 1, 1, 1);
      ctx.fillRect(px + away * 2, py - 2, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

// Ghostfire: an explosion throws him up, and another goes off when he lands and burns away
// to nothing. `age` goes from 0 to 1.
function explosion(ctx, x, y, age, size, time, colors = FIRE) {
  if (age < 0 || age >= 1) return;
  const outer = size * (0.4 + 0.6 * Math.sqrt(age));
  for (let dy = -Math.ceil(outer); dy <= outer * 0.6; dy++) {
    for (let dx = -Math.ceil(outer); dx <= outer; dx++) {
      const rough = noise(dx / 3 + 40, dy / 3 + time / 70 + 40);
      const edge = Math.hypot(dx, dy) / outer + (rough - 0.5) * 0.6;
      // Past a third of the way, it hollows out from the middle and breaks into scraps.
      if (edge > 1 || edge < (age - 0.35) * 1.5 || rough < (age - 0.35) * 1.1) continue;
      ctx.fillStyle = colors[clamp(Math.floor((1 - edge) * 3 + (1 - age) * 1.8), 0, 3)];
      ctx.fillRect(Math.round(x) + dx, Math.round(y) + dy, 1, 1);
    }
  }
}
function leapFire(ctx, { x, y, fromX, fromY, charge, t, flown, time }, front) {
  if (front) return;
  if (!t) { explosion(ctx, x, y - 2, charge * 0.3, 4 + charge * 12, time); return; }
  explosion(ctx, fromX, fromY - 6, flown / 0.55, 30, time);
  glow(x, y + 6, 22, '#1fa04a', 0.8 * (1 - t), ctx);
  for (let c = -6; c <= 6; c++) { // a rocket flame under his shoes
    const middle = 1 - Math.abs(c) / 7;
    const tall = Math.round((middle * 22 + noise(c / 1.5 + 50, time / 60) * 9) * (1 - t * 0.6));
    for (let i = 0; i < tall; i++) {
      ctx.fillStyle = FIRE[clamp(Math.floor((1 - i / tall) * 2.6 + middle * 1.2), 0, 3)];
      ctx.fillRect(x + c, y - 2 + i, 1, 1);
    }
  }
}
function landFire(ctx, x, y, age, time, front) {
  const burn = age / 0.65;
  if (front === burn < 0.2) explosion(ctx, x, y - 8, burn, 30, time); // it hides him for an instant
  if (!front) return;
  for (let i = 0; i < 16; i++) { // sparks
    const left = 1 - age / (0.4 + hash(i, 76) * 0.5);
    if (left <= 0) continue;
    const angle = Math.PI * (i / 15), far = (1 - left * left) * (26 + hash(i, 77) * 18);
    ctx.fillStyle = FIRE[left > 0.6 ? 3 : left > 0.3 ? 2 : 1];
    ctx.fillRect(Math.round(x + Math.cos(angle) * far), Math.round(y - 6 - Math.sin(angle) * far + age * age * 30), 1, 1);
  }
}
function scorch(ctx, x, y) {
  for (let dx = -8; dx <= 7; dx++) {
    const deep = Math.round(1.9 * (1 - ((dx + 0.5) / 8.5) ** 2) + hash(dx, 78) * 1.2);
    for (let i = 0; i < deep; i++) {
      ctx.fillStyle = hash(dx, i + 79) < 0.25 ? '#4a424c' : i ? '#17111a' : '#050406';
      ctx.fillRect(x + dx, y + i, 1, 1);
    }
  }
}

// Deep Freeze: he draws the cold in, then a crystal pillar wrapped in snow shoves him up. A
// giant snowflake and a ring of spikes burst out where he lands, then shatter into snow.
const SPIKES = [[-15, 9, -5], [-10, 16, -5], [-5, 22, -2], [4, 22, 2], [9, 16, 5], [14, 9, 5]]; // x, height, lean
const BIG_SPIKES = [[-27, 11, -12], [-21, 22, -12], [-14, 33, -9], [-6, 40, -3], [5, 40, 3], [13, 33, 9], [20, 22, 12], [26, 11, 12]];
const LOW_SPIKES = [[-19, 8, -5], [-12, 6, -3], [11, 6, 3], [18, 8, 5]]; // in front of his feet
function spike(ctx, x, y, tall, lean) {
  for (let i = 0; i < tall; i++) {
    const half = Math.max(0, Math.round(Math.min(2.2, (tall - i) / 4)));
    const left = Math.round(x + lean * (i / tall)) - half;
    ctx.fillStyle = '#0c2a5c';
    ctx.fillRect(left - 1, y - i, half * 2 + 3, 1);
    ctx.fillStyle = '#4aa6ea';
    ctx.fillRect(left, y - i, half * 2 + 1, 1);
    ctx.fillStyle = '#e2faff';
    ctx.fillRect(left, y - i, Math.max(1, half), 1);
  }
}
const spikes = (ctx, list, x, y, grown) => {
  for (const [dx, tall, lean] of list) spike(ctx, x + dx, y, Math.round(tall * grown), lean);
};
// The same spikes in pieces, `age` seconds after they broke.
function shatter(ctx, list, x, y, age) {
  if (age < 0 || age > 0.7) return;
  list.forEach(([dx, tall, lean], s) => {
    for (let i = 0; i < 7; i++) {
      const speed = (dx + lean) * 2.6 + (hash(s, i + 80) - 0.5) * 50;
      const px = x + dx + lean * (i / 7) + speed * age;
      const py = y - tall * (i / 7) - (30 + hash(i, s + 81) * 55) * age + 190 * age * age;
      const size = age < 0.35 && i % 2 ? 2 : 1;
      ctx.fillStyle = i % 3 ? '#8fdcff' : '#ffffff';
      ctx.fillRect(Math.round(px), Math.round(py), size, size + (i % 2));
    }
  });
}
function pixelLine(ctx, x0, y0, x1, y1) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= steps; i++) ctx.fillRect(Math.round(mix(x0, x1, i / steps)), Math.round(mix(y0, y1, i / steps)), 1, 1);
}
function snowflake(ctx, x, y, radius, turn) {
  for (let arm = 0; arm < 6; arm++) {
    const angle = turn + arm * Math.PI / 3;
    const at = (far, bend = 0) => [x + Math.cos(angle + bend) * far, y + Math.sin(angle + bend) * far];
    ctx.fillStyle = '#e2faff';
    pixelLine(ctx, x, y, ...at(radius));
    pixelLine(ctx, x + 1, y, ...at(radius * 0.8));
    ctx.fillStyle = '#8fdcff';
    for (const [from, to] of [[0.35, 0.6], [0.6, 0.88]]) { // the little side branches
      for (const bend of [-0.32, 0.32]) pixelLine(ctx, ...at(radius * from), ...at(radius * to, bend));
    }
  }
}
// Cold mist rolling out along the ground on both sides.
function mist(ctx, x, y, age, far) {
  if (age < 0 || age >= 1) return;
  for (let i = 0; i < 22; i++) {
    const side = i % 2 ? 1 : -1, px = x + side * Math.sqrt(age) * far * (0.3 + hash(i, 84) * 0.7);
    const size = Math.round((2 + hash(i, 85) * 4) * (1 - age * 0.6));
    ctx.globalAlpha = 0.5 * (1 - age);
    ctx.fillStyle = i % 3 ? '#a9d8f7' : '#ffffff';
    ctx.fillRect(Math.round(px - size), Math.round(y - hash(i, 86) * 5 - age * 5), size * 2, size);
  }
  ctx.globalAlpha = 1;
}
function leapIce(ctx, { x, y, fromX, fromY, charge, t, flown, time }, front) {
  if (!t) {
    if (!front) { spikes(ctx, SPIKES, x, y, charge * 0.9); return; }
    for (let i = 0; i < 20; i++) { // snow is pulled in from all around
      const near = (charge * 1.4 + hash(i, 87)) % 1, angle = hash(i, 88) * Math.PI * 2 + near * 1.5;
      ctx.fillStyle = i % 2 ? '#ffffff' : '#8fdcff';
      ctx.fillRect(Math.round(x + Math.cos(angle) * (1 - near) * 38), Math.round(y - 13 + Math.sin(angle) * (1 - near) * 28), 1, 1);
    }
    return;
  }
  const below = Math.round(58 * Math.min(1, t * 5, (1 - t) * 5));
  if (front) {
    shatter(ctx, SPIKES, fromX, fromY, flown);
    mist(ctx, fromX, fromY, flown / 0.6, 42);
  } else {
    glow(x, y + below / 2, 30, '#2f86e0', 0.7, ctx);
    for (let i = 8; i < below - 6; i += 8) { // crystals stick out of the pillar
      const side = i % 16 ? 1 : -1, long = Math.round(9 * (1 - i / below)) + 3;
      for (let j = 0; j < long; j++) {
        ctx.fillStyle = j > long - 3 ? '#ffffff' : '#8fdcff';
        ctx.fillRect(x + side * (5 + j), y + i - Math.round(j * 0.8), 1, Math.max(1, 4 - Math.floor(j / 3)));
      }
    }
    for (let i = 0; i < below; i++) {
      const part = i / below;
      const half = Math.round(mix(8, 2, part) + hash(Math.floor(i / 4), 82) * 2.5);
      for (let dx = -half; dx <= half; dx++) {
        if (part > 0.55 && hash(dx, i + Math.floor(time / 60)) < (part - 0.55) * 1.8) continue; // crumbling
        ctx.fillStyle = Math.abs(dx) === half ? '#0c2a5c' : (dx + i + 60) % 9 === 0 ? '#ffffff'
          : dx < -half * 0.3 ? '#c2f0ff' : dx < half * 0.4 ? '#5cb4ee' : '#2a6fb8';
        ctx.fillRect(x + dx, y + i, 1, 1);
      }
    }
  }
  for (let i = 0; i < below; i += 2) { // two ribbons of snow wind around it
    for (const turn of [0, Math.PI]) {
      const angle = i / 7 - time / 80 + turn;
      if (Math.sin(angle) > 0 !== front) continue;
      ctx.fillStyle = i % 8 ? '#e2faff' : '#8fdcff';
      ctx.fillRect(Math.round(x + Math.cos(angle) * (13 - i * 0.08)), y + i - 4, i % 8 ? 1 : 2, i % 8 ? 1 : 2);
    }
  }
}
function landIce(ctx, x, y, age, time, front) {
  const BREAK = 0.5; // seconds until the ice shatters
  if (!front) {
    const bloom = Math.min(1, age / 0.22), fade = clamp((1.1 - age) / 0.5, 0, 1);
    if (fade) {
      glow(x, y - 16, 44, '#2f86e0', fade, ctx);
      ctx.globalAlpha = fade;
      snowflake(ctx, x, y - 18, 40 * Math.sqrt(bloom), age * 0.7);
      ctx.globalAlpha = 1;
    }
    if (age < BREAK) {
      spikes(ctx, BIG_SPIKES, x, y, Math.min(1, age / 0.14));
    }
    return;
  }
  if (age < BREAK) spikes(ctx, LOW_SPIKES, x, y + 1, Math.min(1, age / 0.1));
  mist(ctx, x, y, age / 0.9, 56);
  shatter(ctx, BIG_SPIKES, x, y, age - BREAK);
  if (age < BREAK) return;
  for (let i = 0; i < 26; i++) { // the last of it drifts down as snow
    const left = 1 - (age - BREAK) / (0.6 + hash(i, 89) * 0.5);
    if (left <= 0) continue;
    const px = x + (hash(i, 90) - 0.5) * 84 + Math.sin(age * 5 + i) * 3;
    ctx.fillStyle = left > 0.35 ? '#ffffff' : '#8fdcff';
    ctx.fillRect(Math.round(px), Math.round(y - 12 - hash(i, 91) * 36 + (1 - left) * 18), 1, 1);
  }
}
function frostbite(ctx, x, y) {
  for (let dx = -9; dx <= 8; dx++) {
    const deep = 1 + Math.round(hash(dx, 83) * 2 * (1 - Math.abs(dx + 0.5) / 9.5));
    for (let i = 0; i < deep; i++) {
      ctx.fillStyle = i ? '#8fdcff' : '#f4fdff';
      ctx.fillRect(x + dx, y + i, 1, 1);
    }
  }
  for (const [dx, long] of [[-7, 4], [-3, 7], [1, 5], [5, 3]]) { // icicles under the branch
    ctx.fillStyle = '#8fdcff';
    ctx.fillRect(x + dx, y + 3, 1, long);
    ctx.fillRect(x + dx + 1, y + 3, 1, Math.ceil(long / 2));
    ctx.fillStyle = '#f4fdff';
    ctx.fillRect(x + dx, y + 3, 1, 2);
  }
}

// Void Armour: tentacles rise out of a portal and drag him under. He tears upwards as a living
// shadow, leaving a rip in the air. On the new branch his armour flies back together inside a
// beam of light, the portal snaps shut, and a blast goes off in front of a turning seal.
// draw() does the sinking and rising, for skins with `sinks`.
const ellipse = (ctx, x, y, wide, deep, dots, size = 1) => {
  for (let i = 0; i < dots; i++) {
    const angle = (i / dots) * Math.PI * 2;
    ctx.fillRect(Math.round(x + Math.cos(angle) * wide), Math.round(y + Math.sin(angle) * deep), size, 1);
  }
};
function portal(ctx, x, y, open, time, front) {
  if (open <= 0) return;
  const wide = 22 * open, deep = 5.5 * open;
  if (!front) {
    glow(x, y, 34 * open, '#7a2be0', 1, ctx);
    for (let dy = -Math.floor(deep); dy <= deep; dy++) {
      const half = Math.round(wide * Math.sqrt(1 - (dy / deep) ** 2));
      ctx.fillStyle = '#05020c';
      ctx.fillRect(Math.round(x) - half, y + dy, half * 2, 1);
    }
    for (let i = 0; i < 40; i++) { // light swirling down the hole
      const far = 1 - ((time / 700 + i / 40) % 1), angle = i * 0.9 + time / 160 + far * 5;
      ctx.fillStyle = far > 0.5 ? '#9a2cf5' : '#4a10a8';
      ctx.fillRect(Math.round(x + Math.cos(angle) * wide * far), Math.round(y + Math.sin(angle) * deep * far), 1, 1);
    }
  }
  for (let i = 0; i < 80; i++) {
    const angle = (i / 80) * Math.PI * 2;
    if (Math.sin(angle) > 0 !== front) continue;
    ctx.fillStyle = (i + Math.floor(time / 25)) % 16 < 3 ? '#ffffff' : i % 2 ? '#b04dff' : '#dc9bff';
    ctx.fillRect(Math.round(x + Math.cos(angle) * wide), Math.round(y + Math.sin(angle) * deep), 2, 1);
  }
}
function tentacles(ctx, x, y, grown, time, front) {
  for (let arm = 0; arm < 8; arm++) {
    const angle = arm * Math.PI / 4 + 0.4;
    if (Math.sin(angle) > 0 !== front) continue;
    const tall = Math.round((20 + hash(arm, 92) * 14) * grown);
    for (let i = 0; i < tall; i++) {
      const part = i / tall, half = part < 0.4 ? 1.5 : part < 0.8 ? 1 : 0.5;
      // Wide at the rim, then curling in over him.
      const px = x + Math.cos(angle) * 18 * (1 - part * part * 0.7) + Math.sin(time / 90 + arm * 2 + i / 5) * 2.5 * part;
      const py = y + Math.sin(angle) * 4 - i;
      ctx.fillStyle = '#9a2cf5';
      ctx.fillRect(Math.round(px - half) - 1, Math.round(py), Math.round(half * 2) + 2, 1);
      ctx.fillStyle = part > 0.85 ? '#efc9ff' : '#08060e';
      ctx.fillRect(Math.round(px - half), Math.round(py), Math.round(half * 2), 1);
    }
  }
}
// A magic seal: two rings with marks between them, and a star turning the other way inside.
function seal(ctx, x, y, radius, turn) {
  ctx.fillStyle = '#b04dff';
  ellipse(ctx, x, y, radius, radius, Math.ceil(radius * 6));
  ctx.fillStyle = '#7a2be0';
  ellipse(ctx, x, y, radius * 0.8, radius * 0.8, Math.ceil(radius * 5));
  ctx.fillStyle = '#efc9ff';
  for (let i = 0; i < 12; i++) {
    const angle = turn + i * Math.PI / 6, far = radius * 0.9;
    ctx.fillRect(Math.round(x + Math.cos(angle) * far) - 1, Math.round(y + Math.sin(angle) * far) - 1, i % 3 ? 1 : 3, i % 3 ? 2 : 3);
  }
  ctx.fillStyle = '#dc9bff';
  for (let i = 0; i < 6; i++) {
    const [a, b] = [i, i + 2].map((corner) => -turn * 1.5 + corner * Math.PI / 3);
    pixelLine(ctx, x + Math.cos(a) * radius * 0.78, y + Math.sin(a) * radius * 0.78, x + Math.cos(b) * radius * 0.78, y + Math.sin(b) * radius * 0.78);
  }
}
const SHADOW = { k: '#b04dff', a: '#08060e', A: '#08060e', B: '#140a26', C: '#2a1250', p: '#7a2be0', E: '#ffffff' };
const ECHO = Object.fromEntries(Object.keys(SHADOW).map((letter) => [letter, '#7a2be0']));
function leapVoid(ctx, { x, y, fromX, fromY, charge, t, flown, time, rows, flip }, front) {
  portal(ctx, fromX, fromY, t ? 1 - flown / 0.3 : Math.min(1, charge * 3), time, front);
  if (!t) { tentacles(ctx, fromX, fromY, Math.sin(charge * Math.PI * 0.85), time, front); return; }
  const middle = y - 13;
  if (!front) {
    if (flown < 0.4) { // the ground shakes as he leaves
      ctx.globalAlpha = 1 - flown / 0.4;
      ctx.fillStyle = '#dc9bff';
      ellipse(ctx, fromX, fromY, 22 + flown * 110, 5 + flown * 20, 90, 2);
      ctx.globalAlpha = 1;
    }
    const open = 5 * (1 - t) ** 0.7; // the rip closes behind him
    const tall = Math.min(fromY - middle, 190);
    for (let i = 0; i < tall; i++) {
      const part = i / Math.max(1, fromY - middle);
      const px = mix(x, fromX, part) + (hash(Math.floor(i / 5), 93) - 0.5) * 9 * Math.min(1, i / 20);
      const half = open * (0.5 + hash(Math.floor(i / 3), 94) * 0.7) * (1 - part * 0.6);
      if (half < 0.5) continue;
      ctx.fillStyle = i % 7 ? '#9a2cf5' : '#efc9ff';
      ctx.fillRect(Math.round(px - half) - 1, middle + i, Math.round(half * 2) + 2, 1);
      ctx.fillStyle = '#05020c';
      ctx.fillRect(Math.round(px - half), middle + i, Math.round(half * 2), 1);
    }
    glow(x, middle, 36, '#7a2be0', 1, ctx);
    for (let i = 3; i > 0; i--) { // echoes of himself
      ctx.globalAlpha = 0.5 - i * 0.12;
      drawSprite(ctx, rows, x + Math.round(Math.sin(time / 50 + i) * 2), y + Math.round(i * 11 * (1 - t)), ECHO, flip);
    }
    ctx.globalAlpha = 1;
  }
  const long = 64 * Math.min(1, t * 6, (1 - t) * 4);
  for (let i = 0; i < long; i++) { // two streams of energy twist around him
    for (const turn of [0, Math.PI]) {
      const angle = i / 6 - time / 55 + turn;
      if (Math.sin(angle) > 0 !== front) continue;
      ctx.fillStyle = i < 14 ? '#ffffff' : i < 34 ? '#dc9bff' : '#9a2cf5';
      ctx.fillRect(Math.round(x + Math.cos(angle) * (17 - i * 0.18)), Math.round(y - 24 + i), 2, i < 34 ? 2 : 1);
    }
  }
  if (!front) drawSprite(ctx, rows, x, y, SHADOW, flip);
}
const VOID_FIRE = ['#2a0f5c', '#6a22cc', '#b04dff', '#efc9ff'];
function landVoid(ctx, x, y, age, time, front) {
  const SHUT = 0.4; // seconds until the portal closes
  portal(ctx, x, y, Math.min(1, (SHUT + 0.08 - age) / 0.08), time, front);
  const middle = y - 14, blast = (age - SHUT) / 0.6;
  if (!front) {
    const fade = clamp((1.5 - age) / 0.5, 0, 1);
    if (fade) {
      glow(x, middle, 50, '#5a18c8', fade, ctx);
      ctx.globalAlpha = fade;
      seal(ctx, x, middle, 42 * Math.sqrt(Math.min(1, age / 0.3)) + (blast > 0 ? Math.min(1, blast) * 5 : 0), age * 1.6);
      ctx.globalAlpha = 1;
    }
    explosion(ctx, x, middle, blast / 0.75, 40, time, VOID_FIRE);
    if (blast < 0.4) { // a beam of light up out of the portal
      const half = 15 * (1 - clamp((age - SHUT) / 0.24, 0, 1));
      for (let dx = -Math.floor(half); dx <= half; dx++) {
        const tall = 70 + hash(dx, Math.floor(time / 40)) * 40, edge = Math.abs(dx) / (half + 1);
        for (let part = 0; part < 5; part++) { // fading towards the top
          ctx.globalAlpha = (1 - edge * 0.7) * 0.8 * (1 - part / 5);
          ctx.fillStyle = edge < 0.2 ? '#efc9ff' : edge < 0.5 ? '#b04dff' : '#7a2be0';
          ctx.fillRect(x + dx, Math.round(y - tall * (part + 1) / 5), 1, Math.ceil(tall / 5));
        }
      }
      ctx.globalAlpha = 1;
    }
    return;
  }
  if (age < SHUT) {
    for (let i = 0; i < 16; i++) { // pieces of armour fly in from every side
      const near = clamp((age - hash(i, 95) * 0.12) / 0.27, 0, 1);
      if (near === 1) continue;
      const angle = (i / 16) * Math.PI * 2 + near * 1.2, far = (1 - near * near) * 58 + 4;
      const px = Math.round(x + Math.cos(angle) * far), py = Math.round(middle + Math.sin(angle) * far * 0.8);
      const size = 2 + (i % 3);
      ctx.fillStyle = '#b04dff';
      ctx.fillRect(px - 1, py - 1, size + 2, size + 2);
      ctx.fillStyle = '#13111b';
      ctx.fillRect(px, py, size, size);
    }
    return;
  }
  if (blast < 1) {
    const out = Math.sqrt(blast);
    ctx.globalAlpha = 1 - blast;
    ctx.fillStyle = '#efc9ff';
    ctx.fillRect(Math.round(x - out * 85), y, Math.round(out * 170), 1); // flat shockwaves
    ellipse(ctx, x, y, 20 + out * 60, 4 + out * 12, 120, 2);
    ctx.fillStyle = '#9a2cf5';
    ellipse(ctx, x, y, 10 + out * 44, 2 + out * 9, 90, 2);
    const flicker = Math.floor(time / 50);
    for (let bolt = 0; bolt < 9; bolt++) { // lightning, in a new shape many times a second
      const angle = Math.PI * (bolt / 8);
      let px = x + Math.cos(angle) * 8, py = middle - Math.sin(angle) * 8;
      for (let i = 1; i < 11; i++) {
        const far = 8 + i * 5, id = i + bolt * 11;
        const nextX = x + Math.cos(angle) * far + (hash(id, flicker) - 0.5) * 9;
        const nextY = middle - Math.sin(angle) * far * 0.9 + (hash(id, flicker + 9) - 0.5) * 9;
        ctx.fillStyle = i < 4 ? '#ffffff' : i < 8 ? '#dc9bff' : '#9a2cf5';
        pixelLine(ctx, px, py, nextX, nextY);
        if (i === 6) pixelLine(ctx, nextX, nextY, nextX + (hash(id, flicker + 3) - 0.5) * 22, nextY - hash(id, flicker + 4) * 12); // a fork
        [px, py] = [nextX, nextY];
      }
    }
    ctx.globalAlpha = 1;
  }
  for (let i = 0; i < 22; i++) { // splinters of the void float up and wink out
    const left = 1 - (age - SHUT) / (0.6 + hash(i, 96) * 0.6);
    if (left <= 0) continue;
    const px = Math.round(x + (hash(i, 97) - 0.5) * (40 + (1 - left) * 60)), py = Math.round(y - 4 - hash(i, 98) * 14 - (1 - left) * 40);
    const size = left > 0.5 ? 2 : 1;
    ctx.fillStyle = '#b04dff';
    ctx.fillRect(px - 1, py - 1, size + 2, size + 2);
    ctx.fillStyle = '#08060e';
    ctx.fillRect(px, py, size, size);
  }
}
const CRACKS = ['.....p..........', 'p..pp.pp...pp..p', '.pp.k.k.ppp.kpp.', '..k.p....k...p..', '....k........k..'];
function cracks(ctx, x, y) {
  glow(x, y + 1, 15, '#7a2be0', 0.8, ctx);
  drawSprite(ctx, CRACKS, x, y + CRACKS.length - 1, { p: '#d48bff', k: '#1a0833' }, false);
}

// Draws one climber with whatever surrounds them. `lift` is 1 in mid-leap, else 0.
// `bob` moves only the scarf, so the climber seems to breathe.
function drawClimber(ctx, { stand, leap, colors, trail, strands = 1, effect, light, pulse }, x, y, time, flip, lift, bob = 0) {
  if (trail) for (let i = 0; i < strands; i++) drawScarf(ctx, x, y - trail + bob + i * 3, time + i * 170, flip, lift, colors);
  effect?.(ctx, x, y, time, flip, lift, false);
  const rows = lift ? leap : stand;
  drawSprite(ctx, rows, x, y, colors, flip);
  if (light) {
    const strength = 0.75 + Math.sin(time / 300) * 0.25; // a slow pulse
    rows.forEach((row, r) => [...row].forEach((letter, c) => {
      const px = x - row.length / 2 + (flip ? row.length - 1 - c : c), py = y - rows.length + r;
      if (letter === 'E') glow(px + 0.5, py + 0.5, 3.5, light, strength, ctx);
      // Energy runs down the seams, a few rows at a time.
      if (pulse && letter === 'p' && (r - Math.floor(time / 60) % 22 + 22) % 22 < 4) {
        ctx.fillStyle = '#f0ccff';
        ctx.fillRect(px, py, 1, 1);
      }
    }));
  }
  effect?.(ctx, x, y, time, flip, lift, true);
}

// Paints the branch that grows out of the trunk to catch the climber. Its top is level
// where the feet go, and the moss there glows in the climb's color.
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

// Duels only: a tiny tree down the left side with both climbers' heads on it, because
// the two of them are often too far apart to fit on the screen together.
function drawRail() {
  const top = Math.round(H * 0.17);
  // On a phone your climber stands right beside the bar, so it ends above their head.
  const bottom = W < 250 ? Math.max(top + 24, footLine() - 48) : footLine();
  const row = (up) => Math.round(mix(bottom, top, up / TREE_TOP));
  ctx.fillStyle = '#35277a';
  ctx.fillRect(19, top, 3, bottom - top);
  ctx.fillStyle = '#5ff0ff';
  ctx.fillRect(20, top, 1, bottom - top);
  drawSprite(ctx, skin.stand.slice(0, skin.head), 9, row(climber.up) + 3, skin.colors, false);
  drawSprite(ctx, rivalSkin.stand.slice(0, rivalSkin.head), 33, row(ghost.up) + 3, rivalSkin.colors, true);
}

// The light show behind a good landing: beams turning around the climber, and a wave of
// color racing up the trunk.
const RAINBOW = ['#ff5c78', '#ffb84d', '#fff1a8', '#7dff9a', '#5ff0ff', '#b08cff', '#f08bff'];
function drawShow() {
  const { age, level, color, x, up } = show;
  const life = 0.7 + level * 0.25;
  const fade = clamp(1 - age / life, 0, 1);
  const y = screenY(up) - 8;
  ctx.globalCompositeOperation = 'lighter'; // add light instead of covering
  if (level >= 2) {
    const beams = 6 + level * 2, reachOut = Math.min(1, age * 5) * (50 + level * 32);
    for (let i = 0; i < beams; i++) {
      const angle = (i / beams) * Math.PI * 2 + age * 0.9;
      ctx.globalAlpha = fade * 0.3;
      ctx.fillStyle = level >= 3 ? RAINBOW[i % RAINBOW.length] : color;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle - 0.11) * reachOut, y + Math.sin(angle - 0.11) * reachOut);
      ctx.lineTo(x + Math.cos(angle + 0.11) * reachOut, y + Math.sin(angle + 0.11) * reachOut);
      ctx.fill();
    }
  }
  const bands = level >= 3 ? RAINBOW.length : 1;
  for (let i = 0; i < 14 + level * 10; i++) {
    const row = up - 20 + age * 260 - i;
    if (!endless && row > TREE_TOP) continue;
    const half = trunkHalf(row) * 0.92;
    ctx.globalAlpha = fade * 0.6 * (1 - i / (14 + level * 10));
    ctx.fillStyle = bands > 1 ? RAINBOW[Math.floor(i / 8) % bands] : color;
    ctx.fillRect(Math.round(trunkX(row) - half), screenY(row), Math.round(half * 2), 1);
  }
  // One soft wash of color over the whole scene as the feet touch down.
  ctx.globalAlpha = clamp(1 - age / 0.35, 0, 1) * (0.06 + level * 0.04);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  if (age > life) show = null;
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

// Draws you or the rival, with the jump or landing they are in the middle of.
function drawFigure(who, look, aura, time) {
  const { jump, landing } = who;
  const x = Math.round(who.x), y = screenY(who.up);
  if (jump) drawPerch(jump.to, clamp(jump.age / 0.4, 0, 1));
  if (jump && jump.hook && !look.leaps) { // the red scarf climbs a rope
    const hookY = screenY(mix(who.up + 18, jump.to.up, jump.hook));
    const [reachX, reachUp] = look.hand;
    const handX = x + (jump.flip ? -reachX : reachX);
    const hookX = Math.round(mix(handX, jump.to.x, jump.hook));
    const steps = Math.max(1, y - reachUp - hookY);
    for (let i = 0; i <= steps; i += 1) {
      ctx.fillStyle = i % 4 < 2 ? '#dfe8ff' : '#7686e0';
      ctx.fillRect(Math.round(mix(handX, hookX, i / steps)), y - reachUp - i, 1, 1);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(hookX - 2, hookY, 5, 1);
    ctx.fillRect(hookX - 2, hookY + 1, 1, 2);
    ctx.fillRect(hookX + 2, hookY + 1, 1, 2);
  }
  // What the skins' own jumps need to know. `charge` goes from 0 to 1 while still on the old
  // branch, then `t` goes from 0 to 1 in the air. `flown` is the seconds since take-off.
  const move = jump && {
    x, y, fromX: Math.round(jump.from.x), fromY: screenY(jump.from.up), charge: jump.hook, t: jump.t, flown: jump.age - HOOK, time,
    rows: look.leap, flip: jump.flip,
  };
  const special = (front) => {
    if (landing) look.lands?.(ctx, landing.x, screenY(landing.up), landing.age, time, front);
    if (move) look.leaps?.(ctx, move, front);
  };
  special(false);
  // How far the climber is down a portal, from 0 (standing) to 1 (gone).
  const sunk = !look.sinks ? 0 : jump ? jump.hook : landing ? clamp(1 - landing.age / 0.28, 0, 1) : 0;
  if (sunk < 1) {
    glow(x, y - 9, 26, aura, 0.5 * (1 - sunk));
    const flip = jump ? jump.flip : who.side > 0;
    const shake = who.slip > 0 ? Math.round(Math.sin(time / 22) * 2) : 0;
    const breathe = !jump && Math.sin(time / 450) > 0.5 ? 1 : 0;
    ctx.save();
    if (sunk) { // hide whatever is below the portal
      ctx.beginPath();
      ctx.rect(0, 0, W, y + 1);
      ctx.clip();
    }
    drawClimber(ctx, look, x + shake, y + Math.round(sunk * 36), time, flip, jump && !sunk ? 1 : 0, breathe);
    ctx.restore();
  }
  special(true);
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

  // The trail: every answer grew a branch.
  for (const spot of trail) {
    const y = screenY(spot.up);
    if (!spot.color || y < -30 || y > H + 30) continue;
    glow(spot.x, y, 30, spot.color, 0.45 + Math.sin(time / 600 + spot.up) * 0.1);
    drawPerch(spot);
    spot.marks?.(ctx, spot.x, y);
  }

  if (ghost) drawFigure(ghost, rivalSkin, '#9a3fe0', time + 400); // violet, to tell two matching skins apart
  if (show) drawShow();

  drawFigure(climber, skin, skin.aura ?? '#3a4fb0', time);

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
  if (climber.jump) return;
  for (let i = topIndex + 1; i <= topIndex + 2; i++) {
    if (!chunks.has(i)) { chunks.set(i, paintChunk(i)); break; }
  }
}

// ---------- movement ----------

const HOOK = 0.28, FLY = 0.85; // seconds to get ready, then to fly
// Moves someone along their jump. True when their feet reach the new branch.
function fly(who, seconds) {
  const { jump } = who;
  if (who.landing && (who.landing.age += seconds) > 1.6) who.landing = null;
  if (!jump) return false;
  jump.age += seconds;
  jump.hook = clamp(jump.age / HOOK, 0, 1);
  const t = jump.t = clamp((jump.age - HOOK) / FLY, 0, 1);
  const eased = 1 - (1 - t) ** 3; // quick start, soft landing
  who.up = mix(jump.from.up, jump.to.up, eased) + Math.sin(t * Math.PI) * 10;
  who.x = mix(jump.from.x, jump.to.x, eased) + Math.sin(t * Math.PI) * 16 * jump.to.side;
  return t === 1;
}

// Puts someone on the branch they were jumping to.
function touchDown(who, look) {
  const spot = who.jump.to;
  Object.assign(who, { up: spot.up, x: spot.x, side: spot.side, jump: null });
  spot.marks = look.marks;
  trail.push(spot);
  if (!calm.matches) who.landing = { age: 0, x: spot.x, up: spot.up };
  return spot;
}

let lastTime = 0;
function frame(time) {
  const seconds = Math.min(0.05, (time - lastTime) / 1000); // seconds since the last frame
  lastTime = time;

  if (fly(climber, seconds)) land();
  if (ghost && fly(ghost, seconds)) touchDown(ghost, rivalSkin);
  climber.slip = Math.max(0, climber.slip - seconds);

  // A colored trail streams behind the climber on the way up.
  if (climber.jump?.hook === 1 && !calm.matches) {
    const { level, color } = climber.jump.to;
    for (let i = 0; i < 1 + level; i++) {
      leaves.push({
        x: climber.x + (Math.random() - 0.5) * 8, up: climber.up + Math.random() * 12, age: 0.5, size: 2,
        color: level >= 3 ? RAINBOW[Math.floor(Math.random() * RAINBOW.length)] : color,
        vx: (Math.random() - 0.5) * 20, vy: -10,
      });
    }
  }
  for (const work of fireworks) {
    work.wait -= seconds;
    if (work.wait > 0) continue;
    for (let i = 0; i < 36; i++) { // a round burst, with every other spark slower
      const angle = (i / 36) * Math.PI * 2, speed = i % 2 ? 95 : 55;
      leaves.push({
        x: work.x, up: work.up, age: 0, size: 2, color: i % 6 ? work.color : '#ffffff',
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed + 15,
      });
    }
  }
  fireworks = fireworks.filter((work) => work.wait > 0);
  if (show) show.age += seconds;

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
  // A big landing shakes the screen for a moment.
  const jolt = show ? Math.max(0, 0.4 - show.age) * show.level * 4 : 0;
  const steady = camera;
  camera += Math.sin(time / 14) * jolt;
  draw(calm.matches ? 0 : time);
  camera = steady;
  requestAnimationFrame(frame);
}

function land() {
  const spot = touchDown(climber, skin);
  spot.onLand?.();
  if (calm.matches) return;
  // Bigger climbs land harder: more confetti and rings, a light show, then fireworks.
  const power = spot.level;
  camera -= 2 + power * 1.5;
  show = { age: 0, level: power, color: spot.color, x: spot.x, up: spot.up };
  for (let i = 0; i < power; i++) {
    rings.push({ x: spot.x, up: spot.up + 8, age: -i * 0.12, color: power >= 3 ? RAINBOW[(i * 2) % 7] : spot.color });
  }
  for (let i = 0; i < 24 + power * 28; i++) {
    const colorful = power >= 2 && i % 3;
    leaves.push({
      x: spot.x, up: spot.up, age: 0, size: i % 4 ? 2 : 3,
      color: colorful ? RAINBOW[i % RAINBOW.length] : i % 4 ? spot.color : '#ffffff',
      vx: (Math.random() - 0.5) * (100 + power * 40), vy: 20 + Math.random() * (55 + power * 18),
    });
  }
  for (let i = 0; i < [0, 0, 0, 2, 5, 9][power]; i++) {
    fireworks.push({
      wait: 0.25 + i * 0.17, color: RAINBOW[(i * 3) % 7],
      x: W * (0.12 + Math.random() * 0.76), up: spot.up + H * (0.08 + Math.random() * 0.34),
    });
  }
}

// ---------- what main.js can ask for ----------

// Changes what the climber wears. An id we don't know gives the red scarf.
export function wearSkin(id) {
  skin = SKINS.find((s) => s.id === id) ?? SKINS[0];
  return skin.id;
}

// The same for the rival in a duel, except that their scarf is violet.
export function dressRival(id) {
  rivalSkin = SKINS.slice(1).find((s) => s.id === id) ?? VIOLET_SCARF;
}

// A small still picture of a skin, for the Customize screen.
export function skinPicture(look) {
  const picture = makeCanvas(60, 52);
  drawClimber(picture.getContext('2d'), look, 31, 50, 0, false, 0);
  return picture;
}

// Puts the climber back on the ground. In a duel the rival's climber stands there too.
export function resetScene({ isEndless = false, hasRival = false } = {}) {
  if (isEndless !== endless) chunks = new Map(); // the two trees have different shapes
  endless = isEndless;
  climber = { up: 0, x: Math.round(W / 2) - 4, side: -1, slip: 0 };
  trail = [{ up: 0, x: climber.x }];
  leaves = [];
  rings = [];
  fireworks = [];
  show = null;
  camera = 0;
  ghost = hasRival ? { up: 0, x: perchX(0, 1), side: 1 } : null;
}

// Starts a jump to the branch at `up`.
function leapTo(who, up, side, color, more) {
  const to = { up, side, x: perchX(up, side), color, perch: paintPerch(side, color), ...more };
  who.jump = { from: { up: who.up, x: who.x }, to, age: 0, hook: 0, t: 0, flip: to.x < who.x };
}

// Sends the rival's climber to their new total height. They stay put if it has not changed.
export function setRival(totalMetres) {
  if (ghost.jump) touchDown(ghost, rivalSkin);
  const up = toUp(totalMetres);
  if (up === ghost.up) return;
  leapTo(ghost, up, 1, '#cf7bff');
  if (calm.matches) touchDown(ghost, rivalSkin);
}

// Sends the climber up to a new total height. onLand runs when the feet touch down.
export function climbTo(totalMetres, level, onLand) {
  if (climber.jump) land(); // finish the last jump at once if the player is very quick
  // With a rival on the right-hand side, stay on the left so they never overlap.
  leapTo(climber, toUp(totalMetres), ghost ? -1 : -climber.side, LEVELS[level].color, { onLand, level });
  if (calm.matches) land();
}

// A miss: the climber wobbles but stays where they are.
export function slip() { climber.slip = 0.5; }

resize();
resetScene();
addEventListener('resize', resize);
requestAnimationFrame(frame);
