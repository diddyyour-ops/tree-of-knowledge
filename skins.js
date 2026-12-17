// skins.js: the climbers. How each one looks, what surrounds it, and how it jumps and lands.
// To add one: draw it, then put it in SKINS at the bottom of this file.

import { clamp, mix, hash, noise, glow, drawSprite, makeCanvas } from './pixels.js';

// ---------- the pictures ----------
// Each letter is one pixel; '.' is see-through.

const SPRITE_COLORS = {
  k: '#0b0a1e', c: '#8a5a3c', C: '#d19a5c', g: '#7ff6ff', s: '#f2b98f', S: '#c98060',
  r: '#ff3b5c', R: '#b01b44', b: '#3a4fb0', B: '#6f90f5', p: '#2a2350', o: '#7a4a30', y: '#dfe8ff',
};
const EMERALD = { ...SPRITE_COLORS, r: '#3dff9a', R: '#0f9a5c', b: '#1c6b5a', B: '#4fc7a0', c: '#2b3a5c', C: '#5f7fb8' };
const GOLDEN = { ...SPRITE_COLORS, r: '#ffe45c', R: '#ffb81f', b: '#7a2440', B: '#c9506a', c: '#e8e2f5', C: '#ffffff' };
// In a party every seat has its own color, light and dark.
export const SEAT_COLORS = [['#ff9d5c', '#a8461f'], ['#cf7bff', '#7a35c8'], ['#7dff9a', '#1f8a4c'], ['#ffe066', '#a8801a'], ['#ff8fc7', '#b0357a']];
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

