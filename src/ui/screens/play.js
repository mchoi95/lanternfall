// Battle flow: story → battle → results → rewards, for campaign battles and skirmishes.
import { h, wait, anim } from '../dom.js';
import { FACTION_INFO } from '../../data/factions.js';
import { CARDS } from '../../data/cards.js';
import { CHAPTERS, battleById } from '../../data/campaign.js';
import { STARTERS, PACKS, foeDeck } from '../../data/decks.js';
import { battleScreen } from '../battle.js';
import { cardEl } from '../card.js';
import { armsEl, toast, manuscript, icon, confirmBox } from '../common.js';
import { inspect } from '../inspect.js';
import { go } from '../router.js';
import { sfx, music } from '../sound.js';
import * as FX from '../fx.js';
import { save, persist, addCard, addPacks, activeDeck, deckValid } from '../../save.js';
import { loadBattle, clearBattle } from '../../battlesave.js';

const NAMES = {
  concord: ['Ser Aldric the Pious', 'Sister Wenna of the Bells', 'Canon Hubert Ashbrow'],
  thornwood: ['Bramble-Warden Ivo', 'Huntress Corra', 'Old Mother Yew'],
  cinder: ['Margravine Hesk', 'Thane Rolf Cinderhand', 'Brannoc the Scorched'],
  drowned: ['Cantor Ysolde', 'Captain Merrow', 'The Tidewife'],
};

function playerCfg() {
  let d = activeDeck();
  if (!deckValid(d)) {
    toast('Your deck is not complete — fighting with your starter banner.', 3200);
    d = { cards: [...STARTERS[save.faction]], faction: save.faction };
  }
  return { name: 'The Lanternbearer', faction: d.faction || save.faction, deck: [...d.cards], arms: FACTION_INFO[save.faction].arms };
}

/* ───────── story pages ───────── */
export function storyScreen({ kicker, title, paras, faction = 'neutral', arms, foeName, foeTitle, button = 'Continue', onNext, onBack }) {
  const page = h('div', { class: 'story-page parchment' });
  const ms = manuscript(paras, faction);
  page.append(
    h('div', { class: 'sp-kicker' }, kicker || ''),
    h('div', { class: 'sp-title t-deco' }, title),
    h('div', { class: 'hr-orn' }),
    ms,
  );
  if (arms) page.append(h('div', { class: 'sp-foe' }, armsEl(arms, { size: 64 }), h('div', {}, h('b', {}, foeName), h('i', {}, foeTitle || ''))));
  const go1 = h('button', { class: 'btn primary sp-go' }, button);
  const el = h('div', { class: 'story-scr' }, h('div', { class: 'sp-bg' }), h('div', { class: 'sp-wrap scroll' }, page, h('div', { class: 'sp-btns' }, onBack ? h('button', { class: 'btn small', onclick: () => { sfx('back'); onBack(); } }, 'Back') : '', go1)));
  go1.addEventListener('click', () => { sfx('tap'); onNext(); });
  return {
    el,
    enter() {
      sfx('pageTurn');
      [...ms.children].forEach((p, i) => anim(p, [{ opacity: 0, transform: 'translateY(8px)', filter: 'blur(2px)' }, { opacity: 1, transform: 'none', filter: 'none' }], { duration: 700, delay: 250 + i * 650 }));
      anim(go1, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 250 + ms.children.length * 650 });
    },
  };
}

