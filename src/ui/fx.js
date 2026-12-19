// Canvas particle & effects layer.
import { Delaunay } from 'd3-delaunay';
import { FACTION_INFO } from '../data/factions.js';

let cv, ctx, W = 0, H = 0, DPR = 1, parts = [], specials = [], running = false, appEl;
const sprites = {};
export const FX_COLORS = {
  concord: ['#fff4c0', '#ffd75a', '#ffffff', '#8fb4ff'],
  thornwood: ['#d8ff8a', '#9ae04a', '#ffe27a', '#ffffff'],
  cinder: ['#ffcf5a', '#ff7a1a', '#ff3a1a', '#fff0b0'],
  drowned: ['#c8fff6', '#6ae0e0', '#b9a6ff', '#ffffff'],
  gloam: ['#b8a8ff', '#6a50c0', '#2a1a4a', '#e0d8ff'],
  neutral: ['#fff0c8', '#e8c890', '#ffffff', '#c8b090'],
};

export function initFX(app) {
  appEl = app;
  cv = document.createElement('canvas');
  cv.id = 'fx';
  app.append(cv);
  ctx = cv.getContext('2d');
  const resize = () => {
    const r = app.getBoundingClientRect();
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = r.height;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
  };
  resize();
  window.addEventListener('resize', resize);
}
function sprite(color) {
  if (sprites[color]) return sprites[color];
  const s = 64, c = document.createElement('canvas');
  c.width = c.height = s;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.18, color); g.addColorStop(0.45, color + '66'); g.addColorStop(1, color + '00');
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  return (sprites[color] = c);
}
const appXY = (x, y) => { const r = appEl.getBoundingClientRect(); return [x - r.left, y - r.top]; };
function start() { if (!running) { running = true; requestAnimationFrame(tick); } }
let last = 0;
function tick(t) {
  const dt = Math.min(0.05, (t - (last || t)) / 1000);
  last = t;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  // specials (rings, flashes, rays, shards, orbs)
  for (let i = specials.length - 1; i >= 0; i--) { const s = specials[i]; s.t += dt; if (s.draw(s, dt) === false || s.t > s.dur) { specials.splice(i, 1); s.done && s.done(); } }
  ctx.globalCompositeOperation = 'lighter';
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life += dt;
    if (p.life >= p.max) { parts.splice(i, 1); continue; }
    p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt;
    p.vy += p.g * dt;
    if (p.wobble) p.vx += Math.sin(p.life * p.wobble + p.seed) * 30 * dt;
    if (p.home) { p.vx += (p.home[0] - p.x) * 8 * dt; p.vy += (p.home[1] - p.y) * 8 * dt; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    const k = p.life / p.max;
    const a = p.fadeIn ? Math.min(1, k * 6) * (1 - k) : 1 - k * k;
    const size = p.size * (p.grow ? 1 + k * p.grow : 1 - k * 0.5);
    if (p.shape === 'leaf') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.life * 6 + p.seed));
      ctx.globalAlpha = a; ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.ellipse(0, 0, size, size * 0.45, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(30,50,10,.6)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-size, 0); ctx.lineTo(size, 0); ctx.stroke();
      ctx.restore(); ctx.globalCompositeOperation = 'lighter';
    } else if (p.shape === 'bubble') {
      ctx.globalAlpha = a * 0.8; ctx.strokeStyle = p.color; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(p.x, p.y, size, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = a * 0.6; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p.x - size * 0.35, p.y - size * 0.35, size * 0.25, 0, 7); ctx.fill();
    } else if (p.shape === 'smoke') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a * 0.35; ctx.drawImage(sprite(p.color), p.x - size, p.y - size, size * 2, size * 2);
      ctx.globalCompositeOperation = 'lighter';
    } else if (p.shape === 'spark') {
      ctx.globalAlpha = a; ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1, size * 0.35); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke();
    } else {
      const fl = p.flicker ? 0.6 + 0.4 * Math.sin(p.life * 30 + p.seed) : 1;
      ctx.globalAlpha = a * fl; ctx.drawImage(sprite(p.color), p.x - size, p.y - size, size * 2, size * 2);
    }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  if (parts.length || specials.length) requestAnimationFrame(tick);
  else { running = false; last = 0; ctx.clearRect(0, 0, W, H); }
}
function add(p) {
  if (parts.length > 900) parts.splice(0, 100);
  parts.push({ vx: 0, vy: 0, g: 0, drag: 1.5, rot: 0, vr: 0, life: 0, max: 1, size: 4, seed: Math.random() * 10, ...p });
  start();
}
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

