// Greedy one-ply AI with a hand-tuned evaluation. Same AI runs the campaign foes and the balance sims.
import { CARDS } from '../data/cards.js';
import { legalActions, apply, clone, atkOf, mulligan, RULES } from './game.js';

const KWV = { bulwark: 0.6, ward: 0.8, venom: 2.4, veiled: 0.8, bloom: 2.2 };
function unitVal(s, u) {
  const d = CARDS[u.id];
  const a = Math.max(0, atkOf(s, u) - (u.tempAtk || 0));
  let v = a * 1.05 + u.hp * 0.75 + 0.6;
  if (u.kw.bulwark) v += KWV.bulwark + u.hp * 0.1;
  if (u.kw.ward) v += KWV.ward + a * 0.5;
  if (u.kw.venom) v += KWV.venom;
  if (u.kw.drain) v += a * 0.45;
  if (u.kw.veiled) v += KWV.veiled;
  if (u.kw.fury) v += a * 0.8;
  if (u.kw.bloom) v += KWV.bloom;
  if (!u.silenced) {
    if (d.vigil) v += 2.4;
    if (d.dusk) v += 2.6;
    if (d.onRite) v += 1.4;
    if (d.onAllyDeath) v += 2.0;
    if (d.aura) v += 1.2 * Math.max(0, s.players[u.owner].board.length - 1);
    if (d.requiem) v += 1.3;
  }
  if (u.frozen > 0) v -= a * 0.4;
  return v;
}
function heroVal(hp) {
  if (hp <= 0) return -1e4;
  let v = hp * 0.8;
  if (hp < 15) v -= (15 - hp) * 0.45;
  if (hp < 8) v -= (8 - hp) * 1.0;
  return v;
}
export function evaluate(s, pi) {
  if (s.over) return s.winner === pi ? 1e6 : s.winner === 2 ? -2e5 : -1e6;
  const me = s.players[pi], foe = s.players[1 - pi];
  let sc = heroVal(me.liege.hp) - heroVal(foe.liege.hp);
  let myAtk = 0, foeAtk = 0;
  for (const u of me.board) { sc += unitVal(s, u); if (!u.frozen) myAtk += atkOf(s, u) - (u.tempAtk || 0); }
  for (const u of foe.board) { sc -= unitVal(s, u) * 1.05; if (u.frozen <= 0) foeAtk += atkOf(s, u) * (u.kw.fury ? 2 : 1); }
  sc += Math.min(me.hand.length, 8) * 1.25 - Math.min(foe.hand.length, 8) * 0.9;
  sc += me.maxCandles * 0.6;
  const myGuard = me.board.filter((u) => u.kw.bulwark).reduce((t, u) => t + u.hp, 0);
  if (foeAtk >= me.liege.hp + myGuard * 0.5) sc -= 60;
  else if (foeAtk >= me.liege.hp * 0.6) sc -= 6;
  if (myAtk >= foe.liege.hp) sc += 8;
  if (me.deck.length === 0) sc -= 3;
  return sc;
}

let gaussSpare = null;
function gauss() {
  if (gaussSpare != null) { const g = gaussSpare; gaussSpare = null; return g; }
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  v = Math.random();
  const r = Math.sqrt(-2 * Math.log(u));
  gaussSpare = r * Math.sin(2 * Math.PI * v);
  return r * Math.cos(2 * Math.PI * v);
}

export const DIFFICULTY = {
  squire: { noise: 3.2, skip: 0.18 },
  sergeant: { noise: 1.8, skip: 0.08 },
  knight: { noise: 0.9, skip: 0.03 },
  lord: { noise: 0.0, skip: 0 },
};

/** Choose the next action for the active player. */
export function chooseAction(s, level = 'knight', rand = Math.random) {
  const pi = s.active;
  const cfg = DIFFICULTY[level] || DIFFICULTY.knight;
  const acts = legalActions(s);
  const base = evaluate(s, pi);
  let best = { type: 'end' }, bestSc = base + 0.05;
  for (const a of acts) {
    if (a.type === 'end') continue;
    const c = clone(s);
    c.rng = (rand() * 4294967296) >>> 0;
    apply(c, a);
    let sc = evaluate(c, pi);
    // Enablers (e.g. The Lesser Light) only pay off with a follow-up: look one step further.
    if (a.type === 'play' && isEnabler(s, a.uid) && !c.over) sc = Math.max(sc, bestFollowUp(c, pi, rand));
    if (sc > 1e5) return a; // lethal
    if (cfg.noise) sc += gauss() * cfg.noise;
    if (sc > bestSc) { bestSc = sc; best = a; }
  }
  if (best.type !== 'end' && cfg.skip && rand() < cfg.skip) return { type: 'end' };
  return best;
}

function isEnabler(s, uid) {
  const c = s.players[s.active].hand.find((x) => x.uid === uid);
  if (!c) return false;
  const d = CARDS[c.id];
  const fx = d.type === 'rite' ? d.fx : d.herald && d.herald.fx;
  return !!(fx && fx.some((f) => f.do === 'candle'));
}
function bestFollowUp(s, pi, rand) {
  let best = -Infinity;
  for (const a of legalActions(s)) {
    if (a.type === 'end' || a.type === 'attack') continue;
    if (a.type === 'play' && isEnabler(s, a.uid)) continue;
    const c = clone(s);
    c.rng = (rand() * 4294967296) >>> 0;
    apply(c, a);
    best = Math.max(best, evaluate(c, pi));
  }
  return best;
}

export function aiMulligan(s, pi) {
  const p = s.players[pi];
  const toss = [];
  let fours = 0;
  for (const c of p.hand) {
    const cost = CARDS[c.id].cost;
    if (cost >= 5) toss.push(c.uid);
    else if (cost === 4) { if (fours++ >= 1) toss.push(c.uid); }
  }
  mulligan(s, pi, toss);
}
export { RULES };
