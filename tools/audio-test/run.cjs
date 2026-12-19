// Lanternfall audio test runner.  usage: node tools/audio-test/run.cjs [tracks|sfx|switch|seam|mix|all] [names...] [--secs=60] [--nowav]
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(__dirname, 'out');
const args = process.argv.slice(2), mode = args[0] || 'all', names = args.slice(1).filter(a => !a.startsWith('--'));
const flag = (k, d) => { const a = args.find(x => x.startsWith('--' + k)); return a ? (a.includes('=') ? a.split('=')[1] : true) : d; };
const SECS = +flag('secs', 60), NOWAV = flag('nowav', false);
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
(async () => {
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push('console.' + m.type() + ': ' + m.text()); });
  await page.goto(`http://localhost:${port}/tools/audio-test/harness.html`);
  await page.waitForFunction(() => window.harnessReady);
  const tracks = await page.evaluate(() => LF.tracks), sfxNames = await page.evaluate(() => LF.sfxNames);
  const report = {};
  const run = async (what, secs, o = {}, wav) => page.evaluate(async ({ what, secs, o, wav }) => {
    const t0 = performance.now(); const buf = await LF._renderOffline(what, secs, o); const ms = performance.now() - t0;
    const a = analyze(buf, o.an || {}); a.renderMs = Math.round(ms); if (wav) a.wav = toWav(buf); a.errors = LF._debug().errors; return a;
  }, { what, secs, o, wav });

  if (mode === 'tracks' || mode === 'all') {
    report.tracks = {};
    for (const t of (names.length ? names : tracks)) {
      const oneShot = t === 'victory' || t === 'defeat';
      const secs = oneShot ? 18 : SECS;
      const a = await run(t, secs, { an: { skip: oneShot ? 0 : 2 } }, !NOWAV);
      if (a.wav) { fs.writeFileSync(path.join(OUT, t + '.wav'), Buffer.from(a.wav, 'base64')); delete a.wav; }
      report.tracks[t] = a; console.log(t.padEnd(10), JSON.stringify(a));
    }
  }
  if (mode === 'sfx' || mode === 'all') {
    report.sfx = {};
    const variants = [];
    for (const s of (names.length ? names : sfxNames)) {
      if (['summon', 'spellCast', 'spellImpact'].includes(s)) for (const f of ['concord', 'thornwood', 'cinder', 'drowned', 'gloam']) variants.push([s, { faction: f }, s + ':' + f]);
      else if (s === 'cardReveal') for (const r of ['common', 'uncommon', 'rare', 'legendary']) variants.push([s, { rarity: r }, s + ':' + r]);
      else if (s === 'hit') for (const a of [1, 4, 9]) variants.push([s, { amount: a }, s + ':' + a]);
      else variants.push([s, {}, s]);
    }
    for (const [s, op, label] of variants) {
      const a = await run('sfx:' + s, 5, { opts: op }, !NOWAV && flag('sfxwav', false));
      if (a.wav) { fs.mkdirSync(path.join(OUT, 'sfx'), { recursive: true }); fs.writeFileSync(path.join(OUT, 'sfx', label.replace(':', '_') + '.wav'), Buffer.from(a.wav, 'base64')); delete a.wav; }
      report.sfx[label] = a;
      console.log(label.padEnd(22), 'peak', String(a.peakDb).padStart(7), 'rms', String(a.rmsDb).padStart(7), 'winMax', String(a.winMax).padStart(6), 'hi6', String(a.hi6).padStart(6), 'cen', String(a.centroid).padStart(5), 'click', a.clickRatio, a.nan ? 'NAN!' : '', a.errors.length ? a.errors : '');
    }
  }
  if (mode === 'seam' || mode === 'all') {
    report.seam = {};
    for (const t of (names.length ? names : tracks.filter(x => x !== 'victory' && x !== 'defeat'))) {
      const cyc = await page.evaluate(n => LF._cycleSeconds(n), t);
      const a = await run(t, cyc + 6, { an: { skip: cyc - 6, seam: cyc } }, false);
      report.seam[t] = { cycle: +cyc.toFixed(2), ...a.seam, worstClick: a.clickRatio, at: a.clickT };
      console.log('seam', t.padEnd(10), JSON.stringify(report.seam[t]));
    }
  }
  if (mode === 'mix' || mode === 'all') {
    // sfx over music (ducking) + a busy second of battle sfx
    const ev = [[1, 'cardReveal', { rarity: 'legendary' }], [5, 'spellCast', { faction: 'cinder' }], [5.4, 'hit', { amount: 7 }], [5.5, 'death'], [5.6, 'cardDraw'], [5.7, 'tap'], [5.8, 'summon', { faction: 'drowned' }], [5.9, 'coin'], [6.0, 'wardBreak'], [6.1, 'liegeHit'], [6.2, 'heal'], [6.3, 'spellImpact', { faction: 'concord' }]];
    const a = await run(null, 10, { music: 'battle', events: ev }, !NOWAV);
    if (a.wav) { fs.writeFileSync(path.join(OUT, 'mix_battle_sfx.wav'), Buffer.from(a.wav, 'base64')); delete a.wav; }
    report.mix = a; console.log('mix', JSON.stringify(a));
  }
  if (mode === 'switch' || mode === 'all') {
    const r = await page.evaluate(async (tracks) => {
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      LF.init(); await sleep(300);
      const snaps = [];
      for (let i = 0; i < 10; i++) { LF.playMusic(tracks[i % tracks.length]); await sleep(200); snaps.push(LF._debug()); }
      LF.playMusic('battle'); LF.playMusic('battle');
      await sleep(4500); const after = LF._debug();
      // spam sfx
      for (let i = 0; i < 60; i++) { LF.sfx(LF.sfxNames[i % LF.sfxNames.length], { faction: 'cinder', rarity: 'rare', amount: 5 }); if (i % 6 === 0) await sleep(50); }
      await sleep(200); const spam = LF._debug();
      await sleep(5000); const settled = LF._debug();
      LF.sfx('nonexistent'); LF.playMusic('nope'); LF.setMusicVolume(0.3); LF.setSfxVolume(1); LF.stopMusic(0.5);
      await sleep(1500); const stopped = LF._debug();
      return { maxPlayersDuring: Math.max(...snaps.map(s => s.players)), maxActiveDuring: Math.max(...snaps.map(s => s.active)), maxLiveDuring: Math.max(...snaps.map(s => s.live)), after, spam, settled, stopped, ready: LF.ready };
    }, tracks);
    report.switch = r; console.log('switch', JSON.stringify(r, null, 1));
    const pre = await page.evaluate(async () => { return 'ok'; });
    void pre;
  }
  report.pageErrors = errs;
  console.log('page errors:', errs.length ? errs : 'none');
  fs.writeFileSync(path.join(OUT, 'report-' + mode + '.json'), JSON.stringify(report, null, 1));
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
