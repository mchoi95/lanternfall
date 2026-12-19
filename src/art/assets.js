// Asset pipeline: rasterises frames, art, card backs and textures; caches them in memory and IndexedDB.
import { CARDS } from '../data/cards.js';
import { FACTION_INFO } from '../data/factions.js';
import { renderArt } from './glass.js';
import { frameSVG, CARD_W, CARD_H } from './frame.js';
import { canvas, noiseCanvas, mkRand, toBlobURL, lighten, darken, archPath } from './util.js';
import { ICONS } from './icons.js';

const VERSION = 'lf-art-v7';
const mem = new Map();
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res) => {
    try {
      const r = indexedDB.open('lanternfall-art', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('img');
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch { res(null); }
  });
  return dbp;
}
async function idbGet(key) {
  const d = await db(); if (!d) return null;
  return new Promise((res) => { try { const t = d.transaction('img').objectStore('img').get(key); t.onsuccess = () => res(t.result || null); t.onerror = () => res(null); } catch { res(null); } });
}
async function idbPut(key, blob) {
  const d = await db(); if (!d) return;
  try { d.transaction('img', 'readwrite').objectStore('img').put(blob, key); } catch {}
}
async function canvasBlob(c, type = 'image/webp', q = 0.88) {
  if (c.convertToBlob) return c.convertToBlob({ type, quality: q });
  return new Promise((r) => c.toBlob(r, type, q));
}

// One render at a time, yielding between jobs so the UI stays smooth.
let chain = Promise.resolve();
const yieldFrame = () => new Promise((r) => (typeof requestIdleCallback !== 'undefined' ? requestIdleCallback(r, { timeout: 60 }) : setTimeout(r, 0)));
function cached(key, make) {
  if (mem.has(key)) return mem.get(key);
  const p = (async () => {
    const hit = await idbGet(VERSION + key);
    if (hit) return URL.createObjectURL(hit);
    const job = chain.then(async () => {
      await yieldFrame();
      const c = await make();
      const blob = await canvasBlob(c);
      idbPut(VERSION + key, blob);
      return URL.createObjectURL(blob);
    });
    chain = job.catch(() => {});
    return job;
  })();
  mem.set(key, p);
  return p;
}

export const artURL = (id) => cached('art:' + id, () => renderArt(CARDS[id], { w: 640 }));

function svgToCanvas(svg, w, h) {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    img.onload = () => {
      const c = canvas(w, h);
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      res(c);
    };
    img.onerror = (e) => rej(e);
    img.src = url;
  });
}
const FRAME_SCALE = 1.25;
export const frameURL = (faction, type, rarity) => cached(`frame:${faction}:${type}:${rarity}`, () => svgToCanvas(frameSVG(faction, type, rarity), Math.round(CARD_W * FRAME_SCALE), Math.round(CARD_H * FRAME_SCALE)));

export function frameFor(card) {
  const fac = FACTION_INFO[card.faction] ? card.faction : 'neutral';
  return frameURL(fac, card.type, card.rarity);
}

