// The battle screen: renders engine snapshots, replays engine events as animation, and handles touch input.
import { CARDS } from '../data/cards.js';
import { FACTION_INFO, SIGILS } from '../data/factions.js';
import { newGame, beginGame, mulligan, apply, legalActions, canPlay, canSigil, targetsFor, attackTargets, findEnt, snapshot, heraldSpec, RULES } from '../engine/game.js';
import { chooseAction, aiMulligan } from '../engine/ai.js';
import { h, wait, anim, center, svgEl } from './dom.js';
import { cardEl, cardBackEl } from './card.js';
import { armsEl, icon, banner, toast, confirmBox } from './common.js';
import { artURL, sigilCircleSVG } from '../art/assets.js';
import * as FX from './fx.js';
import { sfx, music } from './sound.js';
import { inspect } from './inspect.js';
import { save } from '../save.js';
import { saveBattle, clearBattle } from '../battlesave.js';

const KW_ICONS = { venom: 'snake-bite', drain: 'heart-drop', fury: 'crossed-swords', bloom: 'falling-leaf' };
const TRIGGER_ICON = (d) => (d.requiem ? 'skull' : d.vigil ? 'candle' : d.dusk ? 'moon' : d.aura ? 'banner' : d.onRite || d.onAllyDeath ? 'spark' : null);

