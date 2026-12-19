import { cardEl, cardBackEl } from '../../src/ui/card.js';
import { textureURL } from '../../src/art/assets.js';
import { archPath } from '../../src/art/util.js';
const root = document.getElementById('app');
document.documentElement.style.setProperty('--arch-mask', `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 720 560' preserveAspectRatio='none'><path d='${archPath(0, 0, 720, 560, 0.36)}'/></svg>`)}")`);
textureURL('sparkle').then((u) => document.documentElement.style.setProperty('--tex-sparkle', `url(${u})`));
const ids = (new URLSearchParams(location.search).get('ids') || 'c_templar,t_maelis,k_bolt,d_brine,n_witch,c_hierarch').split(',');
root.style.cssText = 'max-width:none;display:flex;flex-wrap:wrap;gap:14px;padding:14px;background:#2a2622;overflow:auto';
document.documentElement.style.setProperty('--tx', '0.35'); document.documentElement.style.setProperty('--ty', '-0.2'); document.documentElement.style.setProperty('--tmag', '0.5');
const W = +(new URLSearchParams(location.search).get('w') || 300);
for (const id of ids) { const c = id === 'back' ? cardBackEl() : cardEl(id, { gilded: id === 'n_witch' }); c.style.width = W + 'px'; root.append(c); }
setTimeout(() => (window.__done = true), 3500);