// The climbers with a look of their own. Only the left half of each is drawn here: `mirror` makes the
// right half, and `leapOf` raises an arm and spreads the legs for the jump.
// The longer a skin takes to unlock, the more detailed it is, and the more goes on around
// it. Keep to that order when adding one.
const SAINT = [
  'kkk........',
  'khhk.......',
  'khHk...kkkk',
  '.khHkkkrrrr',
  '..kHHkrrrrR',
  '..kkkrrrRrr',
  '..krrrRrrru',
  '.krrrRrruur',
  '.krrRrruusu',
  '.krRrusUUsu',
  '.krRruqeEUu',
  '.krRruuqeuU',
  '.krrRuuuuuU',
  '.krrRrUkfkk',
  '..krrRkUuuu',
  '..krRrkkkkk',
  '.kkrRkyYyYe',
  'kYDkrkdDyYy',
  'kyDDkdDdyYe',
  'kDdvkdDdDyu',
  'kDdvkvdDduY',
  'kyYykvDdDuy',
  'kuukkvdDdDe',
  '.kk.kyYyYyY',
  '...kdDvdDdy',
  '..kdDdvdDdy',
  '..kyYyyYyyY',
  '..kkkkkkkkk',
];
const SKULL = [
  '.......kkkkkk',
  '.....kkwwwwww',
  '...kkwxxwwwww',
  '..kwxxwwwwwww',
  '..kwxwwwwwwww',
  '..kwwkkkkwwww',
  '..kWkkhhkkwww',
  '..kWkhEEhkWww',
  '..kVkhhhhkWwk',
  '..kVWkkkkWwkk',
  '...kVVWWWwwww',
  '....kkVkwkwkw',
  '.k...kkkkkkkk',
  'kDk..kVkwkwkw',
  'kDLk..kVWWwww',
  'kDpLkkkkkkkkk',
  '.kDpLLkxxxkTT',
  '.kkDpLLkxxkTt',
  'kLLkDDpLLkxkT',
  'kDLkdDdpLLkkT',
  'kDLkdDdDpLLkT',
  'kdDkdDsdDpLnT',
  'kdDkdDddDdpkB',
  'kdDkdDddDdpnB',
  'kppkdDddDdpkB',
  'kwWkdDdDddpLk',
  'kwVkdDdDdddpk',
  'kwkwkDdDkddDp',
  'k.k.kDdDkkddD',
  '...kpDdkSSkkk',
  '....kpDkkSsk.',
  '....pkpkkSsk.',
  '......kkwwWk.',
  '.....kssLSSk.',
  '.....kkkkkkk.',
];
// What he has on one side only: cracks in the bone, a burning rose and a watch chain.
const SKULL_EXTRAS = [
  '.........z........',
  '........z.........',
  '........zz........',
  '..........z.......',
  ...Array(13).fill(''),
  '.............p....',
  '............pgp...',
  '............zp....',
  '..................',
  '......n...........',
  '.......n..n.......',
  '........nn........',
];
// An ice penguin with a crown of icicles.
const ICE = [
  '........k...kk',
  '.......kGk.kGG',
  '....k..kIkkGIG',
  '...kGkkGIkkIiI',
  '...kIGkGIkIIiI',
  '....kkkkkkkkkk',
  '....kMcMmMMcMm',
  '....kiijjjffff',
  '...kjijjffffff',
  '...kiijfGGGfff',
  '...kijfGGGGGff',
  '...kijfGkkkGGf',
  '...kijfGkEEGGo',
  '...kijfGkEEGoo',
  '...kjffIGGGOoo',
  '...kjfffIGGGOO',
  '....kjfffIIGGk',
  '...kcMcMcMcMcM',
  '..kkGgGGgGGgGG',
  'kjikgkGgkGgkGg',
  'kijkjkfGkGGkGG',
  'kijkijffIGGGGc',
  'kpjkijfIGGGGcC',
  'kipkijfIGGGGcC',
  'kijkijfIGGGGGc',
  'kijkjifIGGGGGG',
  'kjjkjijfIGGGGG',
  'kIjkkjijfIGGGG',
  '.kIkkjijfIIGGG',
  '..kkkkjijfIIGG',
  '.....kkjjffIII',
  '......kkkjjfff',
  '....kkoookkkkk',
  '...koOooOok...',
  '...kooOooOk...',
  '...kkkkkkkk...',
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

const ANDROID = [
  '.......kkkkk',
  '.....kkBBCWW',
  '.k..kBBBBCWW',
  '.kk.kBBBBkWW',
  '.kWkkBBBkWWW',
  '..kWkBBkWWWW',
  '..kWkBkkkWWW',
  '...kkbkkkkkW',
  '....kbkEEEkk',
  '....kbkkkEEk',
  '....kkbWkkkk',
  '.....kkWWkkk',
  '......kkwwww',
  '..kkkkkkkddd',
  '.kWWWWkkkbvd',
  'kWWWWwkBBBkp',
  'kWWwwvkWWkkk',
  'kCCBBbkWkggg',
  '.kkpkkkWWkgE',
  '.kWWwkkbWWkg',
  '.kWwvk.kbWkp',
  '.kBBbk..kbBp',
  'kBBBbk..kkdp',
  'kCBbbk.kBbkd',
  'kkpEkk.kWBbk',
  '.kkkk.kWWwbk',
  '......kWWwvk',
  '......kWWwvk',
  '.....kkCBpkk',
  '.....kCBBpbk',
  '.....kBBBbbk',
  '....kCBBBbdk',
  '....kCBBpbdk',
  '....kkkkkkkk',
];
// His body down on one knee with a fist on the ground, for take-off and landing. Not the same on both sides.
const ANDROID_KNEEL = [
  '...kkkkkkbddddddddbkkkkkk...',
  '..kWWWwkkBBBkppkBbbkkwwvvk..',
  '.kWWWwwkWWkkkkkkkkwwkwwwvvk.',
  '.kCCBBbkWkggggggggkwkBBbbbk.',
  '.kkkpkkkWWkgEEEEgkwwkkkpkkk.',
  '..kWwvkkbWWkgEEgkwwbkkkwwvk.',
  '..kBBbkkkbWWkggkwwbkk.kBbbk.',
  '..kBBbkWWwbWkppkwbwwvkkBbbk.',
  '..kCBbkWWwwBkppkbwwwvk.kCEk.',
  '..kBbbkCBBbk..kkWWwwvk.kkk..',
  '..kBbkkCBpbk....kkCBpbbk....',
  '..kEEEkBBBbkkkk..kBBBbbk....',
  '..kkkkkCBBpbddk..kCBpbbdk...',
  '......kkkkkkkkk..kkkkkkkk...',
];

// An old monk with a long white beard, his hands together in prayer.
const MONK = [
  '.......kkkk',
  '.....kkhhhh',
  '....khhhsss',
  '...khhsssss',
  '...khsSSSSS',
  '...kssssSSS',
  '.kkWWWWWkss',
  '.ksWWkkkkss',
  '.kSkWsssssS',
  '..kkssWWWWW',
  '...ksWWWWWk',
  '...kWWWWWWW',
  '....kWWWWWW',
  '..kkokWWWWW',
  '.koOokwWWWW',
  'koOoookwWWW',
  'koOooobkwWW',
  'kooOoobokwW',
  '.koOookbkss',
  '.kooOoOksss',
  '.koooOookss',
  '..kkoooOkSs',
  '...kmmmmmkS',
  '...koooOook',
  '...kooOoook',
  '..kooOooook',
  '..koOoooook',
  '..koooookoo',
  '..kkkkkkkkk',
  '...ksSk....',
  '...kkkk....',
];
// The same body sitting cross-legged, which is how the golden hand carries him.
const MONK_SITS = [
  '.....kkokWWWWW',
  '....koOokwWWWW',
  '...koOoookwWWW',
  '...koOooobkwWW',
  '...kooOoobokss',
  '..kooOOookksss',
  '..koookOoooksS',
  '.kkooOkmmmmmkk',
  'kooooooOOooooo',
  'koOooooooOOooS',
  '.kkooOOooookss',
  '...kkkkkkkkkkk',
];

// A swordsman behind the white mask of a fox, in a dark robe with cherry blossoms on it.
const KITSUNE = [
  '....k........',
  '...kWk.......',
  '...kWpk......',
  '..kWWppk.....',
  '..kWppPWkkkkk',
  '..kWppWWWWWWW',
  '..kWWWWWWWWrW',
  '..kWWWWWWWWWr',
  '..kWrrrWWWWWr',
  '..kWkkkrrWWWW',
  '..kWWkEEkkWWW',
  '..kwWWkkkWWWW',
  '.hHkwrrWWWWWW',
  'hHhhkwWrrWWWk',
  'hHHhhkwWWWWWk',
  '.hHHhhkkwWWWW',
  '..hHhhhhkkkkk',
  '..kkkdddkiikk',
  '.kdddDDddkiik',
  'kdDDDfDDddkii',
  'kdDDfFfDDddki',
  'kdDDDfDDdkddk',
  'kddDDDDdkmmmm',
  'kdfdDDddkMmMg',
  'kFfddddkkmmmm',
  '.kdddkkkqqzqQ',
  '..kkksskQqqzq',
  '....kkkzqQqzq',
  '...kzqqzqQqzq',
  '..kzqQqzqQqzz',
  '..kzqQqzqqzkk',
  '.kzqqQqzqqk..',
  '.kzfqqzfqqk..',
  '.kkkkkkkkkk..',
  '...kggkk.....',
  '...kkkk......',
];
// A queen of the sea with a crown of coral, down to her waist. mermaidTail draws the rest of her.
const EMPRESS = [
  '.....c......c',
  '..c..cC.....C',
  '..cC.cC..c..C',
  '...cCcC.cC.cC',
  '...qcCCcC.cCC',
  '....qcCCCcCCC',
  '....kgggggggg',
  '...kHHgPggPgo',
  '..kHhhHHHhhPP',
  '..kHhHHhhssss',
  '..kHhhhhsssss',
  '.khHhhhskkkss',
  '.kHhhhhsWEkss',
  '.kHhhhhcsssss',
  '.khHhhhSssscc',
  '.khhjhhkSssss',
  'kHhhjhkkkSsss',
  'kHhjhkPoPoPss',
  'khhjkcCCkPsPo',
  'khjkcCcCCkTTP',
  'khjkqcqcckTtT',
  'khhkkqqkktTtt',
  '.khjkssk.ktTt',
  '.khjkssk.ktTt',
  '.khjkSsk.kggP',
  '.kkhkPPk.....',
  '..khkssk.....',
  '..kkkkkk.....',
  ...Array(8).fill('.............'),
];
// An emperor with the head of a silver dragon. Everything marked p runs through all the colors.
const EMPEROR = [
  ...Array(20).fill('..............'), // EMPEROR_HEAD goes here
  '..kkkkkkkvpVVV',
  '.kppppkkkpvVVV',
  'kpVVpppkNkpvvv',
  'kVvvVppknNkVVV',
  'kkkkkVvknnNkvv',
  '.kNnnkkknxnNpE',
  '.kNnnnkpnnnNpE',
  '.kNnxnkpnnnnpp',
  '.kNnnnkpnxnNpv',
  '.kNnnnkpnnnNpV',
  '.kpppppkpnnpNn',
  '.kVvVkkkpppppp',
  '.kkvkkkVvVvVvE',
  '..kkk.kNnpnnpV',
  '.....kNnnpnxpV',
  '.....kNnxpnnpv',
  '....kNnnnpnnpV',
  '....kNnnpnnnpv',
  '...kNxnnpnxnpV',
  '...kNnnnpnnnkp',
  '..kNnnxnpnnkkk',
  '..kpppppppppk.',
  '..kkkkkkkkkkk.',
  '....kVvk......',
  '....kkkk......',
];
// His head looks to the side, as a dragon's snout can't be seen from the front.
const EMPEROR_HEAD = [
  'p.....p...........',
  'pp....pp..........',
  '.pp...kpp.........',
  '.kppk.kppk........',
  '..kpppkkppkk......',
  'p..kkVVVVVVVkk....',
  'pp.kVVVVkkkkVVkkk.',
  '.ppkVvVkeekkVVVVVk',
  'p.kVVvVVkekVVVVkVk',
  'ppkvVVvVVkVVVVVVVk',
  '.pkvVVVvkkkkkkkkk.',
  'p.kvvVVkWrWrrWrk..',
  'ppkkvvVVkrrrrrk...',
  '.pkkvvvVVvWvvvk...',
  'pppkvvvVVvkkkk....',
  '.ppkpvvVVVk.......',
  'p.pkvpvvvvvk......',
  '.ppkpvpVVVVk......',
  '..pkvpvvvvvk......',
  '..kkpvpVVVVVk.....',
];
// The head of his dragon, looking to the right. Its horns and mane (p and m) change color.
const DRAGON = [
  '.....p....p.............',
  '....pp...pp.............',
  '....kpp.kpp.............',
  '.m...kppkkppk...........',
  '.mmmkkkpppkkkkk.........',
  'mmmmkVVVVVVVVVVkk.......',
  '.mmmkVvVkkkkVVVVVkkkk...',
  'mmmmkvVVkEEkVVVVVVVVVkk.',
  '.mmmkvVVVkkVVVVVVVVkVVVk',
  'mmmkkvvVVVvVVVVVVVVVVVVk',
  '.mmmmkvvVvkkWkkWkkWkkkk.',
  '.mm.mkkvvkrrrrrrrrrk....',
  '..m....kvvkWkkWkkWk.....',
  '........kvvVVVVVVk......',
  '.........kkkkkkkk.......',
];

// `darker` swaps colors on the right half, as if light falls from the left: 'BA' turns B into A.
const mirror = (half, darker) => half.map((row) => row + [...row].reverse()
  .map((c) => darker.split(' ').find((swap) => swap[0] === c)?.[1] ?? c).join(''));

const MONK_LOTUS = [...mirror(MONK.slice(0, 13), 'hs oO OQ Ww').map((row) => `...${row}...`), ...mirror(MONK_SITS, 'hs oO OQ Ww')];

// Both arms thrown up in the air. `arm` is as in leapOf, but within half a picture.
function raiseArms(half, [from, to, width, hand]) {
  const rows = [Array(half[0].length + 2).fill('.'), ...half.map((row) => [...`..${row}`])];
  for (let r = from; r <= to; r++) for (let c = 0; c < width; c++) rows[r + 1][c + 2] = '.';
  for (let r = from; r <= to; r++) {
    for (let c = 0; c < width; c++) if (half[r][c] !== '.') rows[hand + to - r][c + 2] = half[r][c];
  }
  return rows.map((row) => row.join(''));
}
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
// Puts one picture on top of another, `right` and `down` pixels from its corner.
const putOn = (rows, top, right, down) => rows.map((row, r) => [...row].map((c, i) => {
  const over = top[r - down]?.[i - right] ?? '.';
  return over === '.' ? c : over;
}).join(''));
function makeSkin({ half, darker, arm, legs, ...rest }) {
  const stand = rest.stand ?? mirror(half, darker);
  const leap = rest.leap ?? leapOf(stand, arm, legs);
  // Where the rope leaves the hand: pixels from the middle, and pixels above the feet.
  return { ...rest, stand, leap, hand: [Math.round(stand[0].length / 2 - arm[2] / 2) + 1, leap.length - arm[3]] };
}

// ---------- drawing a climber ----------

// Where piece `i` of the scarf is, from where it is tied.
const scarfAt = (i, time, flip, lift) =>
  [(flip ? 1 : -1) * (4 + i * (1 - lift * 0.5)), Math.sin(time / 140 - i * 0.7) * (i / 5) + i * lift * 1.3];
function drawScarf(ctx, x, y, time, flip, lift, colors) {
  for (let i = 0; i < 11; i++) {
    const [dx, dy] = scarfAt(i, time, flip, lift);
    ctx.fillStyle = i % 4 === 3 ? colors.R : colors.r;
    ctx.fillRect(x + dx, Math.round(y + dy), 2, i < 8 ? 2 : 1);
  }
}

// Draws one climber with whatever surrounds them. `lift` is 1 in mid-leap, else 0.
// `bob` moves only the scarf, so the climber seems to breathe. `landed` is how many seconds ago it landed.
export function drawClimber(ctx, { stand, leap, colors, trail, strands = 1, effect, light, pulse, prism }, x, y, time, flip, lift, bob = 0, landed = 9) {
  const out = Math.max(0, stand[0].length / 2 - 8) * (flip ? 1 : -1); // a wide climber would hide the scarf
  if (trail) for (let i = 0; i < strands; i++) drawScarf(ctx, x + out, y - trail + bob + i * 3, time + i * 170, flip, lift, colors);
  effect?.(ctx, x, y, time, flip, lift, false, landed);
  const rows = lift ? leap : stand;
  drawSprite(ctx, rows, x, y, colors, flip);
  if (light) {
    const strength = 0.75 + Math.sin(time / 300) * 0.25; // a slow pulse
    rows.forEach((row, r) => [...row].forEach((letter, c) => {
      const px = x - row.length / 2 + (flip ? row.length - 1 - c : c), py = y - rows.length + r;
      if (letter === 'E') glow(ctx, px + 0.5, py + 0.5, 3.5, light, strength);
      if (prism && letter === 'p') {
        ctx.fillStyle = rainbow(r / 3 + Math.abs(c - row.length / 2) / 5 - time / 260);
        ctx.fillRect(px, py, 1, 1);
      }
      // Energy runs down the seams, a few rows at a time.
      if (pulse && letter === 'p' && (r - Math.floor(time / 60) % 22 + 22) % 22 < 4) {
        ctx.fillStyle = pulse;
        ctx.fillRect(px, py, 1, 1);
      }
    }));
  }
  effect?.(ctx, x, y, time, flip, lift, true, landed);
}

// ---------- what surrounds the unlocked skins ----------
// Each is drawn twice, behind the climber and then in front (`front`). `y` is where the feet are.

// Counts up from 0 to 1 over and over, each `i` at its own moment.
const cycle = (time, ms, i) => (time / ms + hash(i, 70)) % 1;

// Emerald Scarf: the scarf shines softly, and a faint light hangs around him.
function scarfGlow(ctx, x, y, time, flip, lift, front, color, strength) {
  strength += Math.sin(time / 600) * 0.06;
  if (!front) { glow(ctx, x, y - 10, 20, color, strength * 0.7); return; }
  const knot = y - SCARF.trail;
  glow(ctx, x, knot + 1, 7, color, strength);
  for (let i = 1; i < 11; i += 3) {
    const [dx, dy] = scarfAt(i, time, flip, lift);
    glow(ctx, x + dx + 1, knot + dy + 1, 6, color, strength);
  }
}
const drawEmerald = (ctx, x, y, time, flip, lift, front) => scarfGlow(ctx, x, y, time, flip, lift, front, '#12b860', 0.3);
// Golden Scarf: brighter, with a glint running along the scarf and specks of gold.
function drawGold(ctx, x, y, time, flip, lift, front) {
  scarfGlow(ctx, x, y, time, flip, lift, front, '#e09a10', 0.43);
  if (!front) return;
  const knot = y - SCARF.trail, glint = Math.floor(time / 55) % 30;
  if (glint < 11) {
    const [dx, dy] = scarfAt(glint, time, flip, lift);
    ctx.fillStyle = '#fffbe0';
    ctx.fillRect(x + dx, Math.round(knot + dy), 2, 1);
  }
  for (let i = 0; i < 4; i++) { // a few specks of gold drift up
    const t = cycle(time, 2800, i);
    ctx.globalAlpha = Math.sin(t * Math.PI) * 0.7;
    ctx.fillStyle = '#ffe9a0';
    ctx.fillRect(Math.round(x + (hash(i, 69) - 0.5) * 26), Math.round(y - 3 - t * 22), 1, 1);
  }
  ctx.globalAlpha = 1;
}

// Ghostfire: flames around the skull and off his coat, darkest at the tips and nearly white by
// the bone. Each column flickers on its own. Embers float up, and two lost souls circle him.
const FIRE = ['#0b7a3c', '#1fc95a', '#7dff6a', '#e2ffb0'];
function flames(ctx, x, y, wide, low, tall, time, colors, lean) {
  for (let c = -wide; c < wide; c++) {
    const middle = 1 - Math.abs(c + 0.5) / (wide + 0.5);
    const high = Math.round(low + middle * tall + noise(c / 1.6 + 50, time / 110 + 50) * (tall * 0.75));
    for (let i = 0; i < high; i++) {
      const heat = (1 - i / high) * 2.6 + middle * 1.2;
      const shift = Math.round(lean * (i / 4) + Math.sin(time / 120 + i / 3) * (i / 12));
      ctx.fillStyle = colors[clamp(Math.floor(heat), 0, 3)];
      ctx.fillRect(x + c + shift, y - i, 1, 1);
    }
  }
}
const DARK_FIRE = ['#053f22', '#0b7a3c', '#0f8f45', '#1fc95a'];
// A lost soul: a little ghost with a hollow face and a tail that trails behind it.
const SOUL = ['..ggg..', '.gxxxg.', 'gxkxkxg', 'gxkxkxg', 'gxxxxxg', '.gxkxg.', '..ggg..'];
const SOUL_COLORS = { g: '#3df07a', x: '#e2ffb0', k: '#06331c' };
function soul(ctx, x, y, time, way) {
  x = Math.round(x); y = Math.round(y);
  for (let i = 1; i < 12; i++) {
    const thick = Math.max(1, Math.round((12 - i) / 3));
    ctx.fillStyle = FIRE[i < 4 ? 2 : i < 8 ? 1 : 0];
    ctx.fillRect(x - way * (i + 2), Math.round(y - 3 - thick / 2 + Math.sin(time / 110 - i / 2) * (i / 5)), 1, thick);
  }
  glow(ctx, x, y - 3, 9, '#1fa04a', 0.6);
  drawSprite(ctx, SOUL, x, y, SOUL_COLORS, false);
}
// Two of them on a tilted circle. They are only drawn while in front of him, or behind.
function souls(ctx, x, y, wide, deep, time, front) {
  for (const turn of [0, Math.PI]) {
    const angle = time / 900 + turn, near = Math.sin(angle);
    if (near > 0 === front) soul(ctx, x + Math.cos(angle) * wide, y + near * deep + Math.sin(time / 300 + turn) * 2, time, near > 0 ? -1 : 1);
  }
}
function drawFire(ctx, x, y, time, flip, lift, front) {
  const back = flip ? 1 : -1;
  if (!front) {
    flames(ctx, x, y - 20, 14, 9, 20, time + 900, DARK_FIRE, back * lift);
    flames(ctx, x, y - 26, 12, 7, 14, time, FIRE, back * lift);
    for (const side of [-9, 9]) flames(ctx, x + side, y - 2, 3, 2, 6, time + side * 90, DARK_FIRE, back * lift); // his coat tails
    souls(ctx, x, y - 14, 23, 6, time, false);
    return;
  }
  for (let i = 0; i < 12; i++) {
    const t = cycle(time, 1500, i);
    ctx.fillStyle = FIRE[t < 0.3 ? 3 : t < 0.6 ? 2 : 1];
    ctx.fillRect(Math.round(x + (hash(i, 71) - 0.5) * 24 + Math.sin(time / 260 + i) * 2 + back * lift * t * 10), Math.round(y - 30 - t * 24), 1, i % 4 ? 1 : 2);
  }
  if (!lift) for (const side of [-12, 11]) flames(ctx, x + side, y - 8, 2, 1, 4, time + side * 70, FIRE, 0); // in his hands
  souls(ctx, x, y - 14, 23, 6, time, true);
}

// Deep Freeze: crystals in the colors of the northern lights fan out behind his back, and snow falls all around.
const POLAR = [['#33249a', '#7a62ea'], ['#4a2fc0', '#9a78ff'], ['#5a35cc', '#b08cff'], ['#2a55d8', '#6a9cff'], ['#1488d0', '#4cd0ff'], ['#12a8b0', '#7dffe0']];
const CRYSTALS = [[-6, 38, -7], [5, 38, 7], [-8, 29, -12], [7, 29, 12], [-10, 17, -12], [9, 17, 12]]; // x, height, lean
function drawFrost(ctx, x, y, time, flip, lift, front) {
  if (!front) {
    CRYSTALS.forEach(([dx, tall, lean], n) => {
      const at = (part) => [Math.round(x + dx + lean * part), Math.round(y - 6 - tall * part)], side = Math.sign(lean);
      const [budX, budY] = at(0.5);
      spike(ctx, budX + side * 3, budY, 8, side * 4, 0, POLAR.slice(3)); // a small one grows out of it
      spike(ctx, x + dx, y - 6, tall, lean, time, POLAR);
      const [crackX, crackY] = at(0.66);
      ctx.fillStyle = '#e8fcff';
      for (const [cx, cy] of [[0, 0], [1, -1], [1, -2], [2, -3], [-1, 1]]) ctx.fillRect(crackX + cx * side, crackY + cy, 1, 1);
      ctx.fillStyle = '#ff9cf0'; // light caught in the ice
      for (const part of [0.45, 0.8]) ctx.fillRect(at(part)[0] + 1, at(part)[1], 1, 1);
      const twinkle = Math.sin(time / 420 + n * 2), [tipX, tipY] = at(1);
      if (twinkle < 0.6) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(tipX - 1, tipY, 3, 1);
      ctx.fillRect(tipX, tipY - 1, 1, 3);
    });
    return;
  }
  for (let i = 0; i < 18; i++) {
    const t = cycle(time, 2600, i);
    const px = Math.round(x + (hash(i, 72) - 0.5) * 54 + Math.sin(time / 500 + i * 2) * 3);
    const py = Math.round(y - 48 + t * 48);
    ctx.fillStyle = i % 3 ? '#d9f7ff' : '#7fd0ff';
    ctx.fillRect(px, py, 1, 1);
    if (i % 5) continue; // every fifth is a proper snowflake
    ctx.fillRect(px - 1, py, 3, 1);
    ctx.fillRect(px, py - 1, 1, 3);
    if (i % 2) continue; // and some of those are big
    for (const [dx, dy] of [[-2, -2], [2, -2], [-2, 2], [2, 2], [-3, 0], [3, 0], [0, -3], [0, 3]]) ctx.fillRect(px + dx, py + dy, 1, 1);
  }
  const breath = (time / 2400) % 1, way = flip ? -1 : 1; // he breathes out cold
  if (breath < 0.5) {
    for (let i = 0; i < 7; i++) {
      ctx.globalAlpha = 0.5 * (1 - breath * 2);
      ctx.fillStyle = i % 2 ? '#d9f7ff' : '#8fdcff';
      const size = i % 3 ? 1 : 2;
      ctx.fillRect(Math.round(x + way * (4 + breath * 34 * (0.4 + hash(i, 73) * 0.6))), Math.round(y - 19 + (hash(i, 74) - 0.5) * 12 * breath - breath * 4), size, size);
    }
    ctx.globalAlpha = 1;
  }
  if (!lift) for (const side of [-12, 0, 12]) glow(ctx, x + side, y, 10, '#4fb8ff', 0.35 + Math.sin(time / 700 + side) * 0.1); // cold mist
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

// Nova Android: wings of hard light fan out behind the suit, two drones hover at its sides, and a
// scanner keeps checking the armour from top to bottom. Nothing here is round: that is the Void Armour's look.
const AT_REST = 0.3; // how far its wings are open while it stands
function drawNova(ctx, x, y, time, flip, lift, front) {
  if (!front) {
    if (!lift) wings(ctx, x, y - 20, AT_REST + Math.sin(time / 700) * 0.06, time); // in the air leapNova moves them
    return;
  }
  for (const side of [-1, 1]) {
    const px = x + side * 22, py = Math.round(y - 6 + Math.sin(time / 350 + side) * 2);
    glow(ctx, px, py, 6, '#f23a16', 0.6);
    for (let i = -4; i <= 4; i++) { // a flat diamond
      const half = 2 - Math.abs(i) / 2;
      ctx.fillStyle = '#060d22';
      ctx.fillRect(px + i, Math.round(py - half), 1, Math.round(half * 2) + 1);
      if (Math.abs(i) > 2) continue;
      ctx.fillStyle = i < 0 ? '#ffffff' : '#8aa5cc';
      ctx.fillRect(px + i, py - 1, 1, 2);
    }
    ctx.fillStyle = Math.floor(time / 200 + side) % 3 ? '#ffb03a' : '#ffffff';
    ctx.fillRect(px, py, 1, 1);
    ctx.fillRect(px, py + 3, 1, 1 + Math.floor(time / 60) % 3); // its little jet
  }
  const scan = (time / 1700) % 1.6; // a line of light sweeps down, then rests
  if (scan < 1) {
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = '#ffa033';
    ctx.fillRect(x - 13, Math.round(y - 34 + scan * 34), 26, 1);
    ctx.globalAlpha = 0.25;
    ctx.fillRect(x - 13, Math.round(y - 37 + scan * 34), 26, 3);
    ctx.globalAlpha = 1;
  }
  for (let i = 0; i < 14; i++) { // bits of data float up
    const t = cycle(time, 2100, i);
    ctx.fillStyle = t < 0.4 ? '#ffffff' : i % 2 ? '#ffa033' : '#f23a16';
    ctx.fillRect(Math.round(x + (hash(i, 95) - 0.5) * 44), Math.round(y - t * 36), i % 4 ? 1 : 2, t < 0.6 ? 2 : 1);
  }
  if (!lift) for (const side of [-6, 6]) glow(ctx, x + side, y, 8, '#ff7a1f', 0.6 + Math.sin(time / 90 + side) * 0.15); // the boots
}

// Golden Monk: an aura shaped like a candle flame stands behind him, see-through and dark inside with
// a bright golden rim, like the hand that lifts him. Petals of light drift up around him.
const SPIRIT = ['#8a4a06', '#d98a12', '#ffc22e', '#fff0a0'];  // from its shadows to its rim
function drawMonk(ctx, x, y, time, flip, lift, front) {
  if (front) {
    for (let i = 0; i < 12; i++) {
      const t = cycle(time, 3200, i);
      ctx.globalAlpha = Math.min(1, (1 - t) * 2);
      ctx.fillStyle = SPIRIT[1 + i % 3];
      const px = Math.round(x + (hash(i, 111) - 0.5) * 46 + Math.sin(time / 600 + i) * 3), py = Math.round(y - t * 46);
      ctx.fillRect(px, py, i % 3 ? 1 : 3, 1);
      if (i % 3 === 0) ctx.fillRect(px + 1, py - 1, 1, 1);
    }
    ctx.globalAlpha = 1;
    return;
  }
  glow(ctx, x, y - 18, 34, '#b86a08', 0.55 + Math.sin(time / 600) * 0.1);
  if (lift) return; // in the air the hand is behind him
  if (hands.length < POSES) handPicture(hands.length); // one a frame while he stands, so the first jump doesn't stutter
  const tall = 47;
  for (let up = 0; up < tall; up++) {
    const part = up / tall, half = 21 * Math.sin(Math.PI * (0.06 + 0.94 * part) ** 0.7) * (1 - part * 0.25) + (noise(up / 4, time / 260) - 0.5) * 2.5 * part;
    if (half < 0.5) continue;
    const py = y - up, h = Math.round(half);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#1a1c3c';
    ctx.fillRect(x - h, py, h * 2 + 1, 1);
    for (const side of [-1, 1]) {
      const lit = (up + Math.floor(time / 45)) % 34 < 5; // light climbs the rim
      const band = (inside, wide, color, alpha) => { // `inside` is how far in from the rim it starts
        if (inside + wide > h + 1) return;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.fillRect(side < 0 ? x - h + inside : x + h - inside - wide + 1, py, wide, 1);
      };
      band(-2, 2, SPIRIT[1], 0.35);
      band(0, 1, lit ? '#ffffff' : SPIRIT[3], 1);
      band(1, 1, SPIRIT[2], 1);
      band(2, 2 + Math.round(noise(up / 5 + side * 20, time / 500) * 5), SPIRIT[1], 0.6);
    }
  }
  ctx.globalAlpha = 1;
}

const disc = (ctx, x, y, r, color) => {
  ctx.fillStyle = color;
  for (let dy = -Math.floor(r); dy <= r; dy++) {
    const half = Math.round(Math.sqrt(r * r - dy * dy));
    ctx.fillRect(Math.round(x) - half, Math.round(y) + dy, half * 2 + 1, 1);
  }
};

// Blossom Kitsune: nine tails fan out behind him and sway, and cherry petals blow past.
const BLOSSOM = ['#7d1c4c', '#f0508c', '#ff9dc2', '#fff0f4'];
// `open` goes from 0 (together) to 1 (spread), `way` is -1 for up and 1 for trailing down, and `phase`
// goes from 0 to a full turn.
function foxTails(ctx, x, y, open, phase, way = -1) {
  for (const n of [0, 8, 1, 7, 2, 6, 3, 5, 4]) { // the middle one is in front
    const fan = (n - 4) / 4, long = 40 - Math.abs(fan) * 7, spots = [];
    let px = x + fan * 3, py = y;
    for (let i = 0; i < long; i += 1.5) {
      const part = i / long, angle = fan * 1.75 * open * (1.1 - part * 0.75) + Math.sin(phase + n * 1.3 - part * 2.4) * 0.35 * part;
      px += Math.sin(angle) * 1.5;
      py += Math.cos(angle) * 1.5 * way;
      spots.push([px, py, 1 + 3.8 * Math.sin(Math.PI * Math.min(1, part * 0.96 + 0.04) ** 1.25), part]);
    }
    for (const [sx, sy, r] of spots) disc(ctx, sx, sy, r + 1, '#54163a');
    for (const [sx, sy, r, part] of spots) disc(ctx, sx, sy, r, part > 0.66 + hash(Math.round(sx), 141) * 0.08 ? '#f0508c' : '#f3c9d8');
    for (const [sx, sy, r, part] of spots) disc(ctx, sx - r * 0.3, sy, r * 0.55, part > 0.7 ? '#ff9dc2' : '#fff6f4'); // lit from the left
  }
}
const TAIL_POSES = 16;
const tailPictures = []; // the tails are many pixels, so each pose is painted only once
function tailPicture(pose) {
  if (!tailPictures[pose]) foxTails((tailPictures[pose] = makeCanvas(112, 60)).getContext('2d'), 56, 54, 1, pose / TAIL_POSES * Math.PI * 2);
  return tailPictures[pose];
}
const onePetal = (ctx, x, y, turned, i) => {
  const px = Math.round(x), py = Math.round(y);
  ctx.fillStyle = BLOSSOM[1 + i % 2];
  ctx.fillRect(px, py, turned ? 2 : 3, turned ? 3 : 2);
  ctx.fillStyle = BLOSSOM[3];
  ctx.fillRect(px + (i % 2), py, 1, 1);
};
function drawKitsune(ctx, x, y, time, flip, lift, front) {
  if (!front) {
    glow(ctx, x, y - 24, 36, '#a81f5e', 0.6 + Math.sin(time / 700) * 0.1);
    if (lift) return; // in the air leapKitsune moves the tails
    ctx.drawImage(tailPicture(Math.floor(time / 170) % TAIL_POSES), x - 56, y - 63);
    const back = flip ? 1 : -1; // the sheath of his sword sticks out on both sides of the belt
    for (let i = -17; i <= 17; i++) {
      const py = Math.round(y - 12 - i * 0.4);
      ctx.fillStyle = '#1c0a1a';
      ctx.fillRect(x + back * i, py - 1, 1, 4);
      ctx.fillStyle = i < -9 ? (i % 3 ? '#fff0ea' : '#f0508c') : i === -9 || i === -8 || i === 15 ? '#ffd166' : '#c2245f';
      ctx.fillRect(x + back * i, py, 1, 2);
    }
    return;
  }
  for (let i = 0; i < 11; i++) {
    const t = cycle(time, 3600, i), px = x + 34 - t * 68 + Math.sin(time / 500 + i * 2) * 4;
    ctx.globalAlpha = Math.min(1, t * 6, (1 - t) * 4);
    onePetal(ctx, px, y - 46 + hash(i, 142) * 22 + t * 26, Math.floor(time / 260 + i) % 2, i);
  }
  ctx.globalAlpha = 1;
  for (const side of [-1, 1]) { // two fox fires float beside him
    const px = x + side * 23, py = Math.round(y - 13 + Math.sin(time / 420 + side * 1.4) * 3);
    glow(ctx, px, py, 10, '#f0508c', 0.7);
    for (let i = 0; i < 9; i++) {
      const half = Math.round(Math.sin(Math.PI * ((i + 1) / 10) ** 0.6) * 2.6 - 0.3), bend = Math.round(Math.sin(time / 130 - i * 0.6 + side) * i / 6);
      if (half < 0) continue;
      ctx.fillStyle = BLOSSOM[i < 3 ? 3 : i < 6 ? 2 : 1];
      ctx.fillRect(px - half + bend, py + 3 - i, half * 2 + 1, 1);
    }
  }
}

// Tide Empress: she sits on a long scaly tail that sways, with a small scallop on her back. Two koi swim
// circles around her, and bubbles rise out of the surf.
const TIDE = ['#063a52', '#0d8f9b', '#52e6d2', '#f0fffa'];
let shellPicture = null;
function paintShell() {
  shellPicture = makeCanvas(44, 28);
  const pen = shellPicture.getContext('2d');
  for (let r = 0; r < 28; r++) {
    for (let c = 0; c < 44; c++) {
      const dx = c - 21.5, dy = 26 - r, angle = Math.atan2(dx, dy), far = Math.hypot(dx, dy), rib = angle * 2.8;
      const edge = 17.5 + Math.cos(rib * Math.PI * 2) + Math.cos(angle) * 5;
      if (Math.abs(angle) > 1.5 || far > edge) continue;
      const groove = Math.abs(rib - Math.round(rib)); // each rib is round, with a dark groove between
      pen.fillStyle = far > edge - 1.2 ? '#2c2258' : groove > 0.38 ? '#7a62b0' : groove > 0.24 ? '#b9a5dc' : Math.abs(far / edge - 0.7) < 0.04 ? '#bfe9ea' : dx < 0 ? '#ffffff' : '#f0e2f4';
      pen.fillRect(c, r, 1, 1);
    }
  }
}
// Her tail: a line through these points that gets thinner, with scales on it and a great fin at the end.
// Sitting, it runs along the ground and curls up beside her. In the air it hangs down.
const TAIL_LINES = [
  [[0, -13], [-3, -9], [6, -8], [19, -6], [30, -9], [35, -18], [32, -29]],
  [[0, -13], [0, -3], [5, 8], [3, 19], [-4, 28], [-3, 37]],
];
const TAIL_AT = [[34, 66], [48, 16]]; // where her feet are in the two pictures, which are 96 x 80
const SWAYS = 14;
const mermaidTails = [0, 1].map(() => Array(SWAYS).fill(null));
function paintTail(up, pose) {
  const picture = mermaidTails[up][pose] = makeCanvas(96, 80), pen = picture.getContext('2d');
  const turn = pose / SWAYS * Math.PI * 2, points = TAIL_LINES[up], last = points.length - 1, spine = [];
  const sway = ([px, py], i) => { const far = (i / last) ** 2, by = Math.sin(turn - i * 0.5) * far; return up ? [px + by * 6, py] : [px + by * 4, py + Math.cos(turn - i * 0.5) * far * 1.5]; };
  const line = points.map(sway), at = (i) => line[clamp(i, 0, last)];
  let along = 0;
  for (let i = 0; i < last * 12; i++) { // a smooth curve through the points
    const n = Math.floor(i / 12), f = i / 12 - n, [a, b, c, d] = [at(n - 1), at(n), at(n + 1), at(n + 2)];
    const [px, py] = [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3));
    const before = spine[i - 1], part = i / (last * 12);
    if (before) along += Math.hypot(px - before.x, py - before.y);
    spine.push({ x: px, y: py, along, r: part < 0.2 ? mix(4.4, 8.2, part / 0.2) : mix(8.2, 2.4, ((part - 0.2) / 0.8) ** 0.9) });
  }
  spine.forEach((spot, i) => { const a = spine[Math.max(0, i - 1)], b = spine[Math.min(spine.length - 1, i + 1)]; spot.way = Math.atan2(b.y - a.y, b.x - a.x); });
  const tip = spine[spine.length - 1];
  // A fan of skin between rays. Gives a color, or nothing if the point is outside it.
  const fan = (dx, dy, way, wide, long, notch) => {
    const far = Math.hypot(dx, dy), off = Math.atan2(Math.sin(Math.atan2(dy, dx) - way), Math.cos(Math.atan2(dy, dx) - way)), a = Math.abs(off) / wide;
    if (a > 1) return null;
    const edge = long * (notch ? 0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, a * 1.15) ** 1.1) : 1 - a * a * 0.4) + Math.cos(off * 15) * 1.1;
    if (far > edge) return null;
    const part = far / edge;
    if (far > edge - 1.3 || a > 1 - 1.3 / Math.max(1.3, far * wide)) return '#04202b';
    if (Math.cos(off * 15) < -0.72 && far > 3) return part > 0.6 ? '#d8456a' : TIDE[0]; // the rays
    return part > 0.84 ? '#fff0e0' : part > 0.66 ? '#ffb59f' : part > 0.45 ? '#ff7a6e' : part > 0.25 ? '#52e6d2' : '#17b3b3';
  };
  for (let r = 0; r < 80; r++) {
    for (let c = 0; c < 96; c++) {
      const px = c - TAIL_AT[up][0] + 0.5, py = r - TAIL_AT[up][1] + 0.5;
      let best = -99, spot;
      for (const one of spine) { const d = one.r - Math.hypot(px - one.x, py - one.y); if (d > best) [best, spot] = [d, one]; }
      let color = null;
      if (best > -1.2 && (py > -13 || spot.along > 12)) {
        const dx = px - spot.x, dy = py - spot.y, across = -dx * Math.sin(spot.way) + dy * Math.cos(spot.way), side = across / spot.r;
        const row = Math.floor(spot.along / 4), down = spot.along / 4 - row, cell = across / 5 + (row % 2) / 2, middle = Math.abs(cell - Math.round(cell)) * 2;
        const light = up ? -side * Math.sign(-Math.sin(spot.way) || 1) : side; // below 0 is the lit side
        if (best <= 0) color = '#04202b';
        else if (spot.along < 3) color = Math.round(px) % 3 ? '#ffd98a' : '#ffffff'; // a belt of gold and pearls
        else if (Math.abs(down - 0.9 + middle * middle * 0.8) < 0.15) color = light > 0.3 ? TIDE[0] : '#0a6f86'; // the round edge of every scale
        else if (hash(row, Math.round(cell)) < 0.07) color = '#ffd98a'; // a few are golden
        else color = light < -0.45 ? '#b5f7ea' : light < 0.05 ? '#52e6d2' : light < 0.5 ? '#17b3b3' : '#0d8f9b';
      }
      color = fan(px - tip.x, py - tip.y, tip.way, 1.35, 22, true) ?? color;
      for (const [n, sideways, long] of [[14, up ? 1.9 : -2.1, 9], [Math.round(spine.length * 0.6), up ? -0.9 : -0.8, 8]]) { // two small fins on its back
        if (!color) color = fan(px - spine[n].x, py - spine[n].y, spine[n].way + sideways, 0.55, spine[n].r + long, false);
      }
      if (!color) continue;
      pen.fillStyle = color;
      pen.fillRect(c, r, 1, 1);
    }
  }
}
function mermaidTail(ctx, x, y, time, flip, up) {
  const pose = Math.floor(time / (up ? 60 : 150)) % SWAYS;
  if (!mermaidTails[up][pose]) paintTail(up, pose);
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1); // the end of it is on the side of the trunk, where there is room
  ctx.drawImage(mermaidTails[up][pose], -TAIL_AT[up][0], -TAIL_AT[up][1]);
  ctx.restore();
}
// An even number of pixels wide, or its middle would fall between two pixels.
const KOI = [
  '....CCC.......',
  '.kkkkWCkk..kk.',
  'kWCCWWWCCkkCk.',
  'kEWWWCCWWCCk..',
  'kWCCWWWCCkkCk.',
  '.kkkkCWkk..kk.',
  '.....CC.......',
];
const KOI_COLORS = { k: '#063a52', W: '#ffffff', C: '#ff6a52', E: '#101828' };
function drawEmpress(ctx, x, y, time, flip, lift, front) {
  for (let i = 0; i < 2 && !front; i++) { // koi, always behind her so that they don't cover the tail
    const angle = time / 900 + i * Math.PI, near = Math.sin(angle) > 0;
    const px = Math.round(x + Math.cos(angle) * 33), py = Math.round(y - 15 + Math.sin(angle) * 6 + Math.sin(time / 300 + i) * 2);
    for (let k = 2; k < 10; k++) { // the stream it swims in
      const behind = angle - k * 0.11;
      ctx.fillStyle = k < 3 ? TIDE[3] : k < 6 ? TIDE[2] : TIDE[1];
      ctx.fillRect(Math.round(x + Math.cos(behind) * 33), Math.round(y - 13 + Math.sin(behind) * 6 + Math.sin(time / 300 + i) * 2), 2, k < 5 ? 2 : 1);
    }
    drawSprite(ctx, KOI, px, py + 3, KOI_COLORS, !near); // the near one swims to the left
  }
  if (!front) {
    glow(ctx, x, y - 20, 38, '#0d8f9b', 0.7 + Math.sin(time / 800) * 0.1);
    if (!shellPicture) paintShell();
    ctx.drawImage(shellPicture, x - 22, y - 37);
    mermaidTail(ctx, x, y, time, flip, lift ? 1 : 0);
    // The rest is painted one a frame while she sits, so the first jump doesn't stutter.
    const up = mermaidTails[0].includes(null) ? 0 : 1, pose = mermaidTails[up].indexOf(null);
    if (!whalePicture) paintWhale();
    else if (!wavePicture) paintWave();
    else if (pose >= 0) paintTail(up, pose);
    return;
  }
  for (let i = 0; i < 12; i++) { // bubbles, with a spot of light on the big ones
    const t = cycle(time, 2900, i), px = Math.round(x + (hash(i, 144) - 0.5) * 54 + Math.sin(time / 350 + i) * 2), py = Math.round(y - t * 50);
    if (i % 3) { ctx.fillStyle = i % 2 ? TIDE[2] : TIDE[3]; ctx.fillRect(px, py, 1, 1); continue; }
    ctx.fillStyle = TIDE[2];
    for (const [dx, dy, w, h] of [[-1, -2, 3, 1], [-1, 2, 3, 1], [-2, -1, 1, 3], [2, -1, 1, 3]]) ctx.fillRect(px + dx, py + dy, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 1, py - 1, 1, 1);
  }
  if (lift) return;
  for (let dx = -24; dx <= 24; dx++) { // little waves lap at her tail
    const high = Math.sin(dx / 3.2 - time / 260) * 1.6 + Math.sin(dx / 5 + time / 410), tall = Math.round((0.8 + high) * (1 - Math.abs(dx) / 27));
    if (tall < 1) continue;
    ctx.fillStyle = TIDE[1];
    ctx.fillRect(x + dx, y - tall + 1, 1, tall);
    ctx.fillStyle = high > 1 ? TIDE[3] : TIDE[2];
    ctx.fillRect(x + dx, y - tall + 1, 1, 1);
  }
}

