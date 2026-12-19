// Procedural stained-glass windows. Each card's art is a lancet window: Voronoi-cut panes,
// lead came, a figure cut into glass, grisaille shading, halos / rose-window tracery, and a jewelled fillet border.
import { Delaunay } from 'd3-delaunay';
import { ICONS } from './icons.js';
import { FACTION_INFO } from '../data/factions.js';
import { mix, lighten, darken, jitter, rgba, mkRand, hashStr, canvas, noiseCanvas, archPath } from './util.js';

export const ART_W = 720, ART_H = 560, ARCH_RISE = 0.36;
const LEAD = '#130f0b';
const RITE_FIG = {
  cinder: ['#ffc54a', '#ff8a24', '#ffe6a0', '#e0481a', '#fff3c8'],
  concord: ['#fff1b8', '#f2c94c', '#ffffff', '#e8a92c', '#fde7a0'],
  thornwood: ['#d8ef8a', '#a8d65a', '#f4f0a0', '#e0a43a', '#ffffff'],
  drowned: ['#dcfbff', '#a6ecef', '#ffffff', '#c6b0ff', '#8ee0d8'],
  gloam: ['#c8c4ff', '#9a90e0', '#e8e4ff', '#6a5ab0', '#ffffff'],
};
const pathCache = {};
export function iconPath(name) {
  if (!pathCache[name]) pathCache[name] = new Path2D(ICONS[name] || ICONS['lantern']);
  return pathCache[name];
}

function relax(points, w, h, iters, bounds) {
  let pts = points;
  for (let k = 0; k < iters; k++) {
    const v = Delaunay.from(pts).voronoi(bounds || [0, 0, w, h]);
    pts = pts.map((p, i) => {
      const poly = v.cellPolygon(i);
      if (!poly) return p;
      let cx = 0, cy = 0;
      for (const q of poly) { cx += q[0]; cy += q[1]; }
      return [cx / poly.length, cy / poly.length];
    });
  }
  return pts;
}
function polyPath(ctx, poly) {
  ctx.beginPath();
  ctx.moveTo(poly[0][0], poly[0][1]);
  for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
  ctx.closePath();
}
function centroid(poly) {
  let x = 0, y = 0;
  for (const p of poly) { x += p[0]; y += p[1]; }
  return [x / poly.length, y / poly.length];
}
function polyRadius(poly, c) {
  let r = 0;
  for (const p of poly) r = Math.max(r, Math.hypot(p[0] - c[0], p[1] - c[1]));
  return r;
}

/** Fill one glass pane: an inner glow gradient, as light through uneven glass. */
function pane(ctx, poly, col, rand, glow = 0) {
  const c = centroid(poly), r = polyRadius(poly, c) || 1;
  const g = ctx.createRadialGradient(c[0] - r * 0.25, c[1] - r * 0.35, r * 0.05, c[0], c[1], r * 1.15);
  const base = glow ? mix(col, '#fff6dc', glow * 0.45) : col;
  g.addColorStop(0, lighten(base, 0.28 + rand() * 0.12));
  g.addColorStop(0.55, base);
  g.addColorStop(1, darken(base, 0.32 + rand() * 0.15));
  ctx.fillStyle = g;
  polyPath(ctx, poly);
  ctx.fill();
}

function lead(ctx, voronoi, n, width, filter) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = LEAD;
  ctx.lineWidth = width;
  ctx.beginPath();
  for (let i = 0; i < n; i++) if (!filter || filter(i)) voronoi.renderCell(i, ctx);
  ctx.stroke();
  // came sheen
  ctx.strokeStyle = 'rgba(255,236,200,0.10)';
  ctx.lineWidth = width * 0.22;
  ctx.translate(-width * 0.12, -width * 0.12);
  ctx.stroke();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function pickWeighted(rand, list) {
  return list[Math.floor(Math.pow(rand(), 1.35) * list.length)];
}

