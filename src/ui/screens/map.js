// The campaign map: an inked chart of Caeldor with wax-seal battle markers.
import { h, wait, anim } from '../dom.js';
import { FACTION_INFO } from '../../data/factions.js';
import { BATTLES, CHAPTERS } from '../../data/campaign.js';
import { PACKS } from '../../data/decks.js';
import { CARDS } from '../../data/cards.js';
import { ICONS } from '../../art/icons.js';
import { mkRand } from '../../art/util.js';
import { armsEl, icon, backBtn } from '../common.js';
import { go } from '../router.js';
import { sfx, music } from '../sound.js';
import * as FX from '../fx.js';
import { save } from '../../save.js';
import { startCampaignBattle, storyScreen } from './play.js';
import { purseEl } from './hub.js';

export const isUnlocked = (i) => i === 0 || save.campaign.done.includes(BATTLES[i - 1].id);

const INTRO = [
  'For three hundred years the realm of *Caeldor* has lived by the light of the fallen Lantern — its shards burning in cathedral windows, in sacred groves, in the hearts of dragons, and beneath the drowned bay.',
  'Now the shards are dimming. Shadows walk without their owners. Villages go dark in a single night. Every banner in the realm is arming for the last of the light.',
  'And you have woken in a ditch outside the village of *Vell*, with a living shard burning in your palm.',
];