// Astral Emperor: northern lights hang behind him, and a living dragon of every color winds around
// him with its head by his shoulder, chasing a pearl.
const PRISM = ['#ff4f9e', '#ff6b5e', '#ffae3d', '#ffe95e', '#9dff5e', '#3dffa8', '#3df0ff', '#4d9dff', '#7d6bff', '#cf5eff'];
const rainbow = (i) => PRISM[((Math.floor(i) % PRISM.length) + PRISM.length) % PRISM.length];
// Curtains of light. `tall` is how high they reach and `wide` how far to each side.
function aurora(ctx, x, y, wide, tall, time, alpha) {
  for (let dx = -wide; dx <= wide; dx++) {
    const fold = noise(dx / 5 + 80, time / 900 + 20), high = tall * (0.45 + fold * 0.75) * (1 - (dx / (wide + 1)) ** 2 * 0.7);
    const bottom = y - noise(dx / 7 + 30, time / 700) * 8, color = rainbow(dx / 5 + time / 500 + fold * 3);
    ctx.fillStyle = color;
    for (let part = 0; part < 5; part++) { // brightest at the lower hem
      ctx.globalAlpha = alpha * (0.75 - part * 0.15) * (0.4 + fold);
      ctx.fillRect(x + dx, Math.round(bottom - high * (part + 1) / 5), 1, Math.ceil(high / 5));
    }
  }
  ctx.globalAlpha = 1;
}
const star = (ctx, x, y, size, color) => { // four points
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x) - size, Math.round(y), size * 2 + 1, 1);
  ctx.fillRect(Math.round(x), Math.round(y) - size, 1, size * 2 + 1);
  if (size > 2) ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
};
// `at(i)` says where a piece of the body is, from 0 (the neck) to `count` (the tip of the tail): its x, y and
// whether it is in front. `size` is half its thickness.
function dragon(ctx, at, count, size, time, front) {
  const spots = [];
  for (let i = count; i >= 0; i--) {
    const [px, py, near] = at(i);
    if (near === front) spots.push([px, py, size * Math.min(1, 0.75 + i / 24) * Math.min(1, (count - i) / (count * 0.55) + 0.12), i]);
  }
  for (const [px, py, r, i] of spots) { // its mane, all down the back
    if (i % 3 || r < 1.5) continue;
    const [nextX, nextY] = at(i + 1), [lastX, lastY] = at(i - 1), long = Math.hypot(nextX - lastX, nextY - lastY) || 1;
    const outX = (nextY - lastY) / long, outY = -(nextX - lastX) / long, up = outY > 0 ? -1 : 1, wave = Math.sin(time / 110 + i / 3) * 1.5;
    ctx.fillStyle = rainbow(i / 6 - time / 130 + 5);
    pixelLine(ctx, px, py, px + outX * up * (r + size * 0.8) + (nextX - lastX) / long * (2 + wave), py + outY * up * (r + size * 0.8) + (nextY - lastY) / long * (2 + wave));
  }
  for (const [px, py, r] of spots) disc(ctx, px, py, r + 1, '#0a0826');
  for (const [px, py, r, i] of spots) disc(ctx, px, py, r, rainbow(i / 6 - time / 130));
  for (const [px, py, r, i] of spots) {
    if (r < 2) continue;
    if (i % 4 === 0) { ctx.fillStyle = '#0a0826'; ctx.globalAlpha = 0.45; ctx.fillRect(Math.round(px - r * 0.5), Math.round(py - r * 0.2), Math.round(r), 1); ctx.globalAlpha = 1; } // scales
    if (i % 2) { ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(px - r * 0.4), Math.round(py - r * 0.7), Math.max(1, Math.round(r * 0.6)), 1); } // shine along the top
  }
}
function dragonHead(ctx, x, y, time, flip) {
  glow(ctx, x, y - 7, 20, rainbow(time / 300), 0.5);
  drawSprite(ctx, DRAGON, x, y, { k: '#0a0826', V: '#e9f0ff', v: '#93a0d0', W: '#ffffff', E: '#fff27a', r: '#d02a5c', p: rainbow(time / 130), m: rainbow(time / 130 + 3) }, flip);
  const way = flip ? -1 : 1;
  for (const [from, rise] of [[-5, -0.5], [-3, 0.5]]) { // long whiskers
    ctx.fillStyle = rainbow(time / 130 + 5);
    for (let i = 0; i < 17; i++) ctx.fillRect(Math.round(x + way * (9 - i * 0.9)), Math.round(y + from + rise * i + Math.sin(time / 120 - i / 3) * i / 7), 1, 1);
  }
}
function pearl(ctx, x, y, time) {
  glow(ctx, x, y, 13, '#ffffff', 0.75 + Math.sin(time / 170) * 0.2);
  disc(ctx, x, y, 3.2, rainbow(time / 200));
  disc(ctx, x, y, 2.2, '#ffffff');
}
function drawEmperor(ctx, x, y, time, flip, lift, front, landed) {
  if (!front && !lift) aurora(ctx, x, y - 4, 34, 58, time, 0.8);
  if (!front) glow(ctx, x, y - 22, 34, '#3a2a9c', 0.7);
  if (front) {
    for (let i = 0; i < 12; i++) { // stars come and go around him
      const t = cycle(time, 1800, i), px = x + (hash(i, 145 + Math.floor(time / 1800 + hash(i, 70))) - 0.5) * 72, py = y - hash(i, 146 + Math.floor(time / 1800 + hash(i, 70))) * 58;
      star(ctx, px, py, Math.round(Math.sin(t * Math.PI) * (i % 4 ? 1 : 3)), t < 0.5 ? '#ffffff' : rainbow(i));
    }
  }
  if (lift) return; // in the air the dragon carries him
  const formed = clamp((landed - 1) / 0.45, 0, 1); // after a landing, the dragon that flew off comes back as light
  if (!formed) return;
  // One and a half turns around his waist. The tail is low on one side, and the neck rises at the other.
  const way = flip ? -1 : 1, COUNT = 62;
  const at = (i) => {
    const angle = 0.2 - i * 0.145 + Math.sin(time / 900) * 0.12, rise = Math.max(0, 1 - i / 12);
    return [x + way * (Math.cos(angle) * (21 + rise * 3)), y - 13 + i * 0.16 + Math.sin(angle) * 5 - rise * rise * 15 + Math.sin(time / 420 + i / 7), Math.sin(angle) > -0.15 || i < 4];
  };
  dragon(ctx, at, Math.ceil(COUNT * formed), 3.4, time, front);
  if (!front) return;
  const [neckX, neckY] = at(0);
  dragonHead(ctx, Math.round(neckX + way * 4), Math.round(neckY + 5), time, flip);
  pearl(ctx, x + way * 40 + Math.sin(time / 600) * 2, y - 34 + Math.sin(time / 430) * 3, time);
}

