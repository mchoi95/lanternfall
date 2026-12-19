// Deck builder: a list of banners (decks) and a two-pane editor.
import { h, anim, wait } from '../dom.js';
import { CARDS } from '../../data/cards.js';
import { FACTION_INFO } from '../../data/factions.js';
import { STARTERS } from '../../data/decks.js';
import { artURL } from '../../art/assets.js';
import { armsEl, backBtn, toast, confirmBox, modal } from '../common.js';
import { inspect } from '../inspect.js';
import { go } from '../router.js';
import { sfx, music } from '../sound.js';
import { save, persist, owned, maxCopies, deckValid } from '../../save.js';
import { lazyGrid, sortCards } from './collection.js';

const FACS = ['concord', 'thornwood', 'cinder', 'drowned'];
const allowed = (deckFac, id) => [deckFac, 'neutral', 'gloam'].includes(CARDS[id].faction);
const limit = (id) => Math.min(maxCopies(id), owned(id));

export function decksScreen() {
  const list = h('div', { class: 'dk-list' });
  const el = h('div', { class: 'decks-scr' }, h('div', { class: 'dk-bg' }),
    h('div', { class: 'topbar' }, backBtn(async () => { const { hubScreen } = await import('./hub.js'); go(hubScreen); }), h('div', { class: 'title-plate gold-text' }, 'Your Banners'), h('div', { style: 'width:44px' })),
    h('div', { class: 'dk-scroll scroll' }, list));
  function render() {
    list.innerHTML = '';
    for (const d of save.decks) {
      const valid = deckValid(d);
      const F = FACTION_INFO[d.faction];
      const hero = d.cards.slice().sort((a, b) => CARDS[b].cost - CARDS[a].cost)[0];
      const row = h('div', { class: 'dk-row' + (d.id === save.activeDeck ? ' active' : '') + (valid ? '' : ' invalid'), style: `--fc:${F.pal.main}` },
        h('div', { class: 'dk-art' }),
        h('div', { class: 'dk-shade' }),
        armsEl(F.arms, { size: 46 }),
        h('div', { class: 'dk-info' }, h('div', { class: 'dk-name' }, d.name), h('div', { class: 'dk-meta' }, `${F.short} · ${d.cards.length}/30${valid ? '' : ' · incomplete'}`)),
        d.id === save.activeDeck ? h('div', { class: 'dk-active' }, 'Carried') : h('button', { class: 'btn small', onclick: (e) => { e.stopPropagation(); if (!valid) { sfx('deny'); toast('Finish this deck first (30 cards).'); return; } sfx('tap'); save.activeDeck = d.id; persist(); render(); } }, 'Carry'),
      );
      if (hero) artURL(hero).then((u) => (row.querySelector('.dk-art').style.backgroundImage = `url(${u})`));
      row.addEventListener('click', () => { sfx('tap'); go(deckEditor, d.id); });
      list.append(row);
    }
    if (save.decks.length < 8) {
      const add = h('button', { class: 'dk-new' }, '+ New Banner');
      add.addEventListener('click', newDeck);
      list.append(add);
    }
  }
  function newDeck() {
    sfx('tap');
    const box = h('div', { class: 'skirmish-pick parchment panel' }, h('h3', { class: 't-deco' }, 'Raise a New Banner'), h('p', {}, 'A deck holds 30 cards from one faction, plus any neutral cards.'));
    const row = h('div', { class: 'sk-row' });
    let m;
    for (const f of FACS) {
      const b = h('button', { class: 'sk-opt' }, armsEl(FACTION_INFO[f].arms, { size: 54 }), h('span', {}, FACTION_INFO[f].short));
      b.addEventListener('click', () => {
        m.close();
        const d = { id: 'd' + Date.now(), name: `${FACTION_INFO[f].short} Banner`, faction: f, cards: [] };
        save.decks.push(d);
        persist();
        go(deckEditor, d.id);
      });
      row.append(b);
    }
    box.append(row);
    m = modal(box);
  }
  return { el, enter() { music('map'); render(); } };
}

