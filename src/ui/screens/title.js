// Title: a cathedral lancet window with the fallen Lantern, light pouring down into the nave.
import { h, wait } from '../dom.js';
import { titleArtURL } from '../../art/assets.js';
import { go } from '../router.js';
import * as FX from '../fx.js';
import { music, sfx } from '../sound.js';
import { requestTiltPermission } from '../tilt.js';
import { save } from '../../save.js';
import { confirmBox } from '../common.js';
import { restoreSave } from '../backup.js';
import { savedBattleInfo, resumeSavedBattle } from './play.js';
import { factionScreen } from './faction.js';
import { hubScreen } from './hub.js';

export function titleScreen() {
  const win = h('div', { class: 'tt-window' }, h('div', { class: 'tt-glass' }), h('div', { class: 'tt-tracery' }));
  const el = h('div', { class: 'title-scr' },
    h('div', { class: 'tt-bg' }),
    h('div', { class: 'tt-shafts' }, h('i'), h('i'), h('i'), h('i')),
    win,
    h('div', { class: 'tt-floor' }),
    h('div', { class: 'tt-logo' },
      h('div', { class: 'tt-kicker' }, '❧ The Chronicle of Caeldor ❧'),
      h('h1', { class: 't-deco gold-text' }, 'Lanternfall'),
      h('div', { class: 'tt-sub' }, 'A Game of Shards & Sigils')),
  );
  const btns = h('div', { class: 'tt-btns' });
  const pendingBattle = savedBattleInfo();
  const begin = h('button', { class: 'btn primary tt-go' }, pendingBattle ? h('span', {}, 'Resume Battle', h('span', { class: 'sub' }, `vs ${pendingBattle.name} · turn ${pendingBattle.turn}`)) : save.started ? 'Continue' : 'Begin');
  btns.append(begin);
  const small = h('div', { class: 'tt-small' });
  if (pendingBattle) small.append(h('button', { class: 'btn small tt-hub', onclick: () => proceed(false, true) }, 'Main Hall'));
  if (save.started) small.append(h('button', { class: 'btn small tt-new' }, 'New Chronicle'));
  small.append(h('button', { class: 'btn small tt-restore', onclick: () => { requestTiltPermission(); restoreSave(); } }, 'Restore a Save'));
  btns.append(small);
  el.append(btns, h('div', { class: 'tt-foot' }, 'Best with sound on · Tilt your phone to catch the light'));
  titleArtURL().then((u) => { el.querySelector('.tt-glass').style.backgroundImage = `url(${u})`; el.classList.add('lit'); });

  let timer;
  const proceed = async (fresh, toHub = false) => {
    sfx('tap');
    requestTiltPermission();
    if (fresh && save.started) {
      const ok = await confirmBox('Begin anew?', 'Your current chronicle — cards, decks and campaign — will be lost.', 'Begin anew', 'Keep it');
      if (!ok) return;
    }
    const r = win.getBoundingClientRect();
    FX.flash(r.left + r.width / 2, r.top + r.height * 0.5, '#fff0c0', { r: 400, dur: 0.8 });
    FX.burst(r.left + r.width / 2, r.top + r.height * 0.55, 'concord', { n: 70, power: 1.1 });
    sfx('legendaryGlow');
    await wait(350);
    if (fresh || !save.started) go(factionScreen);
    else if (pendingBattle && !toHub) { if (!(await resumeSavedBattle())) go(hubScreen); }
    else go(hubScreen);
  };
  begin.addEventListener('click', () => proceed(false));
  el.querySelector('.tt-new')?.addEventListener('click', () => proceed(true));
  return {
    el,
    enter() {
      music('title');
      timer = setInterval(() => { const r = win.getBoundingClientRect(); FX.motes(win, 'concord', 2); if (Math.random() < 0.5) FX.ambient('concord', 1); }, 260);
      void timer;
    },
    leave() { clearInterval(timer); },
  };
}
