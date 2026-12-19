// LANTERNFALL rules engine. Pure, deterministic, cloneable state.
// Every mutation emits an event (s.ev) so the UI can replay it as animation.
import { CARDS } from '../data/cards.js';
import { SIGILS } from '../data/factions.js';
import { rngNext, rngInt, rngShuffle } from './rng.js';

export const RULES = { MAX_BOARD: 5, MAX_HAND: 10, MAX_CANDLES: 10, START_HP: 30, DECK_SIZE: 30 };

/* ───────────── setup ───────────── */
export function newGame({ seed = 1, players, first = 0, record = false }) {
  const s = { rng: seed >>> 0 || 1, turn: 0, active: first, first, over: false, winner: -1, nextUid: 1, phase: 'mulligan', players: [], ev: [], record, mulled: [false, false] };
  players.forEach((pd, i) => {
    const hp = pd.hp || RULES.START_HP;
    const p = {
      idx: i, name: pd.name || `Liege ${i + 1}`, faction: pd.faction, sigil: pd.sigil || pd.faction,
      liege: { uid: s.nextUid++, isLiege: true, owner: i, hp, maxHp: hp, kw: {}, atk: 0 },
      deck: rngShuffle(s, [...pd.deck]), hand: [], board: [], candles: 0, maxCandles: pd.startCandles || 0, bonusCandles: 0,
      sigilUsed: false, fatigue: 0, grave: [], ritesCast: 0, startHand: pd.startHand || null,
    };
    s.players.push(p);
  });
  // opening hands
  const second = 1 - first;
  for (let i = 0; i < 3; i++) drawCard(s, first, true);
  for (let i = 0; i < 4; i++) drawCard(s, second, true);
  return s;
}

/** Replace the chosen hand cards (by uid) with fresh draws. */
export function mulligan(s, pi, uids) {
  const p = s.players[pi];
  const back = p.hand.filter((c) => uids.includes(c.uid));
  p.hand = p.hand.filter((c) => !uids.includes(c.uid));
  for (let i = 0; i < back.length; i++) drawCard(s, pi, true);
  for (const c of back) p.deck.splice(rngInt(s, p.deck.length + 1), 0, c.id);
  s.mulled[pi] = true;
  emit(s, { e: 'mulligan', p: pi, n: back.length });
}

export function beginGame(s) {
  const second = 1 - s.first;
  addToHand(s, second, 'tok_light');
  s.phase = 'play';
  s.active = s.first;
  startTurn(s);
  return takeEvents(s);
}

/* ───────────── events ───────────── */
function emit(s, ev) {
  if (!s.record) return;
  ev.snap = snapshot(s);
  s.ev.push(ev);
}
export function takeEvents(s) {
  const e = s.ev;
  s.ev = [];
  return e;
}

export function snapshot(s) {
  return {
    active: s.active, turn: s.turn, over: s.over, winner: s.winner,
    p: s.players.map((p) => ({
      hp: p.liege.hp, maxHp: p.liege.maxHp, liegeUid: p.liege.uid, candles: p.candles, maxCandles: p.maxCandles,
      deck: p.deck.length, sigilUsed: p.sigilUsed, grave: p.grave.length,
      hand: p.hand.map((c) => ({ uid: c.uid, id: c.id, cost: costOf(s, p.idx, c) })),
      board: p.board.map((u) => unitView(s, u)),
    })),
  };
}
export function unitView(s, u) {
  return { uid: u.uid, id: u.id, atk: atkOf(s, u), baseAtk: CARDS[u.id].atk, hp: u.hp, maxHp: u.maxHp, baseHp: CARDS[u.id].hp, kw: { ...u.kw }, sleeping: u.sleeping, frozen: u.frozen > 0, canAttack: canAttack(s, u), silenced: !!u.silenced };
}

