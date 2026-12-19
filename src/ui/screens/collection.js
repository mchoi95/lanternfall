// Collection: every card in Caeldor, found and unfound.
import { h } from '../dom.js';
import { CARDS, COLLECTIBLE } from '../../data/cards.js';
import { FACTION_INFO } from '../../data/factions.js';
import { cardEl } from '../card.js';
import { armsEl, backBtn } from '../common.js';
import { inspect } from '../inspect.js';
import { go } from '../router.js';
import { sfx, music } from '../sound.js';
import { save, owned } from '../../save.js';

const RANK = { common: 0, uncommon: 1, rare: 2, legendary: 3 };
export const sortCards = (a, b) => CARDS[a].cost - CARDS[b].cost || RANK[CARDS[a].rarity] - RANK[CARDS[b].rarity] || CARDS[a].name.localeCompare(CARDS[b].name);

/** Grid that only builds card elements once they scroll into view. */
export function lazyGrid(ids, { onTap, decorate, root } = {}) {
  const grid = h('div', { class: 'card-grid' });
  const io = new IntersectionObserver((ents) => {
    for (const e of ents) {
      if (!e.isIntersecting || e.target._built) continue;
      e.target._built = true;
      io.unobserve(e.target);
      const id = e.target.dataset.id;
      const c = cardEl(id, { gilded: (save.gilded[id] || 0) > 0 });
      e.target.prepend(c);
    }
  }, { root: root || null, rootMargin: '300px 0px' });
  for (const id of ids) {
    const s = h('div', { class: 'cg-slot', 'data-id': id });
    if (decorate) decorate(s, id);
    s.addEventListener('click', () => onTap && onTap(id, s));
    grid.append(s);
    io.observe(s);
  }
  grid._io = io;
  return grid;
}

export function collectionScreen() {
  const allIds = [...COLLECTIBLE.map((c) => c.id), ...Object.keys(save.collection).filter((id) => !CARDS[id].collectible)];
  let fac = 'all', showMissing = true;
  const total = COLLECTIBLE.length;
  const have = COLLECTIBLE.filter((c) => owned(c.id)).length;
  const chips = h('div', { class: 'chips' });
  const body = h('div', { class: 'cl-body scroll' });
  const el = h('div', { class: 'collection-scr' }, h('div', { class: 'cl-bg' }),
    h('div', { class: 'topbar' }, backBtn(async () => { const { hubScreen } = await import('./hub.js'); go(hubScreen); }), h('div', { class: 'title-plate gold-text' }, 'Collection'), h('div', { class: 'cl-count' }, `${have}/${total}`)),
    chips, body);
  const facs = ['all', 'concord', 'thornwood', 'cinder', 'drowned', 'neutral'];
  for (const f of facs) {
    const c = h('button', { class: 'chip' + (f === fac ? ' on' : ''), 'data-f': f }, f === 'all' ? h('span', { class: 'chip-all' }, 'All') : armsEl(FACTION_INFO[f].arms, { size: 26 }));
    c.addEventListener('click', () => { sfx('tap'); fac = f; [...chips.querySelectorAll('.chip[data-f]')].forEach((x) => x.classList.toggle('on', x.dataset.f === f)); render(); });
    chips.append(c);
  }
  const miss = h('button', { class: 'chip toggle on' }, 'Unfound');
  miss.addEventListener('click', () => { sfx('tap'); showMissing = !showMissing; miss.classList.toggle('on', showMissing); render(); });
  chips.append(miss);
  function render() {
    if (body._grid) body._grid._io.disconnect();
    body.innerHTML = '';
    const ids = allIds.filter((id) => (fac === 'all' || CARDS[id].faction === fac) && (showMissing || owned(id))).sort(sortCards);
    const grid = lazyGrid(ids, {
      root: body,
      decorate: (s, id) => {
        const n = owned(id);
        if (!n) s.classList.add('missing');
        else s.append(h('div', { class: 'cg-count' }, '×' + n));
      },
      onTap: (id) => { if (!owned(id)) { sfx('deny'); return; } inspect(id, { gilded: (save.gilded[id] || 0) > 0 }); },
    });
    body._grid = grid;
    body.append(grid);
  }
  return { el, enter() { music('map'); render(); }, leave() { body._grid && body._grid._io.disconnect(); } };
}
