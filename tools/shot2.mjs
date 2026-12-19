// node tools/shot2.mjs <entry.js> <out.png> [query] [w] [h] [dpr]
import { buildHTML } from './build.mjs'; import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [entry, out, q = '', w = 1000, h = 900, dpr = 1] = process.argv.slice(2);
fs.writeFileSync('/tmp/claude-0/s/791712977805/scratchpad/prev2.html', await buildHTML(entry, { minify: false }));
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && console.log('CONSOLE', m.text()));
await p.goto('file:///tmp/claude-0/s/791712977805/scratchpad/prev2.html?' + q);
await p.waitForFunction(() => window.__done, null, { timeout: 60000 });
await p.screenshot({ path: out, fullPage: true }); await b.close();