/** Render the stained-glass art for a card definition. Returns a canvas. */
export function renderArt(card, opts = {}) {
  const W = opts.w || ART_W, H = Math.round((W * ART_H) / ART_W);
  const S = W / ART_W;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const fi = FACTION_INFO[card.faction] || FACTION_INFO.neutral;
  const art = card.art || {};
  const rand = mkRand(hashStr(card.id) ^ 0x5bd1e995);
  const glass = art.glass || fi.glass;
  const figCols = art.figure || (card.type === 'rite' && RITE_FIG[card.faction]) || fi.figure;
  const isRite = card.type === 'rite';
  const arch = new Path2D(archPath(0, 0, W, H, ARCH_RISE));

  ctx.save();
  ctx.clip(arch);
  ctx.fillStyle = fi.pal.deep;
  ctx.fillRect(0, 0, W, H);

  // ── light centre & composition
  const lx = W / 2, ly = H * (isRite ? 0.47 : 0.42);

  // ── background points
  let pts = [];
  if (isRite) {
    // rose window: concentric rings of panes around the centre
    const rings = [[0, 1], [0.12, 8], [0.24, 12], [0.37, 18], [0.52, 24], [0.68, 30], [0.86, 36]];
    for (const [rr, cnt] of rings) {
      const off = rand() * Math.PI;
      for (let i = 0; i < cnt; i++) {
        const a = off + (i / cnt) * Math.PI * 2;
        pts.push([lx + Math.cos(a) * rr * W * 0.62, ly + Math.sin(a) * rr * W * 0.62]);
      }
    }
    for (let i = 0; i < 14; i++) pts.push([rand() * W, rand() * H]);
  } else {
    const n = Math.round(62 + rand() * 16);
    const cols = 10, rows = Math.ceil(n / cols);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) pts.push([((x + 0.15 + rand() * 0.7) / cols) * W, ((y + 0.15 + rand() * 0.7) / rows) * H]);
    for (let i = 0; i < 10; i++) { const cx = rand() * W, cy = rand() * H; for (let j = 0; j < 3; j++) pts.push([cx + (rand() - 0.5) * W * 0.12, cy + (rand() - 0.5) * H * 0.12]); }
    pts = relax(pts, W, H, 1);
    if (art.halo) {
      const hy = ly - H * (art.halo === 2 ? 0.02 : 0.2), hr = H * (art.halo === 2 ? 0.42 : 0.22);
      pts = pts.filter((p) => Math.hypot(p[0] - lx, p[1] - hy) > hr * 1.25);
      const segs = art.halo === 2 ? 22 : 14;
      for (const [k, m] of [[0.45, segs / 2], [0.8, segs], [1.12, segs]]) {
        const off = rand();
        for (let i = 0; i < m; i++) { const a = ((i + off) / m) * Math.PI * 2; pts.push([lx + Math.cos(a) * hr * k, hy + Math.sin(a) * hr * k]); }
      }
      pts.push([lx, hy]);
    }
  }
  const del = Delaunay.from(pts);
  const vor = del.voronoi([0, 0, W, H]);
  const accentA = glass[5], accentB = glass[6];
  for (let i = 0; i < pts.length; i++) {
    const poly = vor.cellPolygon(i);
    if (!poly) continue;
    const [cx, cy] = centroid(poly);
    const d = Math.hypot((cx - lx) / W, (cy - ly) / H);
    let col;
    if (isRite) {
      const ring = Math.round(d * 9);
      col = ring <= 0 ? fi.pal.glow : ring % 3 === 1 ? accentB : ring % 3 === 2 ? glass[Math.floor(rand() * 3)] : accentA;
      if (rand() < 0.08) col = glass[Math.floor(rand() * 5)];
    } else {
      const r = rand();
      col = r < 0.06 ? accentA : r < 0.11 ? accentB : pickWeighted(rand, glass.slice(0, 5));
    }
    if (art.halo && !isRite) {
      const hy = ly - H * (art.halo === 2 ? 0.02 : 0.2), hr = H * (art.halo === 2 ? 0.42 : 0.22);
      const dh = Math.hypot(cx - lx, cy - hy);
      if (dh < hr * 1.3) { const ang = Math.atan2(cy - hy, cx - lx); const seg = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 14); col = dh < hr * 0.62 ? darken(fi.pal.main, 0.25) : seg % 2 ? '#e8b640' : (fi.pal.accent2 === '#2a1410' ? '#b8261a' : fi.pal.accent2); }
    }
    const glow = Math.max(0, 1 - d * 2.4) * 0.5;
    pane(ctx, poly, jitter(col, 0.12, rand), rand, glow);
    if (rand() < 0.22) grisailleMotif(ctx, poly, rand, S);
  }

  // ── glass mottling + seeds
  const noise = noiseCanvas(256, hashStr(card.id) & 255 || 3, 5, 3);
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.45;
  ctx.drawImage(noise, -rand() * 256, -rand() * 256, W * 1.6, H * 1.6);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = `rgba(255,250,235,${0.06 + rand() * 0.12})`;
    ctx.beginPath();
    ctx.arc(rand() * W, rand() * H, (0.6 + rand() * 1.8) * S, 0, 7);
    ctx.fill();
  }

  // ── ground band
  if (art.ground && art.ground !== 'none' && !isRite) drawGround(ctx, art.ground, W, H, fi, rand, S);

  // ── background lead
  lead(ctx, vor, pts.length, 5.2 * S);

  // ── light shafts behind the figure
  const shaft = ctx.createRadialGradient(lx, ly, 0, lx, ly, W * 0.55);
  shaft.addColorStop(0, rgba(fi.pal.glow, 0.38));
  shaft.addColorStop(0.4, rgba(fi.pal.glow, 0.08));
  shaft.addColorStop(1, rgba(fi.pal.glow, 0));
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = shaft;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';

  // ── figure
  drawFigure(ctx, card, W, H, S, figCols, fi, rand, isRite);

  // ── final light & vignette
  const bloom = ctx.createRadialGradient(lx, H * 0.25, 0, lx, H * 0.25, W * 0.75);
  bloom.addColorStop(0, 'rgba(255,248,225,0.22)');
  bloom.addColorStop(1, 'rgba(255,248,225,0)');
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  const vig = ctx.createRadialGradient(W / 2, H * 0.5, H * 0.35, W / 2, H * 0.55, W * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // ── fillet border (jewelled band along the arch)
  drawFillet(ctx, W, H, S, fi, card);
  ctx.restore();
  ctx.lineWidth = 7 * S;
  ctx.strokeStyle = LEAD;
  ctx.stroke(arch);
  return c;
}