/* ───────────── queries ───────────── */
export const cardOf = (x) => CARDS[x.id];
export function costOf(s, pi, c) {
  return Math.max(0, CARDS[c.id].cost);
}
export function atkOf(s, u) {
  let a = u.atk + (u.tempAtk || 0);
  const p = s.players[u.owner];
  for (const o of p.board) {
    if (o === u || o.silenced) continue;
    const au = CARDS[o.id].aura;
    if (au && au.atk) a += au.atk;
  }
  return Math.max(0, a);
}
export function findEnt(s, uid) {
  for (const p of s.players) {
    if (p.liege.uid === uid) return p.liege;
    for (const u of p.board) if (u.uid === uid) return u;
  }
  return null;
}
export function canAttack(s, u) {
  if (u.isLiege || s.over) return false;
  if (u.owner !== s.active) return false;
  if (u.frozen > 0) return false;
  if (u.sleeping && !u.kw.swift) return false;
  if (atkOf(s, u) <= 0) return false;
  return u.attacks < (u.kw.fury ? 2 : 1);
}
export function attackTargets(s, u) {
  const foe = s.players[1 - u.owner];
  const visible = foe.board.filter((x) => !x.kw.veiled);
  const guards = visible.filter((x) => x.kw.bulwark);
  if (guards.length) return guards.map((x) => x.uid);
  return [...visible.map((x) => x.uid), foe.liege.uid];
}

function passFilter(s, ent, filter) {
  if (!filter) return true;
  if (ent.isLiege && (filter.maxAtk != null || filter.minAtk != null || filter.hasKw)) return false;
  const a = ent.isLiege ? 0 : atkOf(s, ent);
  if (filter.maxAtk != null && a > filter.maxAtk) return false;
  if (filter.minAtk != null && a < filter.minAtk) return false;
  if (filter.hasKw && !ent.kw[filter.hasKw]) return false;
  return true;
}
/** All legal target uids for a targeting spec. */
export function targetsFor(s, pi, spec, filter, selfUid) {
  if (!spec) return [];
  const me = s.players[pi], foe = s.players[1 - pi];
  const foeUnits = foe.board.filter((u) => !u.kw.veiled);
  let out = [];
  switch (spec) {
    case 'any': out = [me.liege, foe.liege, ...me.board, ...foeUnits]; break;
    case 'anyUnit': out = [...me.board, ...foeUnits]; break;
    case 'enemy': out = [foe.liege, ...foeUnits]; break;
    case 'enemyUnit': out = foeUnits; break;
    case 'friendly': out = [me.liege, ...me.board]; break;
    case 'friendlyUnit': out = me.board; break;
    case 'otherFriendlyUnit': out = me.board.filter((u) => u.uid !== selfUid); break;
  }
  return out.filter((e) => passFilter(s, e, filter)).map((e) => e.uid);
}
export function canPlay(s, pi, handUid) {
  if (s.over || s.phase !== 'play' || s.active !== pi) return false;
  const p = s.players[pi];
  const c = p.hand.find((x) => x.uid === handUid);
  if (!c) return false;
  const d = CARDS[c.id];
  if (costOf(s, pi, c) > p.candles) return false;
  if (d.type === 'unit') return p.board.length < RULES.MAX_BOARD;
  if (d.target) return targetsFor(s, pi, d.target, d.filter).length > 0;
  return true;
}
export function canSigil(s, pi) {
  if (s.over || s.phase !== 'play' || s.active !== pi) return false;
  const p = s.players[pi];
  const sg = SIGILS[p.sigil];
  if (!sg || p.sigilUsed || p.candles < sg.cost) return false;
  if (sg.needsBoard && p.board.length >= RULES.MAX_BOARD) return false;
  if (sg.target && targetsFor(s, pi, sg.target).length === 0) return false;
  return true;
}
/** Herald targeting for a unit card (may be empty → the herald fizzles). */
export function heraldSpec(id) {
  const h = CARDS[id].herald;
  return h && h.target ? h : null;
}

/* ───────────── actions ───────────── */
export function apply(s, a) {
  if (s.over) return [];
  switch (a.type) {
    case 'play': playCard(s, s.active, a.uid, a.target, a.slot); break;
    case 'attack': doAttack(s, a.uid, a.target); break;
    case 'sigil': useSigil(s, s.active, a.target); break;
    case 'end': endTurn(s); break;
  }
  return takeEvents(s);
}

