// Screen stack with cross-fades.
import { clearFX } from './fx.js';
let app, current = null;
export function initRouter(el) { app = el; }
export function go(make, ...args) {
  const prev = current;
  const scr = make(...args);
  scr.el.classList.add('screen', 'enter');
  app.insertBefore(scr.el, app.querySelector('#fx'));
  current = scr;
  if (prev) {
    prev.el.classList.add('leave');
    prev.leave && prev.leave();
    setTimeout(() => prev.el.remove(), 380);
  }
  clearFX();
  scr.enter && requestAnimationFrame(() => scr.enter());
  setTimeout(() => scr.el.classList.remove('enter'), 600);
  return scr;
}
export const currentScreen = () => current;
