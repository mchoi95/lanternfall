// The Codex of Caeldor: illuminated lore pages.
import { h, anim } from '../dom.js';
import { CODEX } from '../../data/lore.js';
import { FACTION_INFO } from '../../data/factions.js';
import { armsEl, backBtn, icon, manuscript } from '../common.js';
import { go } from '../router.js';
import { sfx, music } from '../sound.js';

export function codexScreen() {
  const list = h('div', { class: 'cx-list' });
  const el = h('div', { class: 'codex-scr' }, h('div', { class: 'cx-bg' }),
    h('div', { class: 'topbar' }, backBtn(async () => { const { hubScreen } = await import('./hub.js'); go(hubScreen); }), h('div', { class: 'title-plate gold-text' }, 'The Codex'), h('div', { style: 'width:44px' })),
    h('div', { class: 'cx-scroll scroll' }, h('div', { class: 'cx-intro' }, 'Being a True and Faithful Account of the Realm of Caeldor, its Peoples, and the Fall of the Lantern'), list));
  CODEX.forEach((c, i) => {
    const F = FACTION_INFO[c.faction] || FACTION_INFO.neutral;
    const row = h('button', { class: 'cx-row', style: `--fc:${F.pal.main}` },
      FACTION_INFO[c.faction] && c.faction !== 'neutral' ? armsEl(F.arms, { size: 40 }) : h('div', { class: 'cx-ico' }, icon(c.icon || 'open-book')),
      h('div', {}, h('div', { class: 'cx-title' }, c.title), h('div', { class: 'cx-sub' }, c.sub)));
    row.addEventListener('click', () => { sfx('pageTurn'); go(codexPage, i); });
    list.append(row);
  });
  return { el, enter() { music('map'); } };
}

export function codexPage(i) {
  const c = CODEX[i];
  const page = h('div', { class: 'story-page parchment' },
    h('div', { class: 'sp-kicker' }, c.sub),
    h('div', { class: 'sp-title t-deco' }, c.title),
    h('div', { class: 'hr-orn' }),
    manuscript(c.body, c.faction));
  const nav = h('div', { class: 'sp-btns' },
    h('button', { class: 'btn small' + (i === 0 ? ' disabled' : ''), onclick: () => { sfx('pageTurn'); go(codexPage, i - 1); } }, '‹ Prev'),
    h('button', { class: 'btn small', onclick: () => { sfx('back'); go(codexScreen); } }, 'Contents'),
    h('button', { class: 'btn small' + (i === CODEX.length - 1 ? ' disabled' : ''), onclick: () => { sfx('pageTurn'); go(codexPage, i + 1); } }, 'Next ›'));
  const el = h('div', { class: 'story-scr codex-page' }, h('div', { class: 'sp-bg' }), h('div', { class: 'sp-wrap scroll' }, page, nav));
  // swipe to turn pages
  let sx = null;
  el.addEventListener('pointerdown', (e) => (sx = { x: e.clientX, y: e.clientY }));
  el.addEventListener('pointerup', (e) => {
    if (!sx) return;
    const dx = e.clientX - sx.x, dy = e.clientY - sx.y;
    sx = null;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 50) {
      if (dx < 0 && i < CODEX.length - 1) { sfx('pageTurn'); go(codexPage, i + 1); }
      if (dx > 0 && i > 0) { sfx('pageTurn'); go(codexPage, i - 1); }
    }
  });
  return { el, enter() { anim(page, [{ transform: 'rotateY(-8deg) translateX(20px)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], 420); } };
}