function playCard(s, pi, uid, target, slot) {
  if (!canPlay(s, pi, uid)) return;
  const p = s.players[pi];
  const idx = p.hand.findIndex((x) => x.uid === uid);
  const c = p.hand[idx];
  const d = CARDS[c.id];
  const cost = costOf(s, pi, c);
  if (d.type === 'rite' && d.target) {
    if (!targetsFor(s, pi, d.target, d.filter).includes(target)) return;
  }
  p.hand.splice(idx, 1);
  p.candles -= cost;
  emit(s, { e: 'play', p: pi, uid: c.uid, id: c.id, target, kind: d.type });
  if (d.type === 'unit') {
    const u = makeUnit(s, c.id, pi);
    u.uid = c.uid; // keep identity from hand → board
    const at = slot == null ? p.board.length : Math.max(0, Math.min(slot, p.board.length));
    p.board.splice(at, 0, u);
    emit(s, { e: 'summon', p: pi, uid: u.uid, id: u.id, slot: at, from: 'hand' });
    if (d.herald) {
      let tgt = null;
      if (d.herald.target) {
        const legal = targetsFor(s, pi, d.herald.target, d.herald.filter, u.uid);
        tgt = legal.includes(target) ? target : null;
      }
      if (!d.herald.target || tgt != null) {
        emit(s, { e: 'trigger', uid: u.uid, kind: 'herald', target: tgt });
        runFx(s, d.herald.fx, { p: pi, src: u, target: tgt, card: d });
      }
    }
  } else {
    p.ritesCast++;
    emit(s, { e: 'cast', p: pi, id: c.id, target });
    runFx(s, d.fx, { p: pi, src: null, target, card: d, rite: true });
    // onRite listeners
    for (const o of [...p.board]) {
      const od = CARDS[o.id];
      if (od.onRite && !o.silenced && o.hp > 0) {
        emit(s, { e: 'trigger', uid: o.uid, kind: 'onRite' });
        runFx(s, od.onRite, { p: pi, src: o });
      }
    }
  }
  settle(s);
}

function useSigil(s, pi, target) {
  if (!canSigil(s, pi)) return;
  const p = s.players[pi];
  const sg = SIGILS[p.sigil];
  if (sg.target && !targetsFor(s, pi, sg.target).includes(target)) return;
  p.candles -= sg.cost;
  p.sigilUsed = true;
  emit(s, { e: 'sigil', p: pi, target, sigil: p.sigil });
  runFx(s, sg.fx, { p: pi, src: null, target, sigil: true });
  settle(s);
}

function doAttack(s, uid, tuid) {
  const a = findEnt(s, uid);
  if (!a || a.isLiege || !canAttack(s, a)) return;
  if (!attackTargets(s, a).includes(tuid)) return;
  const t = findEnt(s, tuid);
  a.kw.veiled = false;
  a.attacks++;
  emit(s, { e: 'attack', uid, target: tuid });
  const dA = atkOf(s, a);
  const dT = t.isLiege ? 0 : atkOf(s, t);
  damage(s, t, dA, a, 'combat');
  if (dT > 0) damage(s, a, dT, t, 'combat');
  settle(s);
}

/* ───────────── turn structure ───────────── */
function startTurn(s) {
  const pi = s.active;
  const p = s.players[pi];
  s.turn++;
  p.maxCandles = Math.min(RULES.MAX_CANDLES, p.maxCandles + 1);
  p.candles = p.maxCandles + p.bonusCandles;
  p.bonusCandles = 0;
  p.sigilUsed = false;
  for (const u of p.board) { u.sleeping = false; u.attacks = 0; }
  emit(s, { e: 'turn', p: pi, turn: s.turn });
  emit(s, { e: 'candles', p: pi });
  drawCard(s, pi);
  for (const u of [...p.board]) {
    const d = CARDS[u.id];
    if (d.vigil && !u.silenced && u.hp > 0 && !s.over) {
      emit(s, { e: 'trigger', uid: u.uid, kind: 'vigil' });
      runFx(s, d.vigil, { p: pi, src: u });
      settle(s);
    }
  }
  settle(s);
}

