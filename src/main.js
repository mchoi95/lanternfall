// Lanternfall — bootstrap.
import { initRouter, go } from './ui/router.js';
import { initFX } from './ui/fx.js';
import { initTilt } from './ui/tilt.js';
import { applySettings } from './ui/prefs.js';
import { h } from './ui/dom.js';
import { textureURL, titleArtURL } from './art/assets.js';
import { archPath } from './art/util.js';
import { installTokenVars } from './art/tokens.js';
import { audioInit } from './ui/sound.js';
import { titleScreen } from './ui/screens/title.js';

const root = document.documentElement;
const app = document.getElementById('app');
initFX(app);
app.append(h('div', { id: 'overlay' }));
initRouter(app);
installTokenVars();
root.style.setProperty('--arch-mask', `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 720 560' preserveAspectRatio='none'><path d='${archPath(0, 0, 720, 560, 0.36)}'/></svg>`)}")`);
for (const t of ['parchment', 'parchment-dark', 'stone', 'wood', 'sparkle']) textureURL(t).then((u) => root.style.setProperty('--tex-' + t, `url(${u})`));

initTilt();
applySettings();

// Audio must start from a user gesture (iOS/Chrome autoplay rules).
let audioStarted = false;
const startAudio = () => {
  if (audioStarted) return;
  audioStarted = true;
  audioInit();
  applySettings();
};
window.addEventListener('pointerdown', startAudio, { capture: true });
window.addEventListener('keydown', startAudio, { capture: true });
document.addEventListener('contextmenu', (e) => e.preventDefault());
// Prevent iOS double-tap zoom / pinch on the game surface.
document.addEventListener('gesturestart', (e) => e.preventDefault());
let lastTouch = 0;
document.addEventListener('touchend', (e) => { const n = Date.now(); if (n - lastTouch < 300 && !e.target.closest('input')) e.preventDefault(); lastTouch = n; }, { passive: false });

go(titleScreen);

// Home-screen icon (Add to Home Screen): the Lantern window, rendered once.
titleArtURL().then((u) => {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = 180;
    const x = c.getContext('2d');
    x.fillStyle = '#0b0806'; x.fillRect(0, 0, 180, 180);
    x.drawImage(img, img.width * 0.18, 0, img.width * 0.64, img.width * 0.64, 0, 0, 180, 180);
    const l = document.createElement('link'); l.rel = 'apple-touch-icon'; l.href = c.toDataURL('image/png');
    document.head.append(l);
    const f = document.createElement('link'); f.rel = 'icon'; f.href = l.href; document.head.append(f);
  };
  img.src = u;
});
