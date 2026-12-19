import { CARDS, COLLECTIBLE } from '../src/data/cards.js';
import { newGame, beginGame, apply, RULES } from '../src/engine/game.js';
import { chooseAction, aiMulligan } from '../src/engine/ai.js';

export function mkRand(seed) { let t = seed >>> 0; return () => { t = (t + 0x6d2b79f5) >>> 0; let r = Math.imul(t ^ (t >>> 15), t | 1); r ^= r + Math.imul(r ^ (r >>> 7), r | 61); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }

export function randomDeck(faction, rand, exclude = new Set()) {
  const pool = COLLECTIBLE.filter((c) => (c.faction === faction || c.faction === 'neutral') && !exclude.has(c.id));
  for (let tries = 0; tries < 200; tries++) {
    const deck = [];
    const counts = {};
    let guard = 0;
    while (deck.length < RULES.DECK_SIZE && guard++ < 5000) {
      const c = pool[Math.floor(rand() * pool.length)];
      if (c.faction === 'neutral' && rand() < 0.45) continue;
      const max = c.rarity === 'legendary' ? 1 : 2;
      if ((counts[c.id] || 0) >= max) continue;
      counts[c.id] = (counts[c.id] || 0) + 1;
      deck.push(c.id);
    }
    const avg = deck.reduce((t, id) => t + CARDS[id].cost, 0) / deck.length;
    const early = deck.filter((id) => CARDS[id].cost <= 2).length;
    if (avg >= 2.9 && avg <= 4.1 && early >= 7) return deck;
  }
  throw new Error('deck gen failed');
}

export function playGame({ decks, factions, seed, levels = ['lord', 'lord'], hp = [30, 30], sigils, maxSteps = 4000, first }) {
  const rand = mkRand(seed * 7919 + 13);
  const s = newGame({ seed, first: first ?? (seed & 1), players: [0, 1].map((i) => ({ name: 'P' + i, faction: factions[i], sigil: sigils ? sigils[i] : factions[i], deck: decks[i], hp: hp[i] })) });
  aiMulligan(s, 0); aiMulligan(s, 1);
  beginGame(s);
  const drawn = [new Set(), new Set()];
  const played = [new Set(), new Set()];
  const note = () => { for (const p of s.players) for (const c of p.hand) drawn[p.idx].add(c.id); };
  note();
  let steps = 0;
  while (!s.over && steps++ < maxSteps) {
    const a = chooseAction(s, levels[s.active], rand);
    if (a.type === 'play') { const c = s.players[s.active].hand.find((x) => x.uid === a.uid); if (c) played[s.active].add(c.id); }
    apply(s, a);
    note();
  }
  return { winner: s.over ? s.winner : 2, turns: s.turn, drawn: drawn.map((x) => [...x]), played: played.map((x) => [...x]), hp: s.players.map((p) => p.liege.hp) };
}