function endTurn(s) {
  const pi = s.active;
  const p = s.players[pi];
  for (const u of [...p.board]) {
    if (s.over) break;
    const d = CARDS[u.id];
    if (u.silenced || u.hp <= 0) continue;
    if (u.kw.bloom) {
      emit(s, { e: 'trigger', uid: u.uid, kind: 'bloom' });
      buff(s, u, 1, 1);
    }
    if (d.dusk) {
      emit(s, { e: 'trigger', uid: u.uid, kind: 'dusk' });
      runFx(s, d.dusk, { p: pi, src: u });
      settle(s);
    }
  }
  for (const q of s.players) for (const u of q.board) u.tempAtk = 0;
  for (const u of p.board) if (u.frozen > 0) u.frozen--;
  emit(s, { e: 'endturn', p: pi });
  if (s.over) return;
  s.active = 1 - pi;
  startTurn(s);
}

/* ───────────── primitives ───────────── */
function makeUnit(s, id, owner) {
  const d = CARDS[id];
  const kw = {};
  for (const k of d.kw) kw[k] = true;
  return { uid: s.nextUid++, id, owner, atk: d.atk, hp: d.hp, maxHp: d.hp, kw, sleeping: true, attacks: 0, frozen: 0, tempAtk: 0 };
}
function addToHand(s, pi, id, from = 'gen') {
  const p = s.players[pi];
  if (p.hand.length >= RULES.MAX_HAND) { emit(s, { e: 'burn', p: pi, id }); return null; }
  const c = { uid: s.nextUid++, id };
  p.hand.push(c);
  emit(s, { e: 'draw', p: pi, uid: c.uid, id, from });
  return c;
}
function drawCard(s, pi, silent = false) {
  const p = s.players[pi];
  if (!p.deck.length) {
    p.fatigue++;
    emit(s, { e: 'fatigue', p: pi, n: p.fatigue });
    damage(s, p.liege, p.fatigue, null, 'fatigue');
    return null;
  }
  const id = p.deck.pop();
  if (p.hand.length >= RULES.MAX_HAND) { emit(s, { e: 'burn', p: pi, id }); return null; }
  const c = { uid: s.nextUid++, id };
  p.hand.push(c);
  if (!silent) emit(s, { e: 'draw', p: pi, uid: c.uid, id, from: 'deck' });
  return c;
}
function summon(s, pi, id, from = 'fx') {
  const p = s.players[pi];
  if (p.board.length >= RULES.MAX_BOARD) return null;
  const u = makeUnit(s, id, pi);
  p.board.push(u);
  emit(s, { e: 'summon', p: pi, uid: u.uid, id, slot: p.board.length - 1, from });
  return u;
}
function damage(s, t, n, src, kind = 'fx') {
  if (!t || n <= 0 || s.over && t.hp <= 0) return 0;
  if (t.kw.ward) {
    t.kw.ward = false;
    emit(s, { e: 'ward', uid: t.uid, on: false, src: src && src.uid });
    return 0;
  }
  t.hp -= n;
  emit(s, { e: 'damage', uid: t.uid, n, hp: t.hp, src: src && src.uid, kind });
  if (src && !src.isLiege) {
    if (src.kw.venom && !t.isLiege) t.doomed = true;
    if (src.kw.drain) heal(s, s.players[src.owner].liege, n);
  }
  return n;
}
function heal(s, t, n) {
  if (!t || n <= 0) return;
  const before = t.hp;
  t.hp = Math.min(t.maxHp, t.hp + n);
  if (t.hp > before) emit(s, { e: 'heal', uid: t.uid, n: t.hp - before, hp: t.hp });
}
function buff(s, u, atk = 0, hp = 0, kws = []) {
  if (!u || u.isLiege) return;
  u.atk += atk;
  u.hp += hp; u.maxHp += hp;
  for (const k of kws) u.kw[k] = true;
  emit(s, { e: 'buff', uid: u.uid, atk, hp, kw: kws });
}
function removeUnit(s, u) {
  const p = s.players[u.owner];
  const i = p.board.indexOf(u);
  if (i >= 0) p.board.splice(i, 1);
  return i;
}

