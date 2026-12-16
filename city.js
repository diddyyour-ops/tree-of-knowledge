// city.js: the third map, a skyscraper in a neon city where code falls like rain. It has the same
// parts as the tree in art.js, which says what each part is for.
// `up` is the height in art pixels, and `put(x, up, color)` sets one pixel of the slice.

import { clamp, mix, hash, noise, glow, makeCanvas, drawSprite, pixelBuffer, shade, rect } from './pixels.js';

const GLASS = ['#03131a', '#061e27', '#092c35', '#0e3d45', '#165257', '#236d6a', '#3a9085'];
const STEEL = ['#0a2229', '#143640', '#22505a', '#37727a', '#5b9c9d', '#95d0c8'];
const NEON = '#3dffb0', CYAN = '#4fe9f2', GREEN = '#12b87a', PALE = '#c8ffe6', BLUE = '#2b8fc4', WARNING = '#ffd166';
const LIT = [NEON, GREEN, CYAN, '#8affd0', '#1f9c8c'];

const ROOF = 2262;         // where the tower ends on a normal climb
const FLOOR = 11, BAY = 9; // the size of one window with its frame

// Half the width of the tower. It gets thinner in steps, except in endless climbs.
function half(up, W, endless) {
  const step = endless || up < 900 ? 1 : up < 1500 ? 0.86 : up < 1960 ? 0.66 : 0.42;
  return Math.round(Math.min(W * 0.3, 110) * step);
}

// ---------- what is on the tower ----------

// A made-up letter, 5 by 5 pixels and the same on both sides.
function letter(put, x, up, seed, color) {
  for (let row = 0; row < 5; row++) {
    for (let column = 0; column < 3; column++) {
      if (hash(seed * 7 + column, row + 400) < 0.45) continue;
      put(x + column, up + row, color);
      put(x + 4 - column, up + row, color);
    }
  }
}

function frame(put, x, up, width, tall, color) {
  rect(put, x, up, width, 1, color);
  rect(put, x, up + tall - 1, width, 1, color);
  rect(put, x, up, 1, tall, color);
  rect(put, x + width - 1, up, 1, tall, color);
}

// A screen as wide as a truck, with a picture made of light.
function screen(put, x, up, seed) {
  rect(put, x - 26, up, 53, 38, GLASS[0]);
  for (let dy = 2; dy < 36; dy++) {
    for (let dx = -24; dx <= 24; dx++) {
      const eye = Math.hypot(dx / 1.9, dy - 19), lid = Math.abs(dy - 19) < 12 * Math.cos(dx / 15.5);
      let color = dy % 2 ? '#07343a' : '#0a4547';
      if (lid) color = eye < 3 ? GLASS[0] : eye < 7 ? (Math.round(eye) % 2 ? NEON : CYAN) : dy % 2 ? '#1f8f80' : '#176f69';
      put(x + dx, up + dy, color);
    }
  }
  frame(put, x - 26, up, 53, 38, NEON);
  for (let i = 0; i < 6; i++) letter(put, x - 23 + i * 8, up - 8, seed * 10 + i, i % 2 ? CYAN : NEON);
}

// Tall signs that stick to the wall.
function signs(put, x, up, seed) {
  [[-19, 5, CYAN], [-4, 7, NEON], [11, 4, '#8affd0']].forEach(([dx, count, color], n) => {
    rect(put, x + dx, up, 11, count * 8 + 3, GLASS[0]);
    frame(put, x + dx, up, 11, count * 8 + 3, n % 2 ? GREEN : BLUE);
    for (let i = 0; i < count; i++) letter(put, x + dx + 3, up + 3 + i * 8, seed * 20 + n * 9 + i, color);
  });
}

