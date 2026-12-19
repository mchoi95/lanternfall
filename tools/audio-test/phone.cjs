// Real-time "play it like a person on a phone" check: mobile emulation, touch to start, game-like call sequence,
// live output meter, tab hide/show. usage: node tools/audio-test/phone.cjs
const { chromium, devices } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const server = http.createServer((q, r) => { const p = path.join(ROOT, q.url.split('?')[0]); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); fs.createReadStream(p).pipe(r); });
(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port;
  const br = await chromium.launch();             // NOTE: no autoplay flag: must unlock via the user gesture like a phone
  const ctx = await br.newContext({ ...devices['Pixel 7'] }); const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(`http://localhost:${port}/tools/audio-test/harness.html`); await pg.waitForFunction(() => window.harnessReady);
  const pre = await pg.evaluate(() => { LF.sfx('tap'); LF.playMusic('title'); LF.setMusicVolume(0.55); return { ready: LF.ready, dbg: LF._debug(), track: LF.track }; });
  console.log('before gesture:', JSON.stringify(pre));
  await pg.evaluate(() => document.body.addEventListener('pointerdown', () => LF.init(), { once: true }));
  await pg.tap('h3');                                // the user's first touch
  await pg.waitForTimeout(1500);
  const meter = async (label, ms = 1200) => { const v = await pg.evaluate(async ms => { const out = []; const t0 = performance.now(); while (performance.now() - t0 < ms) { out.push(LF._meter()); await new Promise(r => setTimeout(r, 60)); } return { rms: Math.max(...out.map(x => x.rms)), peak: Math.max(...out.map(x => x.peak)), dbg: LF._debug() }; }, ms); console.log(label.padEnd(28), 'maxRms', v.rms.toFixed(1), 'peak', v.peak.toFixed(1), 'state', v.dbg.state, 'track', v.dbg.cur, 'live', v.dbg.live); return v; };
  await meter('title after tap', 3000);
  const seq = [['map', []], ['thornwood', []], ['battle', [['cardDraw'], ['cardDraw'], ['tap'], ['cardPickup'], ['cardPlace'], ['summon', { faction: 'thornwood' }], ['candleLight'], ['spellCast', { faction: 'thornwood' }], ['spellImpact', { faction: 'thornwood' }], ['attackSwing'], ['hit', { amount: 3 }], ['death'], ['endTurn'], ['enemyTurn'], ['summon', { faction: 'cinder' }], ['attackSwing'], ['liegeHit'], ['turnStart'], ['heal'], ['buff'], ['wardBreak'], ['freeze'], ['debuff'], ['deny'], ['fatigue']]],
    ['victory', [['victory'], ['coin'], ['coin']]], ['packs', [['packShake'], ['sealCrack'], ['packOpen'], ['cardReveal', { rarity: 'common' }], ['cardReveal', { rarity: 'uncommon' }], ['rareGlow'], ['cardReveal', { rarity: 'rare' }], ['legendaryGlow'], ['cardReveal', { rarity: 'legendary' }]]],
    ['boss', [['gloam'], ['spellCast', { faction: 'gloam' }]]], ['gloam', []], ['defeat', [['defeat']]], ['drowned', [['summon', { faction: 'drowned' }]]], ['cinder', []], ['concord', [['pageTurn'], ['back'], ['hover']]]];
  for (const [track, sfx] of seq) {
    await pg.evaluate(t => LF.playMusic(t), track);
    await pg.waitForTimeout(2600);
    for (const [n, o] of sfx) { await pg.evaluate(([n, o]) => LF.sfx(n, o || {}), [n, o]); await pg.waitForTimeout(n.startsWith('card') || n === 'tap' ? 220 : 650); }
    await meter('music ' + track + (sfx.length ? ' + ' + sfx.length + ' sfx' : ''));
  }
  // tab hidden -> suspended ; visible -> resumed
  const vis = await pg.evaluate(async () => {
    const setHidden = h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); };
    setHidden(true); await new Promise(r => setTimeout(r, 400)); const hidden = LF._debug().state;
    setHidden(false); await new Promise(r => setTimeout(r, 600)); const visible = LF._debug().state;
    return { hidden, visible, ready: LF.ready };
  });
  console.log('visibility:', JSON.stringify(vis));
  await meter('after resume', 1500);
  await pg.evaluate(() => LF.stopMusic(1)); await pg.waitForTimeout(1800); await meter('after stopMusic');
  console.log('errors:', errs.length ? errs : 'none', 'internal:', JSON.stringify((await pg.evaluate(() => LF._debug())).errors));
  await br.close(); server.close();
})();
