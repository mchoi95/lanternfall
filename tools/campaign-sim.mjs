import { BATTLES } from '../src/data/campaign.js';
import { STARTERS } from '../src/data/decks.js';
import { playGame, randomDeck, mkRand } from './simlib.js';
const F = ['concord', 'thornwood', 'cinder', 'drowned'];
const N = +(process.argv[2] || 60);
console.log('battle'.padEnd(34) + 'hp  lvl    starter%  upgraded%');
for (const b of BATTLES) {
  const foeDeck = b.deck();
  let ws = 0, wu = 0, n = 0;
  for (const f of F) for (let i = 0; i < N; i++) {
    const seed = i * 97 + F.indexOf(f) * 13 + 5;
    const r1 = playGame({ decks: [STARTERS[f], foeDeck], factions: [f, b.foe.faction], sigils: [f, b.foe.sigil || b.foe.faction], hp: [30, b.foe.hp], levels: ['knight', b.foe.level], seed, first: i & 1 });
    const r2 = playGame({ decks: [randomDeck(f, mkRand(seed)), foeDeck], factions: [f, b.foe.faction], sigils: [f, b.foe.sigil || b.foe.faction], hp: [30, b.foe.hp], levels: ['knight', b.foe.level], seed: seed + 1, first: i & 1 });
    ws += r1.winner === 0; wu += r2.winner === 0; n++;
  }
  console.log(`${(b.id + ' ' + b.title).padEnd(34)}${String(b.foe.hp).padEnd(4)}${b.foe.level.padEnd(7)}${(100 * ws / n).toFixed(0).padStart(6)}%${(100 * wu / n).toFixed(0).padStart(10)}%`);
}