/* ───────── card back ───────── */
export const cardBackURL = () => cached('cardback', async () => {
  const W = 630, H = 880;
  const rose = renderArt({ id: 'cardback-rose', faction: 'concord', type: 'rite', rarity: 'legendary', art: { icon: 'lantern', scale: 0.62, glass: ['#0e1e5a', '#16307e', '#1f3f9a', '#0a1440', '#2a50b0', '#9a1a28', '#d9a636'], figure: ['#ffe6a0', '#f2c24a', '#fff6d8', '#e8a030', '#ffffff'] } }, { w: 480 });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e0a83a"/><stop offset=".25" stop-color="#fff2b8"/><stop offset=".5" stop-color="#b07a1c"/><stop offset=".75" stop-color="#ffd870"/><stop offset="1" stop-color="#6a400c"/></linearGradient>
      <radialGradient id="b" cx=".5" cy=".45" r=".7"><stop offset="0" stop-color="#1c2a6a"/><stop offset="1" stop-color="#070b22"/></radialGradient>
      <pattern id="p" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="40" height="40" fill="none" stroke="#e0b040" stroke-opacity=".16" stroke-width="1.5"/><circle cx="20" cy="20" r="3" fill="#e0b040" fill-opacity=".28"/></pattern>
    </defs>
    <rect width="${W}" height="${H}" rx="30" fill="#0b0805"/>
    <rect x="12" y="12" width="${W - 24}" height="${H - 24}" rx="22" fill="url(#b)"/>
    <rect x="12" y="12" width="${W - 24}" height="${H - 24}" rx="22" fill="url(#p)"/>
    <rect x="22" y="22" width="${W - 44}" height="${H - 44}" rx="16" fill="none" stroke="url(#g)" stroke-width="6"/>
    <rect x="36" y="36" width="${W - 72}" height="${H - 72}" rx="10" fill="none" stroke="url(#g)" stroke-width="2"/>
    <circle cx="315" cy="400" r="226" fill="none" stroke="url(#g)" stroke-width="14"/>
    <circle cx="315" cy="400" r="240" fill="none" stroke="url(#g)" stroke-width="3"/>
    ${[...Array(24)].map((_, i) => { const a = (i / 24) * Math.PI * 2; return `<circle cx="${315 + Math.cos(a) * 240}" cy="${400 + Math.sin(a) * 240}" r="6" fill="url(#g)"/>`; }).join('')}
    <text x="315" y="760" text-anchor="middle" font-family="serif" font-size="46" letter-spacing="10" fill="url(#g)" font-weight="bold">LANTERNFALL</text>
    <path d="M150,790 H480" stroke="url(#g)" stroke-width="2"/>
  </svg>`;
  const base = await svgToCanvas(svg, W, H);
  const ctx = base.getContext('2d');
  ctx.save();
  ctx.beginPath();
  ctx.arc(315, 400, 219, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(rose, 315 - 300, 400 - 234, 600, 468);
  ctx.restore();
  return base;
});

/* ───────── textures (CSS backgrounds) ───────── */
function parchment(w, h, seed, base = '#eadbb6') {
  const c = canvas(w, h), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  const n = noiseCanvas(256, seed, 5, 3);
  x.globalCompositeOperation = 'multiply'; x.globalAlpha = 0.35; x.drawImage(n, 0, 0, w, h);
  x.globalAlpha = 0.18; x.drawImage(noiseCanvas(256, seed + 1, 3, 16), 0, 0, w, h);
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  const r = mkRand(seed);
  for (let i = 0; i < 260; i++) { x.strokeStyle = `rgba(110,80,40,${0.03 + r() * 0.05})`; x.lineWidth = 0.6; x.beginPath(); const px = r() * w, py = r() * h; x.moveTo(px, py); x.quadraticCurveTo(px + r() * 20 - 10, py + r() * 6, px + r() * 30 - 15, py + r() * 3); x.stroke(); }
  for (let i = 0; i < 10; i++) { const g = x.createRadialGradient(r() * w, r() * h, 0, r() * w, r() * h, 20 + r() * 60); g.addColorStop(0, 'rgba(120,80,30,0.10)'); g.addColorStop(1, 'rgba(120,80,30,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  const v = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  v.addColorStop(0, 'rgba(90,55,20,0)'); v.addColorStop(1, 'rgba(90,55,20,0.45)');
  x.fillStyle = v; x.fillRect(0, 0, w, h);
  return c;
}
function stone(w, h, seed) {
  const c = canvas(w, h), x = c.getContext('2d');
  x.fillStyle = '#1b1712'; x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = 'screen'; x.globalAlpha = 0.22; x.drawImage(noiseCanvas(256, seed, 5, 4), 0, 0, w, h);
  x.globalAlpha = 0.1; x.drawImage(noiseCanvas(256, seed + 5, 3, 24), 0, 0, w, h);
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  return c;
}
function wood(w, h, seed) {
  const c = canvas(w, h), x = c.getContext('2d');
  const r = mkRand(seed);
  x.fillStyle = '#2a1a0e'; x.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) {
    x.strokeStyle = `rgba(${70 + r() * 30},${40 + r() * 20},${18 + r() * 10},${0.25 + r() * 0.25})`;
    x.lineWidth = 1 + r() * 2; x.beginPath(); x.moveTo(0, y);
    for (let px = 0; px <= w; px += 40) x.lineTo(px, y + Math.sin(px / 90 + y / 30) * 3 + r() * 1.5);
    x.stroke();
  }
  x.globalCompositeOperation = 'multiply'; x.globalAlpha = 0.5; x.drawImage(noiseCanvas(256, seed, 4, 3), 0, 0, w, h);
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  return c;
}
function sparkleTex(w, h, seed) {
  const c = canvas(w, h), x = c.getContext('2d');
  const r = mkRand(seed);
  for (let i = 0; i < 140; i++) {
    const px = r() * w, py = r() * h, s = 0.6 + r() * 2.4;
    x.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.6})`;
    x.beginPath(); x.moveTo(px, py - s * 3); x.lineTo(px + s * 0.6, py); x.lineTo(px, py + s * 3); x.lineTo(px - s * 0.6, py); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(px - s * 3, py); x.lineTo(px, py + s * 0.6); x.lineTo(px + s * 3, py); x.lineTo(px, py - s * 0.6); x.closePath(); x.fill();
  }
  return c;
}
export const textureURL = (name) => cached('tex:' + name, () => {
  switch (name) {
    case 'parchment': return parchment(512, 512, 21);
    case 'parchment-dark': return parchment(512, 512, 33, '#cdb88a');
    case 'stone': return stone(512, 512, 9);
    case 'wood': return wood(512, 512, 4);
    case 'sparkle': return sparkleTex(256, 256, 17);
  }
});