/** Resolve deaths (with Requiems) until stable, then check for a winner. */
function settle(s) {
  for (let guard = 0; guard < 20; guard++) {
    const dead = [];
    for (const pi of [s.active, 1 - s.active]) for (const u of s.players[pi].board) if (u.hp <= 0 || u.doomed) dead.push(u);
    if (!dead.length) break;
    for (const u of dead) {
      const slot = removeUnit(s, u);
      s.players[u.owner].grave.push(u.id);
      emit(s, { e: 'death', uid: u.uid, id: u.id, p: u.owner, slot });
    }
    for (const u of dead) {
      const d = CARDS[u.id];
      if (d.requiem && !u.silenced) {
        emit(s, { e: 'trigger', uid: u.uid, kind: 'requiem', dead: true, p: u.owner });
        runFx(s, d.requiem, { p: u.owner, src: u, dead: true });
      }
      for (const o of [...s.players[u.owner].board]) {
        const od = CARDS[o.id];
        if (od.onAllyDeath && !o.silenced && o.hp > 0) {
          emit(s, { e: 'trigger', uid: o.uid, kind: 'onAllyDeath' });
          runFx(s, od.onAllyDeath, { p: u.owner, src: o });
        }
      }
    }
  }
  checkWin(s);
}
function checkWin(s) {
  if (s.over) return;
  const d0 = s.players[0].liege.hp <= 0, d1 = s.players[1].liege.hp <= 0;
  if (d0 || d1) {
    s.over = true;
    s.phase = 'over';
    s.winner = d0 && d1 ? 2 : d0 ? 1 : 0;
    emit(s, { e: 'gameover', winner: s.winner });
  }
}

/* ───────────── effects ───────────── */
function select(s, to, ctx) {
  const me = s.players[ctx.p], foe = s.players[1 - ctx.p];
  const alive = (u) => u.hp > 0 && !u.doomed;
  const self = ctx.src && !ctx.src.isLiege ? ctx.src : null;
  switch (to) {
    case 'target': { const e = ctx.target != null ? findEnt(s, ctx.target) : null; return e ? [e] : []; }
    case 'self': return self && !ctx.dead ? [self] : [];
    case 'myLiege': return [me.liege];
    case 'enemyLiege': return [foe.liege];
    case 'allEnemyUnits': return foe.board.filter(alive);
    case 'allFriendlyUnits': return me.board.filter(alive);
    case 'otherFriendlyUnits': return me.board.filter((u) => alive(u) && u !== self);
    case 'allUnits': return [...me.board, ...foe.board].filter(alive);
    case 'allOtherUnits': return [...me.board, ...foe.board].filter((u) => alive(u) && u !== self);
    case 'allEnemies': return [...foe.board.filter(alive), foe.liege];
    case 'allFriendly': return [me.liege, ...me.board.filter(alive)];
    case 'randomEnemy': { const pool = [...foe.board.filter(alive), foe.liege]; return [pool[rngInt(s, pool.length)]]; }
    case 'randomEnemyUnit': { const pool = foe.board.filter(alive); return pool.length ? [pool[rngInt(s, pool.length)]] : []; }
    case 'randomFriendlyUnit': { const pool = me.board.filter(alive); return pool.length ? [pool[rngInt(s, pool.length)]] : []; }
  }
  return [];
}

