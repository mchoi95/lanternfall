import Audio from '../audio.js';
export const sfx = (n, o) => { try { Audio.sfx(n, o); } catch {} };
export const music = (t) => { try { Audio.playMusic(t); } catch {} };
export const stopMusic = (f) => { try { Audio.stopMusic(f); } catch {} };
export const audioInit = () => { try { Audio.init(); } catch {} };
export const setVolumes = (m, s) => { try { Audio.setMusicVolume(m); Audio.setSfxVolume(s); } catch {} };
export const setIgnoreSilent = (on) => { try { Audio.setIgnoreSilentSwitch(on); } catch {} };
if (typeof window !== 'undefined') window.__audio = Audio;