// ---------- how each unlocked skin jumps and lands ----------
// The longer a skin takes to unlock, the grander these are. A skin can have three of
// them. Like `effect`, the first two are drawn behind and in `front`.
//   leaps(ctx, move, front)            while in the air. `move` is described in draw().
//   lands(ctx, x, y, age, time, front, side) for the first 1.6 seconds on the new branch. `side` is
//                                      1 if that branch is right of the trunk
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
// A giant ghost of his own skull, which the flames eat away. `age` goes from 0 to 1.
function ghostSkull(ctx, x, y, age, time) {
  if (age < 0 || age >= 1) return;
  const head = SKINS.find((skin) => skin.id === 'ghostfire').stand.slice(0, 15), size = 2;
  glow(ctx, x, y, 40, '#1fa04a', 1 - age);
  ctx.globalAlpha = Math.min(1, (1 - age) * 1.6);
  head.forEach((row, r) => [...row].forEach((letter, c) => {
    if (letter === '.' || 'DLp'.includes(letter) || noise(c / 2 + 40, r / 2 + time / 120 + 40) < age * 1.1) return;
    const sway = Math.round(Math.sin(time / 90 + r / 2) * age * 4);
    ctx.fillStyle = 'khz'.includes(letter) ? '#06331c' : FIRE[letter === 'V' ? 1 : letter === 'W' || r > 11 ? 2 : 3];
    ctx.fillRect(Math.round(x) + (c - row.length / 2) * size + sway, Math.round(y) + (r - 8) * size, size, size);
  }));
  ctx.globalAlpha = 1;
}
function leapFire(ctx, { x, y, fromX, fromY, charge, t, flown, time }, front) {
  if (!t) {
    if (front) { // souls are pulled into the ground under him
      for (let i = 0; i < 6; i++) {
        const near = (charge * 1.3 + i / 6) % 1, angle = i * 1.05 + near * 4;
        soul(ctx, x + Math.cos(angle) * (1 - near) * 40, y - 4 - Math.abs(Math.sin(angle)) * (1 - near) * 34, time, Math.sin(angle) > 0 ? 1 : -1);
      }
    } else {
      explosion(ctx, x, y - 2, charge * 0.3, 4 + charge * 12, time);
      for (const side of [-1, 1]) for (let i = 1; i < 4; i++) flames(ctx, x + side * i * 8, y, 4, 1, charge * (16 - i * 3), time + i * 300, FIRE, 0);
    }
    return;
  }
  if (front) { // the souls wind around his flame on the way up
    for (let i = 0; i < 3; i++) {
      const angle = time / 110 + i * 2.1;
      if (Math.sin(angle) > 0) soul(ctx, x + Math.cos(angle) * 17, y + 6 + i * 9, time, Math.cos(angle) > 0 ? 1 : -1);
    }
    return;
  }
  explosion(ctx, fromX, fromY - 6, flown / 0.55, 30, time);
  ghostSkull(ctx, fromX, fromY - 22 - flown * 30, (flown - 0.2) / 0.6, time);
  glow(ctx, x, y + 6, 22, '#1fa04a', 0.8 * (1 - t));
  for (const [wide, deep, colors] of [[9, 30, DARK_FIRE], [6, 22, FIRE]]) for (let c = -wide; c <= wide; c++) { // a rocket flame under his shoes
    const middle = 1 - Math.abs(c) / (wide + 1);
    const tall = Math.round((middle * deep + noise(c / 1.5 + 50, time / 60) * 9) * (1 - t * 0.6));
    for (let i = 0; i < tall; i++) {
      ctx.fillStyle = colors[clamp(Math.floor((1 - i / tall) * 2.6 + middle * 1.2), 0, 3)];
      ctx.fillRect(x + c, y - 2 + i, 1, 1);
    }
  }
}
function landFire(ctx, x, y, age, time, front) {
  const burn = age / 0.65;
  if (!front) {
    ghostSkull(ctx, x, y - 58 - Math.sqrt(age) * 20, (age - 0.1) / 1.2, time);
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) { // a wall of fire runs out to both sides
      const t = (age - i * 0.07) / 0.6;
      if (t > 0 && t < 1) flames(ctx, x + side * (14 + i * 9), y, 5, 1, Math.sin(t * Math.PI) * (20 - i * 3), time + i * 400, i % 2 ? DARK_FIRE : FIRE, side);
    }
  }
  if (front === burn < 0.2) explosion(ctx, x, y - 8, burn, 30, time); // it hides him for an instant
  if (!front) return;
  for (let i = 0; i < 24; i++) { // sparks
    const left = 1 - age / (0.4 + hash(i, 76) * 0.5);
    if (left <= 0) continue;
    const angle = Math.PI * (i / 23), far = (1 - left * left) * (30 + hash(i, 77) * 24);
    ctx.fillStyle = FIRE[left > 0.6 ? 3 : left > 0.3 ? 2 : 1];
    ctx.fillRect(Math.round(x + Math.cos(angle) * far), Math.round(y - 6 - Math.sin(angle) * far + age * age * 30), i % 3 ? 1 : 2, i % 3 ? 1 : 2);
  }
}
function scorch(ctx, x, y) {
  for (let dx = -14; dx <= 13; dx++) {
    const deep = Math.round(2.4 * (1 - ((dx + 0.5) / 14.5) ** 2) + hash(dx, 78) * 1.4);
    for (let i = 0; i < deep; i++) {
      const seed = hash(dx, i + 79); // the odd ember is still alive
      ctx.fillStyle = seed < 0.12 ? '#7dff6a' : seed < 0.28 ? '#1a8a44' : seed < 0.4 ? '#4a424c' : i ? '#17111a' : '#050406';
      ctx.fillRect(x + dx, y + i, 1, 1);
    }
  }
}

