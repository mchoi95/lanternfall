// Shared UI pieces: heraldic shields, toasts, banners, modals, icons.
import { h, svgEl, anim, wait } from './dom.js';
import { armsSVG } from '../art/heraldry.js';
import { ICONS } from '../art/icons.js';
import { sfx } from './sound.js';

export function armsEl(arms, opts = {}) { const d = h('div', { class: 'arms ' + (opts.cls || '') }); d.innerHTML = armsSVG(arms, opts); return d; }
export function icon(name, cls = '') { return svgEl(`<svg class="ico ${cls}" viewBox="0 0 512 512"><path d="${ICONS[name] || ''}"/></svg>`); }

export function toast(msg, ms = 2200) {
  const ov = document.getElementById('overlay');
  const t = h('div', { class: 'toast' }, msg);
  ov.append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, ms);
}
export function modal(content, { onClose, cls = '', dismiss = true } = {}) {
  const ov = document.getElementById('overlay');
  const m = h('div', { class: 'modal ' + cls });
  const inner = h('div', { class: 'modal-inner' });
  inner.append(content);
  m.append(inner);
  const close = () => { m.classList.add('out'); setTimeout(() => m.remove(), 300); onClose && onClose(); };
  if (dismiss) m.addEventListener('click', (e) => { if (e.target === m) { sfx('back'); close(); } });
  ov.append(m);
  return { el: m, close };
}
export function confirmBox(title, text, yes = 'Yes', no = 'No') {
  return new Promise((res) => {
    const body = h('div', { class: 'confirm parchment panel' }, h('h3', { class: 't-deco' }, title), h('p', {}, text));
    const row = h('div', { class: 'row-btns' });
    let m;
    row.append(h('button', { class: 'btn small', onclick: () => { sfx('back'); res(false); m.close(); } }, no), h('button', { class: 'btn small primary', onclick: () => { sfx('tap'); res(true); m.close(); } }, yes));
    body.append(row);
    m = modal(body, { onClose: () => res(false) });
  });
}
/** Rich text: *word* → rubric. */
export function richHTML(s) { return s.replace(/\*([^*]+)\*/g, '<em class="rubric">$1</em>'); }

/** Illuminated manuscript page: drop cap on the first paragraph. */
export function manuscript(paras, faction = 'neutral') {
  const d = h('div', { class: 'manuscript' });
  paras.forEach((p, i) => {
    const el = h('p', {});
    if (i === 0) {
      const first = p.replace(/^\*/, '')[0];
      const rest = p.startsWith('*') ? '*' + p.slice(2) : p.slice(1);
      el.innerHTML = `<span class="ms-initial fac-${faction}"><span>${first}</span></span>` + richHTML(rest);
    } else el.innerHTML = richHTML(p);
    d.append(el);
  });
  return d;
}
export async function banner(text, cls = '') {
  const ov = document.getElementById('overlay');
  const b = h('div', { class: 'turn-banner ' + cls }, h('div', { class: 'tb-scroll' }, h('span', {}, text)));
  ov.append(b);
  await wait(1100);
  b.classList.add('out');
  setTimeout(() => b.remove(), 500);
}
/** Round back button with a chevron. */
export function backBtn(onClick) {
  const b = h('button', { class: 'btn btn-icon back-btn-i', 'aria-label': 'Back' });
  b.append(svgEl('<svg viewBox="0 0 24 24"><path d="M15.5 4 7.5 12l8 8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'));
  b.addEventListener('click', () => { sfx('back'); onClick(); });
  return b;
}
