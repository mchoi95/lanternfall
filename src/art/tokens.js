// Battlefield unit tokens: lancet-window mask, rarity frames, and small keyword icons as CSS variables.
import { ICONS } from './icons.js';

// Lancet window in a 100×132 box: pointed arch over a straight-sided light.
export const LANCET = 'M5,126 Q5,129 8,129 L92,129 Q95,129 95,126 L95,50 C95,26 70,8 50,2 C30,8 5,26 5,50 Z';
const enc = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

const METALS = {
  common: ['#5a3a1c', '#c08a50', '#f0c890', '#7a4e24'],
  uncommon: ['#3a3e48', '#b8c0cc', '#f4f8ff', '#6a7080'],
  rare: ['#5a3a08', '#e0b040', '#fff2b0', '#9a6a14'],
  legendary: ['#4a2206', '#f0b830', '#fff8d0', '#c07a10'],
};

function frameSVG(rarity) {
  const [lo, mid, hi, dk] = METALS[rarity];
  const gems = rarity === 'legendary'
    ? `<circle cx="50" cy="4" r="4.2" fill="url(#gm)" stroke="${lo}" stroke-width="1"/><circle cx="12" cy="40" r="2.6" fill="url(#gm)" stroke="${lo}" stroke-width=".8"/><circle cx="88" cy="40" r="2.6" fill="url(#gm)" stroke="${lo}" stroke-width=".8"/>`
    : rarity === 'rare' ? `<circle cx="50" cy="4" r="3.4" fill="url(#gm)" stroke="${lo}" stroke-width="1"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 106 138" width="212" height="276">
<defs><linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".3" stop-color="${mid}"/><stop offset=".55" stop-color="${dk}"/><stop offset=".75" stop-color="${hi}"/><stop offset="1" stop-color="${mid}"/></linearGradient>
<radialGradient id="gm" cx=".35" cy=".3"><stop offset="0" stop-color="#ffd8e0"/><stop offset=".4" stop-color="#d0203a"/><stop offset="1" stop-color="#4a0010"/></radialGradient></defs>
<path d="${LANCET}" fill="none" stroke="#120806" stroke-width="7.5"/>
<path d="${LANCET}" fill="none" stroke="url(#m)" stroke-width="4.6"/>
<path d="${LANCET}" fill="none" stroke="${hi}" stroke-opacity=".55" stroke-width=".7" transform="translate(50 66) scale(.955) translate(-50 -66)"/>
<path d="${LANCET}" fill="none" stroke="#120806" stroke-opacity=".7" stroke-width="1.2" transform="translate(50 66) scale(.93) translate(-50 -66)"/>
${gems}</svg>`;
}

const ICON_VARS = { skull: 'skull-crossed-bones', candle: 'candle-flame', moon: 'evil-moon', banner: 'knight-banner', spark: 'sparkles', venom: 'snake', drain: 'heart-drop', fury: 'crossed-swords', bloom: 'leaf-swirl' };
const iconSVG = (name, fill = '#ffe7a8') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path fill="${fill}" d="${ICONS[name] || ICONS['sparkles']}"/></svg>`;

export function installTokenVars(root = document.documentElement) {
  const st = root.style;
  st.setProperty('--lancet-mask', enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 132" preserveAspectRatio="none"><path d="${LANCET}"/></svg>`));
  for (const r of Object.keys(METALS)) st.setProperty('--uframe-' + r, enc(frameSVG(r)));
  for (const [k, n] of Object.entries(ICON_VARS)) st.setProperty('--ic-' + k, enc(iconSVG(n)));
}