/* ───────── campaign ───────── */
/** Starting a different battle replaces the autosaved one — ask first. */
async function okToReplace() {
  const info = savedBattleInfo();
  if (!info) return true;
  const ok = await confirmBox('Abandon your battle?', `Your battle against ${info.name} (turn ${info.turn}) is still waiting. Starting a new one will abandon it.`, 'Abandon it', 'Keep it');
  if (ok) clearBattle();
  return ok;
}
export async function startCampaignBattle(b, back) {
  if (!(await okToReplace())) return;
  const ch = CHAPTERS.find((c) => c.id === b.chapter);
  const foeFac = FACTION_INFO[b.foe.faction] ? b.foe.faction : 'neutral';
  go(storyScreen, {
    kicker: `${ch.title} · ${ch.name}`, title: b.title, paras: b.intro, faction: b.foe.sigil === 'gloam' ? 'gloam' : foeFac,
    arms: b.foe.arms, foeName: b.foe.name, foeTitle: b.foe.title, button: 'To Battle', onBack: back,
    onNext: () => runBattle(b, back),
  });
}
function runBattle(b, back, resume = null) {
  const ch = CHAPTERS.find((c) => c.id === b.chapter);
  const isBoss = !!b.reward.card;
  go(battleScreen, {
    player: resume ? resumedPlayer(resume) : playerCfg(),
    foe: { ...b.foe, deck: resume ? [] : b.deck() },
    desc: { kind: 'campaign', id: b.id }, resume,
    tutorial: !!b.tutorial && !save.campaign.done.includes(b.id),
    music: b.id === 'b17' ? 'gloam' : isBoss ? 'boss' : 'battle',
    onEnd: (res) => {
      const first = res.win && !save.campaign.done.includes(b.id);
      const rw = { gold: 0, packs: [], card: null };
      if (first) { rw.gold = b.reward.gold; rw.packs = [...(b.reward.packs || [])]; rw.card = b.reward.card || null; save.campaign.done.push(b.id); }
      else if (res.win) rw.gold = 30;
      else rw.gold = 10;
      record(res, rw);
      go(resultsScreen, {
        win: res.win, res, rw, title: b.title, foe: b.foe,
        onContinue: () => {
          if (first && b.outro) go(storyScreen, { kicker: `${ch.title} · ${ch.name}`, title: b.id === 'b17' ? 'The Lantern Rekindled' : 'Aftermath', paras: b.outro, faction: FACTION_INFO[b.foe.faction] ? b.foe.faction : 'neutral', button: 'Onward', onNext: () => back(true) });
          else back(first);
        },
        onRetry: res.win ? null : () => runBattle(b, back),
      });
    },
  });
}

/* ───────── skirmish ───────── */
export async function startSkirmish(faction, resume = null, savedFoe = null) {
  if (!resume && !(await okToReplace())) return;
  const tier = save.campaign.done.length < 5 ? 1 : save.campaign.done.length < 11 ? 2 : 3;
  const names = NAMES[faction];
  const name = names[Math.floor(Math.random() * names.length)];
  const F = FACTION_INFO[faction];
  const foe = savedFoe ? { ...savedFoe, deck: [] } : { name, title: `Champion of the ${F.short}`, faction, hp: 30, level: tier === 1 ? 'sergeant' : 'knight', arms: { ...F.arms, division: ['per-pale', 'per-fess', 'chief', 'bordure', 'quarterly'][Math.floor(Math.random() * 5)], field2: F.pal.deep }, deck: foeDeck(faction, tier, (Math.random() * 1e9) | 0) };
  const back = async () => { const { hubScreen } = await import('./hub.js'); go(hubScreen); };
  const { deck: _d, ...foeDesc } = foe;
  go(battleScreen, {
    player: resume ? resumedPlayer(resume) : playerCfg(), foe, music: 'battle',
    desc: { kind: 'skirmish', faction, foe: foeDesc }, resume,
    onEnd: (res) => {
      const rw = { gold: res.win ? 40 : 15, packs: [], card: null };
      if (res.win) { save.skirmishWins = (save.skirmishWins || 0) + 1; if (save.skirmishWins % 3 === 0) rw.packs.push('realm'); }
      record(res, rw);
      go(resultsScreen, { win: res.win, res, rw, title: 'Skirmish', foe, onContinue: back, onRetry: () => startSkirmish(faction) });
    },
  });
}

function resumedPlayer(r) {
  const p = r.state.players[0];
  return { name: 'The Lanternbearer', faction: p.faction, deck: [], arms: FACTION_INFO[save.faction] ? FACTION_INFO[save.faction].arms : FACTION_INFO[p.faction].arms };
}

/* ───────── resuming an autosaved battle ───────── */
export function savedBattleInfo() {
  const b = loadBattle();
  if (!b || !save.started) return null;
  const foe = b.desc.kind === 'campaign' ? battleById(b.desc.id)?.foe : b.desc.foe;
  if (!foe) { clearBattle(); return null; }
  return { name: foe.name, turn: Math.max(1, Math.ceil(b.state.turn / 2)), kind: b.desc.kind };
}
export async function resumeSavedBattle() {
  const b = loadBattle();
  if (!b) return false;
  if (b.desc.kind === 'campaign') {
    const bt = battleById(b.desc.id);
    if (!bt) { clearBattle(); return false; }
    const { mapScreen } = await import('./map.js');
    runBattle(bt, () => go(mapScreen), b);
  } else startSkirmish(b.desc.faction, b, b.desc.foe);
  return true;
}
export { clearBattle };