let mapSVGCache = null;
function mapSVG() {
  if (mapSVGCache) return mapSVGCache;
  const R = mkRand(1303);
  const ink = '#3a2410', inkSoft = 'rgba(58,36,16,.55)';
  const wavy = (pts, amp = 10) => { let d = ''; pts.forEach(([x, y], i) => { const jx = x + (R() - 0.5) * amp, jy = y + (R() - 0.5) * amp; d += (i ? ' L' : 'M') + jx.toFixed(1) + ',' + jy.toFixed(1); }); return d + ' Z'; };
  const blob = (cx, cy, rx, ry, n = 60, amp = 0.12) => { const pts = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const k = 1 + Math.sin(a * 3 + 1) * amp * 0.6 + Math.sin(a * 7) * amp * 0.4 + (R() - 0.5) * amp * 0.5; pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); } return pts; };
  const bay = blob(470, 1170, 360, 250, 80, 0.16);
  const west = [[-20, -20], [60, -20], ...[...Array(28)].map((_, i) => [52 + Math.sin(i * 0.9) * 22 + (R() - 0.5) * 16, i * 52]), [40, 1420], [-20, 1420]];
  const east = [[1020, -20], [960, -20], ...[...Array(28)].map((_, i) => [962 - Math.sin(i * 0.8 + 2) * 20 + (R() - 0.5) * 14, i * 52]), [975, 1420], [1020, 1420]];
  const seaPath = (pts) => wavy(pts, 6);
  const seas = [seaPath(bay), seaPath(west), seaPath(east)];
  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1400" preserveAspectRatio="xMidYMid slice" class="map-svg">
  <defs>
    <pattern id="wv" width="60" height="26" patternUnits="userSpaceOnUse"><path d="M0,13 q15,-9 30,0 t30,0" fill="none" stroke="#2a4a5a" stroke-opacity=".35" stroke-width="1.6"/></pattern>
    <radialGradient id="hs"><stop offset="0" stop-color="#fff6d0"/><stop offset=".3" stop-color="#ffd870" stop-opacity=".7"/><stop offset="1" stop-color="#ffd870" stop-opacity="0"/></radialGradient>
    <filter id="rough"><feTurbulence baseFrequency=".04" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="4"/></filter>
  </defs>
  <g filter="url(#rough)">`;
  for (const s of seas) {
    out += `<path d="${s}" fill="#4a7a86" fill-opacity=".22"/><path d="${s}" fill="url(#wv)"/>`;
    out += `<path d="${s}" fill="none" stroke="${ink}" stroke-width="3"/>`;
  }
  // coastline ripples for the bay
  for (let k = 1; k <= 3; k++) {
    const sc = 1 - k * 0.035;
    out += `<path d="${seas[0]}" fill="none" stroke="${ink}" stroke-opacity="${0.4 - k * 0.1}" stroke-width="1.2" transform="translate(470 1170) scale(${sc}) translate(-470 -1170)"/>`;
  }
  out += '</g>';
  // fields of Aurel
  for (let i = 0; i < 22; i++) {
    const x = 110 + R() * 230, y = 140 + R() * 470, w = 30 + R() * 30, hh = 18 + R() * 16, a = (R() - 0.5) * 30;
    out += `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="${-w / 2}" y="${-hh / 2}" width="${w}" height="${hh}" fill="none" stroke="${inkSoft}" stroke-width="1"/>${[...Array(4)].map((_, j) => `<line x1="${-w / 2}" x2="${w / 2}" y1="${-hh / 2 + (j + 1) * hh / 5}" y2="${-hh / 2 + (j + 1) * hh / 5}" stroke="${inkSoft}" stroke-width=".7"/>`).join('')}</g>`;
  }
  // spires of Aurel
  for (const [x, y, s] of [[150, 190, 1.3], [250, 290, 1], [190, 470, 0.9], [300, 520, 0.8], [110, 360, 0.8], [330, 400, 0.7]]) {
    out += `<g transform="translate(${x} ${y}) scale(${s})" stroke="${ink}" stroke-width="2" fill="#efe0b8"><rect x="-14" y="-10" width="28" height="26"/><path d="M-6,-10 V-40 L0,-62 L6,-40 V-10"/><path d="M-14,-10 L0,-22 L14,-10"/><circle cx="0" cy="-30" r="3" fill="${ink}"/><path d="M-4,16 v-10 a4,4 0 0 1 8,0 v10" fill="${ink}"/></g>`;
  }
  // the Wyrdwood
  const trees = [];
  for (let i = 0; i < 150; i++) { const a = R() * Math.PI * 2, r = Math.sqrt(R()); const x = 520 + Math.cos(a) * 150 * r, y = 370 + Math.sin(a) * 210 * r; trees.push([x, y]); }
  trees.sort((a, b) => a[1] - b[1]);
  for (const [x, y] of trees) { const s = 0.7 + R() * 0.6; out += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})"><line y1="0" y2="12" stroke="${ink}" stroke-width="2"/><path d="M0,-16 C10,-16 13,-6 11,0 C9,6 -9,6 -11,0 C-13,-6 -10,-16 0,-16 Z" fill="#c8c08a" stroke="${ink}" stroke-width="1.8"/><path d="M-5,-4 C-3,0 3,0 5,-4" fill="none" stroke="${inkSoft}" stroke-width="1"/></g>`; }
  // the Emberwall
  const mts = [];
  for (let i = 0; i < 46; i++) { const a = R() * Math.PI * 2, r = Math.sqrt(R()); mts.push([800 + Math.cos(a) * 140 * r, 380 + Math.sin(a) * 250 * r, 0.7 + R() * 0.8]); }
  mts.sort((a, b) => a[1] - b[1]);
  for (const [x, y, s] of mts) {
    const smoke = s > 1.35 && R() < 0.5;
    out += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})"><path d="M-26,10 L-4,-26 L2,-20 L8,-30 L28,10 Z" fill="#e6d2a6" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>${[...Array(5)].map((_, j) => `<line x1="${2 + j * 4}" y1="${-18 + j * 5}" x2="${-2 + j * 5}" y2="${10}" stroke="${inkSoft}" stroke-width="1"/>`).join('')}${smoke ? `<path d="M6,-32 c-6,-8 6,-12 0,-20 c-5,-6 4,-10 2,-16" fill="none" stroke="#8a2a10" stroke-width="2" stroke-opacity=".7"/>` : ''}</g>`;
  }
  // Vell
  out += `<g transform="translate(470 735)" stroke="${ink}" stroke-width="2" fill="#efe0b8"><rect x="-30" y="-8" width="18" height="16"/><path d="M-32,-8 l11,-10 l11,10"/><rect x="10" y="-6" width="18" height="14"/><path d="M8,-6 l11,-10 l11,10"/><rect x="-6" y="-18" width="12" height="26"/><path d="M-8,-18 l8,-14 l8,14"/></g>`;
  // the Risen Heartshard
  out += `<circle cx="470" cy="1100" r="70" fill="url(#hs)"/>`;
  // sea creatures & ships
  const iconAt = (name, x, y, s, fill, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s}) translate(-256 -256)"><path d="${ICONS[name]}" fill="${fill}" fill-opacity=".75" stroke="${ink}" stroke-width="10"/></g>`;
  out += iconAt('sea-serpent', 230, 1250, 0.2, '#6a8a80');
  out += iconAt('galleon', 690, 1040, 0.13, '#8a6a40', 6);
  out += iconAt('kraken-tentacle', 30, 900, 0.1, '#6a8a80');
  out += iconAt('wyvern', 860, 140, 0.11, '#8a2a10');
  // compass rose
  out += `<g transform="translate(880 1310)" stroke="${ink}" stroke-width="1.5"><circle r="46" fill="none"/><circle r="40" fill="none" stroke-width=".8"/>${[0, 90, 180, 270].map((a) => `<path d="M0,0 L8,-8 L0,-58 L-8,-8 Z" fill="${a === 0 ? '#9a2418' : '#efe0b8'}" transform="rotate(${a})"/>`).join('')}${[45, 135, 225, 315].map((a) => `<path d="M0,0 L5,-5 L0,-36 L-5,-5 Z" fill="#c8a060" transform="rotate(${a})"/>`).join('')}<text y="-64" text-anchor="middle" font-family="Cinzel" font-size="18" fill="${ink}" stroke="none">N</text></g>`;
  // labels
  const label = (t, x, y, s = 26, rot = 0, cls = '') => `<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" text-anchor="middle" font-family="Cinzel" font-weight="700" font-size="${s}" letter-spacing="${s * 0.25}" fill="${ink}" class="${cls}">${t}</text>`;
  out += label('AUREL', 225, 640, 30, -8);
  out += label('THE WYRDWOOD', 520, 615, 24, 0);
  out += label('THE EMBERWALL', 800, 680, 24, -6);
  out += label('Vell', 470, 785, 20, 0);
  out += label('THE BAY OF GLASS', 470, 1385, 22, 0);
  out += label('The Western Sea', 30, 520, 16, -90);
  out += label('The Ashen Sea', 975, 960, 16, 90);
  // title cartouche
  out += `<g transform="translate(500 62)"><path d="M-210,-30 H210 L240,0 L210,30 H-210 L-240,0 Z" fill="#efe0b8" stroke="${ink}" stroke-width="3"/><path d="M-200,-22 H200 L222,0 L200,22 H-200 L-222,0 Z" fill="none" stroke="#9a2418" stroke-width="1.5"/>${label('CAELDOR', 0, 11, 32)}</g>`;
  out += '</svg>';
  return (mapSVGCache = out);
}

