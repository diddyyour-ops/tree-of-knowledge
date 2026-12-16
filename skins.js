// skins.js: the climbers. How each one looks, what surrounds it, and how it jumps and lands.
// To add one: draw it, then put it in SKINS at the bottom of this file.

import { clamp, mix, hash, noise, glow, drawSprite } from './pixels.js';

// ---------- the pictures ----------
// Each letter is one pixel; '.' is see-through.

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

// ---------- drawing a climber ----------

function drawScarf(ctx, x, y, time, flip, lift, colors) {
  const back = flip ? 1 : -1;
  for (let i = 0; i < 11; i++) {
    const wave = Math.sin(time / 140 - i * 0.7) * (i / 5);
    ctx.fillStyle = i % 4 === 3 ? colors.R : colors.r;
    ctx.fillRect(x + back * (4 + i * (1 - lift * 0.5)), Math.round(y + wave + i * lift * 1.3), 2, i < 8 ? 2 : 1);
  }
}

// Draws one climber with whatever surrounds them. `lift` is 1 in mid-leap, else 0.
// `bob` moves only the scarf, so the climber seems to breathe.
export function drawClimber(ctx, { stand, leap, colors, trail, strands = 1, effect, light, pulse }, x, y, time, flip, lift, bob = 0) {
  if (trail) for (let i = 0; i < strands; i++) drawScarf(ctx, x, y - trail + bob + i * 3, time + i * 170, flip, lift, colors);
  effect?.(ctx, x, y, time, flip, lift, false);
  const rows = lift ? leap : stand;
  drawSprite(ctx, rows, x, y, colors, flip);
  if (light) {
    const strength = 0.75 + Math.sin(time / 300) * 0.25; // a slow pulse
    rows.forEach((row, r) => [...row].forEach((letter, c) => {
      const px = x - row.length / 2 + (flip ? row.length - 1 - c : c), py = y - rows.length + r;
      if (letter === 'E') glow(ctx, px + 0.5, py + 0.5, 3.5, light, strength);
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
  if (!lift) for (const side of [-8, 0, 8]) glow(ctx, x + side, y, 9, '#4fb8ff', 0.35 + Math.sin(time / 700 + side) * 0.1); // cold mist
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
  glow(ctx, x, middle, 24, '#5a18c8', 0.6 + Math.sin(time / 500) * 0.15);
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
  glow(ctx, x, y + 6, 22, '#1fa04a', 0.8 * (1 - t));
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
    glow(ctx, x, y + below / 2, 30, '#2f86e0', 0.7);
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
      glow(ctx, x, y - 16, 44, '#2f86e0', fade);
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
    glow(ctx, x, y, 34 * open, '#7a2be0', 1);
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
    glow(ctx, x, middle, 36, '#7a2be0', 1);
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
      glow(ctx, x, middle, 50, '#5a18c8', fade);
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
  glow(ctx, x, y + 1, 15, '#7a2be0', 0.8);
  drawSprite(ctx, CRACKS, x, y + CRACKS.length - 1, { p: '#d48bff', k: '#1a0833' }, false);
}

// ---------- the list ----------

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
export const VIOLET_SCARF = { ...SKINS[0], colors: GHOST_COLORS }; // a rival in the red scarf
