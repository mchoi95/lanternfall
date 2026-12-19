// Card frames as SVG (rasterised once per faction × type × rarity).
// Card space is 630 × 880. The art window is a pointed arch at ART_BOX; the frame has a hole there.
import { FACTION_INFO } from '../data/factions.js';
import { ICONS } from './icons.js';
import { archPath, mix, lighten, darken } from './util.js';
import { ARCH_RISE } from './glass.js';

export const CARD_W = 630, CARD_H = 880;
export const ART_BOX = { x: 40, y: 46, w: 550, h: 428 };

const METAL = {
  common: ['#3a2410', '#8a5a2a', '#d09a5a', '#6a3e18', '#b07a40'],
  uncommon: ['#3a3e44', '#9aa2ac', '#f2f6fa', '#6a727c', '#c8ced6'],
  rare: ['#5a3a0c', '#c9962c', '#fff0a8', '#9a6a18', '#f0c860'],
  legendary: ['#5a300a', '#e0a83a', '#fff6c8', '#b07a1c', '#ffd870'],
};
function metalGrad(id, rarity, vertical = false) {
  const m = METAL[rarity];
  return `<linearGradient id="${id}" x1="0" y1="0" x2="${vertical ? 0 : 1}" y2="${vertical ? 1 : 0.6}">
    <stop offset="0" stop-color="${m[1]}"/><stop offset=".22" stop-color="${m[2]}"/><stop offset=".45" stop-color="${m[3]}"/>
    <stop offset=".62" stop-color="${m[4]}"/><stop offset=".8" stop-color="${m[2]}"/><stop offset="1" stop-color="${m[0]}"/></linearGradient>`;
}
const iconPathTag = (name, x, y, size, fill, extra = '') => {
  const k = size / 512;
  return `<path transform="translate(${x},${y}) scale(${k})" d="${ICONS[name] || ''}" fill="${fill}" ${extra}/>`;
};

const rr = (x, y, w, h, r) => `M${x + r},${y} H${x + w - r} A${r},${r} 0 0 1 ${x + w},${y + r} V${y + h - r} A${r},${r} 0 0 1 ${x + w - r},${y + h} H${x + r} A${r},${r} 0 0 1 ${x},${y + h - r} V${y + r} A${r},${r} 0 0 1 ${x + r},${y} Z`;

export function shieldPath(x, y, w, h) {
  // heater shield
  return `M${x},${y} H${x + w} V${y + h * 0.45} C${x + w},${y + h * 0.78} ${x + w * 0.72},${y + h * 0.92} ${x + w / 2},${y + h} C${x + w * 0.28},${y + h * 0.92} ${x},${y + h * 0.78} ${x},${y + h * 0.45} Z`;
}

