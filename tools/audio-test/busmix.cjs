// per-bus RMS inside each track (mixing console view): node tools/audio-test/busmix.cjs [track...] [--secs=40]
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const args = process.argv.slice(2), names = args.filter(a => !a.startsWith('--')), secs = +((args.find(a => a.startsWith('--secs=')) || '--secs=40').split('=')[1]);
const server = http.createServer((q, r) => { const p = path.join(ROOT, q.url.split('?')[0]); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); fs.createReadStream(p).pipe(r); });
const BUSES = ['lute', 'harp', 'rec', 'rec2', 'shawm', 'vielle', 'gurdy', 'drone', 'buzz', 'choir', 'choirO', 'choirU', 'organ', 'bell', 'bellDeep', 'rbell', 'chime', 'glass', 'brass', 'perc', 'bird', 'bed'];
(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port;
  const br = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const pg = await br.newPage();
  await pg.goto(`http://localhost:${port}/tools/audio-test/harness.html`); await pg.waitForFunction(() => window.harnessReady);
  const tracks = names.length ? names : await pg.evaluate(() => LF.tracks);
  for (const t of tracks) {
    const res = await pg.evaluate(async ({ t, secs, BUSES }) => {
      const out = [];
      const full = analyze(await LF._renderOffline(t, secs, { an: {} }), { skip: 1 });
      out.push(['ALL', full.rmsDb, full.centroid, full.bands]);
      for (const b of BUSES) {
        const a = analyze(await LF._renderOffline(t, secs, { solo: [b] }), { skip: 1 });
        if (a.rmsDb > -70) out.push([b, a.rmsDb, a.centroid, a.bands]);
      }
      return out;
    }, { t, secs, BUSES });
    console.log('== ' + t);
    for (const [b, r, c, bands] of res) console.log('  ' + b.padEnd(9), String(r).padStart(7), 'dB  cen', String(c).padStart(5), JSON.stringify(bands));
  }
  await br.close(); server.close();
})();
