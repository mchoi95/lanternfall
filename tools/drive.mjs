// Phone playtest driver: node tools/drive.mjs <steps.mjs> [--fresh]
// Runs the built game in an emulated iPhone with a persistent profile; steps get (page, shot, h) helpers.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const SP = '/tmp/claude-0/s/791712977805/scratchpad';
const [stepsFile, ...flags] = process.argv.slice(2);
const prof = path.join(SP, 'profile' + (process.env.DEV ? '-' + process.env.DEV.replace(/\W/g, '') : ''));
if (flags.includes('--fresh')) fs.rmSync(prof, { recursive: true, force: true });
const dev = devices[process.env.DEV || 'iPhone 13'];
const ctx = await chromium.launchPersistentContext(prof, { ...dev, deviceScaleFactor: 1, permissions: ['clipboard-read', 'clipboard-write'], args: ['--autoplay-policy=no-user-gesture-required'] });
const page = ctx.pages()[0] || (await ctx.newPage());
const errs = [];
page.on('pageerror', (e) => { errs.push(e.message); console.log('PAGEERROR', e.message, e.stack?.split('\n').slice(0, 3).join(' | ')); });
page.on('console', (m) => (m.type() === 'error') && console.log('CONSOLE', m.text()));
await page.goto('http://127.0.0.1:8765/index.html');
let n = 0;
const shot = async (name) => { const f = path.join(SP, 'shots', `${String(++n).padStart(2, '0')}-${name}.png`); fs.mkdirSync(path.dirname(f), { recursive: true }); await page.screenshot({ path: f }); console.log('shot', f); };
const tap = async (sel, opt = {}) => { const el = page.locator(sel).first(); await el.waitFor({ timeout: opt.timeout || 15000 }); await el.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(150); const b = await el.boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
const tapXY = (x, y) => page.touchscreen.tap(x, y);
// touch-style drag using pointer events via CDP mouse (Playwright touch has no move); emulate with mouse which also fires pointer events
const drag = async (x0, y0, x1, y1, steps = 14) => { await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= steps; i++) { await page.mouse.move(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps); await page.waitForTimeout(16); } await page.mouse.up(); };
const box = async (sel) => page.locator(sel).first().boundingBox();
const wait = (ms) => page.waitForTimeout(ms);
const mod = await import(path.resolve(stepsFile) + '?t=' + Date.now());
try { await mod.default({ page, shot, tap, tapXY, drag, box, wait }); } catch (e) { console.log('STEP FAIL', e.message); await shot('fail'); }
console.log('errors:', errs.length);
await ctx.close();