export function frameSVG(faction, type, rarity) {
  const fi = FACTION_INFO[faction] || FACTION_INFO.neutral;
  const P = fi.pal;
  const A = ART_BOX;
  const arch = archPath(A.x, A.y, A.w, A.h, ARCH_RISE);
  const leg = rarity === 'legendary';
  const isUnit = type === 'unit';
  const m = METAL[rarity];
  const body = `M16,16 H614 V864 H16 Z ${arch}`;
  const tb = { x: 52, y: 528, w: 526, h: isUnit ? 282 : 296 };

  // diaper pattern (lozenges with dots) typical of medieval backgrounds
  const diaper = `<pattern id="dia" width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="34" height="34" fill="none"/><rect x="0" y="0" width="34" height="34" fill="none" stroke="${lighten(P.main, 0.35)}" stroke-opacity=".22" stroke-width="1.4"/>
      <circle cx="17" cy="17" r="2.6" fill="${P.accent}" fill-opacity=".35"/></pattern>`;

  const corners = leg ? [0, 1, 2, 3].map((i) => {
    const sx = i % 2 ? -1 : 1, sy = i > 1 ? -1 : 1;
    const tx = i % 2 ? 630 : 0, ty = i > 1 ? 880 : 0;
    return `<g transform="translate(${tx},${ty}) scale(${sx},${sy})" fill="none" stroke="url(#gold)" stroke-width="5" stroke-linecap="round">
      <path d="M18,120 C18,60 40,30 70,26 C100,22 112,44 96,58 C84,68 70,58 76,48"/><path d="M120,18 C60,18 34,40 30,66"/>
      <circle cx="40" cy="40" r="9" fill="url(#gold)" stroke="none"/><circle cx="40" cy="40" r="4" fill="#b8202e" stroke="none"/></g>`;
  }).join('') : '';

  const spandrel = [[A.x + 36, A.y + 34], [A.x + A.w - 36, A.y + 34]].map(([cx, cy]) => `
    <g fill="none" stroke="url(#metal)" stroke-width="3">
      <circle cx="${cx}" cy="${cy}" r="18"/>
      ${[0, 1, 2].map((k) => { const a = -Math.PI / 2 + (k * 2 * Math.PI) / 3; return `<circle cx="${cx + Math.cos(a) * 8}" cy="${cy + Math.sin(a) * 8}" r="8"/>`; }).join('')}
    </g>`).join('');

  const costMedal = `
    <g>
      <circle cx="74" cy="78" r="54" fill="#120d08"/>
      <circle cx="74" cy="78" r="50" fill="url(#metal)"/>
      <circle cx="74" cy="78" r="41" fill="url(#enamel)" stroke="#120d08" stroke-width="3"/>
      ${iconPathTag('candle-flame', 44, 46, 60, P.glow, 'opacity=".22"')}
      <circle cx="74" cy="78" r="41" fill="url(#gloss)"/>
      ${leg ? `<path d="M40,30 L52,8 L64,26 L74,2 L84,26 L96,8 L108,30 Z" fill="url(#gold)" stroke="#3a2008" stroke-width="2.5"/>
      <circle cx="74" cy="12" r="4" fill="#b8202e"/>` : ''}
    </g>`;

  const keystone = `
    <g>
      <path d="${shieldPath(291, 10, 48, 56)}" fill="#120d08" transform="translate(-3,-2) scale(1)"/>
      <path d="${shieldPath(293, 12, 44, 52)}" fill="${fi.arms.field}" stroke="url(#metal)" stroke-width="4"/>
      ${iconPathTag(fi.arms.charge, 299, 18, 32, fi.arms.tincture)}
      <path d="${shieldPath(293, 12, 44, 52)}" fill="url(#gloss)"/>
    </g>`;

  // name ribbon with folded tails
  const ribbon = `
    <g>
      <path d="M22,470 L60,462 L60,516 L22,524 L36,496 Z" fill="${darken('#d8c49a', 0.35)}" stroke="#2a1c0e" stroke-width="2.5"/>
      <path d="M608,470 L570,462 L570,516 L608,524 L594,496 Z" fill="${darken('#d8c49a', 0.35)}" stroke="#2a1c0e" stroke-width="2.5"/>
      <path d="M46,458 C200,446 430,446 584,458 L584,514 C430,502 200,502 46,514 Z" fill="url(#ribbon)" stroke="#2a1c0e" stroke-width="3"/>
      <path d="M52,463 C200,451 430,451 578,463" fill="none" stroke="url(#metal)" stroke-width="2.4"/>
      <path d="M52,509 C200,497 430,497 578,509" fill="none" stroke="url(#metal)" stroke-width="2.4"/>
    </g>`;

  const textbox = `
    <g>
      <rect x="${tb.x - 6}" y="${tb.y - 6}" width="${tb.w + 12}" height="${tb.h + 12}" rx="12" fill="url(#metal)"/>
      <rect x="${tb.x}" y="${tb.y}" width="${tb.w}" height="${tb.h}" rx="8" fill="#e9dcb8"/>
      <rect x="${tb.x}" y="${tb.y}" width="${tb.w}" height="${tb.h}" rx="8" fill="#e9dcb8" filter="url(#parch)"/>
      <rect x="${tb.x}" y="${tb.y}" width="${tb.w}" height="${tb.h}" rx="8" fill="url(#parchEdge)"/>
      <rect x="${tb.x + 10}" y="${tb.y + 10}" width="${tb.w - 20}" height="${tb.h - 20}" rx="4" fill="none" stroke="#9a2a1e" stroke-opacity=".55" stroke-width="1.6"/>
      <rect x="${tb.x + 14}" y="${tb.y + 14}" width="${tb.w - 28}" height="${tb.h - 28}" rx="3" fill="none" stroke="#9a2a1e" stroke-opacity=".35" stroke-width="0.8"/>
    </g>`;

  const stats = isUnit ? `
    <g>
      <circle cx="76" cy="812" r="52" fill="#120d08"/>
      <circle cx="76" cy="812" r="48" fill="url(#metal)"/>
      <circle cx="76" cy="812" r="39" fill="url(#atkEnamel)" stroke="#120d08" stroke-width="3"/>
      ${iconPathTag('crossed-swords', 46, 782, 60, '#ffffff', 'opacity=".16"')}
      <circle cx="76" cy="812" r="39" fill="url(#gloss)"/>
    </g>
    <g>
      <path d="${shieldPath(504, 756, 104, 116)}" fill="#120d08" transform="translate(-4,-3)"/>
      <path d="${shieldPath(504, 758, 98, 110)}" fill="url(#metal)"/>
      <path d="${shieldPath(513, 766, 80, 92)}" fill="url(#hpEnamel)" stroke="#120d08" stroke-width="3"/>
      <path d="${shieldPath(513, 766, 80, 92)}" fill="url(#gloss)"/>
    </g>` : `
    <g>
      <path d="M220,826 L410,826 L428,846 L410,866 L220,866 L202,846 Z" fill="url(#metal)" stroke="#120d08" stroke-width="3"/>
      <path d="M232,832 L398,832 L412,846 L398,860 L232,860 L218,846 Z" fill="url(#enamel)"/>
    </g>`;

  const gemY = isUnit ? 842 : 800;
  const gem = {
    common: `<circle cx="315" cy="${gemY}" r="11" fill="url(#metal)" stroke="#120d08" stroke-width="3"/>`,
    uncommon: `<path d="M315,${gemY - 15} L330,${gemY} L315,${gemY + 15} L300,${gemY} Z" fill="url(#metal)" stroke="#120d08" stroke-width="3"/><path d="M315,${gemY - 7} L322,${gemY} L315,${gemY + 7} L308,${gemY} Z" fill="#dfe8f0"/>`,
    rare: `<path d="M315,${gemY - 17} L333,${gemY} L315,${gemY + 17} L297,${gemY} Z" fill="url(#gold)" stroke="#120d08" stroke-width="3"/><path d="M315,${gemY - 9} L324,${gemY} L315,${gemY + 9} L306,${gemY} Z" fill="#2a62e0"/><circle cx="312" cy="${gemY - 3}" r="2.4" fill="#fff"/>`,
    legendary: `<circle cx="315" cy="${gemY}" r="22" fill="url(#gold)" stroke="#120d08" stroke-width="3"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((k) => { const a = (k * Math.PI) / 4; return `<path d="M${315 + Math.cos(a) * 20},${gemY + Math.sin(a) * 20} L${315 + Math.cos(a + 0.2) * 30},${gemY + Math.sin(a + 0.2) * 30} L${315 + Math.cos(a - 0.2) * 30},${gemY + Math.sin(a - 0.2) * 30} Z" fill="url(#gold)"/>`; }).join('')}<circle cx="315" cy="${gemY}" r="12" fill="#c01a2a"/><circle cx="311" cy="${gemY - 4}" r="3.5" fill="#fff" opacity=".85"/>`,
  }[rarity];

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}">
  <defs>
    ${metalGrad('metal', rarity)}${metalGrad('gold', 'legendary')}
    <linearGradient id="body" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="${lighten(P.main, 0.08)}"/><stop offset=".5" stop-color="${P.main}"/><stop offset="1" stop-color="${darken(P.deep, 0.1)}"/></linearGradient>
    <radialGradient id="enamel" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="${lighten(P.main, 0.25)}"/><stop offset=".6" stop-color="${P.main}"/><stop offset="1" stop-color="${P.deep}"/></radialGradient>
    <radialGradient id="atkEnamel" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#e8c24a"/><stop offset=".6" stop-color="#b8841c"/><stop offset="1" stop-color="#5a3a08"/></radialGradient>
    <radialGradient id="hpEnamel" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#e2463a"/><stop offset=".6" stop-color="#a3181a"/><stop offset="1" stop-color="#4a0606"/></radialGradient>
    <linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".45" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".15"/></linearGradient>
    <linearGradient id="ribbon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4e8c8"/><stop offset=".5" stop-color="#e2cf9e"/><stop offset="1" stop-color="#b89a62"/></linearGradient>
    <radialGradient id="parchEdge" cx=".5" cy=".5" r=".72"><stop offset=".6" stop-color="#6a4a1a" stop-opacity="0"/><stop offset="1" stop-color="#6a4a1a" stop-opacity=".38"/></radialGradient>
    <filter id="parch" x="0" y="0" width="1" height="1">
      <feTurbulence type="fractalNoise" baseFrequency=".018 .03" numOctaves="4" seed="7" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 .55  0 0 0 0 .4  0 0 0 0 .2  0 0 0 -1.2 .75" result="spots"/>
      <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3" result="g"/>
      <feColorMatrix in="g" type="matrix" values="0 0 0 0 .45  0 0 0 0 .32  0 0 0 0 .16  0 0 0 -.9 .55" result="grain"/>
      <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="spots"/><feMergeNode in="grain"/></feMerge>
    </filter>
    <filter id="bodyTex" x="0" y="0" width="1" height="1">
      <feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="3" seed="11" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 .9" result="dark"/>
      <feComposite in="dark" in2="SourceGraphic" operator="in" result="d2"/>
      <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="d2"/></feMerge>
    </filter>
    ${diaper}
  </defs>
  <path d="${rr(0, 0, 630, 880, 30)} ${arch}" fill-rule="evenodd" fill="${leg ? 'url(#gold)' : '#0f0b08'}"/>
  ${leg ? `<path d="${rr(7, 7, 616, 866, 25)} ${arch}" fill-rule="evenodd" fill="#0f0b08"/>` : `<rect x="7" y="7" width="616" height="866" rx="25" fill="none" stroke="url(#metal)" stroke-width="2"/>`}
  <path d="${body}" fill-rule="evenodd" fill="url(#body)" filter="url(#bodyTex)"/>
  <path d="${body}" fill-rule="evenodd" fill="url(#dia)"/>
  <rect x="16" y="16" width="598" height="848" rx="18" fill="none" stroke="url(#metal)" stroke-width="5"/>
  <rect x="25" y="25" width="580" height="830" rx="12" fill="none" stroke="#120d08" stroke-opacity=".7" stroke-width="2"/>
  ${spandrel}
  <path d="${arch}" fill="none" stroke="#120d08" stroke-width="19"/>
  <path d="${arch}" fill="none" stroke="url(#metal)" stroke-width="12"/>
  <path d="${arch}" fill="none" stroke="${m[2]}" stroke-opacity=".6" stroke-width="2" transform="translate(-1.5,-1.5)"/>
  ${rarity === 'rare' || leg ? archStuds(arch) : ''}
  ${textbox}
  ${ribbon}
  ${keystone}
  ${costMedal}
  ${stats}
  ${gem}
  ${corners}
</svg>`;
}

function archStuds() {
  // jewels set into the arch moulding at fixed points
  const A = ART_BOX;
  const pts = [[A.x, A.y + A.h * 0.62], [A.x + A.w, A.y + A.h * 0.62], [A.x + A.w * 0.12, A.y + A.h * 0.17], [A.x + A.w * 0.88, A.y + A.h * 0.17]];
  return pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="8" fill="url(#gold)" stroke="#120d08" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="4" fill="${i % 2 ? '#c01a2a' : '#2a62e0'}"/>`).join('');
}
