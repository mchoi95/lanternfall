// Apply saved settings to audio, tilt and animation speed.
import { setTiltEnabled } from './tilt.js';
import { setVolumes, setIgnoreSilent } from './sound.js';
import { save } from '../save.js';
export function applySettings() {
  const s = save.settings;
  setVolumes(s.music, s.sfx);
  setTiltEnabled(s.tilt);
  setIgnoreSilent(!!s.ignoreSilent);
  window.__speed = s.reduceMotion ? 0.7 : 1 / (s.speed || 1);
  document.documentElement.classList.toggle('reduce-motion', !!s.reduceMotion);
}
