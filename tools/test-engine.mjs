import { CARDS } from '../src/data/cards.js';
import { newGame, beginGame, apply, findEnt, legalActions, atkOf } from '../src/engine/game.js';
import { chooseAction, aiMulligan } from '../src/engine/ai.js';
import { randomDeck, mkRand } from './simlib.js';
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };

// Helper: a controlled game where we inject board/hands.
function setup(f0 = 'concord', f1 = 'cinder') {
  const deck = Array(30).fill('n_hedgeknight');
  const s = newGame({ seed: 5, first: 0, players: [{ faction: f0, deck }, { faction: f1, deck }] });
  s.mulled = [true, true]; beginGame(s);
  return s;
}
let nu = 1000;
function put(s, pi, id, opts = {}) { const d = CARDS[id]; const kw = {}; d.kw.forEach((k) => (kw[k] = true)); const u = { uid: nu++, id, owner: pi, atk: d.atk, hp: d.hp, maxHp: d.hp, kw, sleeping: false, attacks: 0, frozen: 0, tempAtk: 0, ...opts }; s.players[pi].board.push(u); return u; }
function hand(s, pi, id) { const c = { uid: nu++, id }; s.players[pi].hand.push(c); return c; }

{ // bulwark forces targeting
  const s = setup(); const a = put(s, 0, 'n_ogre'); const g = put(s, 1, 'c_shieldbearer'); put(s, 1, 'n_hedgeknight');
  const acts = legalActions(s).filter((x) => x.type === 'attack');
  ok(acts.every((x) => x.target === g.uid), 'bulwark must be attacked first');
}
{ // ward absorbs, venom kills, drain heals
  const s = setup(); const v = put(s, 0, 'n_ratcatcher'); const w = put(s, 1, 'c_acolyte');
  apply(s, { type: 'attack', uid: v.uid, target: w.uid });
  ok(!findEnt(s, w.uid) === false && !w.kw.ward, 'ward popped not killed');
  const big = put(s, 1, 'n_ogre'); const v2 = put(s, 0, 'n_ratcatcher');
  apply(s, { type: 'attack', uid: v2.uid, target: big.uid });
  ok(!findEnt(s, big.uid), 'venom destroys');
  s.players[0].liege.hp = 20; const dr = put(s, 0, 'd_cantor');
  apply(s, { type: 'attack', uid: dr.uid, target: s.players[1].liege.uid });
  ok(s.players[0].liege.hp === 23, 'drain heals ' + s.players[0].liege.hp);
}
{ // swift, sleeping
  const s = setup(); s.players[0].candles = 10;
  const c = hand(s, 0, 'k_wyrmrider'); const c2 = hand(s, 0, 'n_ogre');
  apply(s, { type: 'play', uid: c.uid }); apply(s, { type: 'play', uid: c2.uid });
  const acts = legalActions(s).filter((x) => x.type === 'attack');
  ok(acts.some((x) => x.uid === c.uid) && !acts.some((x) => x.uid === c2.uid), 'swift attacks, others sleep');
}
{ // fury attacks twice
  const s = setup(); const b = put(s, 0, 'k_berserker');
  apply(s, { type: 'attack', uid: b.uid, target: s.players[1].liege.uid });
  apply(s, { type: 'attack', uid: b.uid, target: s.players[1].liege.uid });
  ok(s.players[1].liege.hp === 24, 'fury twice ' + s.players[1].liege.hp);
}
{ // requiem summon, revive, aura
  const s = setup(); const o = put(s, 0, 'd_oarsman'); o.hp = 0; apply(s, { type: 'attack', uid: -1 });
  const k = put(s, 1, 'n_ogre'); const o2 = put(s, 0, 'd_oarsman');
  apply(s, { type: 'attack', uid: o2.uid, target: k.uid });
  ok(s.players[0].board.some((u) => u.id === 'tok_thrall'), 'requiem summons thrall');
  const bk = put(s, 0, 'c_bannerknight'); const thr = s.players[0].board.find((u) => u.id === 'tok_thrall');
  ok(atkOf(s, thr) === 2 && atkOf(s, bk) === 3, 'aura +1 others');
  s.players[0].candles = 10; const ch = hand(s, 0, 'd_callhome'); apply(s, { type: 'play', uid: ch.uid });
  ok(s.players[0].board.some((u) => u.id === 'd_oarsman'), 'revive brings back oarsman');
}
{ // fetter lasts through next turn
  const s = setup(); const e = put(s, 1, 'n_ogre'); s.players[0].candles = 10;
  const c = hand(s, 0, 't_briars'); apply(s, { type: 'play', uid: c.uid, target: e.uid });
  apply(s, { type: 'end' });
  ok(!legalActions(s).some((x) => x.type === 'attack' && x.uid === e.uid), 'fettered cannot attack next turn');
  apply(s, { type: 'end' }); apply(s, { type: 'end' });
  ok(legalActions(s).some((x) => x.type === 'attack' && x.uid === e.uid), 'fetter wears off');
}
{ // steal, bounce, transform, veiled targeting, sigils
  const s = setup('drowned', 'thornwood'); s.players[0].candles = 20;
  const vic = put(s, 1, 'n_hedgeknight'); const br = hand(s, 0, 'd_brine');
  apply(s, { type: 'play', uid: br.uid, target: vic.uid });
  ok(vic.owner === 0 && s.players[0].board.includes(vic), 'steal');
  const v2 = put(s, 1, 'n_ogre'); const ut = hand(s, 0, 'd_undertow'); apply(s, { type: 'play', uid: ut.uid, target: v2.uid });
  ok(s.players[1].hand.some((c) => c.id === 'n_ogre'), 'bounce to hand');
  const vl = put(s, 1, 'd_smuggler');
  ok(!legalActions(s).some((x) => x.target === vl.uid), 'veiled untargetable');
  const hp0 = s.players[0].liege.hp, h0 = s.players[0].hand.length;
  apply(s, { type: 'sigil' });
  ok(s.players[0].liege.hp === hp0 - 1 && s.players[0].hand.length === h0 + 1, 'salt-scry');
}
{ // bloom, dusk, vigil, candles, fatigue
  const s = setup('thornwood', 'cinder'); const sd = put(s, 0, 't_seedling'); const ma = put(s, 0, 't_maelis');
  apply(s, { type: 'end' });
  ok(sd.atk === 2 && sd.hp === 3, 'bloom + maelis dusk: ' + sd.atk + '/' + sd.hp);
  const lt = put(s, 1, 't_lanterntree'); const c0 = s.players[1].maxCandles;
  apply(s, { type: 'end' }); apply(s, { type: 'end' });
  ok(s.players[1].candles === s.players[1].maxCandles + 1, 'lanterntree vigil candle');
  s.players[0].deck = []; const hp = s.players[0].liege.hp; apply(s, { type: 'end' }); apply(s, { type: 'end' });
  ok(s.players[0].liege.hp === hp - 1, 'fatigue 1');
}
{ // vaska + missiles + devour
  const s = setup('cinder', 'concord'); const va = put(s, 0, 'k_vaska'); const wh = put(s, 0, 'k_whelp'); const ogre = put(s, 1, 'n_ogre');
  const hp = s.players[1].liege.hp;
  apply(s, { type: 'attack', uid: wh.uid, target: ogre.uid });
  ok(s.players[1].liege.hp === hp - 3, 'vaska 2 + whelp requiem 1 = ' + (hp - s.players[1].liege.hp));
  s.players[0].candles = 20; const vo = hand(s, 0, 'k_vorthrax'); const before = s.players[1].liege.hp + ogre.hp;
  apply(s, { type: 'play', uid: vo.uid });
  const after = s.players[1].liege.hp + Math.max(0, findEnt(s, ogre.uid) ? ogre.hp : 0);
  ok(before - after >= 7, 'missiles total ~8: ' + (before - after));
}
// full recorded game for narrative sanity
{
  const rand = mkRand(99);
  const s = newGame({ seed: 77, first: 0, record: true, players: [{ name: 'Concord', faction: 'concord', deck: randomDeck('concord', rand) }, { name: 'Drowned', faction: 'drowned', deck: randomDeck('drowned', rand) }] });
  aiMulligan(s, 0); aiMulligan(s, 1); let ev = beginGame(s);
  const name = (uid) => { for (const p of s.players) { if (p.liege.uid === uid) return p.name; } const e = findEnt(s, uid); return e ? CARDS[e.id].name : '#' + uid; };
  let lines = [], evc = ev.length;
  while (!s.over && s.turn < 60) {
    const a = chooseAction(s, 'lord', rand);
    const pn = s.players[s.active].name;
    if (s.turn <= 8 || s.over) {
      if (a.type === 'play') { const c = s.players[s.active].hand.find((x) => x.uid === a.uid); lines.push(`T${s.turn} ${pn}: play ${CARDS[c.id].name}${a.target ? ' → ' + name(a.target) : ''}`); }
      if (a.type === 'attack') lines.push(`T${s.turn} ${pn}: ${name(a.uid)} attacks ${name(a.target)}`);
      if (a.type === 'sigil') lines.push(`T${s.turn} ${pn}: sigil${a.target ? ' → ' + name(a.target) : ''}`);
    }
    evc += apply(s, a).length;
  }
  console.log(lines.join('\n'));
  console.log(`... game over turn ${s.turn}, winner ${s.players[s.winner]?.name}, hp ${s.players.map((p) => p.liege.hp)}, events ${evc}`);
}
console.log(fails ? `${fails} FAILURES` : 'all engine tests passed');
