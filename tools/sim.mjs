// Balance simulation: random decks per faction, AI vs AI, multi-threaded.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { CARDS } from '../src/data/cards.js';
import { randomDeck, playGame, mkRand } from './simlib.js';
const F = ['concord', 'thornwood', 'cinder', 'drowned'];

if (!isMainThread) {
  const { from, to } = workerData;
  const out = [];
  for (let g = from; g < to; g++) {
    const rand = mkRand(g * 31 + 7);
    const fa = F[Math.floor(rand() * 4)], fb = F[Math.floor(rand() * 4)];
    const decks = [randomDeck(fa, rand), randomDeck(fb, rand)];
    const r = playGame({ decks, factions: [fa, fb], seed: g + 1 });
    out.push({ first: (g + 1) & 1, fa, fb, w: r.winner, t: r.turns, drawn: r.drawn, decks });
  }
  parentPort.postMessage(out);
} else {
  const N = +(process.argv[2] || 400);
  const W = os.cpus().length;
  const t0 = Date.now();
  const parts = await Promise.all([...Array(W)].map((_, i) => new Promise((res, rej) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { from: Math.floor((N * i) / W), to: Math.floor((N * (i + 1)) / W) } });
    w.on('message', res); w.on('error', rej);
  })));
  const games = parts.flat();
  const secs = (Date.now() - t0) / 1000;
  const m = {}; const fw = {}; let turns = 0, draws = 0;
  for (const g of games) {
    turns += g.t; if (g.w === 2) draws++;
    for (const [me, op, i] of [[g.fa, g.fb, 0], [g.fb, g.fa, 1]]) {
      const k = me + '>' + op; m[k] = m[k] || [0, 0]; m[k][1]++; if (g.w === i) m[k][0]++;
      fw[me] = fw[me] || [0, 0]; fw[me][1]++; if (g.w === i) fw[me][0]++;
    }
  }
  console.log('first-player win%', (100*games.filter(g=>g.w===g.first).length/games.length).toFixed(1));
  console.log(`${games.length} games in ${secs.toFixed(1)}s, avg turns ${(turns / games.length).toFixed(1)}, draws/timeouts ${draws}`);
  console.log('Faction overall win%:', Object.entries(fw).map(([k, v]) => `${k} ${(100 * v[0] / v[1]).toFixed(1)}% (${v[1]})`).join('  '));
  console.log('Matchups (row vs col):');
  console.log('          ' + F.map((f) => f.padStart(10)).join(''));
  for (const a of F) console.log(a.padEnd(10) + F.map((b) => { const v = m[a + '>' + b]; return (v ? (100 * v[0] / v[1]).toFixed(0) + '%' : '-').padStart(10); }).join(''));
  // per-card: win rate when drawn (vs. that faction's baseline)
  const cs = {};
  for (const g of games) for (const i of [0, 1]) {
    const fac = i ? g.fb : g.fa;
    for (const id of g.drawn[i]) { cs[id] = cs[id] || [0, 0, fac]; cs[id][1]++; if (g.w === i) cs[id][0]++; }
  }
  const rows = Object.entries(cs).filter(([id]) => CARDS[id].collectible).map(([id, [w, n, fac]]) => {
    const fac0 = CARDS[id].faction === 'neutral' ? null : CARDS[id].faction;
    const base = fac0 ? fw[fac0][0] / fw[fac0][1] : 0.5;
    return { id, n, wr: w / n, delta: w / n - base };
  }).sort((a, b) => b.delta - a.delta);
  const fmt = (r) => `${CARDS[r.id].name.slice(0, 30).padEnd(31)} ${CARDS[r.id].cost} ${(100 * r.wr).toFixed(1)}% Δ${(100 * r.delta).toFixed(1).padStart(5)} n=${r.n}`;
  console.log('\nTop cards (drawn win-rate vs faction avg):'); rows.slice(0, 14).forEach((r) => console.log('  ' + fmt(r)));
  console.log('\nBottom cards:'); rows.slice(-14).forEach((r) => console.log('  ' + fmt(r)));
  if (process.argv[3] === 'all') { console.log('\nAll:'); rows.forEach((r) => console.log('  ' + fmt(r))); }
}
