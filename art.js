// art.js: paints the tree and the sky, and moves the climbers (skins.js draws them).
// The other maps are in mountain.js, city.js, titan.js, galaxy.js and heaven.js.
// Everything is drawn by code on a small canvas that CSS stretches to fill the window, which
// is what makes big pixels.
//
// Two kinds of height are used:
//   metres = the score, as shown to the player
//   "up"   = art pixels above the ground (METRES_PER_PIXEL metres each)

import { LEVELS, ZONES } from './rules.js';
import { clamp, mix, hash, noise, makeCanvas, glow, drawSprite, pixelBuffer, shade, clump } from './pixels.js';
import { MOUNTAIN, paintLedge } from './mountain.js';
import { CITY } from './city.js';
import { TITAN } from './titan.js';
import { GALAXY } from './galaxy.js';
import { HEAVEN } from './heaven.js';
import { SKINS, CUT, rivalLook, drawClimber } from './skins.js';

const METRES_PER_PIXEL = 2.92; // puts the treetop at about 6,500 m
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

let skin = SKINS[0];

// ---------- the world ----------

const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)'); // some people get motion sick

let world;                 // the map being climbed, one of MAPS
let W, H;                  // canvas size in art pixels
let chunks = new Map();    // painted slices of tree, by slice number
let sky, farTrees, clouds; // pre-painted pictures
let endless = false;       // endless trees never reach a top
let camera = 0;            // which "up" sits at the climber's line on screen
let rings;                 // glowing rings from big landings
let fireworks;             // bursts waiting to go off: { wait, x, up, color }
let show = null;           // the light show after a landing: { age, level, color, x, up }
let leaves;
let before = null;         // the last picture of the old scene, fading out over the new one: { picture, age }
// `climber` is you and `ghosts` are the rivals in a party. Each has { up, x, side }, plus a `jump`
// while in the air and a `landing` for a moment after it. You also get a `fall` after your last slip.
// A ghost also has its `look`, its `colors` [light, dark], the `tag` with its name on the page, and
// an `offset`: how far from the middle of a branch it stands, so rivals at one height don't overlap.
let climber, ghosts = [];
let trail;                 // every branch any of them has landed on
// Climbathon only, otherwise null: you and your rivals in order, each in a lane of their own on a
// wide cliff. In here everyone also has a `lane` number, their `lives`, and a `bubble` on the page.
let team = null;
let turn = 0;              // the lane of the player who has to answer

let floorTop = null;       // on the menu: a function that says where the top of the box is
let foot = null;           // the row that gives, or null while climbing
const footLine = () => foot ?? Math.round(H * footShare()); // screen row for the feet
function footShare() {
  // In a party the box lists everyone, so on phones the climbers stand higher to stay above it.
  if (ghosts.length && H <= 225) return 0.28; // sideways
  if (W < 250) return ghosts.length ? 0.34 : 0.44;
  return 0.5;
}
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
// Climbathon: everyone starts high on the cliff, with room below to fall.
const START = 560;
const stepTall = () => (W < 300 ? Math.round(W * 0.24) : 45);
// The outer two stand near the edges of a phone, and the others spread out evenly between them.
const laneWide = () => Math.min((W - 46) / (team.length - 1), 96);
const laneX = (lane) => Math.round(W / 2 + (lane - (team.length - 1) / 2) * laneWide());
// The same for a rival, kept in view on phones, where the trunk's foot is almost as wide as the screen.
const rivalX = (up, offset) => Math.min(perchX(up, 1), W - 10 - reach()) + offset;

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

