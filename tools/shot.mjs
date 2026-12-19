// node tools/shot.mjs <entry.js> <out.png> [query] [width] [height]
import { build } from 'esbuild'; import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright'); import fs from 'node:fs';
const [entry, out, q = '', w = 1500, h = 900] = process.argv.slice(2);
const r = await build({ entryPoints: [entry], bundle: true, write: false, format: 'esm' });
fs.writeFileSync('/tmp/claude-0/s/791712977805/scratchpad/prev.html', `<!doctype html><meta charset=utf8><body><script type=module>${r.outputFiles[0].text}</script>`);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
await p.goto('file:///tmp/claude-0/s/791712977805/scratchpad/prev.html?' + q);
await p.waitForFunction(() => window.__done, null, { timeout: 30000 });
console.log('render ms', await p.evaluate(() => window.__ms));
await p.screenshot({ path: out, fullPage: true }); await b.close();
