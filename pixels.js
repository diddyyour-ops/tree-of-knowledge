// pixels.js: the small drawing tools that art.js and skins.js share.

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