export function deckEditor(deckId) {
  const deck = save.decks.find((d) => d.id === deckId);
  const F = FACTION_INFO[deck.faction];
  const work = [...deck.cards];
  const nameEl = h('div', { class: 'de-name' }, deck.name);
  const countEl = h('div', { class: 'de-count' });
  const curve = h('div', { class: 'de-curve' });
  const listEl = h('div', { class: 'de-list scroll' });
  const pool = h('div', { class: 'de-pool scroll' });
  const costChips = h('div', { class: 'chips de-chips' });
  let costF = -1;
  const save1 = () => { deck.cards = [...work]; persist(); };
  const el = h('div', { class: 'deckedit-scr', style: `--fc:${F.pal.main};--fc-deep:${F.pal.deep}` }, h('div', { class: 'de-bg' }),
    h('div', { class: 'topbar de-top' }, backBtn(() => { save1(); go(decksScreen); }), h('div', { class: 'de-head' }, armsEl(F.arms, { size: 30 }), nameEl), countEl),
    h('div', { class: 'de-upper' }, listEl, h('div', { class: 'de-side' }, curve, h('button', { class: 'btn small', onclick: autofill }, 'Auto-fill'), h('button', { class: 'btn small', onclick: more }, '⋯'))),
    costChips, pool);
  nameEl.addEventListener('click', () => {
    const n = prompt('Name this banner', deck.name);
    if (n && n.trim()) { deck.name = n.trim().slice(0, 28); nameEl.textContent = deck.name; persist(); }
  });
  for (const c of [-1, 1, 2, 3, 4, 5, 6, 7]) {
    const b = h('button', { class: 'chip cost' + (c === costF ? ' on' : ''), 'data-c': c }, c === -1 ? 'All' : c === 7 ? '7+' : String(c));
    b.addEventListener('click', () => { sfx('tap'); costF = c; [...costChips.children].forEach((x) => x.classList.toggle('on', +x.dataset.c === c)); renderPool(); });
    costChips.append(b);
  }

  function renderList() {
    const counts = {};
    for (const id of work) counts[id] = (counts[id] || 0) + 1;
    listEl.innerHTML = '';
    const ids = Object.keys(counts).sort(sortCards);
    if (!ids.length) listEl.append(h('div', { class: 'de-empty' }, 'Tap cards below to add them.'));
    for (const id of ids) {
      const d = CARDS[id];
      const row = h('div', { class: `de-row rar-${d.rarity}`, 'data-id': id }, h('div', { class: 'de-cost' }, String(d.cost)), h('div', { class: 'de-rart' }), h('div', { class: 'de-rname' }, d.name), counts[id] > 1 ? h('div', { class: 'de-x' }, '×' + counts[id]) : '');
      artURL(id).then((u) => (row.querySelector('.de-rart').style.backgroundImage = `url(${u})`));
      row.addEventListener('click', () => { sfx('back'); work.splice(work.indexOf(id), 1); update(); });
      listEl.append(row);
    }
    const n = work.length;
    countEl.textContent = `${n}/30`;
    countEl.classList.toggle('ok', n === 30);
    countEl.classList.toggle('over', n > 30);
    // mana curve
    const bins = [0, 0, 0, 0, 0, 0, 0, 0];
    for (const id of work) bins[Math.min(7, CARDS[id].cost)]++;
    const mx = Math.max(4, ...bins);
    curve.innerHTML = '';
    bins.forEach((b, i) => curve.append(h('div', { class: 'cv-bar' }, h('i', { style: `height:${(b / mx) * 100}%` }), h('span', {}, i === 7 ? '7+' : String(i)))));
  }
  function renderPool() {
    if (pool._grid) pool._grid._io.disconnect();
    pool.innerHTML = '';
    const ids = Object.keys(save.collection).filter((id) => owned(id) && allowed(deck.faction, id) && (costF === -1 || (costF === 7 ? CARDS[id].cost >= 7 : CARDS[id].cost === costF))).sort(sortCards);
    const grid = lazyGrid(ids, {
      root: pool,
      decorate: (s, id) => { s.append(h('div', { class: 'cg-count' })); },
      onTap: (id, s) => add(id, s),
    });
    pool._grid = grid;
    pool.append(grid);
    refreshPool();
    // long-press inspects
    grid.addEventListener('contextmenu', (e) => e.preventDefault());
    let lp = null;
    grid.addEventListener('pointerdown', (e) => { const s = e.target.closest('.cg-slot'); if (!s) return; lp = setTimeout(() => { lp = 'fired'; inspect(s.dataset.id); }, 480); });
    const cancel = () => { if (lp && lp !== 'fired') clearTimeout(lp); };
    grid.addEventListener('pointerup', cancel); grid.addEventListener('pointercancel', cancel); grid.addEventListener('pointermove', (e) => { if (Math.abs(e.movementY) > 2) cancel(); });
    grid.addEventListener('click', (e) => { if (lp === 'fired') { e.stopPropagation(); lp = null; } }, true);
  }
  function refreshPool() {
    for (const s of pool.querySelectorAll('.cg-slot')) {
      const id = s.dataset.id;
      const inDeck = work.filter((x) => x === id).length;
      const left = limit(id) - inDeck;
      s.classList.toggle('used-up', left <= 0);
      s.querySelector('.cg-count').textContent = `${inDeck}/${limit(id)}`;
    }
  }
  function add(id, slot) {
    const inDeck = work.filter((x) => x === id).length;
    if (work.length >= 30) { sfx('deny'); toast('A deck holds exactly 30 cards.'); return; }
    if (inDeck >= limit(id)) { sfx('deny'); toast(owned(id) < maxCopies(id) ? 'You own no more copies of this card.' : CARDS[id].rarity === 'legendary' ? 'Only one copy of a legendary card.' : 'At most two copies of a card.'); return; }
    work.push(id);
    sfx('cardPlace');
    // fly a ghost card to the list
    const card = slot.querySelector('.card');
    if (card) {
      const r = card.getBoundingClientRect(), t = listEl.getBoundingClientRect();
      const g = card.cloneNode(true);
      g.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;z-index:90;pointer-events:none`;
      document.getElementById('overlay').append(g);
      anim(g, [{ transform: 'none', opacity: 1 }, { transform: `translate(${t.left + t.width / 2 - r.left - r.width / 2}px, ${t.top + 20 - r.top - r.height / 2}px) scale(.25)`, opacity: 0 }], { duration: 380, easing: 'cubic-bezier(.4,0,.2,1)' }).then(() => g.remove());
    }
    update();
    const row = listEl.querySelector(`[data-id="${id}"]`);
    if (row) { row.scrollIntoView({ block: 'nearest' }); anim(row, [{ background: 'rgba(255,220,120,.5)' }, { background: 'transparent' }], 600); }
  }
  function update() { renderList(); refreshPool(); save1(); }
  function autofill() {
    sfx('tap');
    const want = [0, 3, 6, 6, 5, 4, 3, 3]; // a pleasant curve
    const counts = {};
    for (const id of work) counts[id] = (counts[id] || 0) + 1;
    const cand = Object.keys(save.collection).filter((id) => owned(id) && allowed(deck.faction, id));
    const score = (id) => { const d = CARDS[id]; return { common: 0, uncommon: 1, rare: 2, legendary: 3 }[d.rarity] + (d.faction === deck.faction ? 1.5 : 0) + Math.random() * 0.8; };
    cand.sort((a, b) => score(b) - score(a));
    let guard = 0;
    while (work.length < 30 && guard++ < 400) {
      const bins = [0, 0, 0, 0, 0, 0, 0, 0];
      for (const id of work) bins[Math.min(7, CARDS[id].cost)]++;
      const need = bins.map((b, i) => want[i] - b);
      const pick = cand.find((id) => (counts[id] || 0) < limit(id) && need[Math.min(7, CARDS[id].cost)] > 0) || cand.find((id) => (counts[id] || 0) < limit(id));
      if (!pick) break;
      work.push(pick);
      counts[pick] = (counts[pick] || 0) + 1;
    }
    if (work.length < 30) toast('Not enough cards owned to fill this deck — open more Reliquaries.');
    update();
  }
  async function more() {
    sfx('tap');
    const box = h('div', { class: 'confirm parchment panel' }, h('h3', { class: 't-deco' }, deck.name));
    const row = h('div', { class: 'row-btns col' });
    let m;
    row.append(
      h('button', { class: 'btn small', onclick: () => { m.close(); work.length = 0; update(); } }, 'Clear all cards'),
      STARTERS[deck.faction] ? h('button', { class: 'btn small', onclick: () => { m.close(); work.length = 0; for (const id of STARTERS[deck.faction]) if (work.filter((x) => x === id).length < limit(id)) work.push(id); update(); } }, 'Reset to starter') : '',
      save.decks.length > 1 ? h('button', { class: 'btn small primary', onclick: async () => { m.close(); if (await confirmBox('Strike this banner?', `"${deck.name}" will be deleted.`, 'Delete', 'Keep')) { save.decks = save.decks.filter((d) => d !== deck); if (save.activeDeck === deck.id) save.activeDeck = save.decks.find(deckValid)?.id || save.decks[0].id; persist(); go(decksScreen); } } }, 'Delete deck') : '',
    );
    box.append(row);
    m = modal(box);
  }
  return { el, enter() { music('map'); renderList(); renderPool(); }, leave() { save1(); pool._grid && pool._grid._io.disconnect(); } };
}