// Paints one slice of the tree, from up = index*CHUNK to (index+1)*CHUNK.
function paintTree(index) {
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

// A dim forest far behind the great tree.
function paintForest() {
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
  return far.finish();
}

function drawFireflies(ctx, view, time) {
  for (let i = 0; i < 26; i++) {
    const x = hash(i, 100) * W + Math.sin(time / 1300 + i) * 14;
    const y = (hash(i, 101) * H + camera * 0.9 + Math.cos(time / 1700 + i * 2) * 10) % H;
    if (Math.sin(time / 500 + i * 1.7) < 0) continue;
    ctx.fillStyle = i % 2 ? '#5ff0ff' : '#cf7bff';
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    glow(ctx, Math.round(x), Math.round(y), 5, i % 2 ? '#2a7fd0' : '#6527b0', 0.5);
  }
}

// The maps. `climbs` is how many daily climbs unlock one. Every map has the same shape for the
// jumps, so it only changes what you see.
const TREE = {
  id: 'tree', name: 'Great Tree', climbs: 0,
  zones: ZONES.map((zone) => zone.name), // what its parts are called, from the bottom up
  sky: SKY, cloud: CLOUD,                // colors, from dark to light for clouds and upwards for the sky
  clouds: { from: 720, gap: 27 },        // where the 16 clouds float
  farSpeed: 0.55,                        // how fast the far background sinks while you climb
  stars: () => 1,                        // how bright they are at this height
  half: (up) => trunkHalf(up),           // half the width of what you climb
  // `floats` (galaxy.js, heaven.js) means nothing connects the branches to the middle
  paintChunk: paintTree, paintPerch: paintBranch, paintFar: paintForest,
  drawLife: drawFireflies,               // whatever moves by itself
};
export const MAPS = [TREE, MOUNTAIN, CITY, TITAN, GALAXY, HEAVEN];
let chosen = world = TREE; // `world` is another one during Climbathon

function paintBackdrops() {
  // Sky: 4 pixels wide is enough, because the dither pattern repeats every 4.
  const skyHeight = H + 520;
  const strip = pixelBuffer(4, skyHeight);
  for (let y = 0; y < skyHeight; y++) {
    const value = (1 - y / skyHeight) * (world.sky.length - 1);
    for (let x = 0; x < 4; x++) strip.set(x, y, shade(world.sky, value, x, y));
  }
  sky = ctx.createPattern(strip.finish(), 'repeat-x');
  sky.height = skyHeight;

  farTrees = world.paintFar(W);

  clouds = [0, 1, 2].map((n) => {
    const puff = pixelBuffer(150, 56);
    for (let k = 0; k < 7; k++) {
      const size = 12 + hash(k, 70 + n) * 12 - Math.abs(k - 3) * 2;
      clump(puff.set, 24 + k * 17, Math.round(38 - size * 0.4), Math.round(Math.max(size, 8)) + 5, world.cloud, n * 10 + k, 0.65);
    }
    return puff.finish();
  });
}

function resize() {
  // The canvas is measured, not the window, because an iPhone keyboard can shrink only the window.
  const { clientWidth, clientHeight } = canvas;
  let scale = clientWidth < 600 ? 2 : Math.max(2, Math.round(clientHeight / 270));
  if (team) scale -= 0.5; // Climbathon looks from further away, for room between the players
  const width = Math.ceil(clientWidth / scale), height = Math.ceil(clientHeight / scale);
  if (width === W && height === H) return;
  const widthChanged = width !== W;
  // Keep everyone the same distance from the trunk, which stays in the middle.
  const shift = W ? (width - W) / 2 : 0;
  for (const spot of [climber, ...ghosts].flatMap((who) => [who, who?.landing, who?.jump?.from, who?.jump?.to, who?.fall?.from]).concat(trail)) if (spot) spot.x += shift;
  const oldStep = team && stepTall();
  W = canvas.width = width;
  H = canvas.height = height;
  if (widthChanged) chunks = new Map(); // a phone keyboard only changes the height
  paintBackdrops();
  if (team && widthChanged) refitLanes(oldStep);
}

// Turning a phone changes the lanes, so everyone and every ledge gets a new place.
function refitLanes(oldStep) {
  const move = (spot, lane) => {
    if (!spot) return;
    spot.x = laneX(lane);
    spot.up = START + (spot.up - START) / oldStep * stepTall();
    if (spot.perch) spot.perch = paintLedge(ledgeWide(), spot.color, spot.up);
  };
  for (const who of team) {
    for (const spot of [who, who.landing, who.jump?.from, who.jump?.to, who.fall?.from]) move(spot, who.lane);
  }
  for (const spot of trail) move(spot, spot.lane);
}

// ---------- drawing one frame ----------

const STAND_ROW = 22; // the row of the picture the feet rest on
function paintBranch(side, color, stand) {
  const length = stand + 20;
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

const paintPerch = (side, color, up) => world.paintPerch(side, color, reach() + 8, up, STAND_ROW, endless);

// `grown` goes from 0 (nothing) to 1 (full length): the branch slides out of the bark.
function drawPerch(spot, grown = 1) {
  const image = spot.perch, shown = Math.round(image.width * grown);
  if (!shown) return;
  if (spot.lane !== undefined) { // a ledge grows from its middle
    ctx.drawImage(image, (image.width - shown) >> 1, 0, shown, image.height, Math.round(spot.x - shown / 2), screenY(spot.up), shown, image.height);
    return;
  }
  const y = screenY(spot.up) - STAND_ROW;
  if (world.floats) { // it comes flying in from outside, glowing from the speed
    const away = Math.round((1 - grown) ** 2 * 90), middle = Math.round(spot.x - (spot.offset ?? 0)) + spot.side * away;
    if (away) glow(ctx, middle + spot.side * 8, y - away + 24, 44, '#ff9a3d', 1 - grown);
    ctx.drawImage(image, middle - (image.width >> 1), y - away);
    return;
  }
  const root = Math.round(spot.x - (spot.offset ?? 0) - spot.side * (reach() + 8)); // where it leaves the trunk
  if (spot.side > 0) ctx.drawImage(image, 0, 0, shown, image.height, root, y, shown, image.height);
  else ctx.drawImage(image, image.width - shown, 0, shown, image.height, root - shown + 1, y, shown, image.height);
}

// Parties only: a tiny tree down the left side with every climber's head on it, because
// they are often too far apart to fit on the screen together.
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
  ghosts.forEach(({ up, look }, i) => // side by side a little, or level heads would hide each other
    drawSprite(ctx, look.stand.slice(0, look.head), 33 + i * 5, row(up) + 3, look.colors, true));
}

// Keeps each rival's name above their head. Names that would overlap are stacked.
function moveTags() {
  const scaleX = canvas.clientWidth / W, scaleY = canvas.clientHeight / H;
  const placed = [];
  for (const { x, up, look, tag } of [...ghosts].sort((a, b) => a.up - b.up)) {
    const half = tag.offsetWidth / 2, tall = tag.offsetHeight;
    const middle = clamp(x * scaleX, half + 8, canvas.clientWidth - half - 8);
    let bottom = (screenY(up) - look.stand.length - 6) * scaleY;
    for (const other of placed) {
      if (Math.abs(other.middle - middle) < other.half + half && Math.abs(other.bottom - bottom) < tall) bottom = other.bottom - tall;
    }
    placed.push({ middle, half, bottom });
    tag.style.transform = `translate(${Math.round(middle - half)}px, ${Math.round(bottom - tall)}px)`;
  }
}

// Climbathon: names under the ledges, and what everyone said above their heads.
function moveLaneTags() {
  const scaleX = canvas.clientWidth / W, scaleY = canvas.clientHeight / H;
  const put = (node, x, top) => {
    const half = node.offsetWidth / 2;
    const left = clamp(x * scaleX - half, 4, Math.max(4, canvas.clientWidth - half * 2 - 4));
    node.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  };
  for (const who of team) {
    const up = who.fall ? who.fall.from.up : who.up, x = laneX(who.lane);
    put(who.tag, x, (screenY(up) + 15) * scaleY);
    const top = (screenY(up) - lookOf(who).stand.length - 3) * scaleY - who.bubble.offsetHeight;
    who.bubble.style.visibility = top < -8 && who.lane !== turn ? 'hidden' : ''; // an old answer never covers a face
    put(who.bubble, x, Math.max(4, top));
  }
}

const HEART = ['.r.r.', 'rrrrr', '.rrr.', '..r..'];
const LEFT = { r: '#ff5c78' }, LOST = { r: '#2a1830' };
let hearts = null;
// Three small hearts. `x` is their middle and `y` the bottom.
function drawHearts(x, y, lives) {
  hearts ??= [0, 1, 2, 3].map((left) => {
    const picture = makeCanvas(19, 4), pen = picture.getContext('2d');
    for (let i = 0; i < 3; i++) drawSprite(pen, HEART, 2.5 + i * 7, 4, i < left ? LEFT : LOST, false);
    return picture;
  });
  ctx.drawImage(hearts[lives], Math.round(x) - 9, y - 4);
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
    const half = team ? ledgeWide() / 2 + 2 : world.half(row, W, endless) * 0.92;
    ctx.globalAlpha = fade * 0.6 * (1 - i / (14 + level * 10));
    ctx.fillStyle = bands > 1 ? RAINBOW[Math.floor(i / 8) % bands] : color;
    ctx.fillRect(Math.round((team ? x : trunkX(row)) - half), screenY(row), Math.round(half * 2), 1);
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
  if (endless && world.clouds.airOnly) return; // an endless sea has no surface
  for (let i = 0; i < 16; i++) {
    if ((i % 4 === 0) !== front) continue;
    let up = world.clouds.from + i * world.clouds.gap;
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

// Tumbling down after the last slip, then flat on the ground with stars around the head.
function drawFall({ x, up, fall }, look, aura, time) {
  const down = fall.t === 1;
  const tall = look.stand.length, middle = down ? 6 : tall / 2; // how high the body's middle is
  x = Math.round(x);
  const y = screenY(up);
  glow(ctx, x, y - 9, 26, aura, 0.5);
  ctx.save();
  ctx.translate(x, y - Math.round(middle));
  ctx.rotate(Math.floor(fall.t * 9) * Math.PI / 2); // only quarter turns, so the pixels stay sharp
  drawClimber(ctx, look, 0, Math.round(tall / 2), time, false, down ? 0 : 1);
  ctx.restore();
  if (!down) return;
  for (let i = 0; i < 3; i++) {
    const angle = time / 260 + i * Math.PI * 2 / 3;
    const starX = Math.round(x + tall / 2 - 4 + Math.cos(angle) * 10), starY = Math.round(y - 20 + Math.sin(angle) * 3);
    ctx.fillStyle = '#ffd75e';
    ctx.fillRect(starX - 1, starY, 3, 1);
    ctx.fillRect(starX, starY - 1, 1, 3);
  }
}

// Draws you or a rival, with the jump or landing they are in the middle of.
function drawFigure(who, look, aura, time) {
  if (who.fall?.t > 0) {
    if (!team || who.fall.t < 1) drawFall(who, look, aura, time); // off the cliff means out of sight
    return;
  }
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
    rows: look.leap, flip: jump.flip, side: jump.to.side,
  };
  const special = (front) => {
    if (landing) look.lands?.(ctx, landing.x, screenY(landing.up), landing.age, time, front, landing.side);
    if (move) look.leaps?.(ctx, move, front);
  };
  special(false);
  // How far the climber is down a portal, from 0 (standing) to 1 (gone).
  const sunk = !look.sinks ? 0 : jump ? jump.hook : landing ? clamp(1 - landing.age / 0.28, 0, 1) : 0;
  if (sunk < 1) {
    glow(ctx, x, y - 9, 26, aura, 0.5 * (1 - sunk));
    const flip = jump ? jump.flip : who.side > 0;
    const shake = who.slip > 0 ? Math.round(Math.sin(time / 22) * 2) : 0;
    const breathe = !jump && Math.sin(time / 450) > 0.5 ? 1 : 0;
    ctx.save();
    if (sunk) { // hide whatever is below the portal
      ctx.beginPath();
      ctx.rect(0, 0, W, y + 1);
      ctx.clip();
    }
    // Skins with a `kneel` picture go down on one knee before take-off and after landing.
    const kneels = look.kneel && (jump ? !jump.t : landing?.age < 0.6);
    drawClimber(ctx, kneels ? { ...look, stand: look.kneel } : look, x + shake, y + Math.round(sunk * 36), time, flip,
      jump && !sunk && (!kneels || look.kneel === look.leap) ? 1 : 0, breathe, landing?.age);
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

  ctx.globalAlpha = world.stars(camera);
  for (let i = 0; i < 110; i++) {
    const y = (hash(i, 90) * (H + 40) + camera * 0.12) % (H + 40) - 20;
    const twinkle = Math.sin(time / 700 + i * 2.4);
    if (twinkle < -0.6) continue;
    ctx.fillStyle = i % 5 ? '#6f7fd8' : '#e6f3ff';
    ctx.fillRect(Math.floor(hash(i, 91) * W), Math.floor(y), i % 17 ? 1 : 2, i % 17 ? 1 : 2);
  }

  ctx.globalAlpha = 1;

  const farY = Math.round(footLine() + camera * world.farSpeed - 318);
  ctx.drawImage(farTrees, 0, farY);
  if (world.mist) {
    ctx.fillStyle = world.mist;
    ctx.fillRect(0, farY + farTrees.height, W, H);
  }
  drawClouds(time, false);

  // The tree: paint any slice we have not needed before, then stamp it down.
  const topIndex = Math.floor((camera + footLine()) / CHUNK);
  const bottomIndex = Math.floor((camera - (H - footLine())) / CHUNK);
  for (let i = Math.max(bottomIndex, -2); i <= topIndex; i++) {
    if (!chunks.has(i)) chunks.set(i, world.paintChunk(i, CHUNK, W, endless));
    ctx.drawImage(chunks.get(i), 0, screenY((i + 1) * CHUNK));
  }

  world.drawLife(ctx, { W, H, camera, screenY, endless }, time);

  // The trail: every answer grew a branch.
  for (const spot of trail) {
    const y = screenY(spot.up);
    if (!spot.color || y < -30 || y > H + 30) continue;
    glow(ctx, spot.x, y, 30, spot.color, 0.45 + Math.sin(time / 600 + spot.up) * 0.1);
    drawPerch(spot);
    if (team?.[spot.lane].home === spot) drawHearts(spot.x, y + 9, team[spot.lane].lives);
    spot.marks?.(ctx, spot.x, y);
  }

  // Lit in the color of their seat, to tell matching skins apart.
  ghosts.forEach((ghost, i) => drawFigure(ghost, ghost.look, ghost.colors[1], time + 400 * (i + 1)));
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
  if (team) moveLaneTags();
  else if (ghosts.length) { drawRail(); moveTags(); }

  // Painting a slice is slow enough to see, so while the climber rests, get the next
  // ones ready: one per frame, as high as the longest possible jump can reach.
  if (climber.jump) return;
  for (let i = topIndex + 1; i <= topIndex + 2; i++) {
    if (!chunks.has(i)) { chunks.set(i, world.paintChunk(i, CHUNK, W, endless)); break; }
  }
}

// ---------- movement ----------

const HOOK = 0.28, FLY = 0.85; // seconds to get ready, then to fly
const OVERSHOOT = 46;          // how far above the branch a skin that `thuds` goes first, in art pixels
// Moves someone along their jump. True when their feet reach the new branch.
function fly(who, seconds, look) {
  const { jump } = who;
  if (who.landing && (who.landing.age += seconds) > 1.6) who.landing = null;
  if (!jump) return false;
  jump.age += seconds;
  jump.hook = clamp(jump.age / HOOK, 0, 1);
  const t = jump.t = clamp((jump.age - HOOK) / FLY, 0, 1);
  const eased = 1 - (1 - t) ** 3; // quick start, soft landing
  who.up = mix(jump.from.up, jump.to.up, eased) + Math.sin(t * Math.PI) * (team ? 44 : 10);
  who.x = mix(jump.from.x, jump.to.x, eased) + Math.sin(t * Math.PI) * (team ? 3 : 16) * jump.to.side;
  if (look.thuds) { // flies past the branch, then drops on it faster and faster
    const rise = 1 - (1 - Math.min(1, t / CUT)) ** 3, drop = clamp((t - CUT) / (1 - CUT), 0, 1) ** 2;
    who.up = mix(jump.from.up, jump.to.up + OVERSHOOT, rise) - OVERSHOOT * drop;
  }
  return t === 1;
}

// Puts someone on the branch they were jumping to.
function touchDown(who, look) {
  const spot = who.jump.to;
  Object.assign(who, { up: spot.up, x: spot.x, side: spot.side, jump: null });
  spot.marks = look.marks;
  if (team) who.home = spot;
  trail.push(spot);
  if (!calm.matches) who.landing = { age: 0, x: spot.x, up: spot.up, side: spot.side };
  return spot;
}

const TEETER = 0.5, DROP = 1.3; // seconds of wobbling, then of falling
const LONGEST_DROP = 1400;      // art pixels
// Moves someone down their fall, until they hit the ground.
function tumble(who, seconds) {
  const { fall } = who;
  if (!fall || fall.t === 1) return;
  fall.age += seconds;
  const t = fall.t = clamp((fall.age - TEETER) / DROP, 0, 1);
  if (!t) return;
  if (team) { // the ground is far below the screen
    who.up = fall.from.up - START * t * t;
    if (t === 1) fall.onGround?.();
    return;
  }
  // From very high up, the middle of the fall is skipped. They are too fast by then to notice.
  const drop = Math.min(fall.from.up, LONGEST_DROP);
  climber.up = (t < 0.5 ? fall.from.up : drop) - drop * t * t + Math.sin(t * Math.PI) * 24;
  climber.x = mix(fall.from.x, trail[0].x, t);
  if (t < 1) return;
  climber.up = 0;
  fall.onGround?.();
  if (calm.matches) return;
  for (let i = 0; i < 40; i++) { // a puff of dust
    leaves.push({
      x: climber.x + (Math.random() - 0.5) * 24, up: 1, age: 0.4, size: i % 3 ? 2 : 3, color: world.cloud[2 + i % 4],
      vx: (Math.random() - 0.5) * 130, vy: 10 + Math.random() * 35,
    });
  }
}

let lastTime = 0;
function frame(time) {
  const seconds = Math.min(0.05, (time - lastTime) / 1000); // seconds since the last frame
  lastTime = time;

  // While the box is between two sizes `floorTop` gives null, and everything stays where it was.
  const top = floorTop?.() ?? null;
  if (top !== null) foot = Math.max(30, Math.round(top * H / canvas.clientHeight));

  if (fly(climber, seconds, skin)) land(climber);
  for (const ghost of ghosts) {
    if (!fly(ghost, seconds, ghost.look)) continue;
    if (team) land(ghost);
    else touchDown(ghost, ghost.look);
  }
  for (const who of team ?? [climber]) {
    who.slip = Math.max(0, who.slip - seconds);
    tumble(who, seconds);
  }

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

  const aim = team ? cliffCamera() : climber.up;
  camera = calm.matches ? aim : mix(camera, aim, 1 - Math.exp(-seconds * 6));
  if (climber.fall?.t > 0 && !team) camera = clamp(camera, climber.up - 12, climber.up + 12); // keep up with a fall
  // A big or heavy landing shakes the screen for a moment.
  const shake = show && !team ? Math.max(0, 0.4 - show.age) * (show.level * 4 + (skin.thuds ? 14 : 0)) : 0;
  const steady = camera;
  camera += Math.sin(time / 14) * shake;
  draw(calm.matches ? 0 : time);
  camera = steady;
  if (before) {
    ctx.globalAlpha = clamp(1 - before.age / 0.35, 0, 1);
    ctx.drawImage(before.picture, 0, 0, W, H);
    ctx.globalAlpha = 1;
    if ((before.age += seconds) > 0.35) before = null;
  }
  requestAnimationFrame(frame);
}

const lookOf = (who) => (who === climber ? skin : who.look);

// Climbathon: where the camera should be to show everyone who is still on the cliff. A phone's
// keyboard leaves little room: first the lowest names go, then what the highest said. If that is
// not enough, it stays with whoever has to answer.
function cliffCamera() {
  const upOf = (who) => Math.max(who.up, who.jump?.to.up ?? 0);
  const ups = team.filter((who) => !who.fall).map(upOf);
  if (!ups.length) return camera;
  const fit = (low, high) => Math.max(low - 28, high + 60 - footLine()); // 28: ledge and name. 60: head and bubble
  const low = Math.min(...ups), high = Math.max(...ups), best = fit(low, high);
  if (best <= low) return best;
  if (high + 34 - footLine() <= low) return low;
  return team[turn].fall ? best : fit(upOf(team[turn]), upOf(team[turn]));
}

function land(who) {
  const spot = touchDown(who, lookOf(who));
  spot.onLand?.();
  if (calm.matches) return;
  // Bigger climbs land harder: more confetti and rings, a light show, then fireworks.
  const power = spot.level;
  if (!team) camera -= 2 + power * 1.5;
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

// A small still picture of a skin, for the Customize screen.
export function skinPicture(look) {
  const room = look.room ?? 1;
  const picture = makeCanvas(60 * room, Math.round(52 * room));
  drawClimber(picture.getContext('2d'), look, Math.round(30 * room) + 1, picture.height - 2, 0, false, 0);
  return picture;
}

// Remembers what is on screen, to fade it out over whatever comes next.
function keepPicture() {
  if (!lastTime || calm.matches) return;
  before = { picture: makeCanvas(W, H), age: 0 };
  before.picture.getContext('2d').drawImage(canvas, 0, 0);
}

// Changes the map. An id we don't know gives the tree.
export function travelTo(id) {
  chosen = MAPS.find((map) => map.id === id) ?? TREE;
  if (!team && chosen !== world) { // a Climbathon stays on its cliff, and resetScene goes to the map
    keepPicture();
    world = chosen;
    chunks = new Map();
    paintBackdrops();
    for (const spot of [...trail, climber.jump?.to, ...ghosts.map((ghost) => ghost.jump?.to)]) {
      if (spot?.perch) spot.perch = paintPerch(spot.side, spot.color, spot.up);
    }
  }
  return chosen.id;
}

// The map on the screen, which isn't the chosen one during a Climbathon.
export const shownMap = () => world.id;

// What the part of the map is called where `zone` (a place in rules.ZONES) begins.
export const zoneName = (zone) => world.zones[zone];

// A small still picture of a map, for the Customize screen. Painting one is slow, so each is kept.
const mapPictures = new Map();
export function mapPicture(map) {
  if (mapPictures.has(map)) return mapPictures.get(map);
  const picture = makeCanvas(96, 64), pen = picture.getContext('2d');
  pen.fillStyle = map.sky[2];
  pen.fillRect(0, 0, 96, 64);
  const wide = map.pictureWide ?? W;
  pen.drawImage(map.paintChunk(map.pictureFrom ?? 0, CHUNK, wide, false), Math.round(48 - wide / 2), -70);
  mapPictures.set(map, picture);
  return picture;
}

function enterWorld(map, shape) {
  if (map !== world || shape !== endless) chunks = new Map(); // the trees have different shapes
  endless = shape;
  if (map === world) return;
  world = map;
  paintBackdrops();
}
function clearSky() {
  leaves = [];
  rings = [];
  fireworks = [];
  show = null;
}

// Puts the climber back on the ground. In a party the rivals stand there too: each is
// { skin, colors, tag }, see `ghosts`.
export function resetScene({ isEndless = false, rivals = [] } = {}) {
  keepPicture();
  team = null;
  resize();
  enterWorld(chosen, isEndless);
  climber = { up: 0, x: Math.round(W / 2) - 4, side: -1, slip: 0 };
  trail = [{ up: 0, x: climber.x }];
  clearSky();
  camera = 0;
  ghosts = rivals.map(({ skin: id, colors, tag }, i) => {
    const offset = rivals.length > 1 ? Math.round((i / (rivals.length - 1) * 2 - 1) * reach()) : 0;
    return { up: 0, x: rivalX(0, offset), side: 1, offset, look: rivalLook(id, colors), colors, tag };
  });
}

// Puts the climber's feet on something on the page, like the menu's box, so it never hides them.
// `top` returns where that is, in CSS pixels from the top of the screen. null: back to normal.
export function standOn(top) {
  floorTop = top;
  foot = null;
}

// Starts a jump to the branch at `up`.
function leapTo(who, up, side, color, more) {
  const { offset } = who;
  const to = { up, side, offset, x: who === climber ? perchX(up, side) : rivalX(up, offset), color, perch: paintPerch(side, color, up), ...more };
  who.jump = { from: { up: who.up, x: who.x }, to, age: 0, hook: 0, t: 0, flip: to.x < who.x };
}

// Sends a rival (by number) to their new total height. They stay put if it has not changed.
export function setRival(i, totalMetres) {
  const ghost = ghosts[i];
  if (ghost.jump) touchDown(ghost, ghost.look);
  const up = toUp(totalMetres);
  if (up === ghost.up) return;
  leapTo(ghost, up, 1, ghost.colors[0]);
  if (calm.matches) touchDown(ghost, ghost.look);
}

// Sends the climber up to a new total height. onLand runs when the feet touch down.
export function climbTo(totalMetres, level, onLand) {
  if (climber.jump) land(climber); // finish the last jump at once if the player is very quick
  // With rivals on the right-hand side, stay on the left so they never overlap.
  leapTo(climber, toUp(totalMetres), ghosts.length ? -1 : -climber.side, LEVELS[level].color, { onLand, level });
  if (calm.matches) land(climber);
}

// A miss: the climber wobbles but stays where they are.
export function slip() { climber.slip = 0.5; }

// The last slip: the climber wobbles, then falls all the way down. onGround runs when they hit it.
export function fall(onGround) {
  if (climber.jump) land(climber);
  slip();
  climber.fall = { age: 0, t: 0, from: { up: climber.up, x: climber.x }, onGround };
  if (calm.matches) tumble(climber, TEETER + DROP); // straight to the ground
}

// ---------- Climbathon ----------

const ledgeWide = () => Math.min(Math.round(laneWide()) - 10, 64); // with a gap to the next one
function ledgeFor({ lane, colors }, steps) {
  const up = START + steps * stepTall();
  return { up, lane, side: lane < team.length / 2 ? -1 : 1, x: laneX(lane), color: colors[0], level: 0, perch: paintLedge(ledgeWide(), colors[0], up) };
}

// Lines everyone up on the cliff. Each player is { skin, colors, tag, bubble, isYou, steps, lives },
// where `steps` is how many ledges they have climbed. `tag` and `bubble` are their name and their
// answer on the page. Without lives they are not on the cliff any more.
export function startCliff(players) {
  keepPicture();
  clearSky();
  turn = 0;
  trail = [];
  team = players.map(({ skin: id, isYou, ...player }, lane) => ({ ...player, lane, slip: 0, look: isYou ? null : rivalLook(id, player.colors) }));
  resize();
  enterWorld(MOUNTAIN, 'wide');
  for (const who of team) {
    who.home = ledgeFor(who, who.steps);
    Object.assign(who, { up: who.home.up, x: who.home.x, side: who.home.side });
    if (!who.lives) who.fall = { age: 9, t: 1, from: { up: who.up, x: who.x } };
    trail.push(who.home);
  }
  climber = team.find((who) => !who.look);
  ghosts = team.filter((who) => who.look);
  camera = cliffCamera();
}

// Sends a player to another ledge. onLand runs when they get there.
export function hop(lane, steps, level, onLand) {
  const who = team[lane];
  if (who.jump) land(who);
  const to = { ...ledgeFor(who, steps), level, onLand };
  who.jump = { from: { up: who.up, x: who.x }, to, age: 0, hook: 0, t: 0, flip: to.side > 0 };
  if (calm.matches) land(who);
}

// Whose turn it is, so the camera stays with them when there is no room for everyone.
export function setTurn(lane) { turn = lane; }

// Someone falls off the cliff. onGround runs when they hit the ground, far below.
export function dropOff(lane, onGround) {
  const who = team[lane];
  if (who.jump) land(who);
  who.lives = 0;
  who.slip = 0.5;
  who.fall = { age: 0, t: 0, from: { up: who.up, x: who.x }, onGround };
  if (calm.matches) tumble(who, TEETER + DROP);
}

// A miss: they wobble, and have `lives` left. Without any they fall.
export function loseLife(lane, lives, onGround) {
  const who = team[lane];
  if (who.jump) land(who);
  who.lives = lives;
  who.slip = 0.6;
  if (!lives) dropOff(lane, onGround);
}

resize();
resetScene();
addEventListener('resize', resize);
requestAnimationFrame(frame);
