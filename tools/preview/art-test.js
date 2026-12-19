import { CARDS } from '../../src/data/cards.js';
import { renderArt } from '../../src/art/glass.js';
const ids = (new URLSearchParams(location.search).get('ids') || '').split(',').filter(Boolean);
const list = ids.length ? ids : Object.keys(CARDS).slice(0, 12);
document.body.style.cssText = 'margin:0;background:#222;display:flex;flex-wrap:wrap;gap:8px;padding:8px;width:1500px';
const t0 = performance.now();
for (const id of list) {
  const c = renderArt(CARDS[id], { w: 360 });
  const el = document.createElement('canvas'); el.width = c.width; el.height = c.height;
  el.getContext('2d').drawImage(c, 0, 0);
  const d = document.createElement('div'); d.style.cssText = 'color:#ccc;font:12px sans-serif';
  d.append(el, document.createElement('br'), id); document.body.append(d);
}
window.__ms = performance.now() - t0; window.__done = true;
