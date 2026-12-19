import { renderArt } from '../../src/art/glass.js';
import { COLLECTIBLE } from '../../src/data/cards.js';
(async () => {
  const t0 = performance.now(); const times = [];
  for (const c of COLLECTIBLE.slice(0, 24)) { const t = performance.now(); await renderArt(c, { w: 640 }); times.push(performance.now() - t); }
  document.body.textContent = JSON.stringify({ avg: times.reduce((a, b) => a + b) / times.length, max: Math.max(...times), total: performance.now() - t0 });
  console.error('PERF ' + document.body.textContent);
  window.__done = true;
})();