/** Faction-flavoured burst at client coords. */
export function burst(x, y, faction = 'neutral', { n = 40, power = 1, spread = Math.PI * 2, dir = -Math.PI / 2, size = 1 } = {}) {
  [x, y] = appXY(x, y);
  const cols = FX_COLORS[faction] || FX_COLORS.neutral;
  for (let i = 0; i < n; i++) {
    const a = dir + (Math.random() - 0.5) * spread, sp = rnd(60, 340) * power;
    const base = { x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color: pick(cols), max: rnd(0.5, 1.2), size: rnd(2, 6) * size };
    if (faction === 'thornwood' && i % 3 === 0) add({ ...base, shape: 'leaf', size: rnd(4, 8) * size, color: pick(['#7ac83a', '#a8e05a', '#e0c040', '#5a9a2a']), g: 120, vr: rnd(-6, 6), max: rnd(1, 1.8), drag: 2.2, wobble: 4 });
    else if (faction === 'drowned' && i % 2 === 0) add({ ...base, shape: 'bubble', size: rnd(2, 6) * size, g: -160, max: rnd(0.8, 1.6), wobble: 6 });
    else if (faction === 'cinder' && i % 2 === 0) add({ ...base, flicker: true, g: -220, drag: 1.2, max: rnd(0.6, 1.4) });
    else if (faction === 'gloam' && i % 2 === 0) add({ ...base, shape: 'smoke', size: rnd(10, 22) * size, color: pick(['#2a1a4a', '#4a3a7a', '#120a20']), g: -30, max: rnd(0.9, 1.6), grow: 1.5 });
    else if (i % 4 === 0) add({ ...base, shape: 'spark', size: rnd(2, 4) * size, drag: 3, max: rnd(0.3, 0.7) });
    else add({ ...base, g: faction === 'concord' ? -80 : 60 });
  }
}
/** Particles drawn inward to a point (charging a spell). */
export function gather(x, y, faction = 'neutral', { n = 36, radius = 140, dur = 0.5 } = {}) {
  [x, y] = appXY(x, y);
  const cols = FX_COLORS[faction] || FX_COLORS.neutral;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = rnd(radius * 0.6, radius);
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    add({ x: px, y: py, vx: -Math.sin(a) * 120, vy: Math.cos(a) * 120, home: [x, y], drag: 4, color: pick(cols), max: dur + rnd(0, 0.2), size: rnd(2, 5), fadeIn: true });
  }
}
export function ambient(faction, n = 1) {
  const cols = FX_COLORS[faction] || FX_COLORS.neutral;
  for (let i = 0; i < n; i++) add({ x: rnd(0, W), y: H + 10, vx: rnd(-10, 10), vy: rnd(-40, -15), color: pick(cols), size: rnd(1.5, 3.5), max: rnd(6, 12), drag: 0, fadeIn: true, wobble: 0.6 });
}
export function motes(rectEl, faction, n = 20) {
  const r = rectEl.getBoundingClientRect();
  const cols = FX_COLORS[faction] || FX_COLORS.neutral;
  for (let i = 0; i < n; i++) { const [x, y] = appXY(rnd(r.left, r.right), rnd(r.top, r.bottom)); add({ x, y, vx: rnd(-8, 8), vy: rnd(-30, -10), color: pick(cols), size: rnd(1.5, 3.5), max: rnd(1.5, 3), drag: 0.2, fadeIn: true }); }
}

