// Colour, noise and canvas helpers shared by the art renderers.
export function hexToRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbToHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
export const lighten = (c, t) => mix(c, '#ffffff', t);
export const darken = (c, t) => mix(c, '#000000', t);
export function jitter(c, amt, rand) {
  const [r, g, b] = hexToRgb(c);
  const k = (rand() - 0.5) * amt;
  return rgbToHex(r * (1 + k) + (rand() - 0.5) * amt * 40, g * (1 + k) + (rand() - 0.5) * amt * 40, b * (1 + k) + (rand() - 0.5) * amt * 40);
}
export const rgba = (c, a) => { const [r, g, b] = hexToRgb(c); return `rgba(${r},${g},${b},${a})`; };

export function mkRand(seed) {
  let t = seed >>> 0;
  return () => { t = (t + 0x6d2b79f5) >>> 0; let r = Math.imul(t ^ (t >>> 15), t | 1); r ^= r + Math.imul(r ^ (r >>> 7), r | 61); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function canvas(w, h) {
  const c = typeof OffscreenCanvas !== 'undefined' && !globalThis.__noOffscreen ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  return c;
}

/** Smooth tileable value noise into a canvas: used for glass mottling, parchment, stone. */
const noiseCache = {};
export function noiseCanvas(size = 256, seed = 7, octaves = 4, base = 4) {
  const key = size + ':' + seed + ':' + octaves + ':' + base;
  if (noiseCache[key]) return noiseCache[key];
  const rand = mkRand(seed);
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const acc = new Float32Array(size * size);
  let amp = 1, tot = 0;
  for (let o = 0; o < octaves; o++) {
    const g = base << o;
    const grid = new Float32Array(g * g).map(() => rand());
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * g, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * g, x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx);
        const a = grid[(y0 % g) * g + (x0 % g)], b = grid[(y0 % g) * g + ((x0 + 1) % g)];
        const c2 = grid[((y0 + 1) % g) * g + (x0 % g)], d = grid[((y0 + 1) % g) * g + ((x0 + 1) % g)];
        acc[y * size + x] += amp * (a + (b - a) * sx + (c2 - a + (a - b + d - c2) * sx) * sy);
      }
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < size * size; i++) {
    const v = Math.round((acc[i] / tot) * 255);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  noiseCache[key] = c;
  return c;
}

/** Pointed Gothic arch (card-space). Returns an SVG path string and a Path2D builder. */
export function archPath(x, y, w, h, rise = 0.36) {
  const ys = y + h * rise, xm = x + w / 2;
  return `M${x},${y + h} L${x},${ys} C${x},${ys - h * rise * 0.55} ${xm - w * 0.2},${y + h * rise * 0.08} ${xm},${y} C${xm + w * 0.2},${y + h * rise * 0.08} ${x + w},${ys - h * rise * 0.55} ${x + w},${ys} L${x + w},${y + h} Z`;
}

export async function toBlobURL(c, type = 'image/webp', q = 0.9) {
  let blob;
  if (c.convertToBlob) blob = await c.convertToBlob({ type, quality: q });
  else blob = await new Promise((r) => c.toBlob(r, type, q));
  return URL.createObjectURL(blob);
}
