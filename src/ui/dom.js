// Tiny DOM helpers.
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const wait = (ms) => new Promise((r) => setTimeout(r, ms * (window.__speed || 1)));
export const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
export function rect(el) { return el.getBoundingClientRect(); }
export function center(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }
export function anim(el, kf, opts) {
  if (!el || !el.animate) return Promise.resolve();
  const dur = typeof opts === 'number' ? opts : opts.duration;
  const o = typeof opts === 'number' ? { duration: dur } : { ...opts };
  o.duration = (o.duration || 300) * (window.__speed || 1);
  if (o.delay) o.delay *= window.__speed || 1;
  const a = el.animate(kf, { easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards', ...o });
  return a.finished.catch(() => {});
}
export function svgEl(markup) {
  const d = document.createElement('div');
  d.innerHTML = markup.trim();
  return d.firstElementChild;
}
