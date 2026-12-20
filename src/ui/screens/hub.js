// The Lanternbearer's hall: campaign, skirmish, packs, decks, collection, codex, settings.
import { h } from '../dom.js';
import { FACTION_INFO } from '../../data/factions.js';
import { BATTLES, CHAPTERS, nextBattle } from '../../data/campaign.js';
import { artURL, packArtURL, titleArtURL } from '../../art/assets.js';
import { armsEl, icon, modal } from '../common.js';
import { go } from '../router.js';
import { sfx, music } from '../sound.js';
import * as FX from '../fx.js';
import { save, packCount, activeDeck, deckValid } from '../../save.js';
import { mapScreen } from './map.js';
import { packsScreen } from './packs.js';
import { collectionScreen } from './collection.js';
import { decksScreen } from './decks.js';
import { codexScreen } from './codex.js';
import { settingsScreen } from './settings.js';
import { startSkirmish, savedBattleInfo, resumeSavedBattle, clearBattle } from './play.js';
import { confirmBox } from '../common.js';

export function purseEl() {
  return h('div', { class: 'purse' }, h('span', { class: 'coin' }), h('b', { class: 'purse-n' }, String(save.gold)));
}

export function hubScreen() {
  const F = FACTION_INFO[save.faction];
  const done = save.campaign.done;
  const nb = nextBattle(done);
  const ch = nb && CHAPTERS.find((c) => c.id === nb.chapter);
  const prog = Math.round((done.length / BATTLES.length) * 100);
  const tile = (cls, title, sub, ic, onClick, art) => {
    const t = h('button', { class: 'hub-tile ' + cls }, h('div', { class: 'ht-art' }), h('div', { class: 'ht-shade' }), h('div', { class: 'ht-ico' }, icon(ic)), h('div', { class: 'ht-text' }, h('div', { class: 'ht-title' }, title), sub ? h('div', { class: 'ht-sub' }, sub) : ''));
    if (art) art.then((u) => (t.querySelector('.ht-art').style.backgroundImage = `url(${u})`));
    t.addEventListener('click', () => { sfx('tap'); onClick(); });
    return t;
  };
  const deck = activeDeck();
  const packs = packCount();
  const grid = h('div', { class: 'hub-grid' },
    tile('wide campaign', 'The Second Dimming', nb ? `${ch.title} · ${nb.title}` : 'The chronicle is complete — replay any battle', 'castle', () => go(mapScreen), titleArtURL()),
    tile('skirmish', 'Skirmish', 'A quick battle for gold', 'crossed-swords', skirmishPicker, artURL('k_duelist')),
    tile('packs' + (packs ? ' has' : ''), 'Reliquaries', packs ? `${packs} sealed — open them!` : 'Buy & open packs', 'locked-chest', () => go(packsScreen), packArtURL('realm')),
    tile('decks' + (deckValid(deck) ? '' : ' warn'), 'Deck Builder', deck ? deck.name : 'Build a deck', 'stack', () => go(decksScreen), artURL(save.faction === 'concord' ? 'c_templar' : save.faction === 'thornwood' ? 't_ancient' : save.faction === 'cinder' ? 'k_thane' : 'd_knight')),
    tile('collection', 'Collection', `${Object.keys(save.collection).length} cards found`, 'open-book', () => go(collectionScreen), artURL('n_witch')),
    tile('codex', 'The Codex', 'Lore of Caeldor', 'quill-ink', () => go(codexScreen), artURL('d_memory')),
    tile('settings', 'Settings', 'Sound, tilt, difficulty', 'cog', () => go(settingsScreen), null),
  );
  if (packs) grid.querySelector('.packs').append(h('div', { class: 'badge' }, String(packs)));
  const pb = savedBattleInfo();
  const resumeBar = pb ? h('div', { class: 'hub-resume' },
    h('div', { class: 'hr-text' }, h('b', {}, 'A battle awaits'), h('span', {}, `vs ${pb.name} · turn ${pb.turn}`)),
    h('button', { class: 'btn small', onclick: async () => { sfx('tap'); if (await confirmBox('Abandon this battle?', 'It will be lost, with no reward.', 'Abandon', 'Keep it')) { clearBattle(); resumeBar.remove(); } } }, 'Abandon'),
    h('button', { class: 'btn small primary', onclick: () => { sfx('tap'); resumeSavedBattle(); } }, 'Resume')) : '';
  const el = h('div', { class: 'hub-scr' }, h('div', { class: 'hub-bg' }),
    h('div', { class: 'topbar' },
      h('div', { class: 'hub-who' }, armsEl(F.arms, { size: 40 }), h('div', {}, h('div', { class: 'hw-name' }, 'The Lanternbearer'), h('div', { class: 'hw-fac' }, `Sworn to the ${F.short}`))),
      purseEl()),
    h('div', { class: 'hub-body scroll' },
      resumeBar,
      h('div', { class: 'hub-prog' }, h('div', { class: 'hp-bar' }, h('i', { style: `width:${prog}%` })), h('span', {}, `Chronicle ${prog}% · ${save.stats.wins} victories`)),
      grid));

  function skirmishPicker() {
    const box = h('div', { class: 'skirmish-pick parchment panel' }, h('h3', { class: 't-deco' }, 'Choose a Foe'), h('p', {}, 'Win 40 gold (15 if you fall). Every third victory earns a Reliquary.'));
    const row = h('div', { class: 'sk-row' });
    let m;
    for (const f of ['concord', 'thornwood', 'cinder', 'drowned', 'random']) {
      const b = h('button', { class: 'sk-opt' }, f === 'random' ? h('div', { class: 'sk-rand' }, '?') : armsEl(FACTION_INFO[f].arms, { size: 54 }), h('span', {}, f === 'random' ? 'Any' : FACTION_INFO[f].short));
      b.addEventListener('click', () => { m.close(); startSkirmish(f === 'random' ? ['concord', 'thornwood', 'cinder', 'drowned'][Math.floor(Math.random() * 4)] : f); });
      row.append(b);
    }
    box.append(row);
    m = modal(box);
  }
  let t;
  return {
    el,
    enter() {
      music('map');
      t = setInterval(() => FX.ambient(save.faction, 1), 500);
    },
    leave() { clearInterval(t); },
  };
}
