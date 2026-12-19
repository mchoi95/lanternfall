// Full-screen card inspection: big card with 3D tilt, holo foil, and a keyword glossary.
import { h, anim } from './dom.js';
import { cardEl, keywordsOf } from './card.js';
import { CARDS } from '../data/cards.js';
import { nudgeTilt } from './tilt.js';
import { sfx } from './sound.js';

export function inspect(id, { gilded = false, actions = [], stats = null, note = null, onClose } = {}) {
  const ov = document.getElementById('overlay');
  const wrap = h('div', { class: 'inspect' });
  const tilt = h('div', { class: 'insp-tilt' });
  const card = cardEl(id, { gilded, ...(stats || {}) });
  card.classList.add('insp-card');
  tilt.append(card);
  wrap.append(tilt);
  const kws = keywordsOf(id);
  const info = h('div', { class: 'insp-info' });
  if (note) info.append(h('div', { class: 'insp-note' }, note));
  for (const [name, desc] of kws) info.append(h('div', { class: 'insp-kw' }, h('b', {}, name), ' — ', desc));
  if (actions.length) {
    const row = h('div', { class: 'insp-actions' });
    for (const a of actions) row.append(h('button', { class: 'btn ' + (a.cls || ''), onclick: (e) => { e.stopPropagation(); close(); a.onClick && a.onClick(); } }, a.label));
    info.append(row);
  }
  wrap.append(info);
  ov.append(wrap);
  sfx('cardPickup');
  anim(tilt, [{ transform: 'translateY(40px) scale(.7) rotateX(30deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], 380);
  // drag to tilt the card in 3D
  let drag = null, rx = 0, ry = 0, raf = 0;
  const apply = () => { tilt.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg)`; raf = 0; };
  const rootTilt = () => {
    const cs = getComputedStyle(document.documentElement);
    if (!drag) { rx = -parseFloat(cs.getPropertyValue('--ty')) * 12; ry = parseFloat(cs.getPropertyValue('--tx')) * 14; apply(); }
    loop = requestAnimationFrame(rootTilt);
  };
  let loop = requestAnimationFrame(rootTilt);
  tilt.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; tilt.setPointerCapture(e.pointerId); e.stopPropagation(); });
  tilt.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = (e.clientX - drag.x) / 120, dy = (e.clientY - drag.y) / 120;
    ry = Math.max(-28, Math.min(28, dx * 28)); rx = Math.max(-24, Math.min(24, -dy * 24));
    nudgeTilt(Math.max(-1, Math.min(1, dx)), Math.max(-1, Math.min(1, dy)));
    if (!raf) raf = requestAnimationFrame(apply);
  });
  tilt.addEventListener('pointerup', () => { drag = null; });
  tilt.addEventListener('click', (e) => e.stopPropagation());
  const close = () => {
    cancelAnimationFrame(loop);
    wrap.classList.add('out');
    setTimeout(() => wrap.remove(), 260);
    onClose && onClose();
  };
  wrap.addEventListener('click', () => { sfx('back'); close(); });
  return { close };
}