function record(res, rw) {
  save.stats.games++;
  if (res.win) save.stats.wins++; else save.stats.losses++;
  save.gold += rw.gold;
  addPacks(rw.packs);
  if (rw.card) addCard(rw.card);
  persist();
}

/* ───────── results ───────── */
export function resultsScreen({ win, res, rw, title, foe, onContinue, onRetry }) {
  const el = h('div', { class: 'results-scr ' + (win ? 'win' : 'loss') }, h('div', { class: 'rs-bg' }));
  const emblem = h('div', { class: 'rs-emblem' }, armsEl(win ? foe.arms || FACTION_INFO[foe.faction]?.arms || FACTION_INFO.neutral.arms : FACTION_INFO[save.faction].arms, { size: 120, cracked: 1 }));
  const head = h('div', { class: 'rs-head' }, emblem,
    h('div', { class: 'rs-word t-deco ' + (win ? 'gold-text' : '') }, win ? 'Victory' : 'Defeat'),
    h('div', { class: 'rs-sub' }, win ? `You have vanquished ${foe.name}.` : `${foe.name} has bested you. The light gutters, but does not go out.`),
    h('div', { class: 'rs-stats' }, `${title} · ${res.turns} turns · ${res.hp > 0 ? res.hp : 0} health left`));
  const rewards = h('div', { class: 'rs-rewards' });
  const goldEl = h('div', { class: 'rs-gold' }, h('span', { class: 'coin big' }), h('b', {}, '+0'));
  rewards.append(goldEl);
  for (const p of rw.packs) rewards.append(h('div', { class: 'rs-pack' }, icon('locked-chest'), h('span', {}, PACKS[p].name)));
  let cardBox = null;
  if (rw.card) {
    const c = cardEl(rw.card);
    cardBox = h('div', { class: 'rs-card' }, h('div', { class: 'rs-card-label t-deco gold-text' }, 'A Legend Joins You'), c);
    c.addEventListener('click', () => inspect(rw.card));
  }
  const btns = h('div', { class: 'rs-btns' });
  if (onRetry) btns.append(h('button', { class: 'btn', onclick: () => { sfx('tap'); onRetry(); } }, 'Try Again'));
  btns.append(h('button', { class: 'btn primary', onclick: () => { sfx('tap'); onContinue(); } }, 'Continue'));
  el.append(h('div', { class: 'rs-wrap scroll' }, head, cardBox || '', rewards, btns));
  return {
    el,
    async enter() {
      music(win ? 'victory' : 'defeat');
      const w = el.querySelector('.rs-word');
      anim(w, [{ transform: 'scale(2.2)', opacity: 0, filter: 'blur(8px)' }, { transform: 'scale(1)', opacity: 1, filter: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1.1)' });
      if (win) {
        const r = w.getBoundingClientRect();
        FX.rays(r.left + r.width / 2, r.top + r.height / 2, '#ffe8a0', { dur: 3, r: 500, alpha: 0.4 });
        setTimeout(() => FX.burst(r.left + r.width / 2, r.top + r.height / 2, 'concord', { n: 80, power: 1.2 }), 300);
      }
      await wait(700);
      // count up gold
      const b = goldEl.querySelector('b');
      const n = rw.gold, steps = Math.min(20, n);
      for (let i = 1; i <= steps; i++) { b.textContent = '+' + Math.round((n * i) / steps); if (i % 2) sfx('coin'); await wait(45); }
      if (cardBox) {
        await wait(300);
        cardBox.classList.add('show');
        const r = cardBox.getBoundingClientRect();
        sfx('legendaryGlow');
        FX.rays(r.left + r.width / 2, r.top + r.height / 2, '#ffd870', { dur: 3.5, r: 420, alpha: 0.5 });
        FX.burst(r.left + r.width / 2, r.top + r.height / 2, 'concord', { n: 90, power: 1.4 });
      }
      [...rewards.querySelectorAll('.rs-pack')].forEach((p, i) => { setTimeout(() => { p.classList.add('show'); sfx('packShake'); }, 200 + i * 220); });
    },
  };
}