function grisailleMotif(ctx, poly, rand, S) {
  const [cx, cy] = centroid(poly);
  const r = Math.min(polyRadius(poly, [cx, cy]) * 0.45, 16 * S);
  ctx.save();
  polyPath(ctx, poly);
  ctx.clip();
  ctx.strokeStyle = 'rgba(25,14,6,0.32)';
  ctx.fillStyle = 'rgba(25,14,6,0.26)';
  ctx.lineWidth = 1.6 * S;
  const kind = Math.floor(rand() * 4);
  if (kind === 0) { // quatrefoil
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * 0.45, cy + Math.sin(a) * r * 0.45, r * 0.45, 0, 7); ctx.stroke(); }
  } else if (kind === 1) { // cross-hatch
    for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(cx - r * 2, cy + k * 5 * S - r * 2); ctx.lineTo(cx + r * 2, cy + k * 5 * S + r * 2); ctx.stroke(); }
  } else if (kind === 2) { // dots (stippling)
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.arc(cx + (rand() - 0.5) * r * 2.2, cy + (rand() - 0.5) * r * 2.2, 1.4 * S, 0, 7); ctx.fill(); }
  } else { // fleur-like trefoil
    for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + (i - 1) * 0.9; ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5, r * 0.32, r * 0.55, a + Math.PI / 2, 0, 7); ctx.fill(); }
  }
  ctx.restore();
}

