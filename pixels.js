// pixels.js: the small drawing tools that art.js, the maps and skins.js share.

export const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
export const mix = (a, b, t) => a + (b - a) * t;

// A fixed "random" number from 0 to 1 for each grid square, so the tree never changes shape.
export function hash(x, y = 0) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// Value noise: blends neighbouring hash values into smooth blobs.
export function noise(x, y) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return mix(
    mix(hash(x0, y0), hash(x0 + 1, y0), sx),
    mix(hash(x0, y0 + 1), hash(x0 + 1, y0 + 1), sx), sy);
}

export function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// A soft round light.
export function glow(ctx, x, y, radius, color, strength) {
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

// Draws a picture made of letters. `colors` says which color each letter is, and `x`, `y` is the
// middle of its bottom edge.
export function drawSprite(ctx, rows, x, y, colors, flip) {
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      const color = colors[row[c]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x - row.length / 2 + (flip ? row.length - 1 - c : c), y - rows.length + r, 1, 1);
    }
  });
}

// ---------- painting with pixels ----------

// Dithering: a repeating 4x4 pattern that fakes in-between shades using few colors,
// the way 16-bit consoles did.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47;
export const shade = (palette, value, x, y) =>
  palette[clamp(Math.round(value + dither(x, y) * 0.9), 0, palette.length - 1)];

// Lets us set single pixels quickly, then turns them into a picture.
export function pixelBuffer(width, height) {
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
export function clump(set, cx, cy, radius, palette, seed, squash = 1) {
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

// A filled block. `up` is its bottom.
export function rect(put, x, up, width, tall, color) {
  for (let i = 0; i < width; i++) for (let o = 0; o < tall; o++) put(x + i, up + o, color);
}

// The bright strip under the climber's feet, which shows how big the climb was.
export function strip(put, stand, color) {
  for (let x = stand - 12; x <= stand + 12; x++) {
    put(x, 0, x % 6 === 1 ? '#ffffff' : color);
    if (hash(x, 9) < 0.6) put(x, -1, color);
  }
}