// Deep Freeze: he draws the cold in, then a crystal pillar wrapped in snow shoves him up. A
// giant snowflake and a ring of spikes burst out where he lands, then shatter into snow.
const SPIKES = [[-23, 12, -8], [-16, 22, -8], [-8, 30, -4], [7, 30, 4], [15, 22, 8], [22, 12, 8]]; // x, height, lean
const BIG_SPIKES = [[-7, 58, -5], [6, 58, 5], [-16, 47, -13], [15, 47, 13], [-25, 33, -17], [24, 33, 17], [-33, 17, -15], [32, 17, 15]];
const LOW_SPIKES = [[-25, 12, -7], [-18, 7, -4], [17, 7, 4], [24, 12, 7]]; // in front of his feet
const ICE_BLUE = [['#1f5fae', '#5cb4ee'], ['#2a78c4', '#8fdcff']]; // the dark and the lit side of a facet
// `time` makes a glint run up it, and `tints` go from its foot to its tip.
function spike(ctx, x, y, tall, lean, time = 0, tints = null) {
  const fat = Math.min(4, tall / 8);
  for (let i = 0; i < tall; i++) {
    const half = Math.max(0, Math.round(Math.min(fat, (tall - i) / 3)));
    const left = Math.round(x + lean * (i / tall)) - half, wide = half * 2 + 1;
    const lit = Math.ceil(wide * 0.4), seam = (i + tall) % 11; // each step of the seam is a facet
    const facet = seam < 5 ? 1 : 0;
    const [dark, light] = tints ? tints[Math.floor(i / tall * (tints.length - 1) + facet * 0.99)] : ICE_BLUE[facet];
    ctx.fillStyle = '#0c2a5c';
    ctx.fillRect(left - 1, y - i, wide + 2, 1);
    ctx.fillStyle = dark;
    ctx.fillRect(left, y - i, wide, 1);
    ctx.fillStyle = time && (i + Math.floor(time / 90)) % 60 < 3 ? '#ffffff' : light;
    ctx.fillRect(left, y - i, lit, 1);
    ctx.fillStyle = '#f4fdff'; // the sharp edge between the two sides
    if (half && (facet || !tints)) ctx.fillRect(left + lit - 1 + (seam > 8 ? 1 : 0), y - i, 1, 1);
    if (tall - i < (tints ? 2 : 3)) ctx.fillRect(left, y - i, wide, 1);
  }
}
const spikes = (ctx, list, x, y, grown, time) => {
  for (const [dx, tall, lean] of list) spike(ctx, x + dx, y, Math.round(tall * grown), lean, time);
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
function mist(ctx, x, y, age, far, color = '#a9d8f7') {
  if (age < 0 || age >= 1) return;
  for (let i = 0; i < 22; i++) {
    const side = i % 2 ? 1 : -1, px = x + side * Math.sqrt(age) * far * (0.3 + hash(i, 84) * 0.7);
    const size = Math.round((2 + hash(i, 85) * 4) * (1 - age * 0.6));
    ctx.globalAlpha = 0.5 * (1 - age);
    ctx.fillStyle = i % 3 ? color : '#ffffff';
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
    if (flown < 0.5) { // a frozen star opens where he took off
      ctx.globalAlpha = 1 - flown * 2;
      snowflake(ctx, fromX, fromY - 14, 34 * Math.sqrt(flown * 2), flown * 2);
      ctx.globalAlpha = 1;
    }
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
      snowflake(ctx, x, y - 24, 56 * Math.sqrt(bloom), age * 0.7);
      snowflake(ctx, x, y - 24, 30 * Math.sqrt(bloom), 0.5 - age * 1.4);
      ctx.globalAlpha = 1;
    }
    if (age < BREAK) {
      spikes(ctx, BIG_SPIKES, x, y, Math.min(1, age / 0.14), time);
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
  for (let dx = -15; dx <= 14; dx++) {
    const deep = 1 + Math.round(hash(dx, 83) * 2.4 * (1 - Math.abs(dx + 0.5) / 15.5));
    for (let i = 0; i < deep; i++) {
      ctx.fillStyle = i ? '#8fdcff' : '#f4fdff';
      ctx.fillRect(x + dx, y + i, 1, 1);
    }
  }
  for (const [dx, long] of [[-12, 4], [-8, 8], [-3, 12], [1, 7], [5, 10], [10, 5]]) { // icicles under the branch
    for (let i = 0; i < long; i++) {
      const wide = i < long * 0.3 ? 3 : i < long * 0.65 ? 2 : 1;
      ctx.fillStyle = '#4aa6ea';
      ctx.fillRect(x + dx, y + 3 + i, wide, 1);
      ctx.fillStyle = i < long / 2 ? '#f4fdff' : '#b9efff';
      ctx.fillRect(x + dx, y + 3 + i, 1, 1);
    }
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

// Nova Android: he kneels while energy pours into the reactor, then it goes off like a bomb. He
// rides the blast up on two jets and wings of light, past the branch, and then cuts the engines
// and slams down on it fist first. art.js moves him that way, for skins with `thuds`.
export const CUT = 0.7;                                          // how far into a jump the engines stop
const PLASMA = ['#6e0f08', '#f23a16', '#ffa033', '#ffffff'];     // from the cool edge to the hot middle
const WHITE_HOT = ['#ff7a1f', '#ffd98a', '#ffffff', '#ffffff'];
const RUBBLE = ['#060d22', '#2c3f6e', '#8aa5cc', '#ffa033'];
// Lightning from one point to another, which jumps to a new shape 20 times a second.
function bolt(ctx, x0, y0, x1, y1, seed, time, wild = 9) {
  const jump = Math.floor(time / 50), parts = 5;
  const at = (i, shift) => (i % parts ? (hash(seed * 13 + i, jump + shift) - 0.5) * wild : 0);
  for (const [color, down] of [['#f23a16', 1], ['#fff0c2', 0]]) {
    ctx.fillStyle = color;
    for (let i = 0; i < parts; i++) {
      pixelLine(ctx, mix(x0, x1, i / parts) + at(i, 0), mix(y0, y1, i / parts) + at(i, 500) + down,
        mix(x0, x1, (i + 1) / parts) + at(i + 1, 0), mix(y0, y1, (i + 1) / parts) + at(i + 1, 500) + down);
    }
  }
}
// Broken pieces thrown up from the ground, `age` seconds ago.
function rubble(ctx, x, y, age, count, wide, seed) {
  for (let i = 0; i < count; i++) {
    const left = 1 - age / (0.7 + hash(i, seed) * 0.6);
    if (age < 0 || left <= 0) continue;
    const px = x + (hash(i, seed + 1) - 0.5) * 20 + (i / (count - 1) - 0.5) * 2 * wide * age;
    const py = y - (60 + hash(i, seed + 2) * 85) * age + 170 * age * age;
    const size = i % 3 ? 2 : 3;
    ctx.fillStyle = RUBBLE[i % 4];
    ctx.fillRect(Math.round(px), Math.round(py), size, size);
    ctx.fillStyle = '#dff2ff'; // lit from above
    ctx.fillRect(Math.round(px), Math.round(py), size - 1, 1);
  }
}
// A diamond racing outwards over the ground, with a bright edge.
function shockwave(ctx, x, y, age, far) {
  if (age < 0 || age >= 1) return;
  const wide = 10 + Math.sqrt(age) * far;
  ctx.globalAlpha = 1 - age;
  for (const [shrink, color] of [[0.84, '#f23a16'], [0.92, '#ffa033'], [1, '#ffffff']]) {
    ctx.fillStyle = color;
    for (const down of [0, 1]) diamond(ctx, x, y + down, wide * shrink, wide * shrink * 0.22);
  }
  ctx.globalAlpha = 1;
}
function diamond(ctx, x, y, wide, deep) {
  for (const side of [-1, 1]) for (const up of [-1, 1]) pixelLine(ctx, x + side * wide, y, x, y + up * deep);
}
// One wing is three blades of hard light, the top one longest so they make a sharp V.
// `open` goes from 0 (swept up) to 1 (spread wide).
const BLADES = [[1.05, 0.6, 45], [0.62, 0.14, 33], [0.18, -0.35, 20]]; // angle swept up, angle spread, length
function wings(ctx, x, y, open, time) {
  for (const side of [-1, 1]) {
    glow(ctx, x + side * 19, y - 12, 22, '#6e0f08', 0.9);
    BLADES.forEach(([swept, spread, long], blade) => {
      const angle = mix(swept, spread, open), cos = Math.cos(angle), sin = Math.sin(angle), wide = 8 - blade * 1.5;
      // `out` runs along the blade and `down` across it, towards its back edge.
      const dot = (out, down, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x + side * (6 + cos * out + sin * down)), Math.round(y + blade * 3 - sin * out + cos * down), 2, 1); // 2 wide, or a slanted blade has holes
      };
      for (let out = 3; out < long; out++) {
        const plate = out % 11, thick = Math.min(wide, (long - out) / 3, 2 + out / 2) - (plate > 8 ? (plate - 8) * 0.8 : 0); // each plate ends in a notch
        const lit = (((out - time / 28 + blade * 12) % 60) + 60) % 60 < 5; // light runs out along the blade
        for (let down = 0; down <= thick; down++) {
          const edge = !down, back = down > thick - 1, circuit = down === Math.round(thick / 2) && thick > 3;
          dot(out, down, plate > 9 && !edge ? '#4a0805' : lit ? '#ffffff' : edge ? '#ffe9a8' : circuit ? '#ffd060' : back ? '#8f120a' : down < thick * 0.5 ? '#ff7a1a' : '#ef2f12');
        }
      }
      const spark = cycle(time, 900, blade * 2 + side); // falls off the tip
      ctx.globalAlpha = 1 - spark;
      dot(long - 1 - spark * 3, spark * 12, '#ffd98a');
      ctx.globalAlpha = 1;
      glow(ctx, x + side * (6 + cos * long), y + blade * 3 - sin * long, 4, '#ffa033', 0.7 + Math.sin(time / 160 + blade) * 0.3);
    });
  }
}
function jet(ctx, x, y, long, time) {
  for (let i = 0; i < long; i++) {
    const part = i / long, half = Math.max(0, Math.round((1 - part) * 3 + noise(i / 3, time / 40) * 1.6 - 0.6));
    const diamond = Math.floor(i - time / 30) % 8 === 0; // the bright knots in a rocket's flame
    ctx.fillStyle = PLASMA[part < 0.45 ? 2 : part < 0.75 ? 1 : 0];
    ctx.fillRect(x - half, y + i, half * 2 + 1, 1);
    if (part > 0.7) continue;
    ctx.fillStyle = '#ffffff';
    const core = diamond ? half : half >> 1;
    ctx.fillRect(x - core, y + i, core * 2 + 1, 1);
  }
}
const NOVA_COLORS = {
  k: '#060d22', W: '#ffffff', w: '#cfe0f7', v: '#8aa5cc', C: '#7cc8ff', B: '#2f86f0', b: '#1a4fb8', d: '#0f2a6b',
  p: '#ff6a1a', g: '#ffa02e', E: '#fff3c4', // the energy: the armour is blue and white, and everything that glows is orange-red
};
const NOVA_ECHO = Object.fromEntries(Object.keys(NOVA_COLORS).map((letter) => [letter, '#ff6a1a']));
function leapNova(ctx, { x, y, fromX, fromY, charge, t, flown, time, rows, flip }, front) {
  if (!t) { // charging up
    const core = y - 9;
    if (!front) {
      glow(ctx, x, y, 42 * charge, '#e0330f', 1);
      // A launch pad of light: diamonds close in on him, with beams standing on the corners.
      for (let i = 0; i < 3; i++) {
        const size = 1 - (time / 500 + i / 3) % 1;
        ctx.fillStyle = i ? '#ffa033' : '#ffffff';
        diamond(ctx, x, y, (10 + 24 * size) * charge, (3 + 6 * size) * charge);
      }
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#ff7a1f';
      for (const [dx, dy] of [[-34, 0], [-17, -4], [17, -4], [34, 0], [-17, 4], [17, 4]]) {
        const tall = Math.round((dx % 34 ? 24 : 38) * charge);
        ctx.fillRect(Math.round(x + dx * charge), Math.round(y + dy * charge) - tall, 1, tall);
      }
      ctx.globalAlpha = 1;
      return;
    }
    for (let i = 0; i < 26; i++) { // streaks are pulled into the reactor
      const near = (charge * 1.7 + hash(i, 96)) % 1, angle = hash(i, 97) * Math.PI * 2, far = (1 - near) * 46;
      ctx.fillStyle = i % 3 ? '#ffa033' : '#ffffff';
      pixelLine(ctx, x + Math.cos(angle) * (far + 3), core + Math.sin(angle) * (far + 3), x + Math.cos(angle) * (far + 9), core + Math.sin(angle) * (far + 9));
    }
    for (let i = 0; i < 4; i++) if (charge > 0.3) bolt(ctx, x, core, x + (i - 1.5) * 17, y, i, time, 10);
    glow(ctx, x, core, 6 + charge * 12, '#ff7a1f', 1);
    return;
  }

  const cut = clamp((t - CUT) / (1 - CUT), 0, 1), middle = y - 19;
  if (!front) {
    // The blast: one huge fireball, a white-hot one inside it, and two more that go off beside it.
    if (flown < 0.16) glow(ctx, fromX, fromY - 12, 90, '#ffe2b0', 1 - flown / 0.16);
    glow(ctx, fromX, fromY - 8, 64, '#e0330f', clamp(1 - flown / 0.7, 0, 1));
    explosion(ctx, fromX - 27, fromY - 5, (flown - 0.1) / 0.5, 18, time, PLASMA);
    explosion(ctx, fromX + 27, fromY - 5, (flown - 0.16) / 0.5, 18, time + 90, PLASMA);
    explosion(ctx, fromX, fromY - 10, flown / 0.72, 42, time, PLASMA);
    explosion(ctx, fromX, fromY - 8, flown / 0.36, 24, time, WHITE_HOT);
    shockwave(ctx, fromX, fromY, flown / 0.5, 74);
    shockwave(ctx, fromX, fromY, (flown - 0.12) / 0.5, 56);

    // The column of fire he leaves behind, with knots of light running down it.
    const tall = Math.min(fromY - y, 210), fade = clamp(1 - flown / 0.75, 0, 1);
    for (let i = 0; i < tall * (fade > 0); i++) {
      const half = (3 + noise(i / 6, time / 60) * 5 + (i % 18 < 5 ? 2 : 0)) * fade;
      const px = mix(x, fromX, i / Math.max(1, fromY - y)) + (noise(i / 9 + 30, time / 90) - 0.5) * 5;
      ctx.fillStyle = i % 18 < 5 ? '#ffa033' : '#f23a16';
      ctx.fillRect(Math.round(px - half), y + i, Math.round(half * 2), 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(px - half * 0.3), y + i, Math.round(half * 0.6), 1);
    }
    for (const start of [0.1, 0.24, 0.38]) { // arrowheads of air where he breaks the sound barrier
      const age = (flown - start) / 0.35;
      if (age < 0 || age >= 1) continue;
      ctx.globalAlpha = 1 - age;
      ctx.fillStyle = '#ffe6c4';
      for (const side of [-1, 1]) for (const down of [0, 1, 3]) {
        pixelLine(ctx, x, y - 14 + age * 46 + down, x + side * (9 + age * 27), y - 4 + age * 60 + down);
      }
      ctx.globalAlpha = 1;
    }
    glow(ctx, x, middle, 40, '#e0330f', 1);
    wings(ctx, x, middle, mix(AT_REST, 1, Math.min(1, t * 4)) * (1 - cut), time);
    for (let i = 3; i > 0; i--) { // pictures of himself that lag behind, above him once he drops
      ctx.globalAlpha = 0.5 - i * 0.12;
      drawSprite(ctx, rows, x, Math.round(y + i * (cut ? -13 * cut : 12 * (1 - t))), NOVA_ECHO, flip);
    }
    ctx.globalAlpha = 1;
    return;
  }

  rubble(ctx, fromX, fromY, flown, 20, 85, 98);
  if (flown < 0.42) for (let i = 0; i < 6; i++) { // lightning bursts out of the fireball
    const angle = Math.PI * (0.05 + 0.18 * i);
    bolt(ctx, fromX, fromY - 8, fromX + Math.cos(angle) * 52, fromY - 8 - Math.sin(angle) * 40, i + 10, time, 16);
  }
  if (!cut) {
    const long = Math.round(18 + 14 * (1 - t) + Math.sin(time / 25) * 3);
    for (const side of [-5, 4]) jet(ctx, x + side, y - 1, long, time + side * 40);
    return;
  }
  // Falling like a spear: a wedge of hot air under him, and streaks rushing past.
  for (let dx = -19; dx <= 19; dx++) {
    const py = Math.round(y + 8 - Math.abs(dx) / 19 * 28), thick = Math.round((1 - Math.abs(dx) / 24) * 6 * cut);
    for (let i = 0; i < thick; i++) {
      ctx.fillStyle = PLASMA[clamp(3 - Math.floor(i / 1.5), 0, 3)];
      ctx.fillRect(x + dx, py - i, 1, 1);
    }
    const tail = Math.round(noise(dx / 2 + 60, time / 45) * 26 * cut);
    if (Math.abs(dx) < 12) continue;
    ctx.fillStyle = dx % 2 ? '#f23a16' : '#ffa033';
    ctx.fillRect(x + dx, py - 5 - tail, 1, tail);
  }
  for (let i = 0; i < 12; i++) {
    const px = x + (hash(i, 99) - 0.5) * 58, long = 10 + hash(i, 100) * 18;
    ctx.fillStyle = i % 3 ? '#ffa033' : '#ffffff';
    ctx.fillRect(Math.round(px), Math.round(y - 12 - ((hash(i, 101) + time / 160) % 1) * 46), 1, Math.round(long * cut));
  }
}
function landNova(ctx, x, y, age, time, front) {
  if (!front) {
    if (age < 0.14) glow(ctx, x, y - 10, 95, '#ffe2b0', 1 - age / 0.14); // the flash
    glow(ctx, x, y - 6, 62, '#e0330f', clamp(1 - age / 0.9, 0, 1));
    if (age < 0.3) { // the streak he came down in, thinning out
      const half = Math.round(15 * (1 - age / 0.3));
      for (const [share, color, alpha] of [[1, '#f23a16', 0.45], [0.6, '#ffa033', 0.6], [0.25, '#ffffff', 0.9]]) {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x - half * share), y - 130, Math.round(half * share * 2), 130);
      }
      ctx.globalAlpha = 1;
    }
    explosion(ctx, x - 23, y - 3, (age - 0.04) / 0.5, 20, time, PLASMA);
    explosion(ctx, x + 23, y - 3, (age - 0.04) / 0.5, 20, time + 70, PLASMA);
    explosion(ctx, x, y - 5, age / 0.55, 32, time, PLASMA);
    // A bunker of armoured glass with slanted walls flickers on around him, and goes out from the top down.
    const on = clamp((age - 0.16) / 0.16, 0, 1), off = clamp((age - 0.75) / 0.5, 0, 1);
    if (on && off < 1) {
      const size = 36 * on;
      for (let dy = 0; dy < size * (1 - off); dy++) {
        const half = size - Math.max(0, dy - size * 0.35) * 1.1, row = Math.floor(dy / 6);
        for (let dx = -Math.round(half); dx <= half; dx++) {
          const edge = half - Math.abs(dx) < 2 || dy > size - 2;
          const seam = dy % 6 === 0 || (dx + 200 + (row % 2) * 5) % 10 === 0;
          const lit = hash(Math.floor((dx + 200 + (row % 2) * 5) / 10), row + Math.floor(time / 130)) < 0.16;
          if (!edge && !seam && !lit) continue;
          ctx.globalAlpha = edge ? 0.9 : seam ? 0.4 : 0.25;
          ctx.fillStyle = edge ? '#ffd98a' : '#ff7a1f';
          ctx.fillRect(Math.round(x) + dx, y - dy, 1, 1);
        }
      }
      ctx.globalAlpha = 1;
    }
    return;
  }
  shockwave(ctx, x, y, age / 0.55, 92);
  shockwave(ctx, x, y, (age - 0.1) / 0.6, 70);
  shockwave(ctx, x, y, (age - 0.22) / 0.6, 48);
  mist(ctx, x, y, age / 1.1, 70, '#ffc38a'); // dust rolls away
  rubble(ctx, x, y, age, 26, 95, 102);
  if (age < 0.7) { // lightning crawls out over the ground
    for (const side of [-1, 1]) {
      bolt(ctx, x + side * 8, y, x + side * (24 + age * 40), y + 1, side + 30, time, 8);
      if (age < 0.4) bolt(ctx, x + side * 6, y - 4, x + side * (30 + age * 30), y - 24, side + 40, time, 14);
    }
  }
  if (age > 0.55) { // steam hisses out of the shoulders as he stands up
    for (let i = 0; i < 16; i++) {
      const side = i % 2 ? 1 : -1, part = (age - 0.55 - hash(i, 105) * 0.35) / 0.6;
      if (part < 0 || part > 1) continue;
      const size = 1 + Math.round(part * 3);
      ctx.globalAlpha = 0.7 * (1 - part);
      ctx.fillStyle = i % 3 ? '#dff2ff' : '#9fc8ee';
      ctx.fillRect(Math.round(x + side * (10 + part * 20)), Math.round(y - 18 - part * (8 + hash(i, 106) * 12)), size, size);
    }
    ctx.globalAlpha = 1;
  }
}
// A dent with light still glowing in its cracks.
function crater(ctx, x, y) {
  glow(ctx, x, y + 2, 14, '#e0330f', 0.6);
  for (let dx = -11; dx <= 10; dx++) {
    const deep = Math.round(2.6 * (1 - ((dx + 0.5) / 11.5) ** 2) + hash(dx, 107));
    for (let i = 0; i < deep; i++) {
      ctx.fillStyle = i ? '#2a0a06' : '#140403';
      ctx.fillRect(x + dx, y + i, 1, 1);
    }
  }
  for (const [from, lean, long] of [[-8, -1, 5], [-4, -0.5, 8], [0, 0.3, 10], [4, 0.6, 7], [8, 1, 5]]) {
    for (let i = 0; i < long; i++) {
      ctx.fillStyle = i < 2 ? '#ffffff' : i < long * 0.6 ? '#ffa033' : '#f23a16';
      ctx.fillRect(Math.round(x + from + lean * i + (hash(i, from + 108) - 0.5) * 2), y + i, 1, 1);
    }
  }
}