/* ───────── small SVG ornaments (inline, cheap) ───────── */
const dropcapCache = {};
export function dropcapSVG(faction) {
  if (dropcapCache[faction]) return dropcapCache[faction];
  const P = (FACTION_INFO[faction] || FACTION_INFO.neutral).pal;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2b0"/><stop offset=".3" stop-color="#e0a83a"/><stop offset=".65" stop-color="#9a6a18"/><stop offset="1" stop-color="#f6d270"/></linearGradient></defs>
  <rect x="2" y="2" width="96" height="96" rx="6" fill="url(#g)" stroke="#3a2408" stroke-width="3"/>
  <rect x="10" y="10" width="80" height="80" rx="3" fill="${P.main}" stroke="#3a2408" stroke-width="2"/>
  <g fill="none" stroke="${lighten(P.main, 0.45)}" stroke-width="2.4" stroke-linecap="round" opacity=".9">
    <path d="M16,84 C22,60 18,40 30,28 C40,18 56,20 54,32 C52,40 42,38 44,32"/><path d="M84,16 C78,40 82,60 70,72 C60,82 44,80 46,68 C48,60 58,62 56,68"/>
    <circle cx="20" cy="20" r="3" fill="${P.accent}" stroke="none"/><circle cx="80" cy="80" r="3" fill="${P.accent}" stroke="none"/><circle cx="80" cy="20" r="2.4" fill="#fff" stroke="none"/><circle cx="20" cy="80" r="2.4" fill="#fff" stroke="none"/></g></svg>`;
  return (dropcapCache[faction] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
}

/** A casting circle: concentric rings, a faction polygon, and rune glyphs. */
export function sigilCircleSVG(faction, size = 300) {
  const P = (FACTION_INFO[faction] || FACTION_INFO.neutral).pal;
  const sides = { concord: 8, thornwood: 6, cinder: 5, drowned: 7, gloam: 9, neutral: 4 }[faction] || 6;
  const R = 140, c = 150;
  const poly = (r, n, rot = 0) => [...Array(n)].map((_, i) => { const a = rot + (i / n) * Math.PI * 2 - Math.PI / 2; return `${c + Math.cos(a) * r},${c + Math.sin(a) * r}`; }).join(' ');
  const star = (r, n) => { let d = ''; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 - Math.PI / 2, b = ((i + Math.floor(n / 2)) / n) * Math.PI * 2 - Math.PI / 2; d += `M${c + Math.cos(a) * r},${c + Math.sin(a) * r} L${c + Math.cos(b) * r},${c + Math.sin(b) * r} `; } return d; };
  const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
  const rr = [...Array(24)].map((_, i) => { const a = (i / 24) * 360; return `<text transform="rotate(${a} ${c} ${c}) translate(${c} ${c - 116})" text-anchor="middle" font-size="15" font-family="serif" fill="${P.glow}">${runes[i % runes.length]}</text>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="${size}" height="${size}" class="sigil-svg">
    <g fill="none" stroke="${P.glow}" stroke-linecap="round">
      <circle class="sg-a" cx="${c}" cy="${c}" r="${R}" stroke-width="3" pathLength="100"/>
      <circle class="sg-b" cx="${c}" cy="${c}" r="${R - 8}" stroke-width="1.2" pathLength="100"/>
      <circle class="sg-c" cx="${c}" cy="${c}" r="${R - 34}" stroke-width="2" pathLength="100"/>
      <polygon class="sg-d" points="${poly(R - 34, sides)}" stroke-width="2" pathLength="100"/>
      <path class="sg-e" d="${star(R - 34, sides * 2 > 12 ? sides : sides)}" stroke-width="1.4" pathLength="100"/>
      <circle class="sg-f" cx="${c}" cy="${c}" r="${R - 70}" stroke-width="2.5" pathLength="100"/>
    </g>
    <g class="sg-runes">${rr}</g>
  </svg>`;
}

/** Big lancet window for the title screen. */
export const titleArtURL = () => cached('title-window', () => renderArt({ id: 'title-window', faction: 'concord', type: 'rite', rarity: 'legendary', art: { icon: 'old-lantern', scale: 0.6, halo: 2, glass: ['#0e1e5a', '#16307e', '#3a1a5a', '#0a1440', '#2a50b0', '#9a1a28', '#d9a636'], figure: ['#ffe6a0', '#f2c24a', '#fff6d8', '#e8a030', '#ffffff'] } }, { w: 720 }));
/** A pack wrapper's stained-glass medallion. */
export const packArtURL = (type) => cached('pack:' + type, () => {
  const fac = { realm: 'neutral', concord: 'concord', thornwood: 'thornwood', cinder: 'cinder', drowned: 'drowned' }[type];
  const icon = { realm: 'old-lantern', concord: 'heraldic-sun', thornwood: 'stag-head', cinder: 'dragon-head', drowned: 'nautilus-shell' }[type];
  const P = FACTION_INFO[fac];
  return renderArt({ id: 'pack-' + type, faction: fac, type: 'rite', rarity: 'legendary', art: { icon, scale: 0.6, halo: 2, ...(type === 'realm' ? { glass: ['#3a1a5a', '#1f3f9a', '#1f6a2e', '#9a1a28', '#156a70', '#d9a636', '#5e2e7e'] } : { glass: P.glass }) } }, { w: 560 });
});
