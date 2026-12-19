// Reliquaries: buy sealed packs, break the wax, and reveal five cards.
import { h, wait, anim } from '../dom.js';
import { CARDS } from '../../data/cards.js';
import { FACTION_INFO } from '../../data/factions.js';
import { PACKS, PACK_PRICE, openPack } from '../../data/decks.js';
import { packArtURL } from '../../art/assets.js';
import { cardEl, cardBackEl } from '../card.js';
import { icon, toast, backBtn } from '../common.js';
import { inspect } from '../inspect.js';
import { go } from '../router.js';
import { sfx, music } from '../sound.js';
import * as FX from '../fx.js';
import { save, persist, addCard } from '../../save.js';
import { purseEl } from './hub.js';

const ORDER = ['realm', 'concord', 'thornwood', 'cinder', 'drowned'];
const PACK_FAC = { realm: 'neutral', concord: 'concord', thornwood: 'thornwood', cinder: 'cinder', drowned: 'drowned' };
const RAR_COL = { common: '#e8dcc0', uncommon: '#d8e4ff', rare: '#ffd860', legendary: '#ffb040' };

export function packEl(type) {
  const F = FACTION_INFO[PACK_FAC[type]];
  const p = h('div', { class: `pack pk-${type}`, style: `--pk:${F.pal.main};--pk-deep:${F.pal.deep};--pk-acc:${F.pal.accent}` },
    h('div', { class: 'pk-body' }),
    h('div', { class: 'pk-win' }, h('div', { class: 'pk-art' })),
    h('div', { class: 'pk-sheen' }),
    h('div', { class: 'pk-top' }),
    h('div', { class: 'pk-ribbon' }, h('span', {}, PACKS[type].name.replace('Reliquary of ', ''))),
    h('div', { class: 'pk-kicker' }, '✦ Five Cards ✦'),
    h('div', { class: 'pk-seal' }, h('div', { class: 'pk-seal-in' }, icon('old-lantern'))),
    h('div', { class: 'pk-tear' }),
  );
  packArtURL(type).then((u) => (p.querySelector('.pk-art').style.backgroundImage = `url(${u})`));
  return p;
}