// An open garage with a flying car parked inside.
function garage(put, x, up) {
  for (let dx = -24; dx <= 24; dx++) {
    for (let o = 0; o < 26; o++) put(x + dx, up + o, shade([GLASS[0], '#0b4a48', '#17786a', '#39b593'], 0.8 + (o / 26) * 2, x + dx, o));
  }
  for (const dx of [-16, 0, 16]) rect(put, x + dx - 4, up + 23, 9, 2, PALE);
  CAR.forEach((row, r) => [...row].forEach((pixel, c) => {
    if (CAR_COLORS[2][pixel]) put(x - 8 + c, up + 3 + CAR.length - r, CAR_COLORS[2][pixel]);
  }));
  rect(put, x - 28, up - 3, 57, 3, STEEL[4]);
  for (let dx = -28; dx <= 28; dx++) put(x + dx, up - 2, (dx + 28) % 8 < 4 ? WARNING : GLASS[0]);
  frame(put, x - 25, up, 51, 27, STEEL[3]);
}

// A bare wall with the wires showing.
function circuit(put, x, up, seed) {
  rect(put, x - 24, up, 49, 40, GLASS[1]);
  frame(put, x - 24, up, 49, 40, STEEL[2]);
  rect(put, x - 7, up + 13, 15, 14, GLASS[0]);
  frame(put, x - 7, up + 13, 15, 14, NEON);
  letter(put, x - 2, up + 17, seed, PALE);
  for (let i = 0; i < 6; i++) {
    for (const side of [-1, 1]) {
      const from = up + 14 + i * 2, to = up + 4 + i * 6, bend = 9 + Math.round(hash(i, side + 420) * 4), color = i % 2 ? GREEN : BLUE;
      rect(put, side > 0 ? x + 8 : x - bend, from, bend - 7, 1, color);
      rect(put, x + side * bend, Math.min(from, to), 1, Math.abs(to - from) + 1, color);
      rect(put, side > 0 ? x + bend : x - 20, to, 21 - bend, 1, color);
      rect(put, x + side * 20 - 1, to - 1, 3, 3, i % 2 ? NEON : CYAN);
    }
  }
}

// Big fans that keep the machines inside cool.
function fans(put, x, up) {
  rect(put, x - 26, up, 53, 25, STEEL[1]);
  frame(put, x - 26, up, 53, 25, STEEL[3]);
  for (const dx of [-13, 13]) {
    for (let dy = -10; dy <= 10; dy++) {
      for (let o = -10; o <= 10; o++) {
        const ring = Math.hypot(o, dy);
        if (ring > 10.4) continue;
        const blade = Math.sin(Math.atan2(dy, o) * 4 + ring * 0.25) > 0.1;
        put(x + dx + o, up + 12 + dy, ring > 9 ? STEEL[4] : ring < 2 ? NEON : blade ? STEEL[2] : '#0c5f56');
      }
    }
  }
}

// A round window into a room full of servers.
function core(put, x, up) {
  for (let dy = -20; dy <= 20; dy++) {
    for (let dx = -20; dx <= 20; dx++) {
      const ring = Math.hypot(dx, dy);
      if (ring > 20.4) continue;
      let color = shade([GLASS[0], '#0a4a46', '#139072', NEON, PALE], 3.9 - ring * 0.2, dx, dy);
      if (Math.abs(ring - 11) < 0.7 || Math.abs(ring - 16) < 0.6) color = Math.atan2(dy, dx) % 1 > 0.3 ? CYAN : '#0a4a46';
      put(x + dx, up + 20 + dy, ring > 18.5 ? STEEL[4] : color);
    }
  }
}

// ---------- the tower ----------