// Golden Monk: a lotus of light opens under him and he sits down to pray. A giant see-through hand
// rises out of it, palm up, carries him to the next branch and sets him down.
const HAND_SIZE = [120, 80], SEAT = [52, 46], HAND_SCALE = 0.9; // the picture, and where in it he sits
const POSES = 5;                               // from flat to fingers curled up
const hands = [];
// Paints the hand once for each pose, as it is far too many pixels to work out in every frame.
// Every part is a line with a thickness at both ends.
function handPicture(pose) {
  if (hands[pose]) return hands[pose];
  const curl = pose / (POSES - 1), picture = hands[pose] = makeCanvas(...HAND_SIZE), pen = picture.getContext('2d');
  const finger = (x0, y0, r0, x1, y1, r1, x2, y2, r2) => // two joints; the tip rises as the finger curls
    [[x0, y0, r0, x1, y1 + 2 * curl, r1], [x1, y1 + 2 * curl, r1, x2 - 4 * curl, y2 + 7 * curl, r2]];
  const parts = [ // seen from the side and a little from above, the far side first
    ...finger(12, 2, 5.4, 33, 5, 5, 47, 9, 4),
    ...finger(16, -3, 5.8, 39, -2, 5.4, 55, 3, 4.3),
    ...finger(15, -9, 5.8, 36, -10, 5.4, 51, -6, 4.2),
    ...finger(10, -15, 5.4, 28, -19, 4.8, 41, -16, 3.8), // little finger
    [-25, -4, 9, 8, -8, 13.5], [-16, 0, 7.5, 8, 0, 8], // the palm, thinner at the heel
    // The thumb: a fleshy base that grows out of the palm, a slimmer middle, and a tip that bends back.
    [-13, -1, 9.5, -24, 5, 7.6], [-24, 5, 7.6, -30, 13, 5.8], [-30, 13, 5.8, -34 + 2 * curl, 21, 6], [-34 + 2 * curl, 21, 6, -38 + 4 * curl, 27, 5],
  ];
  const group = (i) => (i < 8 ? i >> 1 : 4); // the palm and the thumb are one piece
  const place = (px, py) => { // how deep inside the hand a point is, in which part, and which way its surface faces
    let deep = -99, own = -99, part = -1, nx = 0, ny = 0;
    parts.forEach(([x0, y0, r0, x1, y1, r1], i) => {
      const dx = x1 - x0, dy = y1 - y0, along = clamp(((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      const ox = px - x0 - dx * along, oy = py - y0 - dy * along, r = mix(r0, r1, along), d = r - Math.hypot(ox, oy);
      deep = Math.max(deep, d);
      if (d <= 0 || (group(i) === group(part) && d < own)) return; // later parts lie on top
      [own, part, nx, ny] = [d, i, ...(i === 8 || i === 9 ? [(px + 4) / 36, (py + 6) / 15] : [ox / r, oy / r])]; // the palm is one smooth shape
    });
    return { deep, own, part: group(part), nx, ny };
  };
  const dot = (c, r, color, alpha) => { pen.globalAlpha = alpha; pen.fillStyle = color; pen.fillRect(c, r, 1, 1); };
  for (let r = 0; r < HAND_SIZE[1]; r++) {
    for (let c = 0; c < HAND_SIZE[0]; c++) {
      const px = (c - SEAT[0]) / HAND_SCALE, py = (SEAT[1] - r) / HAND_SCALE, { deep, own, part, nx, ny } = place(px, py);
      if (deep <= -6) continue;
      if (deep <= 0) { dot(c, r, '#ffae1a', 0.55 * (1 + deep / 6) ** 2); continue; } // the glow around it
      if (deep < 1.5) { dot(c, r, SPIRIT[3], 1); continue; }
      if (deep < 2.6) { dot(c, r, SPIRIT[2], 0.95); continue; }
      if (own < 1.2) { dot(c, r, '#140f1e', 0.75); continue; } // where one part lies over another
      const lit = ny * 0.45 - nx * 0.8 + (noise(px / 5 + 50, py / 5 + 50) - 0.5) * 0.35; // light from the left
      const crease = part === 4 && (Math.abs(py + 4 - Math.sin(px / 9) * 2) < 0.6 || Math.abs(Math.hypot((px + 22) * 0.7, py - 3) - 13) < 0.5);
      if (crease) dot(c, r, SPIRIT[2], 0.8);
      else if (lit > 0.52) dot(c, r, SPIRIT[2], 0.85);
      else if (lit > 0.28) dot(c, r, SPIRIT[1], 0.8);
      else if (lit < -0.6) dot(c, r, SPIRIT[0], 0.65);
      else dot(c, r, '#1a1c3c', 0.5); // dark glass, so the world shows through
    }
  }
  return picture;
}
function goldenHand(ctx, x, y, curl, alpha, side) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(Math.round(x), Math.round(y));
  if (side > 0) ctx.scale(-1, 1); // the fingers point to the trunk, or a phone's screen would cut them off
  ctx.drawImage(handPicture(Math.round(clamp(curl, 0, 1) * (POSES - 1))), -SEAT[0], -SEAT[1]);
  ctx.restore();
}
// One petal, see-through with a golden rim. `angle` 0 points right and a quarter turn points up.
function petal(ctx, x, y, angle, long, wide, alpha) {
  const cos = Math.cos(angle), sin = -Math.sin(angle);
  for (let i = 0; i <= long; i++) {
    const half = wide * Math.sin(Math.PI * (i / long) ** 0.8);
    for (let j = -Math.ceil(half); j <= half; j++) {
      const rim = Math.abs(j) > half - 1 || i > long - 2;
      ctx.globalAlpha = alpha * (rim ? 1 : 0.45);
      ctx.fillStyle = rim ? SPIRIT[3] : j < 0 ? SPIRIT[2] : SPIRIT[1];
      ctx.fillRect(Math.round(x + cos * i - sin * j), Math.round(y + sin * i + cos * j), 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}
// Half a lotus on the ground. `open` goes from 0 (a closed bud) to 1.
function lotus(ctx, x, y, open, size, alpha, front) {
  for (const [spread, long] of front ? [[0.95, 0.8], [0.6, 0.62], [0.22, 0.55]] : [[1.05, 1], [0.72, 1.1], [0.36, 1.2], [0, 1.25]]) {
    for (const side of spread ? [-1, 1] : [1]) petal(ctx, x, y, Math.PI / 2 - side * spread * open * 1.4, size * long, size * 0.2, alpha);
  }
}
// Loose petals and sparks thrown up from the ground, which then float down.
function petals(ctx, x, y, age, count, wide, seed) {
  for (let i = 0; i < count; i++) {
    const part = age / (0.9 + hash(i, seed) * 0.7);
    if (age < 0 || part >= 1) continue;
    const out = (i / (count - 1) - 0.5) * 2 * wide * (1 - (1 - part) ** 2), up = Math.sin(Math.PI * Math.min(1, part * 0.9)) * (16 + hash(i, seed + 1) * 40);
    const px = Math.round(x + out + Math.sin(part * 9 + i) * 3), py = Math.round(y - up), turned = Math.floor(part * 10 + i) % 2;
    ctx.globalAlpha = Math.min(1, (1 - part) * 2);
    ctx.fillStyle = SPIRIT[1 + i % 3];
    ctx.fillRect(px, py, turned ? 2 : 3, turned ? 3 : 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px, py, 1, 1);
  }
  ctx.globalAlpha = 1;
}
function leapMonk(ctx, { x, y, fromX, fromY, charge, t, flown, time, side }, front) {
  if (!t) {
    if (front) { lotus(ctx, x, y + 2, charge, 13, 0.8 - charge * 0.5, true); return; }
    glow(ctx, x, y - 8, 50 * charge, '#c87808', 0.9);
    lotus(ctx, x, y + 1, charge, 24, 1 - charge * 0.5, false);
    goldenHand(ctx, x, y + (1 - charge) * 34, 0, charge, side); // it rises out of the lotus
    return;
  }
  const curl = Math.sin(Math.PI * Math.min(1, t * 1.05)) * 1.1, sway = Math.sin(time / 200) * 1.2;
  if (front) {
    petals(ctx, fromX, fromY, flown, 26, 70, 120);
    return;
  }
  glow(ctx, fromX, fromY - 6, 60, '#d98a12', clamp(1 - flown / 0.5, 0, 1));
  if (flown < 0.5) {
    lotus(ctx, fromX, fromY + 1, 1, 24 + flown * 30, 0.6 * (1 - flown / 0.5), false);
    ctx.globalAlpha = 1 - flown / 0.5;
    ctx.fillStyle = SPIRIT[3];
    ellipse(ctx, fromX, fromY, 14 + flown * 120, 3 + flown * 22, 110, 2);
    ctx.globalAlpha = 1;
  }
  // Four ribbons of light stream down from the hand and weave through each other.
  const tall = Math.min(fromY - y, 190), fade = clamp(1.15 - t, 0, 1);
  for (let i = 18; i < tall; i += 2) {
    const part = i / tall, middle = mix(x, fromX, i / Math.max(1, fromY - y));
    ctx.globalAlpha = (1 - part) * fade;
    for (let strand = 0; strand < 4; strand++) {
      ctx.fillStyle = SPIRIT[strand % 2 ? 2 : 3];
      ctx.fillRect(Math.round(middle + Math.sin(i / 13 - time / 130 + strand * 1.57) * (13 - part * 6)), y + i, 2, 2);
    }
  }
  glow(ctx, x, y - 14, 58, '#c87808', 0.8);
  goldenHand(ctx, x, y + 15 + 12 * (1 - t), curl, 0.28 * (1 - t), side); // a fainter one lags behind
  goldenHand(ctx, x, y + sway, curl, 1, side);
}
function landMonk(ctx, x, y, age, time, front, side) {
  const left = clamp(1 - age / 0.75, 0, 1), open = clamp(age / 0.35, 0, 1), gone = clamp((age - 0.7) / 0.7, 0, 1);
  if (front) {
    lotus(ctx, x, y + 4, open, 14, 0.85 * (1 - gone), true);
    petals(ctx, x, y - 2, age, 30, 62, 130);
    return;
  }
  if (age < 0.16) glow(ctx, x, y - 12, 85, '#ffe9a8', 1 - age / 0.16);
  glow(ctx, x, y - 8, 60, '#c87808', clamp(1.1 - age, 0, 1));
  for (let i = 0; i < 9; i++) { // rays of light fan out above him
    const angle = Math.PI * (0.1 + 0.1 * i), long = 34 + open * 34 + (i % 2) * 12;
    ctx.globalAlpha = 0.5 * (1 - gone) * (i % 2 ? 1 : 0.6);
    ctx.fillStyle = SPIRIT[i % 2 ? 3 : 2];
    pixelLine(ctx, x + Math.cos(angle) * 28, y - 16 - Math.sin(angle) * 28, x + Math.cos(angle) * long, y - 16 - Math.sin(angle) * long);
  }
  for (const start of [0, 0.16, 0.32]) { // like the waves of a temple bell
    const ring = (age - start) / 0.75;
    if (ring < 0 || ring >= 1) continue;
    ctx.globalAlpha = 1 - ring;
    ctx.fillStyle = SPIRIT[start ? 2 : 3];
    ellipse(ctx, x, y, 12 + Math.sqrt(ring) * 66, 3 + Math.sqrt(ring) * 12, 150, 2);
  }
  ctx.globalAlpha = 1;
  if (left) goldenHand(ctx, x, y + age * 22, 0, left, side); // the hand sinks away and fades
  lotus(ctx, x, y + 1, open, 26, 1 - gone, false);
}
// A small lotus of light keeps glowing where he landed.
function blessing(ctx, x, y) {
  glow(ctx, x, y, 14, '#c87808', 0.6);
  lotus(ctx, x, y + 2, 1, 8, 0.9, false);
}

// Blossom Kitsune: he crouches with a hand on his sword while petals are drawn into the blade. Then he
// draws it, and cuts of light cross the sky on his way up with all nine tails behind him. Where he lands the last cut splits the air, a
// pink moon comes up, and a cherry tree blooms behind him and loses all its petals.
// A cut: part of a circle that is thickest in the middle. `grown` goes from 0 to 1 as the blade passes.
function crescent(ctx, x, y, radius, turn, thick, grown) {
  const steps = Math.ceil(radius * 2.8);
  for (let i = 0; i < steps * grown; i++) {
    const bend = (i / steps - 0.5) * 2.6, wide = thick * Math.cos(bend * 1.2) ** 1.5 || 0;
    for (let j = 0; j <= wide; j++) {
      ctx.fillStyle = BLOSSOM[j < 1.5 ? 3 : j < wide * 0.5 ? 2 : 1];
      ctx.fillRect(Math.round(x + Math.cos(bend + turn) * (radius - j)), Math.round(y + Math.sin(bend + turn) * (radius - j)), 2, 1);
    }
  }
}
// Petals thrown out from a point, which then drift down.
function petalStorm(ctx, x, y, age, count, wide, high, seed) {
  for (let i = 0; i < count; i++) {
    const part = age / (0.9 + hash(i, seed) * 0.7);
    if (age < 0 || part >= 1) continue;
    const out = (hash(i, seed + 1) - 0.5) * 2 * wide * (1 - (1 - part) ** 3), up = hash(i, seed + 2) * high * (1 - (1 - part) ** 3) - part * part * 30;
    ctx.globalAlpha = Math.min(1, (1 - part) * 3);
    onePetal(ctx, x + out + Math.sin(part * 10 + i) * 4, y - up, Math.floor(part * 12 + i) % 2, i);
  }
  ctx.globalAlpha = 1;
}
const KITSUNE_ECHO = Object.fromEntries([...'kWwrEpPhHdDfFiImMgsqQz'].map((letter) => [letter, '#ff5c98']));
function katana(ctx, x, y, angle, long) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  for (const [from, to, down, color] of [[-6, 0, 0, '#c2245f'], [-6, 0, 1, '#1c0a1a'], [0, long, 1, '#ff9dc2'], [0, long - 1, 0, '#ffffff']]) {
    ctx.fillStyle = color;
    pixelLine(ctx, x + cos * from, y + sin * from + down, x + cos * to, y + sin * to + down);
  }
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
}
function leapKitsune(ctx, { x, y, fromX, fromY, charge, t, flown, time, rows, flip, side }, front) {
  const way = flip ? -1 : 1;
  if (!t) {
    if (!front) {
      glow(ctx, x, y - 12, 54 * charge, '#f0508c', 0.9);
      foxTails(ctx, x, y - 8, 1 - charge * 0.45, time / 160); // they whip together
      return;
    }
    for (let i = 0; i < 24; i++) { // petals are sucked into the sword
      const near = (charge * 1.5 + hash(i, 147)) % 1, angle = hash(i, 148) * Math.PI * 2 + near * 3, far = (1 - near) * 44;
      onePetal(ctx, x - way * 12 + Math.cos(angle) * far, y - 12 + Math.sin(angle) * far * 0.7, i % 2, i);
    }
    ctx.fillStyle = '#ffffff';
    if (charge > 0.45) { // the blade clicks out of its sheath
      star(ctx, x - way * 12, y - 13, Math.round((charge - 0.45) * 16), '#ffffff');
      ctx.fillRect(Math.round(x - 60 * charge), y - 13, Math.round(120 * charge), 1);
    }
    return;
  }
  const tall = fromY - y, CUTS = 5;
  if (!front) {
    glow(ctx, fromX, fromY - 14, 60, '#f0508c', clamp(1 - flown / 0.4, 0, 1));
    const thin = clamp(1 - flown / 0.8, 0, 1); // the line he drew through the air
    for (const [wide, color] of [[7, BLOSSOM[1]], [4, BLOSSOM[2]], [1.5, BLOSSOM[3]]]) {
      const half = wide * thin;
      if (half < 0.4) continue;
      ctx.fillStyle = color;
      for (let i = 0; i < Math.min(tall, 230); i++) ctx.fillRect(Math.round(mix(x, fromX, i / Math.max(1, tall)) - half), y - 10 + i, Math.max(1, Math.round(half * 2)), 1);
    }
    foxTails(ctx, x, y - 14, 0.35 + t * 0.4, time / 90, 1); // all nine stream behind him
    for (let i = 3; i > 0; i--) {
      ctx.globalAlpha = 0.55 - i * 0.13;
      drawSprite(ctx, rows, x - way * i * 5, Math.round(y + i * 15 * (1 - t)), KITSUNE_ECHO, flip);
    }
    ctx.globalAlpha = 1;
  }
  for (let i = 0; i < CUTS; i++) { // cuts cross the sky as he passes, left and right in turn
    const age = (flown - i * 0.1) / 0.42, turn = (i % 2 ? Math.PI - 0.5 : -0.5) + i * 0.2;
    if ((i % 2 === 0) !== front || age < 0 || age >= 1) continue;
    const height = fromY - 16 - Math.min(tall, 230) * ((i + 0.5) / CUTS) ** 0.6;
    ctx.globalAlpha = Math.min(1, (1 - age) * 2);
    crescent(ctx, mix(fromX, x, (i + 1) / CUTS), height, 30 + i * 3 + age * 8, turn, 7 * (1 - age * 0.7), Math.min(1, age * 4));
  }
  ctx.globalAlpha = 1;
  if (!front) return;
  petalStorm(ctx, fromX, fromY - 6, flown, 34, 62, 60, 149);
  katana(ctx, x + way * 11, y - 33, side > 0 ? -0.9 : -2.2, 26);
  for (let i = 0; i < 16; i++) { // petals whirl around him
    const angle = i * 0.8 - time / 90;
    onePetal(ctx, x + Math.cos(angle) * (20 + i % 3 * 4), y - 14 + i * 3, i % 2, i);
  }
}
// The cherry tree: its branches as [x, y, x, y, thickness, when it grows] and its blossoms as [x, y, size, when].
const cherry = { limbs: [], blooms: [] };
(function grow(x, y, angle, long, depth, id) {
  const endX = x + Math.cos(angle) * long, endY = y - Math.sin(angle) * long * 0.85;
  cherry.limbs.push([x, y, endX, endY, 3.4 - depth * 0.75, depth * 0.17]);
  if (depth > 1) cherry.blooms.push([endX, endY, 6.5 + hash(id, 152) * 4, 0.5 + depth * 0.09 + hash(id, 153) * 0.15]);
  if (depth === 4) return;
  for (const way of [-1, 1]) grow(endX, endY, angle + way * (0.42 + hash(id, way + 154) * 0.3), long * 0.76, depth + 1, id * 2 + (way + 1) / 2);
})(0, 0, Math.PI / 2, 29, 0, 1);
function cherryTree(ctx, x, y, grown, bare) { // `bare` goes from 0 to 1 as the petals come off
  for (const [x0, y0, x1, y1, thick, from] of cherry.limbs) {
    const part = clamp((grown - from) / 0.2, 0, 1), steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * part);
    for (let i = 0; i <= steps && part; i++) {
      const at = i / steps * part, half = Math.max(0.5, thick * (1 - at * 0.3));
      ctx.fillStyle = '#2a0f22';
      ctx.fillRect(Math.round(x + mix(x0, x1, at) - half), Math.round(y + mix(y0, y1, at)), Math.round(half * 2) + 1, 1);
      ctx.fillStyle = '#7a3a55';
      ctx.fillRect(Math.round(x + mix(x0, x1, at) - half), Math.round(y + mix(y0, y1, at)), Math.max(1, Math.round(half * 0.7)), 1);
    }
  }
  const size = (r, from) => r * clamp((grown - from) / 0.2, 0, 1) * (1 - bare);
  for (const [bx, by, r, from] of cherry.blooms) if (size(r, from) > 1) disc(ctx, x + bx, y + by + 1, size(r, from) + 1, BLOSSOM[0]);
  for (const [bx, by, r, from] of cherry.blooms) if (size(r, from) > 1) disc(ctx, x + bx, y + by, size(r, from), BLOSSOM[1]);
  cherry.blooms.forEach(([bx, by, r, from], n) => {
    const now = size(r, from);
    if (now <= 1) return;
    disc(ctx, x + bx - now * 0.2, y + by - now * 0.3, now * 0.62, BLOSSOM[2]);
    for (let i = 0; i < 4; i++) { // single flowers catch the light
      ctx.fillStyle = i % 2 ? '#ffffff' : BLOSSOM[3];
      ctx.fillRect(Math.round(x + bx + (hash(n, i + 157) - 0.6) * now * 1.3), Math.round(y + by + (hash(n, i + 162) - 0.65) * now * 1.3), 2, 1);
    }
  });
}
function landKitsune(ctx, x, y, age, time, front, side) {
  if (!front) {
    const fade = clamp((1.6 - age) / 0.35, 0, 1), rise = 1 - (1 - clamp(age / 0.4, 0, 1)) ** 3;
    ctx.globalAlpha = fade;
    const moonY = Math.round(y - 12 - rise * 44); // a pink moon
    disc(ctx, x, moonY, 37, '#b02f68');
    disc(ctx, x, moonY, 35.5, '#ff9dc2');
    disc(ctx, x - 2, moonY - 2, 31, '#ffc4da');
    for (const [dx, dy, r] of [[-14, -10, 5], [10, 4, 7], [-6, 14, 4], [17, -15, 3]]) disc(ctx, x + dx, moonY + dy, r, '#ffaccb');
    cherryTree(ctx, x - side * 4, y + 1, clamp(age / 0.75, 0, 1) * 1.15, clamp((age - 0.95) / 0.5, 0, 1));
    ctx.globalAlpha = 1;
    glow(ctx, x, y - 10, 70, '#ffd3e2', clamp(1 - age / 0.2, 0, 1));
    return;
  }
  const split = clamp(1 - age / 0.35, 0, 1); // the last cut goes right across the screen
  if (split) {
    for (let i = -96; i <= 96; i++) {
      const half = 5 * split * Math.cos(i / 96 * Math.PI / 2), py = y - 17 - i * 0.22 * side;
      if (half < 0.4) continue;
      ctx.fillStyle = BLOSSOM[1];
      ctx.fillRect(x + i, Math.round(py - half), 1, Math.round(half * 2));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + i, Math.round(py - half * 0.5), 1, Math.max(1, Math.round(half)));
    }
  }
  for (const [from, turn] of [[0.06, -0.8], [0.16, Math.PI + 0.8], [0.26, -Math.PI / 2]]) {
    const part = (age - from) / 0.4;
    if (part < 0 || part >= 1) continue;
    ctx.globalAlpha = 1 - part;
    crescent(ctx, x, y - 15, 32 + part * 22, turn, 8 * (1 - part), Math.min(1, part * 5));
  }
  ctx.globalAlpha = 1;
  petalStorm(ctx, x, y - 8, age, 34, 80, 56, 167);
  for (let i = 0; i < 60; i++) { // the blossoms blow off the tree
    const part = (age - 0.85 - hash(i, 171) * 0.25) / 0.6, [bx, by] = cherry.blooms[i % cherry.blooms.length];
    if (part < 0 || part >= 1) continue;
    ctx.globalAlpha = Math.min(1, (1 - part) * 2);
    onePetal(ctx, x - side * 4 + bx + (hash(i, 172) - 0.5) * 12 - side * part * 34 + Math.sin(part * 8 + i) * 4, y + by + part * part * 46, Math.floor(part * 9 + i) % 2, i);
  }
  ctx.globalAlpha = 1;
}
// Fallen petals, and one twig that still blooms.
function blossoms(ctx, x, y) {
  glow(ctx, x, y, 14, '#f0508c', 0.5);
  for (let i = 0; i < 15; i++) {
    ctx.fillStyle = BLOSSOM[1 + i % 3];
    ctx.fillRect(Math.round(x + (i - 7) * 1.7), y + Math.round(hash(i, 173) * 3) - 1, 2, 1);
  }
  ctx.fillStyle = '#4a2036';
  pixelLine(ctx, x + 9, y, x + 13, y - 7);
  pixelLine(ctx, x + 11, y - 4, x + 15, y - 5);
  for (const [dx, dy] of [[13, -8], [16, -5], [10, -4]]) {
    ctx.fillStyle = BLOSSOM[2];
    ctx.fillRect(x + dx - 1, y + dy, 3, 1);
    ctx.fillRect(x + dx, y + dy - 1, 1, 3);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(x + dx, y + dy, 1, 1);
  }
}

// Tide Empress: the branch floods, and a whale made of sea water breaches under her and carries her up on
// its nose while a waterfall pours off it. It dives again as she lands, two great waves rise on both
// sides and curl over, and a coral reef grows out of the surf.
const WHALE = [86, 122]; // the picture. Its nose is in the middle of the top
let whalePicture = null, wavePicture = null;
function paintWhale() {
  whalePicture = makeCanvas(...WHALE);
  const pen = whalePicture.getContext('2d');
  const half = (v) => (v < 0 ? -1 : v < 34 ? 19 * Math.sqrt(1 - (1 - v / 34) ** 2.4) : mix(19, 2.6, clamp((v - 34) / 62, 0, 1) ** 0.85));
  const inside = (u, v) => { // how deep inside the whale a point is
    const body = half(v) - Math.abs(u);
    const far = Math.abs(u) - 13, finMiddle = 46 + far * 0.75, fin = far > 0 && far < 27 ? 6.5 * Math.sqrt(1 - (far / 27) ** 2) - Math.abs(v - finMiddle) : -9;
    const out = Math.abs(u), flukeMiddle = 101 + Math.abs(out - 13) * 0.35, fluke = out < 27 && v > 88 ? 6.8 * (1 - (out / 27) ** 1.6) + (out < 4 ? -2 : 0) - Math.abs(v - flukeMiddle) : -9;
    return [Math.max(v < 98 ? body : -9, fin, fluke), body];
  };
  for (let r = 0; r < WHALE[1]; r++) {
    for (let c = 0; c < WHALE[0]; c++) {
      const u = c - 42.5, v = r - 4, [deep, body] = inside(u, v);
      if (deep <= -2.4) continue;
      const put = (color, alpha) => { pen.globalAlpha = alpha; pen.fillStyle = color; pen.fillRect(c, r, 1, 1); };
      if (deep <= 0) { put(TIDE[2], 0.35); continue; }
      if (deep < 1.3) { put(TIDE[3], 1); continue; }
      if (deep < 2.4) { put(TIDE[2], 1); continue; }
      const belly = Math.abs(u) / Math.max(1, half(v)) < 0.6 && v > 10 && v < 74 && body > 2;
      const flow = noise(u / 5 + 40, v / 9 + 40);
      if (Math.abs(Math.abs(u) - 14.5) < 1.6 && Math.abs(v - 27) < 1.6) put(Math.abs(u) < 14.5 || v < 27 ? '#ffffff' : '#04202b', 1); // its eyes
      else if (Math.abs(Math.abs(u) - 14.5) < 3 && Math.abs(v - 27) < 3) put('#04202b', 0.9);
      else if (belly) put(Math.round(u + 60) % 4 === 0 && v < 58 ? TIDE[1] : u < -2 ? '#d8fff4' : '#8ff0e0', 0.92); // grooves in its throat
      else put(flow > 0.62 ? '#17b3b3' : flow < 0.3 ? TIDE[0] : u < 0 ? '#0f9aa6' : '#0a6f86', 0.88);
    }
  }
  pen.globalAlpha = 1;
}
// One curling wave, drawn as bands that follow its curve. It leans to the right.
function paintWave() {
  wavePicture = makeCanvas(64, 66);
  const pen = wavePicture.getContext('2d'), curve = [];
  for (let i = 0; i <= 90; i++) { // up the back, over the top, and around into the curl
    const part = i / 90;
    if (part < 0.45) curve.push([mix(12, 20, (part / 0.45) ** 2), mix(66, 30, part / 0.45), mix(17, 12, part / 0.45)]);
    else { const a = (part - 0.45) / 0.55, angle = Math.PI - a * 4, r = mix(16, 8, a); curve.push([36 + Math.cos(angle) * r, 29 - Math.sin(angle) * r * 0.95, mix(12, 2.5, a)]); }
  }
  for (let r = 0; r < 66; r++) {
    for (let c = 0; c < 64; c++) {
      let best = -99, across = 0, along = 0;
      curve.forEach(([cx, cy, thick], i) => {
        const d = thick - Math.hypot(c - cx, r - cy);
        if (d <= best) return;
        const [nx, ny] = curve[Math.min(90, i + 1)], [px, py] = curve[Math.max(0, i - 1)], long = Math.hypot(nx - px, ny - py) || 1;
        [best, along, across] = [d, i, ((c - cx) * (ny - py) - (r - cy) * (nx - px)) / long / thick]; // -1 on the outside, 1 inside
      });
      const foam = along > 40 && best > -3 && hash(c >> 1, r >> 1) < 0.3;
      if (best <= 0 && !foam) continue;
      const band = Math.floor((across + 1) * 3.6 + noise(c / 8, r / 8) * 0.8);
      pen.fillStyle = best <= 0 || best < 1.2 ? TIDE[3] : along > 66 ? (hash(c, r) < 0.6 ? TIDE[3] : '#b5f7ea')
        : best < 2.6 && across < 0 ? '#b5f7ea' : band % 2 ? (across > 0.2 ? TIDE[0] : TIDE[1]) : across > 0.2 ? '#0a6f86' : TIDE[2];
      pen.fillRect(c, r, 1, 1);
    }
  }
}
// Drops thrown up that fall back, `age` seconds after the splash.
function splash(ctx, x, y, age, count, wide, high, seed) {
  for (let i = 0; i < count; i++) {
    const speed = high * (1.4 + hash(i, seed) * 1.8), py = y - speed * age + 190 * age * age;
    if (age < 0 || py > y + 6 || age > 1.3) continue;
    const px = x + (hash(i, seed + 1) - 0.5) * 2 * wide * (0.2 + age), falling = speed < 380 * age;
    ctx.fillStyle = TIDE[i % 4 ? 2 + i % 2 : 1];
    ctx.fillRect(Math.round(px), Math.round(py), i % 3 ? 1 : 2, falling ? 3 : 2);
  }
}
function tidePool(ctx, x, y, open, time, front) {
  const wide = 34 * open, deep = 6.5 * open;
  if (open <= 0) return;
  if (!front) for (let dy = -Math.floor(deep); dy <= deep; dy++) {
    const half = Math.round(wide * Math.sqrt(1 - (dy / deep) ** 2));
    ctx.fillStyle = dy < -deep * 0.3 ? TIDE[0] : dy < deep * 0.4 ? '#0a6f86' : TIDE[1];
    ctx.fillRect(x - half, y + dy, half * 2, 1);
  }
  for (let i = 0; i < 90; i++) {
    const angle = (i / 90) * Math.PI * 2;
    if (Math.sin(angle) > 0 !== front) continue;
    ctx.fillStyle = noise(i / 3, time / 130) > 0.5 ? TIDE[3] : TIDE[2];
    ctx.fillRect(Math.round(x + Math.cos(angle) * wide), Math.round(y + Math.sin(angle) * deep), 2, 1 + (noise(i / 4 + 9, time / 110) * 2.6 | 0));
  }
}
function leapEmpress(ctx, { x, y, fromX, fromY, charge, t, flown, time }, front) {
  if (!whalePicture) paintWhale();
  if (!t) {
    tidePool(ctx, x, y, Math.min(1, charge * 1.6), time, front);
    if (!front) glow(ctx, x, y - 4, 56 * charge, '#17b3b3', 1);
    for (let i = 0; i < 14; i++) { // the water rises in jets all around her
      const angle = (i / 14) * Math.PI * 2 + 0.2, tall = Math.round((16 + hash(i, 174) * 22) * charge ** 2 * (0.8 + Math.sin(time / 60 + i) * 0.2));
      if (Math.sin(angle) > 0 !== front) continue;
      const px = Math.round(x + Math.cos(angle) * 29), py = Math.round(y + Math.sin(angle) * 5);
      ctx.fillStyle = TIDE[1];
      ctx.fillRect(px - 1, py - tall, 4, tall);
      ctx.fillStyle = TIDE[2];
      ctx.fillRect(px, py - tall, 2, tall);
      ctx.fillStyle = TIDE[3];
      ctx.fillRect(px - 1, py - tall - 1, 4, 2);
    }
    return;
  }
  const nose = y - 3, gone = clamp(1 - flown / 0.9, 0, 1);
  if (front) {
    tidePool(ctx, fromX, fromY, gone, time, true);
    splash(ctx, fromX, fromY, flown, 46, 56, 70, 175);
    for (const side of [-1, 1]) { // water streams off the whale's nose
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = i % 5 ? TIDE[2] : TIDE[3];
        ctx.fillRect(Math.round(x + side * (7 + Math.sqrt(i) * 3.1 + Math.sin(time / 40 + i) * 0.8)), nose + 1 + Math.round(i * i * 0.07), 2, 2);
      }
    }
    return;
  }
  glow(ctx, x, y + 34, 70, '#0d8f9b', 0.9);
  const from = nose + 70, tall = Math.min(fromY - from, 200); // the sea follows it up
  for (let i = 0; i < tall; i++) {
    const part = i / tall, half = mix(7, 20, part) * gone + noise(i / 6, time / 70) * 5 * gone, middle = mix(x, fromX, i / Math.max(1, fromY - from));
    if (half < 1) continue;
    for (const [share, color] of [[1, TIDE[2]], [0.8, TIDE[1]], [0.45, '#0a6f86']]) {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(middle - half * share), from + i, Math.round(half * share * 2), 1);
    }
    ctx.fillStyle = TIDE[3];
    for (let k = 0; k < 3; k++) if ((i + Math.floor(time / 9) + k * 13) % 31 < 9) ctx.fillRect(Math.round(middle + (hash(k, 178) - 0.5) * half * 1.7), from + i, 1, 1); // streaks
  }
  tidePool(ctx, fromX, fromY, gone, time, false);
  const sway = Math.round(Math.sin(time / 130) * 1.5), shown = clamp(fromY + 4 - nose, 0, WHALE[1]); // the rest is still under water
  if (shown) ctx.drawImage(whalePicture, 0, 0, WHALE[0], shown, x - 43 + sway, nose - 4, WHALE[0], shown);
  for (let k = 0; k < 5; k++) { // rings of spray around it
    const part = cycle(time, 420, k + 20);
    ctx.globalAlpha = 1 - part;
    ctx.fillStyle = TIDE[3];
    ellipse(ctx, x, nose + 10 + part * 78, 20 + part * 12, 4 + part * 3, 34, 2);
  }
  ctx.globalAlpha = 1;
}
// Branching coral. `grown` goes from 0 to 1.
function coral(ctx, x, y, tall, lean, grown, colors) {
  const twig = (x0, y0, angle, long, depth) => {
    const size = long * clamp(grown * 4 - depth, 0, 1);
    if (size < 1) return;
    const x1 = x0 + Math.cos(angle) * size, y1 = y0 - Math.sin(angle) * size;
    for (let wide = 2 - Math.min(2, depth); wide >= 0; wide--) {
      ctx.fillStyle = colors[wide ? 0 : 1];
      pixelLine(ctx, x0 + wide, y0, x1 + wide, y1);
    }
    if (depth === 3) { ctx.fillStyle = '#fff4e6'; ctx.fillRect(Math.round(x1), Math.round(y1) - 1, 2, 2); return; }
    for (const way of [-1, 1]) twig(x1, y1, angle + way * (0.45 + hash(tall, depth + way) * 0.25), long * 0.72, depth + 1);
  };
  twig(x, y, Math.PI / 2 + lean, tall * 0.36, 0);
}
const REEF = [[-58, 24, 0.2, 2], [-47, 40, 0.1, 0], [-35, 22, 0.15, 1], [35, 24, -0.15, 2], [47, 42, -0.1, 1], [59, 23, -0.2, 0]]; // x, height, lean, colors
const REEF_COLORS = [['#b8304e', '#ff8a78'], ['#c25a1c', '#ffc07a'], ['#8a2f7a', '#f08fd0']];
function landEmpress(ctx, x, y, age, time, front, side) {
  if (!whalePicture) paintWhale();
  if (!wavePicture) paintWave();
  const ebb = clamp((age - 1.05) / 0.5, 0, 1);
  if (!front) {
    glow(ctx, x, y - 14, 76, '#17b3b3', clamp(1.25 - age, 0, 1));
    const dive = age / 0.5; // the whale goes back down
    if (dive < 1) {
      ctx.globalAlpha = 1 - dive ** 2;
      ctx.drawImage(whalePicture, x - 43, Math.round(y - 7 + dive * dive * 90));
      ctx.globalAlpha = 1;
    }
    const spout = age < 0.12 ? age / 0.12 : clamp(1 - (age - 0.3) / 0.5, 0, 1), tall = Math.round(84 * spout); // a fountain behind her
    for (let i = 0; i < tall; i++) {
      const part = i / tall, half = 5 + part ** 3 * 22 + noise(i / 4, time / 60) * 3;
      for (const [share, color] of [[1, TIDE[2]], [0.75, TIDE[1]], [0.3, TIDE[3]]]) {
        ctx.fillStyle = color;
        ctx.fillRect(Math.round(x - half * share), y - i, Math.round(half * share * 2), 1);
      }
    }
    for (let dx = -26; dx <= 26 && tall > 8; dx += 4) { // foam where it breaks
      disc(ctx, x + dx * spout, y - tall + Math.abs(dx) * 0.1 - 1 + noise(dx + 60, time / 70) * 5, 3 + hash(dx, 189) * 2, dx % 8 ? TIDE[3] : '#b5f7ea');
    }
    return;
  }
  // The waves come up from below and lean out over the branch, then fall apart.
  const up = Math.sin(Math.PI / 2 * clamp(age / 0.3, 0, 1)), down = clamp((age - 0.55) / 0.4, 0, 1), shown = Math.round(66 * up * (1 - down ** 2));
  if (shown > 2) {
    for (const way of [-1, 1]) {
      ctx.save();
      ctx.translate(Math.round(x + way * (24 + age * 26)), y + 4 - shown);
      ctx.scale(way, 1); // both curl away from her
      ctx.drawImage(wavePicture, 0, 0, 64, shown, 0, 0, 64, shown);
      ctx.restore();
    }
  }
  for (const [dx, high, lean, kind] of REEF) coral(ctx, x + dx, y + 4, high, lean, clamp((age - 0.35) / 0.5, 0, 1) * (1 - ebb), REEF_COLORS[kind]);
  mist(ctx, x, y + 2, age / 1.2, 86, '#b5f7ea');
  splash(ctx, x, y, age, 50, 74, 74, 180);
  for (const way of [-1, 1]) splash(ctx, x + way * 56, y - 18, age - 0.55, 22, 40, 40, 183 + way);
  for (const start of [0, 0.18, 0.36]) {
    const ring = (age - start) / 0.8;
    if (ring < 0 || ring >= 1) continue;
    ctx.globalAlpha = 1 - ring;
    ctx.fillStyle = TIDE[start ? 2 : 3];
    ellipse(ctx, x, y + 1, 14 + Math.sqrt(ring) * 78, 3 + Math.sqrt(ring) * 12, 150, 2);
  }
  ctx.globalAlpha = 1;
}
// A rock pool with a starfish, a pearl in its shell and a bit of coral.
function rockPool(ctx, x, y) {
  glow(ctx, x, y + 1, 15, '#17b3b3', 0.7);
  for (let dy = 0; dy < 4; dy++) {
    const half = 13 - dy * dy;
    ctx.fillStyle = [TIDE[3], TIDE[2], TIDE[1], TIDE[0]][dy];
    ctx.fillRect(x - half, y + dy, half * 2, 1);
  }
  drawSprite(ctx, ['..c...', 'ccCcc.', '.cCc..', '.c.c..'], x - 14, y + 1, { c: '#ff8a52', C: '#ffd0a0' }, false);
  drawSprite(ctx, ['.ccccc..', 'cCcCcCc.', '.kPPPk..', '.qqqqq..'], x + 13, y + 2, { c: '#ff9a94', C: '#ffd9cf', k: '#5c1a38', P: '#ffffff', q: '#c2506a' }, false);
}

