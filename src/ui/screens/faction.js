// Choose your banner: four factions on swipeable heraldic pages.
import { h, wait, anim } from '../dom.js';
import { FACTION_INFO, SIGILS } from '../../data/factions.js';
import { CODEX } from '../../data/lore.js';
import { cardEl } from '../card.js';
import { armsEl, richHTML, icon } from '../common.js';
import { inspect } from '../inspect.js';
import { go } from '../router.js';
import { sfx, music } from '../sound.js';
import * as FX from '../fx.js';
import { startNewGame } from '../../save.js';
import { mapScreen } from './map.js';

const ORDER = ['concord', 'thornwood', 'cinder', 'drowned'];
const WAY = {
  concord: { tag: 'Steady · best for a first chronicle', text: 'Hold the line. Bulwarks and Wards shelter a growing host while Litanies heal and bless. Patient, sturdy, and very hard to break.', cards: ['c_templar', 'c_warden', 'c_judgement'] },
  thornwood: { tag: 'Growth · builds a mighty board', text: 'Grow and overrun. Seedlings Bloom at every dusk into great beasts, and the forest strengthens its own. Outgrow the foe, then trample them.', cards: ['t_wolf', 't_ancient', 't_briars'] },
  cinder: { tag: 'Aggressive · fast and fierce', text: 'Burn bright and strike first. Swift raiders, Fury and fire aimed straight at the enemy Liege. Win before your candle gutters.', cards: ['k_drake', 'k_berserker', 'k_bolt'] },
  drowned: { tag: 'Cunning · for craftier players', text: 'Drown them slowly. Fetter, bounce and steal; draw deep from the sea\'s memory. Control the board now, overwhelm it later.', cards: ['d_knight', 'd_galleon', 'd_undertow'] },
};

export function factionScreen() {
  const pages = h('div', { class: 'fc-pages' });
  const dots = h('div', { class: 'fc-dots' });
  const el = h('div', { class: 'faction-scr' }, h('div', { class: 'fc-bg' }),
    h('div', { class: 'fc-head' }, h('div', { class: 'fc-kicker' }, 'You are a Lanternbearer'), h('div', { class: 'fc-title t-deco gold-text' }, 'Choose Your Banner')),
    pages, dots);
  const swear = h('button', { class: 'btn primary fc-swear' }, 'Swear Fealty');
  el.append(h('div', { class: 'fc-foot' }, swear));
  let cur = 0;

  ORDER.forEach((f, i) => {
    const F = FACTION_INFO[f], W = WAY[f], sg = SIGILS[f];
    const lore = CODEX.find((c) => c.id === f);
    const fan = h('div', { class: 'fc-fan' });
    W.cards.forEach((id, j) => {
      const c = cardEl(id);
      c.style.setProperty('--j', j - 1);
      c.addEventListener('click', (e) => { e.stopPropagation(); inspect(id); });
      fan.append(c);
    });
    const p = h('div', { class: `fc-page fac-${f}`, style: `--fc:${F.pal.main};--fc-deep:${F.pal.deep};--fc-glow:${F.pal.glow};--fc-acc:${F.pal.accent}` },
      h('div', { class: 'fc-banner' }, armsEl(F.arms, { size: 132, glow: true })),
      h('div', { class: 'fc-name t-deco' }, F.name),
      h('div', { class: 'fc-motto' }, '“' + F.motto + '”'),
      h('div', { class: 'fc-seat' }, F.seat),
      h('div', { class: 'fc-tag' }, W.tag),
      h('div', { class: 'fc-way' }, W.text),
      fan,
      h('div', { class: 'fc-sigil' }, icon(sg.icon), h('div', {}, h('b', {}, `Liege Sigil — ${sg.name}`), h('span', {}, ` (${sg.cost} candles): ${sg.text}`))),
    );
    const loreEl = h('div', { class: 'fc-lore' });
    loreEl.innerHTML = richHTML(lore.body[0]) + ' ' + richHTML(lore.body[1] || '');
    p.append(loreEl);
    pages.append(p);
    dots.append(h('i', { onclick: () => pages.scrollTo({ left: i * pages.clientWidth, behavior: 'smooth' }) }));
  });
  const update = () => {
    const i = Math.round(pages.scrollLeft / Math.max(1, pages.clientWidth));
    if (i !== cur) { cur = i; sfx('pageTurn'); }
    [...dots.children].forEach((d, j) => d.classList.toggle('on', j === cur));
    const F = FACTION_INFO[ORDER[cur]];
    swear.textContent = `Swear to the ${F.short}`;
    el.style.setProperty('--fc', F.pal.main);
    el.style.setProperty('--fc-glow', F.pal.glow);
  };
  pages.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
  swear.addEventListener('click', async () => {
    const f = ORDER[cur];
    sfx('legendaryGlow');
    const banner = pages.children[cur].querySelector('.fc-banner');
    const r = banner.getBoundingClientRect();
    FX.rays(r.left + r.width / 2, r.top + r.height / 2, FACTION_INFO[f].pal.glow, { dur: 1.6, r: 500, alpha: 0.5 });
    FX.burst(r.left + r.width / 2, r.top + r.height / 2, f, { n: 80, power: 1.2 });
    anim(banner, [{ transform: 'scale(1)' }, { transform: 'scale(1.15)', filter: 'brightness(1.6)' }, { transform: 'scale(1)' }], 700);
    startNewGame(f);
    await wait(900);
    go(mapScreen, { intro: true });
  });
  return { el, enter() { music('map'); update(); } };
}