function runFx(s, fx, ctx) {
  for (const f of fx || []) {
    if (s.over) return;
    runOne(s, f, ctx);
  }
}
function runOne(s, f, ctx) {
  const pi = ctx.p;
  const p = s.players[pi];
  const src = ctx.src && !ctx.dead ? ctx.src : null;
  const srcUid = ctx.src ? ctx.src.uid : null;
  const targets = f.to ? select(s, f.to, ctx) : [];
  if (f.to && (f.do === 'damage' || f.do === 'heal' || f.do === 'destroy' || f.do === 'buff' || f.do === 'fetter' || f.do === 'bounce' || f.do === 'weaken' || f.do === 'snuff')) {
    emit(s, { e: 'fx', kind: f.do, p: pi, src: srcUid, sigil: !!ctx.sigil, rite: !!ctx.rite, targets: targets.map((t) => t.uid), n: f.n || 0, area: f.to.startsWith('all') });
  }
  switch (f.do) {
    case 'damage': for (const t of targets) damage(s, t, f.n, src, 'fx'); break;
    case 'heal': for (const t of targets) heal(s, t, f.n); break;
    case 'buff': for (const t of targets) buff(s, t, f.atk || 0, f.hp || 0, f.kw || []); break;
    case 'tempAtk': for (const t of targets) { t.tempAtk = (t.tempAtk || 0) + f.n; emit(s, { e: 'buff', uid: t.uid, atk: f.n, hp: 0, kw: [], temp: true }); } break;
    case 'weaken':
      for (const t of targets) {
        if (t.isLiege) continue;
        t.atk = Math.max(0, t.atk - f.n);
        emit(s, { e: 'buff', uid: t.uid, atk: -f.n, hp: 0, kw: [] });
        if (f.hp) damage(s, t, f.hp, null, 'fx');
      }
      break;
    case 'destroy': for (const t of targets) if (!t.isLiege) { t.doomed = true; emit(s, { e: 'doom', uid: t.uid }); } break;
    case 'snuff':
      for (const t of targets) {
        if (t.isLiege) continue;
        if (t.kw.ward) { t.doomed = true; emit(s, { e: 'doom', uid: t.uid }); } else damage(s, t, f.n, null, 'fx');
      }
      break;
    case 'fetter':
      for (const t of targets) if (!t.isLiege && t.hp > 0) { t.frozen = t.owner === s.active ? 2 : 1; emit(s, { e: 'fetter', uid: t.uid }); }
      break;
    case 'bounce':
      for (const t of targets) {
        if (t.isLiege) continue;
        const owner = t.owner;
        removeUnit(s, t);
        emit(s, { e: 'bounce', uid: t.uid, p: owner });
        if (CARDS[t.id].collectible) addToHand(s, owner, t.id, 'bounce');
      }
      break;
    case 'steal':
      for (const t of targets) {
        if (t.isLiege || t.owner === pi) continue;
        if (p.board.length >= RULES.MAX_BOARD) { t.doomed = true; continue; }
        removeUnit(s, t);
        t.owner = pi; t.sleeping = true; t.attacks = 0;
        p.board.push(t);
        emit(s, { e: 'steal', uid: t.uid, p: pi, slot: p.board.length - 1 });
      }
      break;
    case 'transform':
      for (const t of targets) {
        if (t.isLiege) continue;
        const owner = s.players[t.owner];
        const i = owner.board.indexOf(t);
        const nu = makeUnit(s, f.card, t.owner);
        nu.uid = t.uid;
        owner.board[i] = nu;
        emit(s, { e: 'transform', uid: t.uid, id: f.card });
      }
      break;
    case 'swap':
      for (const t of targets) {
        if (t.isLiege) continue;
        const a = atkOf(s, t) - (t.tempAtk || 0);
        const auraPart = a - t.atk;
        const newAtk = t.hp, newHp = a;
        t.atk = Math.max(0, newAtk - auraPart);
        t.hp = newHp; t.maxHp = Math.max(newHp, 1);
        emit(s, { e: 'buff', uid: t.uid, atk: 0, hp: 0, kw: [], swap: true });
      }
      break;
    case 'summon': {
      const side = f.side === 'enemy' ? 1 - pi : pi;
      for (let i = 0; i < f.n; i++) summon(s, side, f.card);
      break;
    }
    case 'revive': {
      const pool = [...new Set(p.grave)].filter((id) => CARDS[id].collectible);
      rngShuffle(s, pool);
      for (let i = 0; i < f.n && i < pool.length; i++) {
        const u = summon(s, pi, pool[i], 'revive');
        if (!u) break;
      }
      break;
    }
    case 'draw': for (let i = 0; i < f.n; i++) drawCard(s, pi); break;
    case 'tutor': {
      const idxs = p.deck.map((id, i) => (CARDS[id].type === f.kind ? i : -1)).filter((i) => i >= 0);
      if (idxs.length) { const i = idxs[rngInt(s, idxs.length)]; const [id] = p.deck.splice(i, 1); addToHand(s, pi, id, 'deck'); }
      break;
    }
    case 'candle':
      p.candles += f.n;
      emit(s, { e: 'candles', p: pi, bonus: f.n });
      break;
    case 'ramp':
      if (p.maxCandles < RULES.MAX_CANDLES) p.maxCandles++;
      emit(s, { e: 'candles', p: pi, ramp: 1 });
      break;
    case 'missiles':
      for (let i = 0; i < f.n; i++) {
        const foe = s.players[1 - pi];
        const pool = [...foe.board.filter((u) => u.hp > 0 && !u.doomed), foe.liege];
        const t = pool[rngInt(s, pool.length)];
        emit(s, { e: 'fx', kind: 'missile', p: pi, src: srcUid, targets: [t.uid], n: 1 });
        damage(s, t, 1, src, 'fx');
        if (s.over) break;
      }
      break;
    case 'devour': {
      const victims = [...s.players[0].board, ...s.players[1].board].filter((u) => u !== src && u.hp > 0 && !u.doomed);
      emit(s, { e: 'fx', kind: 'destroy', p: pi, src: srcUid, targets: victims.map((v) => v.uid), area: true });
      for (const v of victims) { v.doomed = true; }
      if (src) buff(s, src, victims.length, victims.length);
      break;
    }
  }
}

