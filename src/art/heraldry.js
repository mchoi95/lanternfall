// Heraldic arms as SVG. A blazon is { field, field2, division, charge, tincture, edge? }.
import { ICONS } from './icons.js';
import { shieldPath } from './frame.js';
import { lighten, darken } from './util.js';

let uid = 0;
function divisionSVG(div, f1, f2, W, H, id) {
  switch (div) {
    case 'per-pale': return `<rect x="${W / 2}" y="0" width="${W / 2}" height="${H}" fill="${f2}"/>`;
    case 'per-fess': return `<rect x="0" y="${H * 0.45}" width="${W}" height="${H}" fill="${f2}"/>`;
    case 'per-bend': return `<path d="M0,0 L${W},${H} L0,${H} Z" fill="${f2}"/>`;
    case 'quarterly': return `<rect x="${W / 2}" y="0" width="${W / 2}" height="${H * 0.45}" fill="${f2}"/><rect x="0" y="${H * 0.45}" width="${W / 2}" height="${H}" fill="${f2}"/>`;
    case 'chevron': return `<path d="M0,${H * 0.78} L${W / 2},${H * 0.32} L${W},${H * 0.78} L${W},${H * 0.98} L${W / 2},${H * 0.52} L0,${H * 0.98} Z" fill="${f2}"/>`;
    case 'chief': return `<rect x="0" y="0" width="${W}" height="${H * 0.28}" fill="${f2}"/>`;
    case 'saltire': return `<path d="M0,0 L${W * 0.14},0 L${W},${H * 0.86} L${W},${H} L${W * 0.86},${H} L0,${H * 0.14} Z M${W},0 L${W},${H * 0.14} L${W * 0.14},${H} L0,${H} L0,${H * 0.86} L${W * 0.86},0 Z" fill="${f2}" opacity=".9"/>`;
    case 'bordure': return `<path d="${shieldPath(0, 0, W, H)} ${shieldPath(W * 0.1, H * 0.08, W * 0.8, H * 0.82)}" fill-rule="evenodd" fill="${f2}"/>`;
    case 'paly': return [1, 3, 5].map((i) => `<rect x="${(W / 7) * i}" y="0" width="${W / 7}" height="${H}" fill="${f2}"/>`).join('');
    case 'bendy': return `<g clip-path="url(#${id}c)">${[0, 1, 2, 3, 4].map((i) => `<path d="M${-W + i * W * 0.5},0 l${W * 0.25},0 l${W},${H} l${-W * 0.25},0 Z" fill="${f2}"/>`).join('')}</g>`;
    case 'barry-wavy': {
      let d = '';
      for (let i = 0; i < 4; i++) {
        const y = H * (0.18 + i * 0.22);
        d += `M0,${y} q${W / 8},-10 ${W / 4},0 t${W / 4},0 t${W / 4},0 t${W / 4},0 v${H * 0.1} q${-W / 8},10 ${-W / 4},0 t${-W / 4},0 t${-W / 4},0 t${-W / 4},0 Z `;
      }
      return `<path d="${d}" fill="${f2}"/>`;
    }
  }
  return '';
}

/** Full shield SVG string. size = width in px (height is 1.15×). */
export function armsSVG(arms, { size = 120, rim = '#e2b443', glow = false, cracked = 0 } = {}) {
  const id = 'h' + uid++;
  const W = 200, H = 230;
  const f1 = arms.field, f2 = arms.field2 || arms.field;
  const charge = ICONS[arms.charge] || '';
  const cs = arms.division === 'chief' ? 118 : 128;
  const cy = arms.division === 'chief' ? 70 : 48;
  const crackPaths = cracked ? [
    'M100,20 L92,70 L108,96 L88,140 L104,180',
    'M108,96 L150,110 L172,150',
    'M92,70 L40,60 L20,90',
    'M88,140 L50,170',
  ].slice(0, cracked).map((d) => `<path d="${d}" fill="none" stroke="#0a0806" stroke-width="5" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.5" transform="translate(1.5,1)"/>`).join('') : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -14 228 258" width="${size}" height="${size * 1.13}">
  <defs>
    <clipPath id="${id}c"><path d="${shieldPath(0, 0, W, H)}"/></clipPath>
    <linearGradient id="${id}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${lighten(rim, 0.5)}"/><stop offset=".35" stop-color="${rim}"/><stop offset=".7" stop-color="${darken(rim, 0.45)}"/><stop offset="1" stop-color="${lighten(rim, 0.2)}"/></linearGradient>
    <radialGradient id="${id}g" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".5" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>
    <filter id="${id}s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-opacity=".6"/></filter>
  </defs>
  ${glow ? `<path d="${shieldPath(-10, -10, W + 20, H + 20)}" fill="${glow}" opacity=".35" filter="url(#${id}s)"/>` : ''}
  <path d="${shieldPath(-8, -8, W + 16, H + 16)}" fill="url(#${id}r)" filter="url(#${id}s)"/>
  <path d="${shieldPath(-8, -8, W + 16, H + 16)}" fill="none" stroke="#120d08" stroke-width="3"/>
  <g clip-path="url(#${id}c)">
    <rect x="0" y="0" width="${W}" height="${H}" fill="${f1}"/>
    ${divisionSVG(arms.division, f1, f2, W, H, id)}
    <g transform="translate(${(W - cs) / 2},${cy}) scale(${cs / 512})">
      <path d="${charge}" fill="#000" opacity=".35" transform="translate(10,14)"/>
      <path d="${charge}" fill="${arms.tincture}" stroke="${darken(arms.tincture, 0.6)}" stroke-width="10"/>
    </g>
    <rect x="0" y="0" width="${W}" height="${H}" fill="url(#${id}g)"/>
    ${crackPaths}
  </g>
  <path d="${shieldPath(0, 0, W, H)}" fill="none" stroke="#120d08" stroke-width="4"/>
</svg>`;
}