// Astral Emperor: the stars at his feet light up as a wheel, his dragon uncoils, and it spirals up into
// the sky with him, as long as the jump is high. Where he lands it races around him once, shoots up
// out of sight, and bursts: rings in every color, rays, and falling stars.
function starWheel(ctx, x, y, open, time, alpha) {
  if (open <= 0) return;
  ctx.globalAlpha = alpha;
  const at = (i, far) => [x + Math.cos(i * Math.PI / 6 + time / 900) * 42 * open * far, y + Math.sin(i * Math.PI / 6 + time / 900) * 10 * open * far];
  for (const far of [1, 0.72]) {
    for (let i = 0; i < 120; i++) {
      const angle = i / 120 * Math.PI * 2;
      ctx.fillStyle = rainbow(i / 12 + time / 120);
      ctx.fillRect(Math.round(x + Math.cos(angle) * 42 * open * far), Math.round(y + Math.sin(angle) * 10 * open * far), 2, 1);
    }
  }
  for (let i = 0; i < 12; i++) { // a star with twelve points between the rings
    ctx.fillStyle = rainbow(i * 10 / 12 + time / 120);
    pixelLine(ctx, ...at(i, 0.72), ...at(i + 5, 0.72));
  }
  for (let i = 0; i < 12; i++) star(ctx, ...at(i, 1), i % 3 ? 1 : 2, '#ffffff');
  ctx.globalAlpha = 1;
}
const EMPEROR_ECHO = Object.fromEntries([...'kpVvWENnxer'].map((letter) => [letter, '#9d7bff']));
function leapEmperor(ctx, { x, y, fromX, fromY, charge, t, flown, time, rows, flip, side }, front) {
  if (!t) {
    if (!front) {
      aurora(ctx, x, y, 46, 58 + charge * 46, time * 2, 1);
      glow(ctx, x, y - 10, 64 * charge, '#7d6bff', 0.9);
      starWheel(ctx, x, y, charge, time, 1);
    } else for (let i = 0; i < 24; i++) { // light of every color streams up from the wheel
      const part = (charge * 2 + hash(i, 190)) % 1, angle = i / 24 * Math.PI * 2;
      ctx.fillStyle = rainbow(i);
      ctx.fillRect(Math.round(x + Math.cos(angle) * 40 * charge), Math.round(y + Math.sin(angle) * 9 * charge - part * 46), 1, Math.round(4 + part * 9));
    }
    const uncoil = (i) => { // the same dragon, winding faster and wider
      const angle = 0.2 - i * 0.145 + charge * 7, rise = Math.max(0, 1 - i / 12), way = flip ? -1 : 1;
      return [x + way * Math.cos(angle) * (21 + charge * 13), y - 13 + i * 0.16 + Math.sin(angle) * (5 + charge * 5) - rise * rise * 15 - charge * 12, Math.sin(angle) > 0];
    };
    dragon(ctx, uncoil, 62, 3.4 + charge * 1.6, time, front);
    const [headX, headY, near] = uncoil(0);
    if (near === front) dragonHead(ctx, Math.round(headX), Math.round(headY + 5), time, flip);
    return;
  }
  // The body winds around the way up. Its head is above him and looks to the trunk.
  const top = y - 62, tall = fromY - top, COUNT = Math.round(Math.min(tall, 290) / 1.7), leaving = clamp((flown - 0.55) / 0.3, 0, 1);
  const at = (i) => {
    const down = i * 1.7 * (1 - leaving * 0.35), angle = i * 0.115 - time / 150, wide = Math.min(1, i / 16) * (25 - Math.min(9, i / 14));
    return [mix(x, fromX, down / Math.max(1, tall)) + Math.cos(angle) * wide, top + down + Math.sin(angle) * 3, Math.sin(angle) > 0 && (down < 5 || down > 60)] // never over his face;
  };
  if (!front) {
    glow(ctx, fromX, fromY - 8, 76, '#cf5eff', clamp(1 - flown / 0.5, 0, 1));
    starWheel(ctx, fromX, fromY, 1 + flown, time, clamp(1 - flown / 0.6, 0, 1));
    for (let i = 0; i < Math.min(tall, 240); i += 2) { // ribbons of northern light down the whole way
      const part = i / Math.min(tall, 240), middle = mix(x, fromX, i / Math.max(1, tall));
      ctx.globalAlpha = (1 - part) * 0.55 * (1 - t * 0.5);
      for (let k = 0; k < 6; k++) {
        ctx.fillStyle = rainbow(k * 1.7 + i / 24 - time / 200);
        ctx.fillRect(Math.round(middle + (k - 2.5) * 4 + Math.sin(i / 21 - time / 170 + k * 0.5) * 8), y - 20 + i, 3, 2);
      }
    }
    ctx.globalAlpha = 1;
    glow(ctx, x, y - 20, 56, '#7d6bff', 0.9);
    for (let i = 3; i > 0; i--) {
      ctx.globalAlpha = 0.5 - i * 0.12;
      drawSprite(ctx, rows, x, Math.round(y + i * 13 * (1 - t)), EMPEROR_ECHO, flip);
    }
    ctx.globalAlpha = 1;
  }
  dragon(ctx, at, COUNT, 6, time, front);
  if (!front) return;
  for (const i of [26, 58]) { // its claws, where the body is in front
    const [px, py, near] = at(i);
    if (!near || i > COUNT) continue;
    for (const claw of [-3, 0, 3]) {
      ctx.fillStyle = claw ? '#93a0d0' : '#ffffff';
      pixelLine(ctx, px, py, px + claw * 1.6, py + 11 - Math.abs(claw) * 0.6);
    }
  }
  const [headX, headY] = at(0);
  dragonHead(ctx, Math.round(headX - side * 5), Math.round(headY + 7), time, side > 0);
  pearl(ctx, headX - side * (24 + Math.sin(time / 120) * 2), headY - 5 + Math.sin(time / 90) * 2, time);
  for (let i = 0; i < 22; i++) { // stars fall away below
    const part = (flown * 1.4 + hash(i, 191)) % 1;
    star(ctx, x + (hash(i, 192) - 0.5) * 78, y - 34 + part * 110, i % 3 ? 1 : 2, part < 0.4 ? '#ffffff' : rainbow(i));
  }
}
function landEmperor(ctx, x, y, age, time, front, side) {
  const middle = y - 20, BURST = 0.62, after = age - BURST;
  // The dragon: once around him, then straight up.
  const COUNT = 86, climb = Math.max(0, age - 0.38);
  const at = (i) => {
    const lead = age * 9 - i * 0.07, rise = Math.max(0, climb * 420 - i * 2.2), angle = -lead * side, wide = 40 * clamp(1 - rise / 190, 0.25, 1);
    return [x + Math.cos(angle) * wide, y - 16 + Math.sin(angle) * 11 - rise, Math.sin(angle) > 0];
  };
  if (climb * 420 < 420) {
    dragon(ctx, at, COUNT, 5.5, time, front);
    const [headX, headY, near] = at(0);
    if (near === front) dragonHead(ctx, Math.round(headX), Math.round(headY + 7), time, (Math.sin(-age * 9 * side) > 0) === side < 0);
  }
  if (!front) {
    const fade = clamp((1.6 - age) / 0.4, 0, 1);
    aurora(ctx, x, y + 2, 62, 118 * Math.min(1, age / 0.3), time * 1.5, fade);
    glow(ctx, x, middle, 88, '#ffffff', clamp(1 - age / 0.18, 0, 1));
    glow(ctx, x, middle, 70, '#7d6bff', fade * 0.8);
    starWheel(ctx, x, y + 1, Math.min(1.25, age * 5), time, fade);
    if (after < 0) return;
    glow(ctx, x, middle, 100, '#ffffff', clamp(1 - after / 0.16, 0, 1));
    const open = 1 - (1 - clamp(after / 0.5, 0, 1)) ** 3;
    ctx.globalAlpha = clamp(1 - after / 0.8, 0, 1);
    for (let i = 0; i < 28; i++) { // rays in every color, long and short in turn
      const angle = i / 28 * Math.PI * 2 + age * 0.3, from = 22 + open * 14, long = from + open * (i % 2 ? 52 : 26);
      ctx.fillStyle = i % 4 ? rainbow(i * 10 / 28) : '#ffffff';
      for (const aside of i % 2 ? [0, 1] : [0]) pixelLine(ctx, x + Math.cos(angle) * from + aside, middle + Math.sin(angle) * from, x + Math.cos(angle) * long + aside, middle + Math.sin(angle) * long);
    }
    ctx.globalAlpha = 1;
    return;
  }
  for (let ring = 0; ring < 7; ring++) { // a rainbow runs out over the ground, twice
    for (const start of [0, BURST]) {
      const part = (age - start - ring * 0.035) / 0.6;
      if (part < 0 || part >= 1) continue;
      ctx.globalAlpha = 1 - part;
      ctx.fillStyle = PRISM[ring];
      ellipse(ctx, x, y + 1, 10 + Math.sqrt(part) * 84, 2 + Math.sqrt(part) * 14, 130, 2);
    }
  }
  ctx.globalAlpha = 1;
  if (after < 0) return;
  for (let i = 0; i < 34; i++) { // falling stars, each with a tail in its own color
    const part = after / (0.6 + hash(i, 193) * 0.4);
    if (part >= 1) continue;
    const angle = i / 34 * Math.PI * 2, far = (1 - (1 - part) ** 2) * (34 + hash(i, 194) * 46);
    const px = x + Math.cos(angle) * far, py = middle - 10 + Math.sin(angle) * far * 0.8 + part * part * 44;
    ctx.globalAlpha = Math.min(1, (1 - part) * 2);
    ctx.fillStyle = rainbow(i);
    pixelLine(ctx, px, py, px - Math.cos(angle) * 7 * (1 - part), py - 3 - part * 9);
    star(ctx, px, py, i % 3 ? 1 : 2, '#ffffff');
  }
  ctx.globalAlpha = 1;
}
// Crystals in every color grow out of a ring of light.
function starCrystals(ctx, x, y) {
  glow(ctx, x, y, 17, '#7d6bff', 0.8);
  for (let dx = -15; dx <= 15; dx++) {
    ctx.fillStyle = dx % 5 ? rainbow((dx + 15) / 3) : '#ffffff';
    ctx.fillRect(x + dx, y + 1, 1, 2);
  }
  [[-15, 6, -2], [-11, 11, -2], [-7, 4, 0], [8, 5, 0], [11, 12, 2], [15, 7, 2]].forEach(([dx, tall, lean], n) => {
    for (let i = 0; i < tall; i++) {
      const half = Math.min(1, Math.floor((tall - i) / 3)), px = Math.round(x + dx + lean * i / tall);
      ctx.fillStyle = '#0a0826';
      ctx.fillRect(px - half - 1, y - i, half * 2 + 3, 1);
      ctx.fillStyle = PRISM[(n * 3 + 1) % 10];
      ctx.fillRect(px - half, y - i, half * 2 + 1, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px - half, y - i, 1, 1);
    }
  });
}