/* ───────────── enumeration (for AI and UI hints) ───────────── */
export function legalActions(s) {
  const pi = s.active;
  const p = s.players[pi];
  const out = [];
  if (s.over || s.phase !== 'play') return out;
  const seen = new Set();
  for (const c of p.hand) {
    if (seen.has(c.id)) continue; // identical cards → identical outcomes
    seen.add(c.id);
    if (!canPlay(s, pi, c.uid)) continue;
    const d = CARDS[c.id];
    if (d.type === 'unit') {
      const h = d.herald;
      if (h && h.target) {
        const ts = targetsFor(s, pi, h.target, h.filter, c.uid);
        if (!ts.length) out.push({ type: 'play', uid: c.uid });
        for (const t of ts) out.push({ type: 'play', uid: c.uid, target: t });
      } else out.push({ type: 'play', uid: c.uid });
    } else if (d.target) {
      for (const t of targetsFor(s, pi, d.target, d.filter)) out.push({ type: 'play', uid: c.uid, target: t });
    } else out.push({ type: 'play', uid: c.uid });
  }
  if (canSigil(s, pi)) {
    const sg = SIGILS[p.sigil];
    if (sg.target) for (const t of targetsFor(s, pi, sg.target)) out.push({ type: 'sigil', target: t });
    else out.push({ type: 'sigil' });
  }
  for (const u of p.board) {
    if (!canAttack(s, u)) continue;
    for (const t of attackTargets(s, u)) out.push({ type: 'attack', uid: u.uid, target: t });
  }
  out.push({ type: 'end' });
  return out;
}

export function clone(s) {
  // Fast structural clone specialised to our state shape.
  const c = { ...s, ev: [], record: false, mulled: [...s.mulled] };
  c.players = s.players.map((p) => ({
    ...p,
    liege: { ...p.liege, kw: { ...p.liege.kw } },
    deck: [...p.deck], hand: p.hand.map((x) => ({ ...x })), grave: [...p.grave],
    board: p.board.map((u) => ({ ...u, kw: { ...u.kw } })),
  }));
  return c;
}
export { rngNext };