export function ring(x, y, color = '#ffe8a0', { r0 = 10, r1 = 140, dur = 0.6, width = 6 } = {}) {
  [x, y] = appXY(x, y);
  specials.push({ t: 0, dur, draw: (s) => {
    const k = s.t / s.dur, e = 1 - Math.pow(1 - k, 3);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1 - k; ctx.strokeStyle = color; ctx.lineWidth = width * (1 - k) + 1;
    ctx.beginPath(); ctx.arc(x, y, r0 + (r1 - r0) * e, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  } });
  start();
}
export function flash(x, y, color = '#fff4d0', { r = 160, dur = 0.45 } = {}) {
  [x, y] = appXY(x, y);
  specials.push({ t: 0, dur, draw: (s) => {
    const k = s.t / s.dur;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * (0.6 + k * 0.6));
    g.addColorStop(0, color); g.addColorStop(1, color + '00');
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - k) * 0.9; ctx.fillStyle = g;
    ctx.fillRect(x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  } });
  start();
}
/** Rotating god-rays (legendary reveals, victory). */
export function rays(x, y, color = '#ffe8a0', { dur = 2, r = 420, n = 14, alpha = 0.5 } = {}) {
  [x, y] = appXY(x, y);
  const off = Math.random() * 6;
  specials.push({ t: 0, dur, draw: (s) => {
    const k = s.t / s.dur, a = Math.sin(Math.min(1, k) * Math.PI) * alpha;
    ctx.save(); ctx.translate(x, y); ctx.rotate(off + s.t * 0.35);
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, color); g.addColorStop(1, color + '00');
    ctx.fillStyle = g; ctx.globalAlpha = a;
    for (let i = 0; i < n; i++) { ctx.rotate((Math.PI * 2) / n); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r, -r * 0.07); ctx.lineTo(r, r * 0.07); ctx.closePath(); ctx.fill(); }
    ctx.restore(); ctx.globalAlpha = 1;
  } });
  start();
}
/** A glowing orb that flies from a to b along an arc, leaving a trail. Resolves on arrival. */
export function projectile(a, b, faction = 'neutral', { dur = 0.45, size = 10, arc = 0.25 } = {}) {
  const [x0, y0] = appXY(a.x, a.y), [x1, y1] = appXY(b.x, b.y);
  const cols = FX_COLORS[faction] || FX_COLORS.neutral;
  const mx = (x0 + x1) / 2 - (y1 - y0) * arc, my = (y0 + y1) / 2 + (x1 - x0) * arc;
  return new Promise((res) => {
    specials.push({ t: 0, dur: dur * (window.__speed || 1), done: res, draw: (s, dt) => {
      const k = Math.min(1, s.t / s.dur), e = k * k * (3 - 2 * k);
      const x = (1 - e) * (1 - e) * x0 + 2 * (1 - e) * e * mx + e * e * x1, y = (1 - e) * (1 - e) * y0 + 2 * (1 - e) * e * my + e * e * y1;
      for (let i = 0; i < 3; i++) add({ x: x + rnd(-3, 3), y: y + rnd(-3, 3), vx: rnd(-30, 30), vy: rnd(-30, 30), color: pick(cols), size: rnd(2, size * 0.6), max: rnd(0.25, 0.55), drag: 3, shape: faction === 'drowned' && Math.random() < 0.3 ? 'bubble' : undefined });
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(sprite(cols[0]), x - size * 2.5, y - size * 2.5, size * 5, size * 5);
      ctx.drawImage(sprite('#ffffff'), x - size, y - size, size * 2, size * 2);
      ctx.globalCompositeOperation = 'source-over';
    } });
    start();
  });
}
/** Lightning-ish beam between points (drain, steal). */
export function beam(a, b, color = '#ff6a6a', dur = 0.5) {
  const [x0, y0] = appXY(a.x, a.y), [x1, y1] = appXY(b.x, b.y);
  specials.push({ t: 0, dur, draw: (s) => {
    const k = s.t / s.dur;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - k; ctx.strokeStyle = color; ctx.lineWidth = 3 + 4 * (1 - k); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0);
    for (let i = 1; i < 10; i++) { const t = i / 10; ctx.lineTo(x0 + (x1 - x0) * t + rnd(-8, 8), y0 + (y1 - y0) * t + rnd(-8, 8)); }
    ctx.lineTo(x1, y1); ctx.stroke(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  } });
  start();
}