function paintWall(put, W, up, endless) {
  const middle = Math.round(W / 2), wide = half(up, W, endless);
  const above = half(up + 3, W, endless); // thinner just above? Then this is the edge of a terrace
  const floor = Math.floor(up / FLOOR), high = up - floor * FLOOR, band = floor % 9 === 0;
  for (let dx = -wide; dx <= wide; dx++) {
    const bay = Math.floor((dx + BAY * 50) / BAY), across = dx + BAY * 50 - bay * BAY;
    const light = 1 - (dx / wide) * 0.9;
    let color;
    if (Math.abs(dx) > above) color = STEEL[5];
    else if (dx < -wide + 2) color = NEON;
    else if (dx > wide - 2) color = BLUE;
    else if (band) color = high === 5 ? (bay % 4 ? GREEN : CYAN) : shade(STEEL, 1.2 + light + (high > 8 ? 1 : 0), dx, up);
    else if (across < 2) color = shade(GLASS, 3 + light - across, dx, up);
    else if (high < 2) color = shade(GLASS, 2.4 + light, dx, up);
    else {
      const lit = hash(bay, floor + 500);
      const blind = high > 3 + hash(bay, floor + 900) * 10; // some are half closed
      if (lit < 0.13 && !blind) color = LIT[Math.floor(lit * 38)];
      else if (lit < 0.34) color = high % 2 ? '#0c4a4a' : '#0f5c56';
      else color = shade(GLASS, 0.6 + light * 0.7 + (noise((dx + up) / 17, (dx - up) / 60) - 0.4) * 3, dx, up); // the sky, mirrored
    }
    put(middle + dx, up, color);
  }
}

const GAP = 112; // between one thing on the tower and the next
const BUILDS = [signs, garage, screen, circuit, fans, core];

function paintChunk(index, size, W, endless) {
  const { set, finish } = pixelBuffer(W, size);
  const bottom = index * size, top = bottom + size, middle = Math.round(W / 2);
  const put = (x, up, hex) => set(Math.floor(x), top - 1 - Math.floor(up), hex);

  if (bottom < 0) { // a wet street that mirrors the lights
    for (let up = bottom; up < 0; up++) {
      for (let x = 0; x < W; x++) {
        const deep = -up, sign = noise(x / 7, 3) ** 3 * clamp(1 - deep / 110, 0, 1);
        const ripple = hash(x >> 2, up) < 0.75;
        let color = shade(GLASS, 1.6 - deep / 90 + (ripple ? sign * 7 : 0), x, up);
        if (up > -3) color = up === -1 ? NEON : STEEL[2];
        else if (up < -22 && up > -26 && x % 34 < 18) color = '#1fa58a'; // lane marks
        put(x, up, color);
      }
    }
  }
  for (let up = Math.max(bottom, 0); up < top && (endless || up <= ROOF); up++) paintWall(put, W, up, endless);

  for (let i = Math.max(0, Math.floor((bottom - 260) / GAP)); 96 + i * GAP < top + 60; i++) {
    const up = Math.round(96 + i * GAP + hash(i, 410) * 22), wide = half(up, W, endless);
    if (!endless && up > 1900) break; // the top is too thin
    BUILDS[i % BUILDS.length](put, middle + Math.round((hash(i, 411) - 0.5) * 14), up, i);
    if (wide < 80) continue;
    for (const side of [-1, 1]) { // a laptop has room for signs on both sides
      const count = 3 + Math.floor(hash(i, side + 430) * 4), x = middle + Math.round(side * wide * 0.8) - 5, from = up - 10 + side * 16;
      rect(put, x, from, 11, count * 8 + 3, GLASS[0]);
      frame(put, x, from, 11, count * 8 + 3, side > 0 ? GREEN : BLUE);
      for (let k = 0; k < count; k++) letter(put, x + 3, from + 3 + k * 8, i * 30 + side * 9 + k, side > 0 ? CYAN : NEON);
    }
  }

  if (bottom <= 0) { // the entrance
    const x = middle - 4;
    rect(put, x - 22, 0, 45, 40, GLASS[0]);
    for (let dx = -19; dx <= 19; dx++) for (let o = 0; o < 36; o++) put(x + dx, o, shade(['#0a3b3f', '#117063', '#25b88a', '#9dffd6'], 3 - Math.hypot(dx / 10, (o - 10) / 11) * 1.5, x + dx, o));
    frame(put, x - 22, 0, 45, 40, NEON);
    frame(put, x - 24, 0, 49, 42, GREEN);
    for (let i = 0; i < 5; i++) letter(put, x - 18 + i * 8, 45, 70 + i, CYAN);
  }
  if (!endless && top > ROOF) { // the mast on the roof, which sends out the signal
    for (let o = 0; o < 74; o++) {
      const wide = Math.round(mix(9, 1, o / 74));
      put(middle - wide, ROOF + o, STEEL[5]);
      put(middle + wide, ROOF + o, STEEL[3]);
      if (o % 10 === 0) rect(put, middle - wide, ROOF + o, wide * 2 + 1, 1, STEEL[4]);
      else put(middle - wide + Math.round((o % 10) / 10 * wide * 2), ROOF + o, STEEL[3]);
    }
    for (const o of [26, 46]) rect(put, middle - 12 + o / 8, ROOF + o, 25 - o / 4, 2, NEON);
    rect(put, middle - 1, ROOF + 74, 3, 4, PALE);
  }
  return finish();
}

