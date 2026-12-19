// The card as a DOM element: frame + art bitmaps, live text, and holographic layers.
import { CARDS, KEYWORDS } from '../data/cards.js';
import { FACTION_INFO } from '../data/factions.js';
import { artURL, frameFor, cardBackURL, dropcapSVG } from '../art/assets.js';
import { h } from './dom.js';

export function rulesHTML(text) {
  return text.replace(/\{(\w+)\}/g, (_, k) => `<b class="kw" data-kw="${k.toLowerCase()}">${k}</b>`);
}
const SUB = { unit: 'Unit', rite: 'Rite' };

export function holoKind(card, gilded) {
  if (gilded) return 'gilded';
  if (card.rarity === 'legendary') return 'legend';
  if (card.rarity === 'rare') return 'rare';
  return '';
}

/** Build a full card element. opts: { gilded, cost (override), atk, hp, cls } */
export function cardEl(id, opts = {}) {
  const c = CARDS[id];
  const fac = FACTION_INFO[c.faction] ? c.faction : 'neutral';
  const holo = holoKind(c, opts.gilded);
  const el = h('div', { class: `card fac-${fac} rar-${c.rarity} type-${c.type} ${holo ? 'holo holo-' + holo : ''} ${opts.cls || ''}`, 'data-id': id });
  const art = h('div', { class: 'c-art' });
  const frame = h('div', { class: 'c-frame' });
  el.append(art, frame);
  artURL(id).then((u) => (art.style.backgroundImage = `url(${u})`));
  frameFor(c).then((u) => (frame.style.backgroundImage = `url(${u})`));
  if (holo) el.append(h('div', { class: 'c-holo' }), h('div', { class: 'c-sparkle' }), h('div', { class: 'c-glare' }));
  el.append(h('div', { class: 'c-cost' }, String(opts.cost ?? c.cost)));
  const nm = h('div', { class: 'c-name' }, c.name);
  if (c.name.length > 24) nm.classList.add('long');
  if (c.name.length > 30) nm.classList.add('xlong');
  el.append(nm);
  el.append(h('div', { class: 'c-type' }, `${SUB[c.type]}${c.sub && c.sub !== 'Rite' ? ' — ' + c.sub : ''}`));
  const body = h('div', { class: 'c-body' });
  const txt = c.text || '';
  if (txt) {
    const rules = h('div', { class: 'c-text' });
    let html = rulesHTML(txt), letter = '';
    html = html.replace(/^((?:<[^>]+>)*)([A-Za-z])/, (_, tags, ch) => { letter = ch; return tags; });
    rules.innerHTML = `<span class="dropcap" style="background-image:url(&quot;${dropcapSVG(fac)}&quot;)">${letter}</span>` + html;
    if (txt.length > 70) rules.classList.add('dense');
    body.append(rules);
  }
  if (c.flavor) body.append(h('div', { class: 'c-flavor' + (txt ? '' : ' solo') }, c.flavor));
  el.append(body);
  if (c.type === 'unit') {
    el.append(h('div', { class: 'c-atk' + statCls(opts.atk, c.atk) }, String(opts.atk ?? c.atk)));
    el.append(h('div', { class: 'c-hp' + statCls(opts.hp, c.hp) }, String(opts.hp ?? c.hp)));
  } else el.append(h('div', { class: 'c-rite' }, 'Rite'));
  return el;
}
const statCls = (v, base) => (v == null ? '' : v > base ? ' up' : v < base ? ' down' : '');

export function cardBackEl(cls = '') {
  const el = h('div', { class: 'card card-back ' + cls });
  cardBackURL().then((u) => (el.style.backgroundImage = `url(${u})`));
  return el;
}

export function keywordsOf(id) {
  const c = CARDS[id];
  const ks = new Set(c.kw);
  for (const m of (c.text || '').matchAll(/\{(\w+)\}/g)) ks.add(m[1].toLowerCase());
  return [...ks].filter((k) => KEYWORDS[k]).map((k) => KEYWORDS[k]);
}