// ---------- the list ----------

// What the player can wear. `room` makes the picture in Customize show more around the figure. `head` is how many rows of `stand` are the head. `trail` is how
// many pixels above the feet the scarf (or long hair) streams from; its colors are r and R.
// `climbs` is how many daily climbs unlock it. Pixels marked E shine with the `light` color,
// and `aura` is the soft light around the whole climber (blue if left out).
// `prism` makes the pixels marked p run through all the colors.
// `kneel` is a picture for take-off and landing, and `thuds` makes the climber overshoot the
// branch and slam down on it.
const SCARF = { id: 'scarf', name: 'Red Scarf', colors: SPRITE_COLORS, stand: STAND, leap: LEAP, head: 7, trail: 10, hand: [5, 18], climbs: 0 };
export const SKINS = [
  SCARF,
  // The same climber in other colors: one is free, and one is a quick reward for new players.
  { ...SCARF, id: 'emerald', name: 'Emerald Scarf', colors: EMERALD, climbs: 0, aura: '#1c6b4a', effect: drawEmerald },
  { ...SCARF, id: 'golden', name: 'Golden Scarf', colors: GOLDEN, climbs: 1, aura: '#8a6420', effect: drawGold },
  makeSkin({ id: 'saint', name: 'Crimson Saint', climbs: 2, half: SAINT, darker: 'rR Dd hH su', arm: [17, 23, 4, 8], legs: 99,
    head: 16, trail: 16, light: '#8a1c10', strands: 3, leaps: leapWind, lands: landWind, colors: {
      k: '#0b0a1e', h: '#ffe9b8', H: '#b98d4f', r: '#f8f9ff', R: '#b4bfe2', u: '#e23a47', U: '#9c1c36',
      e: '#fff3c4', E: '#ffe27a', q: '#4a0012', s: '#ff8577', f: '#ffffff', y: '#d99a2b', Y: '#ffe08a', d: '#33264f', D: '#5d4a8a', v: '#1d1533',
    } }),
  makeSkin({ id: 'ghostfire', name: 'Ghostfire', climbs: 4, room: 1.4, half: SKULL, stand: putOn(mirror(SKULL, 'xw wW Ld'), SKULL_EXTRAS, 8, 1), arm: [18, 28, 4, 6], legs: 29,
    head: 15, pulse: '#e2ffb0', light: '#12b04a', aura: '#1fa04a', effect: drawFire, leaps: leapFire, lands: landFire, marks: scorch, colors: {
      k: '#08070f', w: '#f6f9e4', W: '#c3d0a8', V: '#87996f', E: '#b8ffb0', g: '#4dff7c', x: '#ffffff',
      t: '#0b0a14', T: '#1c7a42', d: '#191924', D: '#35354a', L: '#50506a', s: '#6c6c8c', S: '#2c2c3e',
      h: '#0a4a26', p: '#2fd968', B: '#24503a', n: '#e8eef6', z: '#5d6a4c',
    } }),
  makeSkin({ id: 'frost', name: 'Deep Freeze', climbs: 5, room: 1.3, half: ICE, darker: 'Ii ij GI oO', arm: [19, 28, 4, 11], legs: 32,
    leap: mirror(raiseArms(ICE, [19, 28, 4, 11]), 'Ii ij GI oO'),
    head: 17, pulse: '#ffffff', light: '#e00000', aura: '#2c8fe0', effect: drawFrost, leaps: leapIce, lands: landIce, marks: frostbite, colors: {
      k: '#071026', g: '#7fb6e6', G: '#f4fdff', f: '#142a55', i: '#3f9be6', I: '#b9efff', j: '#1f5fae',
      E: '#ff1020', m: '#4a5478', M: '#b6c2e0', c: '#62f4ff', C: '#a8f4ff', p: '#62f4ff', o: '#ffc25a', O: '#e0812e',
    } }),
  makeSkin({ id: 'armour', name: 'Void Armour', climbs: 7, half: ARMOUR, darker: 'CB BA Aa', arm: [16, 22, 4, 5], legs: 20,
    head: 11, light: '#4a10a8', aura: '#7a2be0', effect: drawVoid, pulse: '#f0ccff', sinks: true, leaps: leapVoid, lands: landVoid, marks: cracks, colors: {
      k: '#040308', a: '#13111b', A: '#262332', B: '#454054', C: '#857d9e', p: '#9a2cf5', E: '#efc9ff',
    } }),
  makeSkin({ id: 'nova', name: 'Nova Android', climbs: 8, room: 1.4, half: ANDROID, darker: 'Ww wv CB Bb', arm: [14, 24, 6, 5],
    kneel: [...mirror(ANDROID.slice(0, 13), 'Ww wv CB Bb').map((row) => `..${row}..`), ...ANDROID_KNEEL], legs: 99,
    head: 13, light: '#d42a08', aura: '#8a1a08', effect: drawNova, pulse: '#fff0b0', thuds: true, leaps: leapNova, lands: landNova, marks: crater, colors: NOVA_COLORS }),
  makeSkin({ id: 'monk', name: 'Golden Monk', climbs: 10, half: MONK, darker: 'hs oO OQ Ww', arm: [15, 21, 4, 5], legs: 99,
    kneel: MONK_LOTUS, leap: MONK_LOTUS, head: 13, aura: '#c87808', effect: drawMonk, leaps: leapMonk, lands: landMonk, marks: blessing, colors: {
      k: '#1a0d12', h: '#ffd9ac', s: '#e8a878', S: '#b06a48', W: '#ffffff', w: '#c9cbdc', o: '#f08a1c', O: '#c4560e', Q: '#8a3408',
      m: '#a01c30', b: '#5a2410',
    } }),
  makeSkin({ id: 'kitsune', name: 'Blossom Kitsune', climbs: 12, room: 1.6, half: KITSUNE, darker: 'Ww wI Hh Dd Mm Qq qz', arm: [17, 26, 7, 6], legs: 99,
    kneel: mirror([...KITSUNE.slice(0, 26), ...KITSUNE.slice(31)], 'Ww wI Hh Dd Mm Qq qz'), head: 16, light: '#c2245f', aura: '#a81f5e',
    effect: drawKitsune, leaps: leapKitsune, lands: landKitsune, marks: blossoms, colors: {
      k: '#1c0a1a', W: '#fffaf7', w: '#edc9d6', I: '#c596ab', r: '#e0246a', E: '#ffe27a', p: '#ff8fb8', P: '#f0508c', h: '#35163a', H: '#6b3168',
      d: '#33132f', D: '#57234d', f: '#ff8fb8', F: '#fff0f4', i: '#fff0ea', m: '#c2245f', M: '#ff6a9e', g: '#ffd166', s: '#f7cbb0',
      q: '#f582ac', Q: '#ffb3cf', z: '#b8437a',
    } }),
  makeSkin({ id: 'empress', name: 'Tide Empress', climbs: 13, room: 1.9, half: EMPRESS, darker: 'Hh sS Cc Tt Po', arm: [18, 26, 8, 6], legs: 99,
    kneel: mirror(EMPRESS, 'Hh sS Cc Tt Po'), leap: mirror(EMPRESS, 'Hh sS Cc Tt Po'), head: 17, // `kneel` keeps her sitting until she takes off
    light: '#17b3b3', aura: '#0d8f9b',
    effect: drawEmpress, leaps: leapEmpress, lands: landEmpress, marks: rockPool, colors: {
      k: '#04202b', c: '#ff6a5e', C: '#ffb59f', q: '#b8304e', g: '#ffd98a', P: '#ffffff', o: '#e8c9d6', h: '#7fe6cf', H: '#dcfff2', j: '#2c9c94',
      s: '#ffdcc9', S: '#e0a596', E: '#0d8f9b', W: '#ffffff', T: '#52e6d2', t: '#17b3b3',
    } }),
  makeSkin({ id: 'emperor', name: 'Astral Emperor', climbs: 16, room: 1.9, half: EMPEROR, darker: 'Vv Nn', arm: [20, 33, 6, 10], legs: 99,
    stand: putOn(mirror(EMPEROR, 'Vv Nn'), EMPEROR_HEAD, 6, 0), leap: putOn(mirror(raiseArms(EMPEROR, [20, 33, 6, 10]), 'Vv Nn'), EMPEROR_HEAD, 8, 1), head: 17, light: '#2a1a9c', aura: '#5a3ad0', prism: true,
    effect: drawEmperor, leaps: leapEmperor, lands: landEmperor, marks: starCrystals, colors: {
      k: '#05040f', V: '#eef3ff', v: '#93a0d0', W: '#ffffff', E: '#ffe95e', N: '#34348a', n: '#17174a', x: '#fff6c8', p: '#cf5eff', e: '#ffcf2e', r: '#d02a5c',
    } }),
];
// What a rival in a party wears. The red scarf becomes a scarf in the color of their seat.
export const rivalLook = (id, [light, dark]) => SKINS.slice(1).find((skin) => skin.id === id)
  ?? { ...SCARF, colors: { ...SPRITE_COLORS, r: light, R: dark, b: dark, B: light, c: dark, C: light } };