// ---------- what you land on ----------

const isPad = (up) => hash(Math.round(up), 477) < 0.35; // the others are balconies

function paintPerch(side, color, stand, up, standRow) {
  const width = stand * 2 + 1;
  const { set, finish } = pixelBuffer(width, 58);
  const put = (x, y, hex) => set(side > 0 ? x : width - 1 - x, standRow - y, hex); // here `y` goes up from the feet
  if (isPad(up)) { // a landing pad for flying cars, on a thick arm
    for (let x = 0; x < stand; x++) for (let o = 0; o < 6; o++) put(x, -7 - o - Math.round((1 - x / stand) * 5), STEEL[o < 1 ? 4 : o < 4 ? 2 : 1]);
    const wide = stand - 4;
    for (let dx = -wide; dx <= wide; dx++) {
      const deep = Math.round(Math.sqrt(1 - (dx / (wide + 1)) ** 2) * 9);
      for (let o = 0; o < deep; o++) put(stand + dx, -o, o < 2 ? STEEL[5 - o] : o < 4 ? (dx + 60) % 8 < 4 ? WARNING : GLASS[0] : STEEL[o < 6 ? 2 : 1]);
      if (Math.abs(dx) < 9) rect(put, stand + dx, -13 - (hash(dx, 12) * 4 | 0), 1, 4, dx % 2 ? NEON : '#0f8f72');
    }
  } else { // a steel balcony with a strip of light and a sign underneath
    for (let x = 0; x < width; x++) {
      rect(put, x, -5, 1, 6, STEEL[3]);
      put(x, -1, STEEL[5]);
      put(x, -5, STEEL[1]);
      put(x, -6, x % 12 < 9 ? NEON : GREEN);
      const strut = Math.round(20 - x * 0.75);
      if (strut > 6) rect(put, x, -strut - 1, 1, 3, STEEL[2]);
    }
    const x = width - 15;
    rect(put, x, -20, 11, 13, GLASS[0]);
    frame(put, x, -20, 11, 13, CYAN);
    letter(put, x + 3, -16, Math.round(up), PALE);
  }
  for (let x = stand - 12; x <= stand + 12; x++) {
    put(x, 0, x % 6 === 1 ? '#ffffff' : color);
    if (hash(x, 9) < 0.6) put(x, -1, color);
  }
  return finish();
}

// ---------- far away ----------

