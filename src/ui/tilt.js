// Device tilt → CSS variables --tx, --ty (−1..1) and --tmag (0..1), smoothed. Falls back to pointer position.
const root = document.documentElement;
let tx = 0, ty = 0, gx = 0, gy = 0, base = null, enabled = true, lastOrient = 0, running = false;
let idle = 0;
function loop(t) {
  running = true;
  const now = performance.now();
  // gentle idle drift so foil still breathes when the phone is held still
  idle = now / 1000;
  const driftX = Math.sin(idle * 0.7) * 0.12, driftY = Math.cos(idle * 0.53) * 0.1;
  const targetX = enabled ? gx + (now - lastOrient > 1500 ? driftX : driftX * 0.3) : driftX;
  const targetY = enabled ? gy + (now - lastOrient > 1500 ? driftY : driftY * 0.3) : driftY;
  tx += (targetX - tx) * 0.12;
  ty += (targetY - ty) * 0.12;
  root.style.setProperty('--tx', tx.toFixed(3));
  root.style.setProperty('--ty', ty.toFixed(3));
  root.style.setProperty('--tmag', Math.min(1, Math.hypot(tx, ty) * 1.4).toFixed(3));
  requestAnimationFrame(loop);
}
function onOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  // landscape support
  const angle = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  let b = e.beta, g = e.gamma;
  if (angle === 90) [b, g] = [-g, b]; else if (angle === -90 || angle === 270) [b, g] = [g, -b];
  if (!base || Math.abs(b - base.b) > 60) base = { b, g };
  base.b += (b - base.b) * 0.004; base.g += (g - base.g) * 0.004; // slowly re-centre on how the player holds the phone
  gx = Math.max(-1, Math.min(1, (g - base.g) / 22));
  gy = Math.max(-1, Math.min(1, (b - base.b) / 22));
  lastOrient = performance.now();
}
function onPointer(e) {
  if (performance.now() - lastOrient < 2000) return;
  const r = document.getElementById('app').getBoundingClientRect();
  gx = ((e.clientX - r.left) / r.width - 0.5) * 2;
  gy = ((e.clientY - r.top) / r.height - 0.5) * 2;
}
export function initTilt() {
  if (!running) requestAnimationFrame(loop);
  window.addEventListener('deviceorientation', onOrient);
  window.addEventListener('pointermove', onPointer, { passive: true });
}
/** iOS needs a permission prompt from a user gesture. */
export async function requestTiltPermission() {
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const r = await DeviceOrientationEvent.requestPermission();
      return r === 'granted';
    }
  } catch {}
  return true;
}
export function setTiltEnabled(v) { enabled = v; }
/** Directly drive tilt (used while dragging an inspected card). */
export function nudgeTilt(x, y) { gx = x; gy = y; lastOrient = performance.now(); }
