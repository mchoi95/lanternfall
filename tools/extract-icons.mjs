// Collect every icon referenced in src/ and write their SVG path data to src/art/icons.js
import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.argv[2];
const UI = ['crossed-swords', 'open-book', 'scroll-unfurled', 'castle', 'falling-star', 'cog', 'card-pick', 'treasure-map', 'stack', 'swords-emblem', 'knapsack', 'locked-chest', 'quill-ink', 'wax-seal', 'compass', 'sun', 'trophy-cup', 'laurel-crown', 'broken-shield', 'cracked-shield', 'shield', 'drop', 'hearts', 'sword-brandish', 'card-random', 'cards-pile', 'skull-crossed-bones', 'hourglass', 'padlock', 'crown', 'sparkles', 'two-coins', 'coins', 'cancel', 'check-mark', 'back-forth', 'magnifying-glass', 'speaker', 'speaker-off', 'music-spell', 'dragon-head', 'boar', 'griffin-symbol', 'lion', 'eagle-emblem', 'harp', 'castle-ruins', 'tower-flag', 'pine-tree', 'volcano', 'big-wave', 'sea-serpent', 'galleon', 'stag-head', 'heraldic-sun', 'wyvern', 'lantern', 'old-lantern', 'candle-flame', 'evil-eyes', 'snowflake-1', 'tree-face', 'holy-oak', 'church', 'oak'];
const files = {}; (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith('.svg')) files[f.slice(0, -4)] = files[f.slice(0, -4)] || p; } })(ROOT);
const names = new Set(UI);
for (const f of ['cards.js', 'factions.js', 'campaign.js', 'lore.js']) {
  const src = fs.readFileSync('src/data/' + f, 'utf8');
  for (const m of src.matchAll(/(?:icon|charge): '([a-z0-9-]+)'/g)) names.add(m[1]);
}
const out = {}; const missing = [];
for (const n of [...names].sort()) {
  const p = files[n]; if (!p) { missing.push(n); continue; }
  const svg = fs.readFileSync(p, 'utf8');
  const ds = [...svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]).filter((d) => d !== 'M0 0h512v512H0z');
  out[n] = ds.join(' ');
}
fs.writeFileSync('src/art/icons.js', '// Silhouettes from game-icons.net (CC BY 3.0) — see Credits.\nexport const ICONS = ' + JSON.stringify(out) + ';\n');
console.log(Object.keys(out).length, 'icons,', (fs.statSync('src/art/icons.js').size / 1024).toFixed(0) + 'KB', 'missing:', missing.join(','));
