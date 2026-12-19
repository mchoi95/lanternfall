// Starter decks, opponent deck construction, and booster pack rules.
import { CARDS, COLLECTIBLE } from './cards.js';

export function mkRand(seed) {
  let t = seed >>> 0;
  return () => { t = (t + 0x6d2b79f5) >>> 0; let r = Math.imul(t ^ (t >>> 15), t | 1); r ^= r + Math.imul(r ^ (r >>> 7), r | 61); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}
const expand = (list) => Object.entries(list).flatMap(([id, n]) => Array(n).fill(id));

export const STARTERS = {
  concord: expand({ c_novice: 2, c_acolyte: 2, c_shieldbearer: 2, c_squire: 2, c_martyr: 1, c_penitent_knight: 2, c_glasswright: 2, c_templar: 2, c_bannerknight: 1, c_inquisitor: 1, c_sunblessing: 2, c_judgement: 2, c_mending: 1, c_hymn: 1, c_warden: 1, n_hedgeknight: 2, n_militia: 2, n_golem: 1, n_captain: 1 }),
  thornwood: expand({ t_seedling: 2, t_sprite: 2, t_adder: 2, t_wolf: 2, t_owl: 2, t_rootcaller: 1, t_boar: 2, t_lasher: 2, t_huntress: 1, t_bear: 2, t_ancient: 2, t_colossus: 1, t_briars: 2, t_heartwood: 2, t_arrow: 2, t_wildhunt: 1, n_hedgeknight: 1, n_ogre: 1 }),
  cinder: expand({ k_whelp: 2, k_acolyte: 2, k_sellsword: 2, k_duelist: 2, k_berserker: 2, k_sentinel: 2, k_golem: 2, k_wyrmrider: 1, k_thane: 2, k_drake: 1, k_bolt: 2, k_edge: 2, k_ashfall: 1, k_breath: 2, n_ratcatcher: 2, n_gargoyle: 1, n_ogre: 1, n_captain: 1 }),
  drowned: expand({ d_lanternfish: 2, d_crab: 2, d_oarsman: 2, d_apprentice: 2, d_diver: 2, d_smuggler: 2, d_cantor: 2, d_knight: 2, d_tidecaller: 2, d_galleon: 1, d_undertow: 2, d_memory: 1, d_tithe: 2, d_coldtide: 1, n_hedgeknight: 2, n_militia: 1, n_golem: 1, n_wanderer: 1 }),
};

const RANK = { common: 0, uncommon: 1, rare: 2, legendary: 3 };
/** Deterministic opponent deck: faction (+neutral) cards up to a rarity tier, plus signature cards. */
export function foeDeck(faction, tier, seed, signature = [], extraPool = []) {
  const rand = mkRand(seed);
  const maxRank = Math.min(2, tier - 1);
  const pool = [...COLLECTIBLE.filter((c) => (c.faction === faction || c.faction === 'neutral') && RANK[c.rarity] <= maxRank), ...extraPool.map((id) => CARDS[id])];
  for (let tries = 0; tries < 400; tries++) {
    const deck = [...signature];
    const counts = {};
    for (const id of deck) counts[id] = (counts[id] || 0) + 1;
    let guard = 0;
    while (deck.length < 30 && guard++ < 5000) {
      const c = pool[Math.floor(rand() * pool.length)];
      if (c.faction === 'neutral' && rand() < 0.5) continue;
      const max = c.rarity === 'legendary' ? 1 : 2;
      if ((counts[c.id] || 0) >= max) continue;
      counts[c.id] = (counts[c.id] || 0) + 1;
      deck.push(c.id);
    }
    const avg = deck.reduce((t, id) => t + CARDS[id].cost, 0) / deck.length;
    const early = deck.filter((id) => CARDS[id].cost <= 2).length;
    if (avg >= 2.8 && avg <= 4.0 && early >= 8) return deck;
  }
  return STARTERS[faction] ? [...STARTERS[faction]] : null;
}

/* ───────────── booster packs ───────────── */
export const PACK_PRICE = 100;
export const DUST = { common: 5, uncommon: 10, rare: 30, legendary: 120 };
export const PACKS = {
  realm: { name: 'Reliquary of the Realm', desc: 'Cards from every banner.', faction: null },
  concord: { name: 'Reliquary of Solenne', desc: 'Most cards from the Aurelian Concord.', faction: 'concord' },
  thornwood: { name: 'Reliquary of the Wyrdwood', desc: 'Most cards from the Thornwood Covenant.', faction: 'thornwood' },
  cinder: { name: 'Reliquary of Hollowpeak', desc: 'Most cards from the Cinder Margraves.', faction: 'cinder' },
  drowned: { name: 'Reliquary of Saltmere', desc: 'Most cards from the Drowned Choir.', faction: 'drowned' },
};
/** Five cards. Slots 1–3 common (some upgrade), slot 4 uncommon+, slot 5 rare+ (1 in 7 legendary). */
export function openPack(type, rand = Math.random) {
  const fac = PACKS[type] && PACKS[type].faction;
  const roll = (rarity, i) => {
    let pool = COLLECTIBLE.filter((c) => c.rarity === rarity);
    if (fac && i < 4 && rand() < 0.8) {
      const fp = pool.filter((c) => c.faction === fac);
      if (fp.length) pool = fp;
    } else if (fac && i === 4 && rand() < 0.75) {
      const fp = pool.filter((c) => c.faction === fac);
      if (fp.length) pool = fp;
    }
    return pool[Math.floor(rand() * pool.length)].id;
  };
  const out = [];
  for (let i = 0; i < 5; i++) {
    let r;
    if (i < 3) r = rand() < 0.12 ? 'uncommon' : 'common';
    else if (i === 3) r = rand() < 0.18 ? 'rare' : 'uncommon';
    else r = rand() < 0.145 ? 'legendary' : 'rare';
    let id = roll(r, i);
    while (out.some((o) => o.id === id) && r !== 'legendary') id = roll(r, i);
    out.push({ id, gilded: rand() < (r === 'legendary' ? 0.25 : r === 'rare' ? 0.08 : 0.03) });
  }
  return out;
}
