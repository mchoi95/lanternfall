// Settings & credits.
import { h } from '../dom.js';
import { backBtn, confirmBox, modal, toast } from '../common.js';
import { go } from '../router.js';
import { sfx, music } from '../sound.js';
import { requestTiltPermission } from '../tilt.js';
import { applySettings } from '../prefs.js';
import { save, persist, resetSave } from '../../save.js';
import { copySaveCode, shareSaveFile, restoreSave, lastBackupText } from '../backup.js';

export function settingsScreen() {
  const S = save.settings;
  const body = h('div', { class: 'set-body parchment panel' });
  const el = h('div', { class: 'settings-scr' }, h('div', { class: 'cx-bg' }),
    h('div', { class: 'topbar' }, backBtn(async () => { const { hubScreen } = await import('./hub.js'); go(hubScreen); }), h('div', { class: 'title-plate gold-text' }, 'Settings'), h('div', { style: 'width:44px' })),
    h('div', { class: 'set-scroll scroll' }, body));
  const commit = () => { persist(); applySettings(); };
  const slider = (label, key) => {
    const v = h('span', { class: 'set-v' }, Math.round(S[key] * 100) + '%');
    const inp = h('input', { type: 'range', min: '0', max: '100', value: String(Math.round(S[key] * 100)) });
    inp.addEventListener('input', () => { S[key] = inp.value / 100; v.textContent = inp.value + '%'; commit(); });
    inp.addEventListener('change', () => sfx(key === 'sfx' ? 'cardPlace' : 'tap'));
    return h('div', { class: 'set-row' }, h('label', {}, label), inp, v);
  };
  const choice = (label, key, opts, note) => {
    const row = h('div', { class: 'seg' });
    for (const [val, name] of opts) {
      const b = h('button', { class: 'seg-b' + (S[key] === val ? ' on' : '') }, name);
      b.addEventListener('click', () => { sfx('tap'); S[key] = val; [...row.children].forEach((x) => x.classList.toggle('on', x === b)); commit(); });
      row.append(b);
    }
    return h('div', { class: 'set-row col' }, h('label', {}, label), row, note ? h('div', { class: 'set-note' }, note) : '');
  };
  const toggle = (label, key, after) => {
    const b = h('button', { class: 'tog' + (S[key] ? ' on' : '') }, h('i'));
    b.addEventListener('click', async () => { sfx('tap'); S[key] = !S[key]; b.classList.toggle('on', S[key]); commit(); after && after(S[key]); });
    return h('div', { class: 'set-row' }, h('label', {}, label), b);
  };
  const bkStatus = h('div', { class: 'bk-status' });
  const refresh = () => { bkStatus.textContent = lastBackupText(); bkStatus.classList.toggle('never', !save.lastBackup); };
  refresh();
  body.append(
    h('h3', { class: 't-deco' }, 'Sound'),
    slider('Music', 'music'), slider('Effects', 'sfx'),
    toggle('Play sound even when the phone is on silent', 'ignoreSilent'),
    h('div', { class: 'set-note' }, 'iPhone only. This pauses other apps\' audio while you play.'),
    h('div', { class: 'hr-orn' }),
    h('h3', { class: 't-deco' }, 'Play'),
    choice('Difficulty', 'difficulty', [['gentle', 'Gentle'], ['standard', 'Standard'], ['heroic', 'Heroic']], 'Gentle makes every foe one step less cunning; Heroic one step more.'),
    choice('Animation speed', 'speed', [[1, 'Stately'], [1.5, 'Brisk'], [2.2, 'Swift']]),
    toggle('Tilt for holographic foil', 'tilt', async (on) => { if (on) { const ok = await requestTiltPermission(); if (!ok) toast('Motion access was declined — foil follows your finger instead.'); } }),
    toggle('Reduce motion', 'reduceMotion'),
    h('div', { class: 'hr-orn' }),
    h('h3', { class: 't-deco' }, 'Your Chronicle'),
    h('div', { class: 'set-note bk-note' }, 'Your progress saves automatically on this phone. Back it up to keep it safe, or to carry it to another phone or browser.'),
    bkStatus,
    h('div', { class: 'set-btns bk-btns' },
      h('button', { class: 'btn small', onclick: () => { sfx('tap'); copySaveCode(refresh); } }, 'Copy save code'),
      h('button', { class: 'btn small', onclick: () => { sfx('tap'); shareSaveFile(refresh); } }, 'Save to file'),
      h('button', { class: 'btn small azure', onclick: restoreSave }, 'Restore a save')),
    h('div', { class: 'hr-orn' }),
    h('div', { class: 'set-btns' },
      h('button', { class: 'btn small', onclick: credits }, 'Credits'),
      h('button', { class: 'btn small primary', onclick: async () => { if (await confirmBox('Erase everything?', 'All cards, decks, gold and campaign progress will be lost.', 'Erase', 'Cancel')) { resetSave(); location.reload(); } } }, 'Reset progress')),
    h('div', { class: 'set-stats' }, `${save.stats.games} battles · ${save.stats.wins} won · ${save.stats.packsOpened} reliquaries opened`),
  );
  function credits() {
    sfx('tap');
    modal(h('div', { class: 'confirm parchment panel credits' },
      h('h3', { class: 't-deco' }, 'Lanternfall'),
      h('p', {}, 'Stained glass, heraldry, frames, map, music and sound are all generated in your browser by code.'),
      h('p', {}, h('b', {}, 'Silhouettes: '), 'game-icons.net by Lorc, Delapouite and contributors, under CC BY 3.0.'),
      h('p', {}, h('b', {}, 'Type: '), 'Cinzel & Cinzel Decorative (Natanael Gama), IM Fell English (Igino Marini), UnifrakturMaguntia (j. “mach” wust) — SIL Open Font License.'),
      h('p', {}, h('b', {}, 'Glass tessellation: '), 'd3-delaunay (ISC licence).')));
  }
  return { el, enter() { music('map'); } };
}