const imgCache = new Map();
function loadImg(url) {
  if (imgCache.has(url)) return imgCache.get(url);
  const p = new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
  imgCache.set(url, p);
  return p;
}
/** Shatter an element like a stained-glass pane. imgUrl = its art. */
export async function shatter(el, imgUrl, faction = 'neutral', { pieces = 16, power = 1 } = {}) {
  const r = el.getBoundingClientRect();
  const [x0, y0] = appXY(r.left, r.top);
  const w = r.width, h = r.height;
  const img = imgUrl ? await loadImg(imgUrl) : null;
  const pts = [...Array(pieces)].map(() => [Math.random() * w, Math.random() * h]);
  const vor = Delaunay.from(pts).voronoi([0, 0, w, h]);
  const cols = (FACTION_INFO[faction] || FACTION_INFO.neutral).glass;
  const shards = [];
  for (let i = 0; i < pts.length; i++) {
    const poly = vor.cellPolygon(i);
    if (!poly) continue;
    let cx = 0, cy = 0;
    for (const q of poly) { cx += q[0]; cy += q[1]; }
    cx /= poly.length; cy /= poly.length;
    const a = Math.atan2(cy - h / 2, cx - w / 2) + rnd(-0.4, 0.4), sp = rnd(120, 360) * power;
    shards.push({ poly: poly.map(([x, y]) => [x - cx, y - cy]), cx, cy, x: x0 + cx, y: y0 + cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 160, rot: 0, vr: rnd(-8, 8), col: pick(cols) });
  }
  specials.push({ t: 0, dur: 1.3, draw: (s, dt) => {
    const k = s.t / s.dur;
    for (const sh of shards) {
      sh.vy += 900 * dt; sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.rot += sh.vr * dt;
      ctx.save(); ctx.translate(sh.x, sh.y); ctx.rotate(sh.rot); ctx.globalAlpha = Math.max(0, 1 - k * k);
      ctx.beginPath(); sh.poly.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
      ctx.save(); ctx.clip();
      if (img) ctx.drawImage(img, -sh.cx, -sh.cy, w, h); else { ctx.fillStyle = sh.col; ctx.fill(); }
      ctx.fillStyle = `rgba(255,255,255,${0.25 * (1 - k)})`; ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#120d08'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  } });
  const c = r.left + w / 2, m = r.top + h / 2;
  burst(c, m, faction, { n: 18, power: 0.7 });
  for (let i = 0; i < 14; i++) { const [x, y] = appXY(c, m); add({ x, y, vx: rnd(-260, 260), vy: rnd(-300, 60), g: 700, shape: 'spark', color: '#ffffff', size: rnd(1.5, 3), max: rnd(0.4, 0.8), drag: 1 }); }
  start();
}
export function shake(intensity = 6, dur = 320) {
  const el = appEl.querySelector('.screen:not(.leave)');
  if (!el || document.body.classList.contains('reduce-motion')) return;
  const kf = [];
  for (let i = 0; i < 8; i++) { const f = (1 - i / 8) * intensity; kf.push({ transform: `translate(${rnd(-f, f)}px, ${rnd(-f, f)}px)` }); }
  kf.push({ transform: 'none' });
  el.animate(kf, { duration: dur, easing: 'linear' });
}
export function clearFX() { parts = []; specials = []; }