const FAR_TALL = 330;
const SMOG = '#12615a';
// A pale moon, and three rows of buildings that stand in glowing smog.
function paintFar(W) {
  const far = pixelBuffer(W, FAR_TALL);
  const size = W < 250 ? 20 : 32, moonX = Math.round(W * 0.86), moonUp = 250;
  for (let dy = -size; dy <= size; dy++) {
    if ((dy + size) % 9 === 8) continue; // lines, like on an old screen
    for (let dx = -size; dx <= size; dx++) {
      if (Math.hypot(dx, dy) <= size) far.set(moonX + dx, FAR_TALL - moonUp - dy, shade(['#2f9c8c', '#62cdb0', '#b5f5d8'], 1.2 + dy / size + noise(dx / 8, dy / 8) - 0.5, dx, dy));
    }
  }
  [['#0d4a4d', 120, 130, 24, '#1c7d74'], ['#093a41', 80, 120, 30, '#27a58a'], ['#062a33', 40, 100, 36, NEON]].forEach(([color, low, rise, step, lamp], row) => {
    for (let i = -1; i * step < W; i++) {
      const left = i * step + Math.round(hash(i, row + 440) * 8), wide = step - 5 - Math.round(hash(i, row + 443) * 7);
      const tall = Math.round(low + hash(i, row + 446) ** 1.5 * rise);
      const slope = hash(i, row + 449) < 0.3 ? 1 : 0; // some roofs are slanted
      for (let x = 0; x < wide; x++) {
        const top = tall - slope * Math.round(x * 0.8);
        for (let up = 0; up < top; up++) {
          const misty = up < 40 + (hash(left + x, up) - 0.5) * 30;
          const lit = x > 1 && x < wide - 2 && x % 3 && up % 4 > 1 && up < top - 4 && hash((left + x) / 3 | 0, (up >> 2) + row * 90) < 0.2;
          far.set(left + x, FAR_TALL - 1 - up, misty ? SMOG : lit ? lamp : x === 0 || up === top - 1 ? lamp : color);
        }
      }
      if (hash(i, row + 452) < 0.4) for (let o = 0; o < 16; o++) far.set(left + (wide >> 1), FAR_TALL - tall - o, o === 15 ? PALE : lamp);
    }
  });
  return far.finish();
}

// ---------- what moves ----------

const CAR = [ // they fly to the right
  '.....kkkkkk.......',
  '...kkggggggkk.....',
  '.kkbggggggggbkk...',
  'rkBBBBBBBBBBBBBkw.',
  'rbbbbbbbbbbbbbbbw.',
  '.kkkkkkkkkkkkkkk..',
  '...ccc....ccc.....',
];
const CAR_COLORS = [['#1f9c8c', '#5fe0c0'], ['#2b6f9c', '#69b8dc'], ['#8fb8b0', '#e0fff2']].map(([b, B]) =>
  ({ k: '#03131a', g: '#0f5c66', b, B, r: '#ff5c78', w: '#f4fff8', c: CYAN }));
const PLANE = [
  '.kkk....................................',
  '.kbbkk.................kkkkk............',
  '.kbbbbkk.............kkggggggkk.........',
  'cbBBBBBBkkkkkkkkkkkkkBggggggggBkkkk.....',
  'cbBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBkkk..',
  'cbbbbbbbNNNNNNNNNNNNNNNNNNNbbbbbbbbbbbbw',
  '.kkbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbkkk..',
  '...kkkkkkbbbbbbbbbbbkkkkkkkkkkkkkkk.....',
  '.......kbbbbbbbbkkk.....................',
  '......kbbbbbkkk.........................',
  '.....ckkkkk.............................',
];
const PLANE_COLORS = { k: '#03131a', b: '#37727a', B: '#95d0c8', g: '#4fe9f2', N: NEON, c: CYAN, w: '#f4fff8' };

// Falling code. The letters are drawn once, in four strengths, and then copied.
const LETTERS = 12;
let code = null;
function paintCode() {
  const sheet = makeCanvas(LETTERS * 5, 4 * 6), pen = sheet.getContext('2d');
  ['#0b6b50', '#17a872', NEON, '#e6fff4'].forEach((color, strength) => {
    pen.fillStyle = color;
    for (let n = 0; n < LETTERS; n++) {
      for (let i = 0; i < 20; i++) if (hash(n * 3 + i, 460) < 0.55) pen.fillRect(n * 5 + i % 4, strength * 6 + (i >> 2), 1, 1);
    }
  });
  return sheet;
}