export function battleScreen(cfg) {
  // cfg: { player: {name, faction, deck, arms}, foe: {name, title, faction, sigil, hp, level, arms, deck}, tutorial, music, onEnd(result) }
  const seed = (Math.random() * 1e9) >>> 0;
  const first = Math.random() < 0.5 ? 0 : 1;
  const S = cfg.resume ? cfg.resume.state : newGame({
    seed, first, record: true,
    players: [
      { name: cfg.player.name, faction: cfg.player.faction, deck: cfg.player.deck, hp: 30 },
      { name: cfg.foe.name, faction: cfg.foe.faction, sigil: cfg.foe.sigil || cfg.foe.faction, deck: cfg.foe.deck, hp: cfg.foe.hp },
    ],
  });
  const foeFac = FACTION_INFO[cfg.foe.faction] ? cfg.foe.faction : 'neutral';
  const myFac = cfg.player.faction;
  const el = h('div', { class: `battle bg-${foeFac}` });
  const ui = { busy: true, mode: 'idle', handEls: new Map(), unitEls: new Map(), sel: null, lastSnap: null, castPoint: null, over: false, tipsShown: (cfg.resume && cfg.resume.tips) || {} };
  // autosave after every move (and when the app is hidden) so iOS unloading the page never loses the fight
  const autosave = () => { if (cfg.desc && !ui.over && S.phase !== 'mulligan') saveBattle(cfg.desc, S, ui.tipsShown); };
  const onHide = () => { if (document.hidden) autosave(); };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', autosave);

  /* ───────── layout ───────── */
  const bg = h('div', { class: 'bf-bg' }, h('div', { class: 'bf-light' }), h('div', { class: 'bf-light b2' }), h('div', { class: 'bf-vignette' }));
  const foeHand = h('div', { class: 'foe-hand' });
  const foeLiege = liegeEl(1, cfg.foe);
  const foeInfo = h('div', { class: 'side-info foe' }, h('div', { class: 'gem candles-gem' }, h('b', { class: 'cg-n' }, '0'), h('i', {}, 'candles')), h('div', { class: 'deck-pile' }, h('b', { class: 'dk-n' }, '30')));
  const foeBar = h('div', { class: 'liege-bar foe' }, foeHand, foeLiege, foeInfo);
  const foeRow = h('div', { class: 'row foe-row' });
  const endBtn = h('button', { class: 'end-turn' }, h('span', { class: 'et-label' }, 'End Turn'));
  const mid = h('div', { class: 'midline' }, h('div', { class: 'mid-orn' }), endBtn);
  const meRow = h('div', { class: 'row me-row' });
  const candles = h('div', { class: 'candles' });
  for (let i = 0; i < 10; i++) candles.append(h('div', { class: 'candle' }, h('div', { class: 'wick' }), h('div', { class: 'flame' })));
  const candleLabel = h('div', { class: 'candle-label' }, '0/0');
  const meLiege = liegeEl(0, cfg.player);
  const sg = SIGILS[myFac];
  const sigilBtn = h('button', { class: `sigil-btn fac-${myFac}` }, icon(sg.icon), h('span', { class: 'sg-cost' }, String(sg.cost)));
  const meInfo = h('div', { class: 'side-info me' }, h('div', { class: 'deck-pile' }, h('b', { class: 'dk-n' }, '30')));
  const meBar = h('div', { class: 'liege-bar me' }, h('div', { class: 'cand-wrap' }, candles, candleLabel), meLiege, h('div', { class: 'me-right' }, sigilBtn, meInfo));
  const hand = h('div', { class: 'hand' });
  const arrow = svgEl(`<svg class="arrow-layer"><defs><linearGradient id="arG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff3c0" stop-opacity=".2"/><stop offset="1" stop-color="#ffd860"/></linearGradient>
    <filter id="arGlow"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
    <path class="ar-path" d="" fill="none" stroke="url(#arG)" stroke-width="7" stroke-linecap="round" filter="url(#arGlow)"/><path class="ar-dash" d="" fill="none" stroke="#fff8e0" stroke-width="2.5" stroke-dasharray="2 12" stroke-linecap="round"/>
    <g class="ar-head"><circle r="15" fill="none" stroke="#ffd860" stroke-width="3" filter="url(#arGlow)"/><circle r="5" fill="#fff4c0"/></g></svg>`);
  const yieldBtn = h('button', { class: 'bf-yield', 'aria-label': 'Yield' }, icon('tattered-banner'));
  yieldBtn.addEventListener('click', async () => {
    if (ui.over) return;
    sfx('tap');
    if (await confirmBox('Yield the field?', 'This battle will count as a defeat.', 'Yield', 'Fight on')) { S.over = true; S.winner = 1; finish(); }
  });
  el.append(bg, foeBar, foeRow, mid, meRow, meBar, hand, arrow, yieldBtn);

  function liegeEl(pi, who) {
    const d = h('div', { class: `liege ${pi ? 'foe' : 'me'}`, 'data-liege': pi });
    const shield = armsEl(who.arms || FACTION_INFO[who.faction]?.arms || FACTION_INFO.neutral.arms, { size: 64, rim: '#e2b443' });
    shield.classList.add('liege-arms');
    d.append(h('div', { class: 'liege-halo' }), shield, h('div', { class: 'hp-gem' }, h('b', {}, String(pi ? cfg.foe.hp : 30))), h('div', { class: 'liege-name' }, who.name));
    return d;
  }

  /* ───────── rendering from snapshots ───────── */
  function boardLayout(rowEl, n) {
    const r = rowEl.getBoundingClientRect();
    const tw = Math.min(78, (r.width - 34) / 5.45), gap = tw * 0.08;
    const total = n * tw + (n - 1) * gap;
    return { tw, th: tw * 1.32, xs: [...Array(n)].map((_, i) => r.left + r.width / 2 - total / 2 + i * (tw + gap) + tw / 2), y: r.top + r.height / 2 };
  }
  function unitEl(u, pi) {
    const d = CARDS[u.id];
    const e = h('div', { class: `unit fac-${FACTION_INFO[d.faction] ? d.faction : 'neutral'} rar-${d.rarity}`, 'data-uid': u.uid });
    const art = h('div', { class: 'u-art' });
    artURL(u.id).then((url) => { art.style.backgroundImage = `url(${url})`; e.dataset.art = url; });
    e.append(h('div', { class: 'u-glow' }), h('div', { class: 'u-bulwark' }), art, h('div', { class: 'u-frame' }), h('div', { class: 'u-veil' }), h('div', { class: 'u-ward' }), h('div', { class: 'u-chain' }));
    const icons = h('div', { class: 'u-icons' });
    e.append(icons, h('div', { class: 'u-atk' }, h('b', {})), h('div', { class: 'u-hp' }, h('b', {})));
    e._icons = icons;
    updateUnit(e, u);
    return e;
  }
  function updateUnit(e, u) {
    const d = CARDS[u.id];
    const a = e.querySelector('.u-atk b'), hp = e.querySelector('.u-hp b');
    if (a.textContent !== String(u.atk)) a.textContent = u.atk;
    if (hp.textContent !== String(u.hp)) hp.textContent = u.hp;
    a.parentElement.classList.toggle('up', u.atk > u.baseAtk); a.parentElement.classList.toggle('down', u.atk < u.baseAtk);
    hp.parentElement.classList.toggle('hurt', u.hp < u.maxHp); hp.parentElement.classList.toggle('up', u.hp >= u.maxHp && u.maxHp > u.baseHp);
    for (const k of ['bulwark', 'ward', 'veiled']) e.classList.toggle('kw-' + k, !!u.kw[k]);
    e.classList.toggle('frozen', u.frozen);
    e.classList.toggle('can-attack', u.canAttack && S.active === 0 && !ui.over);
    e.classList.toggle('sleeping', u.sleeping && !u.kw.swift);
    const ic = [];
    for (const k of Object.keys(KW_ICONS)) if (u.kw[k]) ic.push(k);
    const t = !u.silenced && TRIGGER_ICON(d);
    if (t) ic.push(t);
    const key = ic.join(',');
    if (e._icons.dataset.k !== key) {
      e._icons.dataset.k = key;
      e._icons.innerHTML = '';
      for (const k of ic) e._icons.append(h('i', { class: 'ui-' + k }));
    }
  }
  function sync(snap) {
    if (!snap) return;
    ui.lastSnap = snap;
    for (const pi of [0, 1]) {
      const p = snap.p[pi];
      const lg = pi ? foeLiege : meLiege;
      lg.dataset.uid = p.liegeUid;
      const b = lg.querySelector('.hp-gem b');
      if (b.textContent !== String(p.hp)) b.textContent = p.hp;
      lg.classList.toggle('low', p.hp <= 10);
      lg.classList.toggle('critical', p.hp <= 5);
      const bar = pi ? foeBar : meBar;
      bar.querySelectorAll('.dk-n').forEach((x) => (x.textContent = p.deck));
      // board
      const row = pi ? foeRow : meRow;
      const lay = boardLayout(row, p.board.length);
      const rr = row.getBoundingClientRect();
      const keep = new Set();
      p.board.forEach((u, i) => {
        keep.add(u.uid);
        let e = ui.unitEls.get(u.uid);
        if (!e || e.parentElement !== row) {
          if (e) e.remove();
          e = unitEl(u, pi);
          ui.unitEls.set(u.uid, e);
          row.append(e);
          e._new = true;
        } else updateUnit(e, u);
        e.style.width = lay.tw + 'px';
        e.style.height = lay.th + 'px';
        e.style.left = lay.xs[i] - rr.left - lay.tw / 2 + 'px';
        e.style.top = rr.height / 2 - lay.th / 2 + 'px';
      });
      for (const [uid, e] of ui.unitEls) if (e.parentElement === row && !keep.has(uid)) { e.remove(); ui.unitEls.delete(uid); }
    }
    // my candles
    const me = snap.p[0];
    [...candles.children].forEach((c, i) => {
      c.classList.toggle('owned', i < me.maxCandles);
      c.classList.toggle('lit', i < me.candles);
    });
    candleLabel.textContent = `${me.candles}/${me.maxCandles}`;
    foeInfo.querySelector('.cg-n').textContent = `${snap.p[1].candles}/${snap.p[1].maxCandles}`;
    // hands
    syncHand(me.hand);
    syncFoeHand(snap.p[1].hand.length);
    refreshHints();
  }
  function syncHand(cards) {
    const keep = new Set(cards.map((c) => c.uid));
    for (const [uid, e] of ui.handEls) if (!keep.has(uid)) { if (!e._leaving) e.remove(); ui.handEls.delete(uid); }
    for (const c of cards) {
      if (!ui.handEls.has(c.uid)) {
        const e = cardEl(c.id, { cls: 'in-hand' });
        e.dataset.uid = c.uid;
        bindHandCard(e, c.uid);
        hand.append(e);
        ui.handEls.set(c.uid, e);
      }
    }
    layoutHand();
  }
  function layoutHand(lift = null) {
    const els = [...ui.handEls.values()].filter((e) => !e._dragging && !e._leaving);
    const n = els.length;
    const r = hand.getBoundingClientRect();
    const cw = Math.min(r.width * 0.3, 132);
    const spread = Math.min(cw * 0.78, (r.width - cw - 10) / Math.max(1, n - 1));
    const total = spread * (n - 1);
    els.forEach((e, i) => {
      const off = i - (n - 1) / 2;
      const x = r.width / 2 - total / 2 + i * spread - cw / 2;
      const rot = off * Math.min(5, 26 / Math.max(1, n));
      const y = Math.abs(off) * Math.abs(off) * 2.2 + (e === lift ? -cw * 0.5 : 0) + (e.classList.contains('playable') ? -6 : 0);
      e.style.width = cw + 'px';
      e.style.zIndex = 10 + i;
      e.style.transform = `translate(${x}px, ${y}px) rotate(${rot}deg)`;
    });
  }
  function syncFoeHand(n) {
    while (foeHand.children.length < n) foeHand.append(cardBackEl('mini'));
    while (foeHand.children.length > n) foeHand.lastChild.remove();
    [...foeHand.children].forEach((c, i) => { const off = i - (n - 1) / 2; c.style.transform = `translateX(${off * 11}px) rotate(${off * 4}deg) translateY(${Math.abs(off) * 1.5}px)`; });
  }
  function refreshHints() {
    const myTurn = S.active === 0 && !S.over && S.phase === 'play';
    for (const [uid, e] of ui.handEls) e.classList.toggle('playable', myTurn && canPlay(S, 0, uid));
    sigilBtn.classList.toggle('ready', myTurn && canSigil(S, 0));
    sigilBtn.classList.toggle('used', S.players[0].sigilUsed);
    for (const [uid, e] of ui.unitEls) {
      const u = findEnt(S, uid);
      if (u) e.classList.toggle('can-attack', myTurn && u.owner === 0 && legalActions(S).some((a) => a.type === 'attack' && a.uid === uid));
    }
    const onlyEnd = myTurn && legalActions(S).length === 1;
    endBtn.classList.toggle('mine', myTurn);
    endBtn.classList.toggle('done', onlyEnd);
    endBtn.querySelector('.et-label').textContent = myTurn ? 'End Turn' : S.over ? '—' : 'Foe\'s Turn';
    layoutHand();
  }

  /* ───────── event playback ───────── */
  const posOf = (uid) => {
    const u = ui.unitEls.get(uid);
    if (u && u.isConnected) return center(u);
    for (const lg of [meLiege, foeLiege]) if (+lg.dataset.uid === uid) return center(lg.querySelector('.liege-arms'));
    return null;
  };
  const elOf = (uid) => ui.unitEls.get(uid) || [meLiege, foeLiege].find((l) => +l.dataset.uid === uid);
  const facOfUid = (uid) => { const e = findEnt(S, uid); return e && !e.isLiege ? (FACTION_INFO[CARDS[e.id].faction] ? CARDS[e.id].faction : 'neutral') : null; };

  function floatNum(uid, text, cls) {
    const p = posOf(uid);
    if (!p) return;
    const r = el.getBoundingClientRect();
    const n = h('div', { class: 'float-num ' + cls }, text);
    n.style.left = p.x - r.left + 'px'; n.style.top = p.y - r.top + 'px';
    el.append(n);
    setTimeout(() => n.remove(), 1300);
  }
  async function playEvents(evs) {
    for (const ev of evs) {
      const fn = H[ev.e];
      if (fn) await fn(ev);
      sync(ev.snap);
      if (ev.e === 'summon') { const u = ui.unitEls.get(ev.uid); if (u && u._new) { u._new = false; await summonFX(u, ev); } }
    }
  }
  async function showFoeCard(id) {
    const c = cardEl(id, { cls: 'shown-card' });
    el.append(c);
    const from = center(foeHand);
    const r = el.getBoundingClientRect();
    c.style.left = r.width / 2 + 'px'; c.style.top = r.height * 0.4 + 'px';
    sfx('cardFlip');
    await anim(c, [{ transform: `translate(-50%,-50%) translate(${from.x - r.left - r.width / 2}px, ${from.y - r.top - r.height * 0.4}px) scale(.25) rotateY(180deg)`, opacity: 0.4 }, { transform: 'translate(-50%,-50%) scale(1) rotateY(0)', opacity: 1 }], 420);
    await wait(900);
    return c;
  }
  async function castSequence(id, pi, cardNode) {
    const d = CARDS[id];
    const fac = FACTION_INFO[d.faction] ? d.faction : 'neutral';
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height * 0.42;
    ui.castPoint = { x: cx, y: cy };
    let c = cardNode;
    if (!c) { c = cardEl(id, { cls: 'shown-card' }); el.append(c); c.style.left = r.width / 2 + 'px'; c.style.top = r.height * 0.42 + 'px'; c.style.transform = 'translate(-50%,-50%) scale(.6)'; }
    const circle = svgEl(sigilCircleSVG(fac, Math.min(r.width * 0.9, 380)));
    circle.classList.add('cast-circle');
    circle.style.left = r.width / 2 + 'px'; circle.style.top = r.height * 0.42 + 'px';
    el.insertBefore(circle, c);
    sfx('spellCast', { faction: fac });
    FX.gather(cx, cy, fac, { n: 50, radius: r.width * 0.45, dur: 0.55 });
    await anim(c, [{ transform: getComputedStyle(c).transform }, { transform: 'translate(-50%,-50%) scale(1.04)', filter: 'brightness(1.15)' }], 380);
    await wait(260);
    FX.flash(cx, cy, FX.FX_COLORS[fac][0], { r: r.width * 0.5, dur: 0.5 });
    FX.burst(cx, cy, fac, { n: 60, power: 1.1 });
    anim(c, [{ transform: 'translate(-50%,-50%) scale(1.04)', opacity: 1, filter: 'brightness(1.15)' }, { transform: 'translate(-50%,-50%) scale(1.35)', opacity: 0, filter: 'brightness(3) blur(4px)' }], 360).then(() => c.remove());
    anim(circle, [{ opacity: 1, transform: 'translate(-50%,-50%) rotate(0) scale(1)' }, { opacity: 0, transform: 'translate(-50%,-50%) rotate(40deg) scale(1.25)' }], { duration: 900, delay: 200 }).then(() => circle.remove());
    await wait(220);
  }
  async function summonFX(u, ev) {
    const d = CARDS[ev.id];
    const fac = FACTION_INFO[d.faction] ? d.faction : 'neutral';
    const p = center(u);
    if (ev.from === 'hand' || ev.from === 'revive') {
      const circle = svgEl(sigilCircleSVG(fac, p.w * 2.1));
      circle.classList.add('cast-circle', 'small');
      const r = el.getBoundingClientRect();
      circle.style.left = p.x - r.left + 'px'; circle.style.top = p.y - r.top + p.h * 0.32 + 'px';
      el.insertBefore(circle, meRow);
      anim(circle, [{ opacity: 0, transform: 'translate(-50%,-50%) scaleY(.45) scale(.5)' }, { opacity: 1, transform: 'translate(-50%,-50%) scaleY(.45) scale(1)', offset: 0.3 }, { opacity: 0, transform: 'translate(-50%,-50%) scaleY(.45) scale(1.3) rotate(30deg)' }], 1000).then(() => circle.remove());
      sfx('summon', { faction: fac });
      FX.burst(p.x, p.y + p.h * 0.3, fac, { n: 34, power: 0.75, dir: -Math.PI / 2, spread: Math.PI * 0.9 });
      FX.flash(p.x, p.y, FX.FX_COLORS[fac][0], { r: p.w * 1.4, dur: 0.5 });
      await anim(u, [{ transform: 'translateY(-26px) scale(1.25)', opacity: 0, filter: 'brightness(2.5)' }, { transform: 'translateY(4px) scale(.97)', opacity: 1, filter: 'brightness(1.4)', offset: 0.7 }, { transform: 'none', opacity: 1, filter: 'none' }], 460);
      FX.ring(p.x, p.y + p.h * 0.35, FX.FX_COLORS[fac][1], { r0: p.w * 0.3, r1: p.w * 1.2, dur: 0.45, width: 4 });
      if (CARDS[ev.id].rarity === 'legendary') { FX.rays(p.x, p.y, '#ffe8a0', { dur: 1.4, r: 260, alpha: 0.4 }); FX.shake(5); await wait(300); }
    } else {
      sfx('summon', { faction: fac });
      FX.burst(p.x, p.y, fac, { n: 16, power: 0.5 });
      await anim(u, [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], 300);
    }
  }
  async function fxProjectiles(ev) {
    const fac = ev.src ? facOfUid(ev.src) || FACTION_INFO[S.players[ev.p].faction] && S.players[ev.p].faction : S.players[ev.p].faction;
    const f = FACTION_INFO[fac] ? fac : 'neutral';
    let from = ev.src ? posOf(ev.src) : null;
    if (!from) from = ev.sigil ? center(ev.p ? foeLiege : sigilBtn) : ui.castPoint || center(ev.p ? foeLiege : meLiege);
    const targets = ev.targets.map(posOf).filter(Boolean);
    if (!targets.length) return;
    if (ev.kind === 'heal') {
      sfx('heal');
      targets.forEach((t) => { FX.burst(t.x, t.y, 'concord', { n: 22, power: 0.4, dir: -Math.PI / 2, spread: 1.2 }); FX.flash(t.x, t.y, '#d8ffb0', { r: 60 }); });
      await wait(250);
      return;
    }
    if (ev.area && targets.length > 1) {
      FX.ring(from.x, from.y, FX.FX_COLORS[f][0], { r0: 20, r1: el.clientWidth * 0.9, dur: 0.6, width: 10 });
      FX.flash(from.x, from.y, FX.FX_COLORS[f][1], { r: el.clientWidth * 0.6, dur: 0.6 });
      if (ev.kind === 'damage' || ev.kind === 'destroy') FX.shake(7, 380);
      sfx('spellImpact', { faction: f });
      await wait(160);
      targets.forEach((t) => FX.burst(t.x, t.y, f, { n: 14, power: 0.6 }));
      await wait(140);
      return;
    }
    const color = ev.kind === 'destroy' ? 'gloam' : ev.kind === 'fetter' ? 'drowned' : f;
    sfx(ev.kind === 'missile' ? 'attackSwing' : 'spellImpact', { faction: f });
    await Promise.all(targets.map((t) => FX.projectile(from, t, color, { dur: ev.kind === 'missile' ? 0.22 : 0.42, size: ev.kind === 'missile' ? 6 : 10 }).then(() => {
      FX.burst(t.x, t.y, color, { n: ev.kind === 'missile' ? 8 : 24, power: 0.7 });
      FX.flash(t.x, t.y, FX.FX_COLORS[color][0], { r: 70, dur: 0.3 });
    })));
  }
  const H = {
    async play(ev) {
      ui.castPoint = null;
      if (ev.p === 1) {
        const c = await showFoeCard(ev.id);
        if (ev.kind === 'rite') { await castSequence(ev.id, 1, c); return; }
        const r = el.getBoundingClientRect();
        const lay = boardLayout(foeRow, S.players[1].board.length);
        const tx = lay.xs[Math.min(ev.snap ? 0 : 0, lay.xs.length - 1)] || r.left + r.width / 2;
        const slotIdx = S.players[1].board.findIndex((u) => u.uid === ev.uid);
        const x = (lay.xs[slotIdx] ?? tx) - r.left, y = lay.y - r.top;
        sfx('cardPlace');
        await anim(c, [{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: `translate(-50%,-50%) translate(${x - r.width / 2}px, ${y - r.height * 0.4}px) scale(.35)`, opacity: 0.2 }], 320);
        c.remove();
        return;
      }
      const e = ui.handEls.get(ev.uid);
      if (!e) return;
      e._leaving = true;
      ui.handEls.delete(ev.uid);
      if (ev.kind === 'rite') {
        const r = el.getBoundingClientRect(), cr = e.getBoundingClientRect();
        e.classList.add('shown-card'); e.classList.remove('in-hand', 'playable', 'dragging');
        el.append(e);
        e.style.width = Math.min(r.width * 0.5, 220) + 'px';
        e.style.left = r.width / 2 + 'px'; e.style.top = r.height * 0.42 + 'px';
        const dx = cr.left + cr.width / 2 - (r.left + r.width / 2), dy = cr.top + cr.height / 2 - (r.top + r.height * 0.42);
        e.style.transform = `translate(-50%,-50%) translate(${dx}px,${dy}px) scale(${cr.width / Math.min(r.width * 0.5, 220)})`;
        await wait(16);
        await castSequence(ev.id, 0, e);
      } else {
        const cr = e.getBoundingClientRect();
        const lay = boardLayout(meRow, S.players[0].board.length);
        const idx = S.players[0].board.findIndex((u) => u.uid === ev.uid);
        const tx = lay.xs[idx], ty = lay.y;
        sfx('cardPlace');
        e.style.transition = 'none';
        e.style.position = 'fixed'; e.style.left = cr.left + 'px'; e.style.top = cr.top + 'px'; e.style.transform = 'none'; e.style.width = cr.width + 'px';
        document.getElementById('overlay').append(e);
        await anim(e, [{ transform: 'none', opacity: 1 }, { transform: `translate(${tx - cr.left - cr.width / 2}px, ${ty - cr.top - cr.height / 2}px) scale(.55)`, opacity: 0.0, filter: 'brightness(2)' }], 260);
        e.remove();
      }
      layoutHand();
    },
    async summon() {},
    async cast() {},
    async trigger(ev) {
      const u = ui.unitEls.get(ev.uid);
      if (u && u.isConnected && !ev.dead) {
        u.classList.remove('triggered'); void u.offsetWidth; u.classList.add('triggered');
        const p = center(u);
        FX.flash(p.x, p.y, '#fff0c0', { r: p.w, dur: 0.35 });
        await wait(260);
      }
      if (ev.kind === 'requiem') await wait(120);
    },
    async fx(ev) { await fxProjectiles(ev); },
    async attack(ev) {
      const a = ui.unitEls.get(ev.uid), t = posOf(ev.target);
      if (!a || !t) return;
      const p = center(a);
      a.classList.add('attacking');
      sfx('attackSwing');
      const dx = (t.x - p.x) * 0.78, dy = (t.y - p.y) * 0.78;
      await anim(a, [{ transform: 'none' }, { transform: `translate(${-dx * 0.08}px, ${-dy * 0.08}px) scale(1.08)`, offset: 0.35 }, { transform: `translate(${dx}px, ${dy}px) scale(1.12)` }], { duration: 300, easing: 'cubic-bezier(.5,0,.9,.4)' });
      FX.burst(t.x, t.y, 'neutral', { n: 18, power: 0.8 });
      FX.flash(t.x, t.y, '#ffffff', { r: 50, dur: 0.25 });
      FX.shake(4 + Math.min(8, CARDS[findEnt(S, ev.uid)?.id || a.dataset.id]?.atk || 3), 240);
      anim(a, [{ transform: `translate(${dx}px, ${dy}px) scale(1.12)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.3,1)' }).then(() => a.classList.remove('attacking'));
    },
    async damage(ev) {
      const e = elOf(ev.uid);
      const big = ev.n >= 5;
      floatNum(ev.uid, '−' + ev.n, 'dmg' + (big ? ' big' : ''));
      if (e) {
        const isLiege = e.classList.contains('liege');
        sfx(isLiege ? 'liegeHit' : 'hit', { amount: ev.n });
        if (isLiege) { FX.shake(5 + Math.min(10, ev.n), 360); e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); }
        anim(e, [{ filter: 'brightness(2) sepia(1) hue-rotate(-40deg) saturate(4)' }, { filter: 'none' }], 380);
        if (!isLiege) anim(e, [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px) rotate(-3deg)' }, { transform: 'translateX(5px) rotate(2deg)' }, { transform: 'none' }], 260);
      }
      await wait(ev.kind === 'combat' ? 140 : 200);
    },
    async heal(ev) { floatNum(ev.uid, '+' + ev.n, 'heal'); await wait(160); },
    async ward(ev) {
      const p = posOf(ev.uid);
      sfx('wardBreak');
      if (p) { FX.ring(p.x, p.y, '#fff4c0', { r0: p.w * 0.4, r1: p.w * 1.1, dur: 0.4 }); FX.burst(p.x, p.y, 'concord', { n: 22, power: 0.6 }); }
      floatNum(ev.uid, 'Ward', 'ward');
      await wait(260);
    },
    async buff(ev) {
      const e = ui.unitEls.get(ev.uid);
      if (ev.atk < 0) sfx('debuff'); else sfx('buff');
      if (e) {
        const p = center(e);
        if (ev.atk >= 0) FX.burst(p.x, p.y, 'concord', { n: 12, power: 0.35, dir: -Math.PI / 2, spread: 1 });
        await wait(30);
        e.classList.remove('buffed'); void e.offsetWidth; e.classList.add('buffed');
      }
      await wait(140);
    },
    async doom(ev) {
      const p = posOf(ev.uid);
      if (p) { FX.burst(p.x, p.y, 'gloam', { n: 20, power: 0.5 }); }
      await wait(160);
    },
    async death(ev) {
      const u = ui.unitEls.get(ev.uid);
      if (!u) return;
      const d = CARDS[ev.id];
      sfx('death');
      const url = u.dataset.art;
      u.style.visibility = 'hidden';
      FX.shatter(u.querySelector('.u-art') || u, url, FX_FAC(d.faction), { pieces: 14 });
      await wait(320);
    },
    async bounce(ev) {
      const u = ui.unitEls.get(ev.uid);
      sfx('spellImpact', { faction: 'drowned' });
      if (u) { const p = center(u); FX.burst(p.x, p.y, 'drowned', { n: 26 }); await anim(u, [{ transform: 'none', opacity: 1 }, { transform: `translateY(${ev.p ? -60 : 60}px) rotate(200deg) scale(.2)`, opacity: 0 }], 420); }
    },
    async steal(ev) {
      const u = ui.unitEls.get(ev.uid);
      if (u) { const p = center(u); FX.beam(center(ev.p ? foeLiege : meLiege), p, '#c0a0ff', 0.6); FX.burst(p.x, p.y, 'gloam', { n: 20 }); await anim(u, [{ opacity: 1 }, { opacity: 0, transform: 'scale(.6)' }], 320); u.remove(); ui.unitEls.delete(ev.uid); }
    },
    async transform(ev) {
      const u = ui.unitEls.get(ev.uid);
      if (u) { const p = center(u); FX.burst(p.x, p.y, 'neutral', { n: 30 }); sfx('debuff'); u.remove(); ui.unitEls.delete(ev.uid); }
      await wait(200);
    },
    async fetter(ev) {
      const p = posOf(ev.uid);
      sfx('freeze');
      if (p) FX.burst(p.x, p.y, 'drowned', { n: 18, power: 0.5 });
      await wait(160);
    },
    async draw(ev) {
      if (ev.p === 1) {
        sfx('cardDraw');
        return;
      }
      if (ev.from === 'deck' || ev.from === 'gen' || ev.from === 'bounce') {
        sync(ev.snap);
        const e = ui.handEls.get(ev.uid);
        if (e) {
          sfx('cardDraw');
          const dp = center(meInfo.querySelector('.deck-pile'));
          const cr = e.getBoundingClientRect();
          anim(e, [{ transform: `translate(${dp.x - cr.left - cr.width / 2}px, ${dp.y - cr.top - cr.height / 2}px) scale(.3) rotateY(180deg)`, opacity: 0 }, { transform: e.style.transform, opacity: 1 }], { duration: 420, fill: 'none' });
          await wait(160);
        }
      }
    },
    async burn(ev) { toast(`${ev.p ? 'The foe\'s' : 'Your'} hand is full — ${CARDS[ev.id].name} burns away.`); sfx('death'); await wait(500); },
    async fatigue(ev) { sfx('fatigue'); toast(ev.p ? 'The foe\'s deck is empty. The Gloam takes its due.' : 'Your deck is empty. The Gloam takes its due.'); await wait(500); },
    async candles(ev) {
      if (ev.p !== 0) return;
      sync(ev.snap);
      sfx('candleLight');
      [...candles.children].forEach((c, i) => { if (c.classList.contains('lit')) anim(c.querySelector('.flame'), [{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.6)', opacity: 1 }, { transform: 'scale(1)' }], { duration: 380, delay: i * 45, fill: 'none' }); });
      await wait(120);
    },
    async turn(ev) {
      ui.sel = null;
      sync(ev.snap);
      if (ev.p === 0) { sfx('turnStart'); await banner('Your Turn'); }
      else { sfx('enemyTurn'); await banner(`${cfg.foe.name.split(',')[0]}'s Turn`, 'foe'); }
    },
    async sigil(ev) {
      const b = ev.p ? foeLiege : sigilBtn;
      const p = center(b);
      sfx('spellCast', { faction: S.players[ev.p].sigil === 'gloam' ? 'drowned' : S.players[ev.p].faction });
      FX.gather(p.x, p.y, FX_FAC(S.players[ev.p].sigil), { n: 24, radius: 80, dur: 0.35 });
      await wait(320);
      FX.flash(p.x, p.y, '#fff0c0', { r: 80 });
    },
  };
  const FX_FAC = (f) => (FX.FX_COLORS[f] ? f : 'neutral');

  /* ───────── input ───────── */
  const overlayEl = () => document.getElementById('overlay');
  function setArrow(from, to, valid) {
    if (!from) { arrow.classList.remove('on'); return; }
    const r = el.getBoundingClientRect();
    const x0 = from.x - r.left, y0 = from.y - r.top, x1 = to.x - r.left, y1 = to.y - r.top;
    const mx = (x0 + x1) / 2 + (y1 - y0) * 0.15, my = (y0 + y1) / 2 - Math.abs(x1 - x0) * 0.1 - 30;
    const d = `M${x0},${y0} Q${mx},${my} ${x1},${y1}`;
    arrow.querySelector('.ar-path').setAttribute('d', d);
    arrow.querySelector('.ar-dash').setAttribute('d', d);
    arrow.querySelector('.ar-head').setAttribute('transform', `translate(${x1},${y1})`);
    arrow.classList.add('on');
    arrow.classList.toggle('valid', !!valid);
  }
  function hitUid(x, y) {
    const t = document.elementFromPoint(x, y);
    const u = t && t.closest('.unit, .liege');
    if (!u) return null;
    return +(u.dataset.uid || 0) || null;
  }
  function markTargets(uids) {
    for (const [uid, e] of ui.unitEls) e.classList.toggle('targetable', uids.includes(uid));
    for (const lg of [meLiege, foeLiege]) lg.classList.toggle('targetable', uids.includes(+lg.dataset.uid));
    el.classList.toggle('targeting', uids.length > 0);
  }
  /** Generic targeting: resolves with a uid or null (cancel). */
  function pickTarget(fromPt, uids, { dragging = false } = {}) {
    return new Promise((res) => {
      markTargets(uids);
      ui.mode = 'target';
      let last = fromPt;
      setArrow(fromPt, { x: fromPt.x, y: fromPt.y - 40 }, false);
      const move = (e) => { last = { x: e.clientX, y: e.clientY }; const u = hitUid(e.clientX, e.clientY); setArrow(fromPt, last, u && uids.includes(u)); };
      const finish = (uid) => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointerdown', down, true); setArrow(null); markTargets([]); ui.mode = 'idle'; res(uid); };
      const up = (e) => { if (!dragging) return; dragging = false; const u = hitUid(e.clientX, e.clientY); if (u && uids.includes(u)) finish(u); };
      const down = (e) => { e.stopPropagation(); const u = hitUid(e.clientX, e.clientY); if (u && uids.includes(u)) finish(u); else { sfx('back'); finish(null); } };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      setTimeout(() => el.addEventListener('pointerdown', down, true), 30);
    });
  }
  async function dispatch(action) {
    ui.busy = true;
    el.classList.add('busy');
    const evs = apply(S, action);
    autosave();
    await playEvents(evs);
    ui.busy = false;
    el.classList.remove('busy');
    refreshHints();
    if (S.over) return finish();
    if (S.active === 1) foeTurn();
    else tutorialTip();
  }
  function slotFromX(x) {
    const n = S.players[0].board.length;
    if (!n) return 0;
    const lay = boardLayout(meRow, n);
    let i = 0;
    while (i < n && x > lay.xs[i]) i++;
    return i;
  }
  async function tryPlay(uid, dropX, cardNode) {
    if (!canPlay(S, 0, uid)) { sfx('deny'); deny(uid); return false; }
    const c = S.players[0].hand.find((x) => x.uid === uid);
    const d = CARDS[c.id];
    const slot = dropX != null ? slotFromX(dropX) : S.players[0].board.length;
    if (d.type === 'unit') {
      const hs = heraldSpec(c.id);
      const ts = hs ? targetsFor(S, 0, hs.target, hs.filter, uid) : [];
      if (hs && ts.length) {
        // preview the unit hovering at its slot, then aim the Herald
        const lay = boardLayout(meRow, S.players[0].board.length + 1);
        const from = { x: lay.xs[Math.min(slot, lay.xs.length - 1)], y: lay.y };
        const ghost = h('div', { class: 'ghost-slot' });
        const r = el.getBoundingClientRect();
        ghost.style.left = from.x - r.left + 'px'; ghost.style.top = from.y - r.top + 'px'; ghost.style.width = lay.tw + 'px'; ghost.style.height = lay.th + 'px';
        el.append(ghost);
        if (cardNode) { cardNode.classList.add('aiming'); layoutHand(cardNode); }
        toastHint(`Herald: choose a target — ${d.text.replace(/\{|\}/g, '').replace(/^Herald: /, '')}`);
        const t = await pickTarget(from, ts);
        ghost.remove();
        if (cardNode) cardNode.classList.remove('aiming');
        if (t == null) { layoutHand(); return false; }
        await dispatch({ type: 'play', uid, target: t, slot });
      } else await dispatch({ type: 'play', uid, slot });
      return true;
    }
    if (d.target) {
      const ts = targetsFor(S, 0, d.target, d.filter);
      const from = cardNode ? center(cardNode) : center(hand);
      if (cardNode) { cardNode.classList.add('aiming'); layoutHand(cardNode); }
      const t = await pickTarget(from, ts);
      if (cardNode) cardNode.classList.remove('aiming');
      if (t == null) { layoutHand(); return false; }
      await dispatch({ type: 'play', uid, target: t });
      return true;
    }
    await dispatch({ type: 'play', uid });
    return true;
  }
  function deny(uid) {
    const e = ui.handEls.get(uid);
    const c = S.players[0].hand.find((x) => x.uid === uid);
    if (c && CARDS[c.id].cost > S.players[0].candles) toastHint('Not enough candles.');
    else if (c && CARDS[c.id].type === 'unit') toastHint('Your battle line is full.');
    else toastHint('There is no valid target.');
    if (e) anim(e, [{ marginLeft: '0' }, { marginLeft: '-8px' }, { marginLeft: '8px' }, { marginLeft: '0' }], 240);
  }
  let hintEl = null;
  function toastHint(t) {
    if (hintEl) hintEl.remove();
    hintEl = h('div', { class: 'hint' }, t);
    el.append(hintEl);
    const me = hintEl;
    setTimeout(() => { me.classList.add('out'); setTimeout(() => me.remove(), 400); }, 2200);
  }
  function bindHandCard(e, uid) {
    let st = null;
    e.addEventListener('pointerdown', (ev) => {
      if (ui.busy || ui.mode !== 'idle' || S.active !== 0 || ui.over) { if (!ui.over && S.phase === 'play') st = { x: ev.clientX, y: ev.clientY, inspectOnly: true }; return; }
      st = { x: ev.clientX, y: ev.clientY, t: performance.now(), drag: false };
      e.setPointerCapture(ev.pointerId);
    });
    e.addEventListener('pointermove', (ev) => {
      if (!st || st.inspectOnly) return;
      const dx = ev.clientX - st.x, dy = ev.clientY - st.y;
      if (!st.drag && (dy < -14 || Math.hypot(dx, dy) > 22)) {
        st.drag = true; e._dragging = true; e.classList.add('dragging');
        sfx('cardPickup');
        layoutHand();
        const r = e.getBoundingClientRect();
        st.ox = r.width / 2; st.oy = r.height * 0.55;
      }
      if (st.drag) {
        const hr = hand.getBoundingClientRect();
        e.style.transform = `translate(${ev.clientX - hr.left - st.ox}px, ${ev.clientY - hr.top - st.oy}px) scale(.92) rotate(${Math.max(-12, Math.min(12, dx * 0.04))}deg)`;
        el.classList.toggle('drop-armed', ev.clientY < hr.top + 10);
      }
    });
    const end = async (ev) => {
      if (!st) return;
      const s = st; st = null;
      el.classList.remove('drop-armed');
      if (s.inspectOnly || !s.drag) {
        if (Math.hypot(ev.clientX - s.x, ev.clientY - s.y) < 12) openHandInspect(uid);
        return;
      }
      e._dragging = false; e.classList.remove('dragging');
      const hr = hand.getBoundingClientRect();
      if (ev.clientY < hr.top + 10) {
        const ok = await tryPlay(uid, ev.clientX, e);
        if (!ok) layoutHand();
      } else { sfx('back'); layoutHand(); }
    };
    e.addEventListener('pointerup', end);
    e.addEventListener('pointercancel', () => { if (st && st.drag) { e._dragging = false; e.classList.remove('dragging'); layoutHand(); } st = null; });
  }
  function openHandInspect(uid) {
    const c = S.players[0].hand.find((x) => x.uid === uid);
    if (!c) return;
    const can = !ui.busy && S.active === 0 && canPlay(S, 0, uid);
    inspect(c.id, { actions: S.active === 0 && !ui.over ? [{ label: can ? 'Play' : 'Cannot play', cls: can ? 'primary' : 'disabled', onClick: () => can && tryPlay(uid, null, null) }] : [] });
  }
  // board interactions
  el.addEventListener('pointerdown', (ev) => {
    if (ui.mode !== 'idle') return;
    const u = ev.target.closest('.unit');
    const lg = ev.target.closest('.liege');
    if (!u && !lg) return;
    const uid = +(u ? u.dataset.uid : lg.dataset.uid);
    const ent = findEnt(S, uid);
    if (!ent) return;
    const start = { x: ev.clientX, y: ev.clientY, t: performance.now() };
    const canAtk = !ui.busy && S.active === 0 && !ent.isLiege && ent.owner === 0 && legalActions(S).some((a) => a.type === 'attack' && a.uid === uid);
    let longPress = setTimeout(() => { longPress = null; if (!ent.isLiege) { cleanup(); inspectUnit(uid); } }, 480);
    let dragging = false;
    const move = (e) => {
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) { if (longPress) { clearTimeout(longPress); longPress = null; } if (canAtk && !dragging) { dragging = true; cleanup(); beginAttack(uid, true); } }
    };
    const up = (e) => {
      cleanup();
      if (longPress) { clearTimeout(longPress); longPress = null; }
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 10) {
        if (canAtk) beginAttack(uid, false);
        else if (!ent.isLiege) inspectUnit(uid);
      }
    };
    const cleanup = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  });
  async function beginAttack(uid, dragging) {
    const u = ui.unitEls.get(uid);
    u && u.classList.add('selected');
    sfx('cardPickup');
    const ts = attackTargets(S, findEnt(S, uid));
    const t = await pickTarget(center(u), ts, { dragging });
    u && u.classList.remove('selected');
    if (t != null) await dispatch({ type: 'attack', uid, target: t });
  }
  function inspectUnit(uid) {
    const e = findEnt(S, uid);
    if (!e) return;
    const v = ui.lastSnap && ui.lastSnap.p.flatMap((p) => p.board).find((x) => x.uid === uid);
    const notes = [];
    if (e.frozen > 0) notes.push('Fettered: cannot attack this turn.');
    if (e.sleeping && !e.kw.swift && e.owner === 0) notes.push('Just arrived: can attack next turn.');
    inspect(e.id, { stats: v ? { atk: v.atk, hp: v.hp } : null, note: notes.join(' ') || null });
  }
  sigilBtn.addEventListener('click', async () => {
    if (ui.busy || ui.mode !== 'idle' || S.active !== 0) return;
    if (!canSigil(S, 0)) { sfx('deny'); toastHint(S.players[0].sigilUsed ? 'Your Sigil is spent this turn.' : `${sg.name} (${sg.cost} candles): ${sg.text}`); return; }
    if (sg.target) {
      const t = await pickTarget(center(sigilBtn), targetsFor(S, 0, sg.target));
      if (t != null) await dispatch({ type: 'sigil', target: t });
    } else await dispatch({ type: 'sigil' });
  });
  sigilBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  endBtn.addEventListener('click', async () => {
    if (ui.busy || ui.mode !== 'idle' || S.active !== 0 || S.over) return;
    sfx('endTurn');
    anim(endBtn, [{ transform: 'scale(.9) rotate(-8deg)' }, { transform: 'none' }], 260);
    await dispatch({ type: 'end' });
  });

  /* ───────── foe turn ───────── */
  async function foeTurn() {
    ui.busy = true;
    el.classList.add('busy', 'foe-thinking');
    await wait(500);
    let guard = 0;
    while (!S.over && S.active === 1 && guard++ < 60) {
      const a = chooseAction(S, levelFor(cfg.foe.level));
      await wait(a.type === 'end' ? 350 : a.type === 'attack' ? 380 : 600);
      const evs = apply(S, a);
      autosave();
      await playEvents(evs);
      if (a.type === 'end') break;
    }
    el.classList.remove('busy', 'foe-thinking');
    ui.busy = false;
    refreshHints();
    if (S.over) return finish();
    tutorialTip();
  }
  function levelFor(l) {
    const d = save.settings.difficulty;
    const order = ['squire', 'sergeant', 'knight', 'lord'];
    let i = order.indexOf(l);
    if (d === 'gentle') i = Math.max(0, i - 1);
    if (d === 'heroic') i = Math.min(3, i + 1);
    return order[i];
  }

  /* ───────── tutorial tips ───────── */
  function tutorialTip() {
    if (!cfg.tutorial || S.active !== 0) return;
    const t = ui.tipsShown;
    const p = S.players[0];
    let msg = null;
    if (!t.a) { t.a = 1; msg = 'Candles (bottom left) are your power. You gain one more each turn. Drag a card upward onto the battlefield to play it, or tap it to read it.'; }
    else if (!t.b && p.board.some((u) => !u.sleeping)) { t.b = 1; msg = 'Units that glow can attack. Drag from one of your units to an enemy — or straight at the enemy Liege\'s shield.'; }
    else if (!t.c && p.candles >= 2 && !p.sigilUsed && s_turn() >= 3) { t.c = 1; msg = `The roundel beside your shield is your Sigil: ${sg.name}. ${sg.text} It costs ${sg.cost} candles, once per turn.`; }
    else if (!t.d && s_turn() >= 5) { t.d = 1; msg = 'When you have nothing left to do, press the wax seal to end your turn. Bring the foe\'s Liege to 0 Health to win.'; }
    if (msg) setTimeout(() => toast(msg, 5200), 400);
  }
  const s_turn = () => S.turn;

  /* ───────── start & finish ───────── */
  async function intro() {
    const ov = overlayEl();
    const vs = h('div', { class: 'versus' },
      h('div', { class: 'vs-side top' }, armsEl(cfg.foe.arms || FACTION_INFO[foeFac].arms, { size: 120 }), h('div', { class: 'vs-name t-deco' }, cfg.foe.name), h('div', { class: 'vs-title' }, cfg.foe.title || FACTION_INFO[foeFac].name)),
      h('div', { class: 'vs-mid gold-text t-deco' }, 'versus'),
      h('div', { class: 'vs-side bottom' }, armsEl(cfg.player.arms || FACTION_INFO[myFac].arms, { size: 120 }), h('div', { class: 'vs-name t-deco' }, cfg.player.name), h('div', { class: 'vs-title' }, FACTION_INFO[myFac].name)));
    ov.append(vs);
    sfx('gloam');
    await wait(2100);
    vs.classList.add('out');
    setTimeout(() => vs.remove(), 500);
    await wait(250);
  }
  async function doMulligan() {
    S.mulled = [false, false];
    const ov = overlayEl();
    const sel = new Set();
    const box = h('div', { class: 'mulligan' }, h('div', { class: 'mul-title t-deco gold-text' }, S.first === 0 ? 'You move first' : 'You move second'), h('div', { class: 'mul-sub' }, 'Tap any cards you wish to send back to your deck.'));
    const row = h('div', { class: 'mul-row' });
    for (const c of S.players[0].hand) {
      const e = cardEl(c.id);
      const w = h('div', { class: 'mul-card' }, e, h('div', { class: 'mul-x' }, '✕'));
      w.addEventListener('click', () => { sfx('tap'); if (sel.has(c.uid)) sel.delete(c.uid); else sel.add(c.uid); w.classList.toggle('out', sel.has(c.uid)); });
      row.append(w);
    }
    box.append(row);
    if (S.first === 1) box.append(h('div', { class: 'mul-sub small' }, 'Going second, you will also receive The Lesser Light: a spare candle for when you need it.'));
    const go = h('button', { class: 'btn primary' }, 'Keep these');
    box.append(go);
    ov.append(box);
    [...row.children].forEach((c, i) => anim(c, [{ transform: 'translateY(60px) rotateY(180deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: 120 * i }));
    await new Promise((r) => go.addEventListener('click', r, { once: true }));
    sfx('tap');
    mulligan(S, 0, [...sel]);
    aiMulligan(S, 1);
    box.classList.add('out');
    setTimeout(() => box.remove(), 400);
    await wait(200);
  }
  async function finish() {
    if (ui.over) return;
    ui.over = true;
    clearBattle();
    el.classList.add('over');
    const win = S.winner === 0;
    await wait(500);
    const loser = win ? foeLiege : meLiege;
    const p = center(loser.querySelector('.liege-arms'));
    FX.shake(14, 700);
    if (win) {
      FX.shatter(loser.querySelector('.liege-arms'), null, FX_FAC(foeFac), { pieces: 22, power: 1.6 });
      loser.querySelector('.liege-arms').style.visibility = 'hidden';
      FX.rays(p.x, p.y, '#ffe8a0', { dur: 3, r: 600, alpha: 0.55 });
      FX.burst(p.x, p.y, 'concord', { n: 90, power: 1.4 });
    } else {
      loser.classList.add('fallen');
      FX.burst(p.x, p.y, 'gloam', { n: 70 });
    }
    music(win ? 'victory' : 'defeat');
    sfx(win ? 'victory' : 'defeat');
    await wait(1300);
    cfg.onEnd && cfg.onEnd({ win, turns: S.turn, hp: S.players[0].liege.hp });
  }

  return {
    el,
    async enter() {
      music(cfg.music || 'battle');
      sync(snapshot(S));
      window.__battle = { S, ui, dispatch, legalActions: () => legalActions(S) };
      if (cfg.resume) {
        // pick up exactly where the battle was left
        await wait(450);
        toast(`Battle resumed · turn ${Math.max(1, Math.ceil(S.turn / 2))}`);
        ui.busy = false;
        refreshHints();
        if (S.over) return finish();
        if (S.active === 1) foeTurn();
        return;
      }
      await intro();
      el.classList.add('pre');
      await doMulligan();
      el.classList.remove('pre');
      const evs = beginGame(S);
      autosave();
      sync(snapshot(S));
      await playEvents(evs);
      ui.busy = false;
      refreshHints();
      if (S.active === 1) foeTurn();
      else tutorialTip();
      window.__battle = { S, ui, dispatch, legalActions: () => legalActions(S) };
    },
    leave() { ui.over = true; window.__battle = null; document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', autosave); },
  };
}