export function packsScreen() {
  const list = h('div', { class: 'pk-list' });
  const purse = purseEl();
  const el = h('div', { class: 'packs-scr' }, h('div', { class: 'pks-bg' }),
    h('div', { class: 'topbar' }, backBtn(async () => { const { hubScreen } = await import('./hub.js'); go(hubScreen); }), h('div', { class: 'title-plate gold-text' }, 'Reliquaries'), purse),
    h('div', { class: 'pk-scroll scroll' }, h('div', { class: 'pk-intro' }, 'Each Reliquary holds five cards: three common, one uncommon or better, and one rare — or, if fortune smiles, a legend.'), list));
  const render = () => {
    list.innerHTML = '';
    purse.querySelector('.purse-n').textContent = save.gold;
    for (const t of ORDER) {
      const n = save.packs[t] || 0;
      const p = packEl(t);
      const row = h('div', { class: 'pk-row' + (n ? ' owned' : '') },
        h('div', { class: 'pk-thumb' }, p, n > 1 ? h('div', { class: 'pk-stack' }) : ''),
        h('div', { class: 'pk-info' },
          h('div', { class: 'pk-name t-deco' }, PACKS[t].name),
          h('div', { class: 'pk-desc' }, PACKS[t].desc),
          h('div', { class: 'pk-btns' },
            n ? h('button', { class: 'btn primary small', onclick: () => { sfx('tap'); openSequence(t); } }, `Open (${n})`) : '',
            h('button', { class: 'btn small' + (save.gold < PACK_PRICE ? ' disabled' : ''), onclick: () => buy(t) }, h('span', { class: 'coin' }), ` ${PACK_PRICE}`))));
      p.addEventListener('click', () => { if (n) { sfx('tap'); openSequence(t); } });
      list.append(row);
    }
  };
  function buy(t) {
    if (save.gold < PACK_PRICE) { sfx('deny'); toast('Not enough gold. Win battles to earn more.'); return; }
    save.gold -= PACK_PRICE;
    save.packs[t] = (save.packs[t] || 0) + 1;
    persist();
    sfx('coin');
    render();
    toast(`${PACKS[t].name} purchased.`);
  }

  /* ───────── the opening ───────── */
  async function openSequence(type) {
    if (!save.packs[type]) return;
    save.packs[type]--;
    const cards = openPack(type);
    const results = cards.map((c) => ({ ...c, ...addCard(c.id, c.gilded) }));
    save.stats.packsOpened++;
    persist();
    const best = cards.reduce((m, c) => Math.max(m, ['common', 'uncommon', 'rare', 'legendary'].indexOf(CARDS[c.id].rarity)), 0);
    const bestCol = ['#fff0c8', '#cfe0ff', '#ffe070', '#ffb030'][best];
    const fac = PACK_FAC[type];

    const ov = h('div', { class: 'pack-open' }, h('div', { class: 'po-dim' }));
    const pack = packEl(type);
    pack.classList.add('po-pack');
    const hint = h('div', { class: 'po-hint' }, 'Swipe across the seal to break it');
    ov.append(pack, hint);
    el.append(ov);
    sfx('packShake');
    await anim(pack, [{ transform: 'translate(-50%,-50%) translateY(120%) rotate(-8deg) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-50%) rotate(0) scale(1)', opacity: 1 }], { duration: 650, easing: 'cubic-bezier(.2,.9,.25,1.15)' });
    pack.classList.add('idle');

    // break the seal: swipe across it, or tap it three times
    await new Promise((res) => {
      let taps = 0, st = null, doneFlag = false;
      const tear = pack.querySelector('.pk-tear');
      const finish = () => { if (doneFlag) return; doneFlag = true; res(); };
      const crack = () => {
        taps++;
        pack.classList.remove('idle');
        pack.dataset.crack = taps;
        sfx(taps >= 3 ? 'sealCrack' : 'packShake');
        const r = pack.getBoundingClientRect();
        FX.burst(r.left + r.width / 2, r.top + r.height * 0.74, fac, { n: 10 + taps * 8, power: 0.5 + taps * 0.2 });
        anim(pack, [{ transform: 'translate(-50%,-50%) rotate(0)' }, { transform: `translate(-50%,-50%) rotate(${taps % 2 ? 3 : -3}deg) scale(1.03)` }, { transform: 'translate(-50%,-50%) rotate(0)' }], 220);
        if (taps >= 3) finish();
      };
      pack.addEventListener('pointerdown', (e) => { st = { x: e.clientX, y: e.clientY, max: 0 }; pack.setPointerCapture(e.pointerId); });
      pack.addEventListener('pointermove', (e) => {
        if (!st) return;
        const r = pack.getBoundingClientRect();
        const d = Math.abs(e.clientX - st.x) / r.width;
        if (d > st.max) { st.max = d; tear.style.setProperty('--tear', Math.min(1, d / 0.6)); if (Math.random() < 0.35) { sfx('pageTurn'); FX.burst(e.clientX, e.clientY, fac, { n: 3, power: 0.3 }); } }
        if (d > 0.6) { st = null; taps = 2; crack(); }
      });
      pack.addEventListener('pointerup', (e) => { if (st && st.max < 0.08) crack(); else if (st) tear.style.setProperty('--tear', 0); st = null; });
    });
    hint.remove();
    // burst open — the light inside betrays the rarest card
    const r = pack.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height * 0.45;
    pack.classList.add('torn');
    sfx('packOpen');
    FX.flash(cx, cy, bestCol, { r: 420, dur: 0.9 });
    FX.rays(cx, cy, bestCol, { dur: best >= 3 ? 3 : 1.8, r: 520, alpha: best >= 2 ? 0.55 : 0.35, n: best >= 3 ? 20 : 14 });
    FX.burst(cx, cy, best >= 3 ? 'cinder' : fac, { n: 90 + best * 30, power: 1.3 });
    FX.shake(best >= 3 ? 12 : 6, 500);
    await wait(500);
    await anim(pack, [{ transform: 'translate(-50%,-50%)', opacity: 1 }, { transform: 'translate(-50%,-50%) translateY(70%) scale(.85)', opacity: 0 }], { duration: 450, easing: 'ease-in' });
    pack.remove();

    // five cards, face down; rare backs glow
    const grid = h('div', { class: 'po-grid' });
    ov.append(grid);
    const slots = results.map((c, i) => {
      const rar = CARDS[c.id].rarity;
      const s = h('div', { class: `po-slot rar-${rar}`, style: `--rc:${RAR_COL[rar]}` }, h('div', { class: 'po-flip' }, h('div', { class: 'po-back' }, cardBackEl()), h('div', { class: 'po-front' }, cardEl(c.id, { gilded: c.gilded }))));
      grid.append(s);
      return s;
    });
    slots.forEach((s, i) => anim(s, [{ transform: 'translateY(40vh) scale(.4) rotate(12deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: i * 110, easing: 'cubic-bezier(.2,.9,.25,1.1)' }));
    for (let i = 0; i < 5; i++) { setTimeout(() => sfx('cardDraw'), i * 110); }
    await wait(700);
    slots.forEach((s) => { const rr = CARDS[results[slots.indexOf(s)].id].rarity; if (rr === 'rare' || rr === 'legendary') { s.classList.add('glowing'); } });
    if (best >= 2) sfx('rareGlow');
    let revealed = 0;
    const btns = h('div', { class: 'po-btns' });
    const revealAll = h('button', { class: 'btn small' }, 'Reveal all');
    btns.append(revealAll);
    ov.append(btns);
    const flip = async (s, i) => {
      if (s.classList.contains('open')) { inspect(results[i].id, { gilded: results[i].gilded }); return; }
      const c = results[i], d = CARDS[c.id];
      s.classList.add('open');
      s.classList.remove('glowing');
      revealed++;
      const p = s.getBoundingClientRect();
      const x = p.left + p.width / 2, y = p.top + p.height / 2;
      sfx('cardFlip');
      if (d.rarity === 'legendary') {
        sfx('legendaryGlow'); FX.shake(10, 600);
        FX.flash(x, y, '#ffe080', { r: 380, dur: 0.9 });
        FX.rays(x, y, '#ffd060', { dur: 3.5, r: 500, alpha: 0.6, n: 22 });
        FX.burst(x, y, 'cinder', { n: 120, power: 1.5 });
        setTimeout(() => FX.burst(x, y, 'concord', { n: 80, power: 1.1 }), 250);
        const tag = h('div', { class: 'po-legend t-deco gold-text' }, 'Legendary');
        ov.append(tag);
        setTimeout(() => tag.remove(), 2600);
      } else if (d.rarity === 'rare') {
        sfx('cardReveal'); sfx('rareGlow');
        FX.flash(x, y, '#ffe890', { r: 200, dur: 0.6 });
        FX.burst(x, y, 'concord', { n: 60, power: 1 });
        FX.ring(x, y, '#ffe080', { r0: 20, r1: 160, dur: 0.7, width: 5 });
      } else {
        sfx('cardReveal');
        FX.burst(x, y, d.rarity === 'uncommon' ? 'drowned' : 'neutral', { n: d.rarity === 'uncommon' ? 30 : 16, power: 0.6 });
      }
      if (c.gilded) setTimeout(() => { FX.burst(x, y, 'concord', { n: 50, power: 0.9 }); }, 300);
      const tags = h('div', { class: 'po-tags' });
      if (c.isNew) tags.append(h('span', { class: 'po-new' }, 'New!'));
      if (c.gilded) tags.append(h('span', { class: 'po-gild' }, 'Gilded'));
      if (c.dust) tags.append(h('span', { class: 'po-dust' }, `+${c.dust} gold`));
      setTimeout(() => s.append(tags), 380);
      if (revealed === 5) {
        revealAll.remove();
        await wait(600);
        const again = (save.packs[type] || 0) > 0;
        btns.append(h('button', { class: 'btn', onclick: () => { sfx('tap'); close(); } }, 'Done'));
        if (again) btns.append(h('button', { class: 'btn primary', onclick: () => { sfx('tap'); close(); setTimeout(() => openSequence(type), 350); } }, `Open another (${save.packs[type]})`));
      }
    };
    slots.forEach((s, i) => s.addEventListener('click', () => flip(s, i)));
    revealAll.addEventListener('click', async () => { sfx('tap'); for (let i = 0; i < 5; i++) if (!slots[i].classList.contains('open')) { flip(slots[i], i); await wait(CARDS[results[i].id].rarity === 'legendary' ? 900 : 260); } });
    function close() {
      ov.classList.add('out');
      setTimeout(() => ov.remove(), 400);
      render();
    }
  }
  return { el, enter() { music('packs'); render(); } };
}