function drawLife(ctx, { W, H, camera, screenY }, time) {
  code ??= paintCode();
  const streams = Math.round(W / 13);
  for (let i = 0; i < streams; i++) {
    const x = Math.round((i + hash(i, 461) * 0.6) * 13), long = 6 + Math.floor(hash(i, 462) * 9), span = H + long * 7 + hash(i, 463) * 260;
    const head = (((hash(i, 464) * span + camera + time * (0.035 + hash(i, 465) * 0.05)) % span) + span) % span;
    for (let k = 0; k < long; k++) {
      const row = Math.floor(head / 7) - k, y = row * 7;
      if (y < -6 || y > H) continue;
      const strength = k === 0 ? 3 : k < 3 ? 2 : k < long * 0.6 ? 1 : 0;
      const n = Math.floor(hash(i * 31 + row, 466 + Math.floor(time / 900 + hash(row, i))) * LETTERS);
      ctx.globalAlpha = k ? 0.6 * (1 - k / long) : 0.9;
      ctx.drawImage(code, n * 5, strength * 6, 4, 5, x, y, 4, 5);
    }
  }
  ctx.globalAlpha = 1;

  // Flying cars keep to their lanes, one above the other.
  for (let i = 0; i < 6; i++) {
    const high = 110 + i * 150, up = high + Math.max(0, Math.round((camera - high) / 900)) * 900;
    const y = screenY(up) + Math.round(Math.sin(time / 400 + i) * 2), trip = (time / (7000 + i * 1300) + hash(i, 470)) % 1 / 0.3;
    if (trip > 1 || y < -10 || y > H + 10) continue;
    const way = i % 2 ? 1 : -1, x = Math.round(W / 2 + way * (trip - 0.5) * (W + 90));
    for (let o = 0; o < 26; o++) { // the streak of light behind it
      ctx.globalAlpha = 0.5 * (1 - o / 26);
      ctx.fillStyle = o % 3 ? '#ff5c78' : '#ffb0a0';
      ctx.fillRect(x - way * (9 + o), y - 4, 1, 1);
    }
    ctx.globalAlpha = 1;
    glow(ctx, x + way * 14, y - 4, 13, '#8ad8c0', 0.5);
    glow(ctx, x, y + 1, 11, '#1fb0b8', 0.6);
    drawSprite(ctx, CAR, x, y, CAR_COLORS[i % 3], way < 0);
  }

  // Planes only fly high up.
  const flight = (time % 13000) / 5200;
  if (time && camera > 620 && flight < 1) {
    const turn = Math.floor(time / 13000), way = turn % 2 ? -1 : 1;
    const x = Math.round(W / 2 + way * (flight - 0.5) * (W + 150)), y = Math.round(H * (0.14 + hash(turn, 480) * 0.16) - flight * 12);
    for (let o = 0; o < 60; o++) {
      ctx.globalAlpha = 0.55 * (1 - o / 60);
      ctx.fillStyle = o < 12 ? PALE : CYAN;
      ctx.fillRect(x - way * (21 + o), y - 7, 1, o < 20 ? 2 : 1);
    }
    ctx.globalAlpha = 1;
    glow(ctx, x - way * 21, y - 6, 12, '#2fc0d0', 0.9);
    drawSprite(ctx, PLANE, x, y, PLANE_COLORS, way < 0);
    if (Math.floor(time / 350) % 2) glow(ctx, x - way * 12, y, 7, '#ff5c78', 1); // a blinking light
  }
}

export const CITY = {
  id: 'city', name: 'Neon City', climbs: 20,
  zones: ['the neon streets', 'the lower floors', 'the giant screens', 'the smog line', 'the flight lanes', 'the antenna decks', 'the signal tower'],
  sky: ['#12685f', '#0d5355', '#093f48', '#062d39', '#04202c', '#031620', '#020d15'],
  cloud: ['#0a3a42', '#0f5054', '#176a66', '#25877a', '#3fae95', '#7fdcbc'],
  clouds: { from: 640, gap: 90 },
  farSpeed: 0.13, mist: SMOG,
  stars: (camera) => clamp((camera - 900) / 900, 0, 1),
  half, paintChunk, paintPerch, paintFar, drawLife,
};
