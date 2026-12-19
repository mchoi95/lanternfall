// per-instrument spectral probe: node tools/audio-test/probe.cjs
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const server = http.createServer((q, r) => { const p = path.join(ROOT, q.url.split('?')[0]); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); fs.createReadStream(p).pipe(r); });
const probes = JSON.parse(process.argv[2] || 'null') || [
  ['rec', 'D5'], ['rec', 'A4'], ['shawm', 'D5'], ['lute', 'D4'], ['lute', 'A3'], ['harp', 'D4'], ['harp', 'D3'], ['choir', 'A3'], ['choir', 'D4'], ['choirO', 'D3'], ['choirU', 'A3'],
  ['organ', 'D3'], ['organ', 'D2'], ['glass', 'A4'], ['brass', 'D4'], ['brass', 'E3'], ['bell', 'D4'], ['bell', 'D3'], ['chime', 'D5'], ['gurdy', 'D3'], ['drone', 'D2'], ['vielle', 'D4'], ['buzz', 'D4'],
  ['perc', 'doum'], ['perc', 'tek'], ['perc', 'tabor'], ['perc', 'war'], ['perc', 'anvil'], ['perc', 'zill'], ['bellDeep', 'D3'], ['rbell', 'D4'],
  ['bed', 'wind'], ['bed', 'sea'], ['bed', 'fire'], ['bed', 'leaves'], ['bed', 'whisper']];
(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port;
  const br = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const pg = await br.newPage();
  pg.on('pageerror', e => console.log('ERR', e.message));
  await pg.goto(`http://localhost:${port}/tools/audio-test/harness.html`); await pg.waitForFunction(() => window.harnessReady);
  for (const [b, m, d = 2, v = 0.7] of probes) {
    const isBed = b === 'bed';
    const a = await pg.evaluate(async ({ b, m, d, v, isBed }) => {
      const notes = isBed ? [[b, 0, m, 6, v]] : [[b, 0, m, d, v], [b, 3, m, d, v]];
      const buf = await LF._renderOffline('__probe', isBed ? 8 : 6, { probe: notes, fadeIn: 0.01 });
      // render needs the probe track registered before playMusic: done inside _renderOffline
      return analyze(buf, {});
    }, { b, m, d, v, isBed });
    console.log((b + ' ' + m).padEnd(16), 'peak', String(a.peakDb).padStart(7), 'rms', String(a.rmsDb).padStart(7), 'cen', String(a.centroid).padStart(5), 'hi6', String(a.hi6).padStart(5), 'bands', JSON.stringify(a.bands), 'click', a.clickRatio);
  }
  await br.close(); server.close();
})();