function drawGround(ctx, kind, W, H, fi, rand, S) {
  const top = H * 0.8;
  ctx.save();
  const p = new Path2D();
  p.moveTo(0, H);
  const waves = kind === 'waves';
  const steps = 9;
  p.lineTo(0, top + (waves ? 0 : H * 0.04));
  for (let i = 1; i <= steps; i++) {
    const x = (i / steps) * W;
    const y = top + Math.sin(i * 1.7 + rand()) * H * (waves ? 0.018 : 0.035) + (waves ? 0 : H * 0.02);
    p.quadraticCurveTo(x - W / steps / 2, y - H * (waves ? 0.05 : 0.02), x, y);
  }
  p.lineTo(W, H);
  p.closePath();
  ctx.clip(p);
  const pts = [];
  for (let i = 0; i < 26; i++) pts.push([rand() * W, top - H * 0.05 + rand() * H * 0.27]);
  const v = Delaunay.from(pts).voronoi([0, top - H * 0.1, W, H]);
  const cols = waves ? ['#0e4a6a', '#16708a', '#2a8aa0', '#0a3550', '#3aa0b0'] : kind === 'flames' ? ['#a3201a', '#e0601a', '#f0a030'] : ['#2a5a1e', '#3a7a2a', '#4e8a2e', '#1e4a1a', '#6a8a2a'];
  for (let i = 0; i < pts.length; i++) {
    const poly = v.cellPolygon(i);
    if (poly) pane(ctx, poly, jitter(cols[Math.floor(rand() * cols.length)], 0.15, rand), rand);
  }
  lead(ctx, v, pts.length, 5 * S);
  if (waves) {
    ctx.strokeStyle = 'rgba(220,250,255,0.35)';
    ctx.lineWidth = 2.4 * S;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      const y0 = top + H * (0.06 + k * 0.055);
      for (let x = 0; x <= W; x += 6) ctx.lineTo(x, y0 + Math.sin(x / (22 * S) + k * 2) * 4 * S);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.strokeStyle = LEAD;
  ctx.lineWidth = 6 * S;
  ctx.stroke(p);
}

function drawFigure(ctx, card, W, H, S, figCols, fi, rand, isRite) {
  const art = card.art || {};
  const path = iconPath(art.icon);
  const scale = art.scale || (isRite ? 0.7 : 0.8);
  const size = H * scale;
  const ox = (W - size) / 2 + (art.dx || 0) * W;
  const oy = H * (isRite ? 0.47 : 0.5) - size / 2 + (art.dy || 0) * H + (art.ground && art.ground !== 'none' ? -H * 0.02 : 0);
  const k = size / 512;
  const m = new DOMMatrix([k * (art.flip ? -1 : 1), 0, 0, k, art.flip ? ox + size : ox, oy]);
  const fig = new Path2D();
  fig.addPath(path, m);

  // glow halo around silhouette
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 26 * S;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fill(fig);
  ctx.shadowColor = rgba(fi.pal.glow, 0.55);
  ctx.shadowBlur = 60 * S;
  ctx.fill(fig);
  ctx.restore();

  // dark lead backing (gives outline weight)
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = LEAD;
  ctx.lineWidth = 13 * S;
  ctx.stroke(fig);
  ctx.restore();

  // figure panes
  ctx.save();
  ctx.clip(fig);
  const pts = [];
  const n = 26 + Math.floor(rand() * 10);
  for (let i = 0; i < n; i++) pts.push([ox + rand() * size, oy + rand() * size]);
  const rp = relax(pts, W, H, 1, [ox, oy, ox + size, oy + size]);
  const v = Delaunay.from(rp).voronoi([ox, oy, ox + size, oy + size]);
  for (let i = 0; i < rp.length; i++) {
    const poly = v.cellPolygon(i);
    if (!poly) continue;
    const r = rand();
    const col = r < 0.5 ? figCols[0] : r < 0.75 ? figCols[1] : r < 0.9 ? figCols[2] : figCols[3 + Math.floor(rand() * (figCols.length - 3))];
    pane(ctx, poly, jitter(col, 0.1, rand), rand, 0.5);
  }
  // mottling on figure
  const noise = noiseCanvas(256, 41, 5, 4);
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.5;
  ctx.drawImage(noise, ox, oy, size, size);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  // grisaille: painted shading along the inner edge, heavier toward the lower right
  ctx.shadowColor = 'rgba(30,18,8,0.85)';
  ctx.shadowBlur = 16 * S;
  ctx.lineWidth = 9 * S;
  ctx.strokeStyle = 'rgba(40,24,10,0.55)';
  ctx.stroke(fig);
  ctx.shadowBlur = 0;
  const shade = ctx.createLinearGradient(ox, oy, ox + size, oy + size);
  shade.addColorStop(0, 'rgba(255,250,230,0.22)');
  shade.addColorStop(0.5, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(40,20,10,0.35)');
  ctx.fillStyle = shade;
  ctx.fillRect(ox, oy, size, size);
  // inner lead
  lead(ctx, v, rp.length, 3.4 * S);
  ctx.restore();

  // crisp outer lead
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = LEAD;
  ctx.lineWidth = 5 * S;
  ctx.stroke(fig);
  ctx.strokeStyle = 'rgba(255,230,190,0.14)';
  ctx.lineWidth = 1.2 * S;
  ctx.translate(-1.2 * S, -1.2 * S);
  ctx.stroke(fig);
  ctx.restore();
}

function drawFillet(ctx, W, H, S, fi, card) {
  const bw = 20 * S;
  const inset = bw / 2;
  const p = new Path2D(archPath(inset, inset, W - inset * 2, H - inset * 2 + inset * 3, ARCH_RISE * (H / (H + inset))));
  const colA = card.rarity === 'legendary' ? '#e8b640' : fi.pal.accent2 || '#7a1a1a';
  const colB = card.rarity === 'legendary' ? '#b8202e' : fi.pal.main;
  ctx.save();
  ctx.lineWidth = bw;
  ctx.strokeStyle = colA;
  ctx.stroke(p);
  ctx.setLineDash([22 * S, 22 * S]);
  ctx.strokeStyle = colB;
  ctx.stroke(p);
  ctx.lineDashOffset = 0;
  ctx.setLineDash([2.6 * S, 19.4 * S]);
  ctx.strokeStyle = LEAD;
  ctx.stroke(p);
  ctx.setLineDash([]);
  // pearls at the junctions
  ctx.setLineDash([0.1, 22 * S]);
  ctx.lineDashOffset = -11 * S;
  ctx.lineCap = 'round';
  ctx.lineWidth = 6 * S;
  ctx.strokeStyle = '#f6eed6';
  ctx.stroke(p);
  ctx.setLineDash([]);
  ctx.lineCap = 'butt';
  // inner & outer lead of the band
  ctx.lineWidth = 3.4 * S;
  ctx.strokeStyle = LEAD;
  const pin = new Path2D(archPath(bw, bw, W - bw * 2, H - bw + bw * 3, ARCH_RISE * (H / (H + bw))));
  ctx.stroke(pin);
  // band glow
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(255,240,200,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.lineWidth = bw;
  ctx.strokeStyle = g;
  ctx.globalCompositeOperation = 'overlay';
  ctx.stroke(p);
  ctx.restore();
}