function roadPath(pts) {
  let d = '';
  pts.forEach(([x, y], i) => {
    if (!i) { d = `M${x},${y}`; return; }
    const [px, py] = pts[i - 1];
    const mx = (px + x) / 2 + (y - py) * 0.18, my = (py + y) / 2 - (x - px) * 0.18;
    d += ` Q${mx},${my} ${x},${y}`;
  });
  return d;
}

export function mapScreen(opts = {}) {
  if (opts.intro) {
    return storyScreen({ kicker: 'The Second Dimming', title: 'The Lanternbearer', paras: INTRO, faction: 'gloam', button: 'Take up the light', onNext: () => go(mapScreen) });
  }
  const done = save.campaign.done;
  const stage = h('div', { class: 'map-stage' });
  stage.innerHTML = mapSVG();
  // roads between battles, drawn in the order they unlock
  const pts = BATTLES.map((b) => [b.x, b.y]);
  const doneN = BATTLES.filter((b) => done.includes(b.id)).length;
  const roads = `<svg viewBox="0 0 1000 1400" preserveAspectRatio="xMidYMid slice" class="map-roads"><path d="${roadPath(pts)}" fill="none" stroke="#5a3a1a" stroke-width="5" stroke-dasharray="2 12" stroke-linecap="round" opacity=".55"/><path class="road-done" d="${roadPath(pts.slice(0, Math.min(pts.length, doneN + 1)))}" fill="none" stroke="#9a2418" stroke-width="5" stroke-dasharray="2 12" stroke-linecap="round"/></svg>`;
  stage.insertAdjacentHTML('beforeend', roads);
  let openNode = null;
  BATTLES.forEach((b, i) => {
    const isDone = done.includes(b.id), open = isUnlocked(i);
    const boss = !!b.reward.card;
    const n = h('button', { class: `map-node ${isDone ? 'done' : open ? 'open' : 'locked'} ${boss ? 'boss' : ''} ${b.id === 'b17' ? 'final' : ''}`, style: `left:${b.x / 10}%;top:${b.y / 14}%` },
      h('div', { class: 'mn-seal' }, armsEl(b.foe.arms, { size: boss ? 40 : 30 })),
      isDone ? h('div', { class: 'mn-check' }, '✓') : '',
    );
    if (open && !isDone) openNode = n;
    n.addEventListener('click', () => { if (!open) { sfx('deny'); return; } sfx('tap'); showSheet(b, i); });
    stage.append(n);
  });
  const sheet = h('div', { class: 'map-sheet' });
  const el = h('div', { class: 'map-scr' },
    h('div', { class: 'topbar map-top' }, backBtn(async () => { const { hubScreen } = await import('./hub.js'); go(hubScreen); }), h('div', { class: 'title-plate gold-text' }, 'The Second Dimming'), purseEl()),
    h('div', { class: 'map-scroll scroll' }, stage), sheet);
  function showSheet(b, i) {
    const ch = CHAPTERS.find((c) => c.id === b.chapter);
    const rw = b.reward;
    const isDone = done.includes(b.id);
    sheet.innerHTML = '';
    sheet.append(
      h('div', { class: 'ms-ch' }, `${ch.title} · ${ch.name}`),
      h('div', { class: 'ms-title t-deco' }, b.title),
      h('div', { class: 'ms-foe' }, armsEl(b.foe.arms, { size: 46 }), h('div', {}, h('b', {}, b.foe.name), h('i', {}, b.foe.title), h('span', { class: 'ms-diff' }, `${'◆'.repeat(['squire', 'sergeant', 'knight', 'lord'].indexOf(b.foe.level) + 1)} · Liege health ${b.foe.hp}`))),
      h('div', { class: 'ms-rw' }, isDone ? 'Already won — replay for 30 gold.' : `Reward: ${rw.gold} gold${(rw.packs || []).length ? ` · ${rw.packs.length} Reliquar${rw.packs.length > 1 ? 'ies' : 'y'}` : ''}${rw.card ? ` · ${CARDS[rw.card].name}` : ''}`),
      h('div', { class: 'ms-btns' }, h('button', { class: 'btn small', onclick: () => { sfx('back'); sheet.classList.remove('on'); } }, 'Close'), h('button', { class: 'btn primary', onclick: () => { sfx('tap'); startCampaignBattle(b, () => go(mapScreen)); } }, isDone ? 'Replay' : 'Begin')),
    );
    sheet.classList.add('on');
  }
  return {
    el,
    enter() {
      music(openNode ? (CHAPTERS.find((c) => c.id === BATTLES.find((b, i) => isUnlocked(i) && !done.includes(b.id))?.chapter)?.music || 'map') : 'map');
      if (openNode) {
        const sc = el.querySelector('.map-scroll');
        const r = openNode.getBoundingClientRect(), sr = sc.getBoundingClientRect();
        sc.scrollTop = Math.max(0, r.top - sr.top - sr.height / 2);
        setTimeout(() => { const p = openNode.getBoundingClientRect(); FX.ring(p.left + p.width / 2, p.top + p.height / 2, '#ffe080', { r0: 10, r1: 60, dur: 0.9, width: 3 }); }, 600);
      }
    },
  };
}
