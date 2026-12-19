/* Lanternfall audio engine: procedural music and sound effects, Web Audio API only.
 * No asset files. Plucked strings, bells, drums and textures are pre-rendered into
 * small AudioBuffers in JS (lazily and cached); sustained instruments use oscillators.
 *
 *   import Audio from './audio.js';
 *   addEventListener('pointerdown', () => Audio.init());
 *   Audio.playMusic('title'); Audio.sfx('spellCast', { faction: 'cinder' });
 *
 * Every public call is safe before init() and never throws.
 */

const BUF_SR = 32000;          // sample rate for pre-rendered instrument buffers
const TAU = Math.PI * 2;
const LOOK = 0.25;             // scheduler lookahead (s)
const TICK_MS = 40;
const MUSIC_DEF = 0.55, SFX_DEF = 0.8;
const ERRS = [];
const oops = (where, err) => { if (ERRS.length < 30) ERRS.push(where + ': ' + (err && err.message || err)); };

/* ------------------------------------------------------------------ utils */
const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0; let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gr = mulberry((Date.now() ^ 0x5bd1e995) >>> 0);
const rr = (a, b) => a + (b - a) * gr();
const pick = a => a[Math.floor(gr() * a.length)];
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }

const PCS = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const NOTE_RE = /^([A-Ga-g])([#b]*)(-?\d)$/;
function N(s) {
  if (typeof s !== 'string') return s;
  const r = NOTE_RE.exec(s); if (!r) return s;
  let acc = 0; for (const ch of r[2]) acc += ch === '#' ? 1 : -1;
  return 12 * (parseInt(r[3], 10) + 1) + PCS[r[1].toLowerCase()] + acc;
}
const MODES = {
  ionian: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11],
};
/** move a midi note `steps` scale degrees within key/mode (chromatic notes keep their offset) */
function dia(m, steps, key, mode) {
  const sc = MODES[mode] || MODES.ionian, base = m - key, o = Math.floor(base / 12), pc = base - 12 * o;
  let idx = 0; for (let i = 0; i < 7; i++) if (sc[i] <= pc) idx = i;
  const extra = pc - sc[idx], t = idx + steps, o2 = o + Math.floor(t / 7), i2 = ((t % 7) + 7) % 7;
  return key + 12 * o2 + sc[i2] + extra;
}
function remode(m, key, from, to) {
  const base = m - key, o = Math.floor(base / 12), pc = base - 12 * o, i = MODES[from].indexOf(pc);
  return i < 0 ? m : key + 12 * o + MODES[to][i];
}
const melCache = new Map();
function parseMel(str) {
  let r = melCache.get(str); if (r) return r;
  r = []; let d = 1;
  for (const tok of str.trim().split(/\s+/)) {
    if (!tok || tok === '|') continue;
    const mm = /^([~^]*)([^:]+)(?::([\d.]+))?$/.exec(tok); if (!mm) continue;
    if (mm[3]) d = parseFloat(mm[3]);
    r.push({ m: mm[2] === '-' ? null : N(mm[2]), d, orn: mm[1].includes('~'), acc: mm[1].includes('^') });
  }
  melCache.set(str, r); return r;
}

/** gain envelope: 0 -> pk (attack a), hold/decay to pk*s until t+h, exponential release r. returns end */
function env(p, t, a, h, pk, r, s = 1) {
  pk = Math.max(pk, 2e-4);
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(pk, t + a);
  const ts = t + Math.max(a + 0.001, h);
  if (s !== 1) p.exponentialRampToValueAtTime(Math.max(pk * s, 1e-4), ts); else p.setValueAtTime(pk, ts);
  p.exponentialRampToValueAtTime(1e-4, ts + r);
  return ts + r;
}

/* ------------------------------------------------- offline DSP (buffers) */
function mkArr(sec) { return new Float32Array(Math.max(1, Math.floor(sec * BUF_SR))); }
function fadeEdges(d, inS = 0.0015, outFrac = 0.12) {
  const ni = Math.floor(inS * BUF_SR), n = d.length, no = Math.floor(n * outFrac);
  for (let i = 0; i < ni && i < n; i++) d[i] *= i / ni;
  for (let i = 0; i < no; i++) d[n - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / no);
  return d;
}
function normPeak(d, pk) { let m = 0; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); if (m > 0) { const k = pk / m; for (let i = 0; i < d.length; i++) d[i] *= k; } return d; }
function dcBlock(d) { let x1 = 0, y1 = 0; for (let i = 0; i < d.length; i++) { const x = d[i], y = x - x1 + 0.997 * y1; x1 = x; y1 = y; d[i] = y; } return d; }

/** Karplus-Strong plucked string with pick-position comb, allpass fine tuning and optional double course */
function renderKS(f, sec, P, seed) {
  const R = mulberry(seed), out = mkArr(sec), n = out.length;
  const courses = P.course ? [0, P.course] : [0];
  for (const dc of courses) {
    const fr = f * Math.pow(2, dc / 1200), S = P.S;
    const Nf = BUF_SR / fr - (1 - S);
    let Ni = Math.floor(Nf - 0.1); if (Ni < 2) Ni = 2;
    const frac = Nf - Ni, C = (1 - frac) / (1 + frac);
    const t60 = P.t60 * Math.pow(220 / fr, P.t60k ?? 0.5);
    const g = Math.pow(10, -3 / (t60 * fr));
    const buf = new Float32Array(Ni); let lp = 0;
    for (let i = 0; i < Ni; i++) { lp += P.bright * ((R() * 2 - 1) - lp); buf[i] = lp; }
    const pp = Math.max(1, Math.round(P.pick * Ni)), tmp = buf.slice();
    let mean = 0; for (let i = 0; i < Ni; i++) { buf[i] = tmp[i] - tmp[(i + pp) % Ni]; mean += buf[i]; }
    mean /= Ni; let pk = 1e-9; for (let i = 0; i < Ni; i++) { buf[i] -= mean; pk = Math.max(pk, Math.abs(buf[i])); }
    const amp = (dc ? 0.8 : 1) / pk;
    let idx = 0, prev = 0, ax = 0, ay = 0;
    for (let k = 0; k < n; k++) {
      const x = buf[idx]; out[k] += x * amp;
      const lf = g * (S * x + (1 - S) * prev); prev = x;
      const ap = C * lf + ax - C * ay; ax = lf; ay = ap;
      buf[idx] = ap; if (++idx >= Ni) idx = 0;
    }
  }
  dcBlock(out); fadeEdges(out, 0.002, 0.15);
  // loudness-normalise on the first 0.3 s, then soft-clip the pick transient (lower crest factor)
  const w = Math.min(n, Math.floor(0.3 * BUF_SR)); let ss = 0; for (let i = 0; i < w; i++) ss += out[i] * out[i];
  const k = 0.2 / Math.sqrt(ss / w + 1e-12);
  for (let i = 0; i < n; i++) { const x = out[i] * k; out[i] = x > 0.5 || x < -0.5 ? Math.sign(x) * (0.5 + 0.35 * Math.tanh((Math.abs(x) - 0.5) / 0.35)) : x; }
  return out;
}
/** add damped sinusoids (modal synthesis). parts: [ratio, amp, t60, beatHz] */
function addModal(out, i0, f, parts, amp, R) {
  const n = out.length;
  for (const p of parts) {
    const fr = f * p[0]; if (fr > BUF_SR * 0.45 || fr < 20) continue;
    const reps = p[3] ? 2 : 1;
    for (let k = 0; k < reps; k++) {
      const ff = fr + (k ? p[3] : 0), w = TAU * ff / BUF_SR, r = Math.exp(Math.log(0.001) / (p[2] * BUF_SR));
      const c = Math.cos(w) * r, s = Math.sin(w) * r;
      let x = amp * p[1] * (reps === 2 ? 0.6 : 1), y = 0;
      const len = Math.min(n - i0, Math.ceil(p[2] * 1.1 * BUF_SR)), tp = Math.floor(len * 0.8);
      for (let i = 0; i < len; i++) { out[i0 + i] += i < tp ? y : y * (len - i) / (len - tp); const nx = x * c - y * s; y = x * s + y * c; x = nx; }
    }
  }
}
function addNoise(out, i0, sec, amp, tau, bright, R) {
  const len = Math.min(out.length - i0, Math.floor(sec * BUF_SR)); let lp = 0, lp2 = 0;
  for (let i = 0; i < len; i++) {
    const t = i / BUF_SR; lp += bright * ((R() * 2 - 1) - lp); lp2 += 0.05 * (lp - lp2);
    out[i0 + i] += (lp - lp2 * 0.5) * amp * Math.exp(-t / tau) * Math.min(1, 4 * (len - i) / len);
  }
}
/** sine with exponential pitch drop (drum membranes) */
function addDrop(out, i0, f0, f1, ptau, atau, amp, sec) {
  const len = Math.min(out.length - i0, Math.floor(sec * BUF_SR)); let ph = 0;
  for (let i = 0; i < len; i++) {
    const t = i / BUF_SR, f = f1 + (f0 - f1) * Math.exp(-t / ptau); ph += TAU * f / BUF_SR;
    out[i0 + i] += Math.sin(ph) * amp * Math.exp(-t / atau) * Math.min(1, i / 24, 4 * (len - i) / len);
  }
}
const BELL = [[0.5, 0.28, 7, 0.7], [1, 0.42, 5, 1.1], [1.183, 0.38, 4, 0.9], [1.506, 0.2, 3], [2, 0.7, 3.4, 1.3], [2.514, 0.3, 2.2],
  [2.662, 0.32, 2], [3.011, 0.38, 1.7], [4.166, 0.3, 1.2], [5.433, 0.22, 0.85], [6.796, 0.15, 0.6], [8.34, 0.1, 0.4], [10.1, 0.06, 0.25]];
const CHIME = [[1, 1, 2.4, 0.6], [2.0, 0.1, 1.0], [3.0, 0.5, 1.3], [4.07, 0.25, 0.6], [5.92, 0.16, 0.35], [8.9, 0.09, 0.18], [11.3, 0.05, 0.1]];
const RENDER = {
  lute: m => renderKS(mtof(m), 2.4, { t60: 1.8, S: 0.68, pick: 0.13, bright: 0.72, course: 3.5 }, m * 7 + 1),
  harp: m => renderKS(mtof(m), 2.8, { t60: 4.0, S: 0.62, pick: 0.27, bright: 0.8, t60k: 0.6 }, m * 13 + 3),
  bell(m) {
    const f = mtof(m), sec = clamp(2.2 + 3.5 * Math.sqrt(220 / f), 2.5, 5.5), d = mkArr(sec), R = mulberry(m);
    const k = Math.pow(220 / f, 0.35);
    addModal(d, 0, f, BELL.map(p => [p[0], p[1], Math.min(p[2] * k, sec * 0.9), p[3]]), 1, R);
    addNoise(d, 0, 0.02, 0.4, 0.004, 0.75, R);
    return normPeak(fadeEdges(d, 0.0005, 0.1), 0.6);
  },
  chime(m) {
    const f = mtof(m), sec = 2.6, d = mkArr(sec), R = mulberry(m + 99), k = Math.pow(523 / f, 0.3);
    addModal(d, 0, f, CHIME.map(p => [p[0], p[1], p[2] * k, p[3]]), 1, R);
    addNoise(d, 0, 0.01, 0.12, 0.002, 0.85, R);
    return normPeak(fadeEdges(d, 0.0005, 0.15), 0.6);
  },
  rbell(m) { const b = RENDER.bell(m), d = b.slice(0, Math.min(b.length, Math.floor(3.5 * BUF_SR))).reverse(); return fadeEdges(d, 0.3, 0.015); },
  drum_doum(v) {
    const d = mkArr(0.8), R = mulberry(11 + v), f = 104 * (1 + (R() - 0.5) * 0.05);
    addDrop(d, 0, f * 1.5, f, 0.025, 0.17, 0.6, 0.8); addDrop(d, 0, f * 2.4, f * 1.62, 0.02, 0.09, 0.55, 0.4);
    addDrop(d, 0, f * 3.6, f * 2.9, 0.02, 0.04, 0.2, 0.2); addNoise(d, 0, 0.05, 0.8, 0.009, 0.45, R);
    return normPeak(fadeEdges(d, 0, 0.2), 0.7);
  },
  drum_tek(v) {
    const d = mkArr(0.25), R = mulberry(21 + v), f = 430 * (1 + (R() - 0.5) * 0.08);
    addDrop(d, 0, f * 1.2, f, 0.01, 0.035, 0.5, 0.25); addDrop(d, 0, f * 2.6, f * 2.3, 0.01, 0.02, 0.2, 0.1);
    addNoise(d, 0, 0.06, 0.9, 0.011, 0.75, R);
    return normPeak(fadeEdges(d, 0, 0.25), 0.6);
  },
  drum_tabor(v) {
    const d = mkArr(0.45), R = mulberry(31 + v), f = 196 * (1 + (R() - 0.5) * 0.05);
    addDrop(d, 0, f * 1.25, f, 0.015, 0.09, 0.7, 0.45); addDrop(d, 0, f * 2.3, f * 2.1, 0.01, 0.04, 0.25, 0.2);
    addNoise(d, 0, 0.3, 0.55, 0.085, 0.9, R); addNoise(d, 0, 0.02, 0.5, 0.004, 0.6, R);
    return normPeak(fadeEdges(d, 0, 0.25), 0.65);
  },
  drum_war(v) {
    const d = mkArr(1.6), R = mulberry(41 + v), f = 70 * (1 + (R() - 0.5) * 0.06);
    addDrop(d, 0, f * 1.6, f, 0.06, 0.3, 0.45, 1.6); addDrop(d, 0, f * 2.5, f * 1.52, 0.05, 0.3, 0.7, 0.8);
    addDrop(d, 0, f * 4.2, f * 2.65, 0.03, 0.14, 0.55, 0.4); addDrop(d, 0, f * 5.9, f * 3.9, 0.02, 0.06, 0.25, 0.3); addDrop(d, 0, 700, 380, 0.01, 0.03, 0.3, 0.1);
    addNoise(d, 0, 0.12, 0.9, 0.022, 0.25, R);
    return normPeak(fadeEdges(d, 0, 0.2), 0.8);
  },
  drum_anvil(v) {
    const d = mkArr(1.8), R = mulberry(51 + v), f = 1180 * (1 + (R() - 0.5) * 0.08);
    addModal(d, 0, f, [[1, 0.8, 1.6], [1.47, 0.45, 1.3], [2.71, 0.5, 1.0], [3.86, 0.3, 0.6], [5.4, 0.2, 0.35], [0.53, 0.2, 0.5]], 1, R);
    addNoise(d, 0, 0.03, 1.2, 0.005, 0.8, R);
    return normPeak(fadeEdges(d, 0, 0.15), 0.6);
  },
  drum_zill(v) {
    const d = mkArr(1.4), R = mulberry(61 + v), f = 2350 * (1 + (R() - 0.5) * 0.06);
    addModal(d, 0, f, [[1, 0.7, 1.1, 2], [1.43, 0.5, 0.9], [2.05, 0.35, 0.7], [2.62, 0.2, 0.5]], 1, R);
    addNoise(d, 0, 0.01, 0.3, 0.002, 0.8, R);
    return normPeak(fadeEdges(d, 0, 0.2), 0.45);
  },
  drum_bubble(v) {
    const d = mkArr(0.6), R = mulberry(71 + v), nb = 1 + Math.floor(R() * 3);
    for (let b = 0; b < nb; b++) {
      const i0 = Math.floor((b ? R() * 0.35 : 0) * BUF_SR), f0 = 350 + R() * 700, dur = 0.025 + R() * 0.03;
      let ph = 0; const len = Math.floor(dur * 2.5 * BUF_SR);
      for (let i = 0; i < len && i0 + i < d.length; i++) { const t = i / BUF_SR; ph += TAU * f0 * (1 + 2.2 * t / dur) / BUF_SR; d[i0 + i] += Math.sin(ph) * Math.exp(-t / (dur * 0.6)) * (0.5 + R() * 0.02) * Math.min(1, i / 30); }
    }
    return normPeak(fadeEdges(d, 0, 0.2), 0.5);
  },
  clang(v) {
    const d = mkArr(1.2), R = mulberry(81 + v), f = [560, 690, 820][v % 3];
    addModal(d, 0, f, [[1, 1, 0.55], [1.47, 0.4, 0.45], [2.31, 0.7, 0.4], [3.87, 0.45, 0.28], [5.43, 0.3, 0.18], [7.1, 0.15, 0.1]], 1, R);
    addNoise(d, 0, 0.012, 1.6, 0.0025, 0.85, R); addNoise(d, 0, 0.15, 0.25, 0.05, 0.6, R);
    return normPeak(fadeEdges(d, 0, 0.15), 0.6);
  },
  coins(v) {
    const d = mkArr(0.9), R = mulberry(91 + v); let t = 0;
    const n = 4 + Math.floor(R() * 4);
    for (let i = 0; i < n; i++) {
      const f = 2300 + R() * 1900, a = (i ? 0.35 + R() * 0.5 : 1) * Math.pow(0.88, i);
      addModal(d, Math.floor(t * BUF_SR), f, [[1, 1, 0.16 + R() * 0.15], [1.52, 0.55, 0.12], [2.37, 0.35, 0.08], [0.62, 0.25, 0.1]], a, R);
      addNoise(d, Math.floor(t * BUF_SR), 0.006, 0.4 * a, 0.0015, 0.85, R);
      t += 0.025 + R() * 0.07;
    }
    return normPeak(fadeEdges(d, 0, 0.15), 0.6);
  },
  shatter(v) {
    const d = mkArr(1.4), R = mulberry(101 + v);
    addNoise(d, 0, 0.05, 1.3, 0.009, 0.92, R); addNoise(d, 0, 0.25, 0.35, 0.06, 0.55, R);
    for (let i = 0; i < 34; i++) {
      const t = 0.004 + Math.pow(R(), 1.8) * 1.0, f = 1700 + R() * 4300, a = Math.pow(1 - t, 1.6) * (0.25 + R() * 0.75) * 0.5;
      addModal(d, Math.floor(t * BUF_SR), f, [[1, 1, 0.05 + R() * 0.2], [2.32, 0.45, 0.06], [1.37, 0.4, 0.09]], a, R);
    }
    return normPeak(fadeEdges(d, 0, 0.15), 0.65);
  },
  crackle(v) {
    const d = mkArr(3), R = mulberry(111 + v);
    for (let i = 0; i < 95; i++) {
      const i0 = Math.floor(R() * (d.length - 400)), a = Math.pow(R(), 3) * 0.9 + 0.05;
      addNoise(d, i0, 0.006, a, 0.0007 + R() * 0.0015, 0.7 + R() * 0.25, R);
    }
    return normPeak(dcBlock(d), 0.6);
  },
  rustle(v) {
    const d = mkArr(3), R = mulberry(121 + v); let e = 0, tgt = 0, lp = 0;
    for (let i = 0; i < d.length; i++) {
      if (i % 1200 === 0) tgt = Math.pow(R(), 2);
      e += 0.0008 * (tgt - e); lp += 0.55 * ((R() * 2 - 1) - lp); d[i] = lp * e * (R() < 0.004 ? 3 : 1);
    }
    for (let i = 0; i < 60; i++) addNoise(d, Math.floor(R() * (d.length - 600)), 0.01, 0.4 * R(), 0.002, 0.8, R);
    const x = 2000; for (let i = 0; i < x; i++) { const w = i / x; d[i] = d[i] * w + d[d.length - x + i] * (1 - w); }
    return normPeak(d.subarray(0, d.length - x), 0.6);
  },
};
const PITCHED = { lute: 1, harp: 1, bell: 1, chime: 1, rbell: 1 };

/* ------------------------------------------------ instrument bus table */
const VOW = {
  a: [[730, 5, 1], [1120, 6, 0.85], [2700, 6, 0.5], [3300, 5, 0.32]],
  o: [[470, 5, 1], [820, 6, 0.7], [2600, 6, 0.32], [3200, 5, 0.2]],
  u: [[330, 5, 1], [700, 6, 0.5], [2450, 6, 0.2], [3100, 5, 0.12]],
};
/* v: voice, g: bus gain, pan, s: reverb send, f: filters [type, freq, Q, gainDb] */
const BUS = {
  lute: { v: 'lute', g: 0.55, pan: -0.28, s: 0.22, f: [['highpass', 75, 0.7], ['peaking', 230, 1.4, 3], ['peaking', 2400, 1, 2], ['lowpass', 7500, 0.7]] },
  harp: { v: 'harp', g: 0.55, pan: 0.3, s: 0.38, f: [['highpass', 70, 0.7], ['lowpass', 8000, 0.7]] },
  rec: { v: 'rec', g: 0.5, pan: 0.08, s: 0.3, f: [['peaking', 3000, 1, 2], ['lowpass', 8000, 0.7]] },
  rec2: { v: 'rec', g: 0.42, pan: -0.25, s: 0.32, f: [['lowpass', 7000, 0.7]] },
  shawm: { v: 'shawm', g: 0.6, pan: 0.05, s: 0.26, f: [['highpass', 220, 0.7], ['peaking', 1250, 1.3, 5], ['peaking', 2900, 1.5, 2], ['lowpass', 5200, 0.8]] },
  vielle: { v: 'saw2', g: 0.62, pan: 0.12, s: 0.28, f: [['highpass', 180, 0.7], ['peaking', 950, 1.4, 5], ['peaking', 2600, 1.6, 4], ['lowpass', 4800, 0.8]] },
  gurdy: { v: 'saw2', g: 0.34, pan: -0.12, s: 0.22, f: [['highpass', 140, 0.7], ['peaking', 650, 1.4, 4], ['peaking', 2100, 1.6, 5], ['lowpass', 4500, 0.7]] },
  drone: { v: 'saw2', g: 0.27, pan: 0, s: 0.32, f: [['highpass', 85, 0.7], ['lowpass', 1800, 0.6], ['peaking', 500, 1, 4]] },
  buzz: { v: 'buzz', g: 1.4, pan: -0.15, s: 0.1, f: [['bandpass', 1500, 1.3], ['lowpass', 3500, 0.7]] },
  choir: { v: 'choir', vowel: 'a', g: 1.5, pan: 0.05, s: 0.6 },
  choirO: { v: 'choir', vowel: 'o', g: 1.6, pan: -0.05, s: 0.6 },
  choirU: { v: 'choir', vowel: 'u', g: 1.9, pan: 0, s: 0.7 },
  organ: { v: 'organ', g: 0.5, pan: 0, s: 0.5, f: [['highpass', 60, 0.7], ['peaking', 2500, 1, 3], ['lowpass', 6500, 0.7]] },
  bell: { v: 'bell', g: 1.25, pan: 0.15, s: 0.5 },
  bellDeep: { v: 'bell', g: 2.0, pan: -0.1, s: 0.85, f: [['lowpass', 1100, 0.7]] },
  rbell: { v: 'rbell', g: 1.2, pan: 0.2, s: 0.8, f: [['lowpass', 2500, 0.7]] },
  chime: { v: 'chime', g: 1.0, pan: 0.32, s: 0.5 },
  glass: { v: 'glass', g: 0.8, pan: -0.15, s: 0.6 },
  brass: { v: 'brass', g: 0.66, pan: 0.05, s: 0.3, f: [['highpass', 90, 0.7], ['peaking', 1150, 1, 3], ['peaking', 2600, 1.2, 2], ['lowpass', 6000, 0.7]] },
  perc: { v: 'perc', g: 0.62, pan: 0, s: 0.16, f: [['highpass', 50, 0.7], ['lowshelf', 120, 0.7, -4]] },
  bird: { v: 'bird', g: 0.8, pan: 0.45, s: 0.45 },
  bed: { v: 'bed', g: 0.5, pan: 0, s: 0.3 },
};

/* ---------------------------------------------------------------- voices */
function pluckV(e, dst, t, m, d, v, P, kind, ring) {
  const B = e.buf(kind, m); if (!B) return;
  const c = e.ctx, rate = mtof(m) / B.f0 * Math.pow(2, rr(-4, 4) / 1200);
  const s = c.createBufferSource(); s.buffer = B.b; s.playbackRate.value = rate;
  const g = e.G(0), full = B.b.duration / rate, end = Math.min(full, Math.max(d * ring, 0.4));
  g.gain.setValueAtTime(v, t);
  if (end < full - 0.1) { g.gain.setValueAtTime(v, t + end); g.gain.exponentialRampToValueAtTime(1e-4, t + end + 0.35); e.reg(P, s, t, t + end + 0.37); }
  else e.reg(P, s, t, t + full);
  s.connect(g); g.connect(dst);
}
function bufV(e, dst, t, m, v, P, kind, rateJit = 3) {
  const B = e.buf(kind, m); if (!B) return;
  const c = e.ctx, rate = mtof(m) / B.f0 * Math.pow(2, rr(-rateJit, rateJit) / 1200);
  const s = c.createBufferSource(); s.buffer = B.b; s.playbackRate.value = rate;
  const g = e.G(0); g.gain.value = v; s.connect(g); g.connect(dst);
  e.reg(P, s, t, t + B.b.duration / rate);
}
function vib(e, P, t, end, rate, depthCents, onset, ramp, targets) {
  const c = e.ctx, l = e.osc(P, 'sine', rate, t, end), lg = e.G(0);
  lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t + onset); lg.gain.linearRampToValueAtTime(depthCents, t + onset + ramp);
  l.connect(lg); for (const x of targets) lg.connect(x.detune);
}
const V = {
  lute: (e, dst, t, m, d, v, o, P) => pluckV(e, dst, t, m, d, v, P, 'lute', 1.4),
  harp: (e, dst, t, m, d, v, o, P) => pluckV(e, dst, t, m, d, v, P, 'harp', 4),
  bell: (e, dst, t, m, d, v, o, P) => bufV(e, dst, t, m, v, P, 'bell'),
  chime: (e, dst, t, m, d, v, o, P) => bufV(e, dst, t, m, v, P, 'chime'),
  rbell: (e, dst, t, m, d, v, o, P) => bufV(e, dst, t, m, v, P, 'rbell', 0),
  perc(e, dst, t, m, d, v, o, P) {
    const B = e.buf('drum_' + m, Math.floor(gr() * 3)); if (!B) return;
    const c = e.ctx, s = c.createBufferSource(); s.buffer = B.b; s.playbackRate.value = rr(0.97, 1.03);
    const g = e.G(0); g.gain.value = v; s.connect(g); g.connect(dst); e.reg(P, s, t, t + B.b.duration);
  },
  rec(e, dst, t, m, d, v, o, P) {
    const c = e.ctx, f = mtof(m) * (1 + rr(-0.001, 0.001)), r = o?.r ?? 0.09, end = t + d + r + 0.05;
    const os = e.osc(P, e.waves.rec, f, t, end);
    os.frequency.setValueAtTime(f * 0.985, t); os.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    if (d > 0.4) vib(e, P, t, end, rr(4.8, 5.6), 11, 0.28, 0.45, [os]);
    const g = e.G(0); env(g.gain, t, o?.a ?? 0.035, d, v * 0.5, r, 0.85); os.connect(g); g.connect(dst);
    const n = e.nsrc(P, 'w', t, end), bp = e.bq('bandpass', Math.min(f * 2.5, 9000), 1.2), ng = e.G(0);
    ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(v * 0.1, t + 0.01);
    ng.gain.exponentialRampToValueAtTime(v * 0.018, t + 0.07); ng.gain.setValueAtTime(v * 0.018, t + Math.max(0.08, d));
    ng.gain.exponentialRampToValueAtTime(1e-4, t + Math.max(0.08, d) + r);
    n.connect(bp); bp.connect(ng); ng.connect(dst);
  },
  shawm(e, dst, t, m, d, v, o, P) {
    const c = e.ctx, f = mtof(m), r = 0.07, end = t + d + r + 0.05;
    const os = e.osc(P, e.waves.shawm, f, t, end);
    os.frequency.setValueAtTime(f * 0.97, t); os.frequency.exponentialRampToValueAtTime(f, t + 0.035);
    if (d > 0.35) vib(e, P, t, end, rr(5.2, 6), 8, 0.2, 0.3, [os]);
    const g = e.G(0); env(g.gain, t, 0.022, d, v * 0.5, r, 0.8); os.connect(g); g.connect(dst);
  },
  saw2(e, dst, t, m, d, v, o, P) {
    const c = e.ctx, f = mtof(m), a = o?.a ?? 0.3, r = o?.r ?? 0.5, end = t + Math.max(a, d) + r + 0.05;
    const g = e.G(0); env(g.gain, t, a, d, v * 0.3, r, o?.s ?? 1);
    const o1 = e.osc(P, 'sawtooth', f, t, end), o2 = e.osc(P, 'sawtooth', f, t, end);
    o1.detune.value = -5 + rr(-2, 2); o2.detune.value = 4 + rr(-2, 2);
    vib(e, P, t, end, rr(0.25, 0.6), 5, 0, 0.5, [o1]);
    if (d > 0.4 && o?.vib) vib(e, P, t, end, rr(5, 5.8), o.vib, 0.15, 0.3, [o1, o2]);
    o1.connect(g); o2.connect(g); g.connect(dst);
  },
  buzz(e, dst, t, m, d, v, o, P) {
    const c = e.ctx, end = t + d + 0.1, os = e.osc(P, 'sawtooth', mtof(m), t, end), am = e.osc(P, 'square', rr(38, 46), t, end);
    const amg = e.G(0), mod = e.G(0), g = e.G(0);
    amg.gain.value = 0.5; mod.gain.value = 0.5; am.connect(amg); amg.connect(mod.gain);
    env(g.gain, t, 0.008, d, v * 0.4, 0.06); os.connect(mod); mod.connect(g); g.connect(dst);
  },
  choir(e, dst, t, m, d, v, o, P) {
    const c = e.ctx, f = mtof(m), a = o?.a ?? 0.45, r = o?.r ?? 0.9, end = t + Math.max(a, d) + r + 0.05;
    const g = e.G(0); env(g.gain, t, a, d, v * 0.2, r, o?.s ?? 0.9);
    const vs = [-9, 1, 8].map(dt => { const x = e.osc(P, 'sawtooth', f, t, end); x.detune.value = dt + rr(-3, 3); x.connect(g); return x; });
    if (o?.glide) for (const x of vs) { x.frequency.setValueAtTime(f / o.glide, t); x.frequency.exponentialRampToValueAtTime(f, t + a); }
    const l = e.osc(P, 'sine', rr(4.6, 5.4), t, end), lp = e.G(0), ln = e.G(0);
    lp.gain.setValueAtTime(0, t); lp.gain.linearRampToValueAtTime(11, t + Math.min(d, a + 0.35));
    ln.gain.setValueAtTime(0, t); ln.gain.linearRampToValueAtTime(-8, t + Math.min(d, a + 0.5));
    l.connect(lp); l.connect(ln); lp.connect(vs[0].detune); lp.connect(vs[1].detune); ln.connect(vs[2].detune);
    g.connect(dst);
  },
  organ(e, dst, t, m, d, v, o, P) {
    const c = e.ctx, f = mtof(m), a = o?.a ?? 0.07, r = o?.r ?? 0.35, end = t + Math.max(a, d) + r + 0.05;
    const g = e.G(0); env(g.gain, t, a, d, v * 0.3, r);
    const o1 = e.osc(P, e.waves.organ, f, t, end), o2 = e.osc(P, e.waves.organ, f, t, end);
    o2.detune.value = 2.2; const g2 = e.G(0); g2.gain.value = 0.6;
    o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(dst);
  },
  glass(e, dst, t, m, d, v, o, P) {
    const c = e.ctx, f = mtof(m), a = o?.a ?? 0.22, r = o?.r ?? 1.4, end = t + Math.max(a, d) + r + 0.05;
    const os = e.osc(P, e.waves.glass, f, t, end), tr = e.G(0), g = e.G(0);
    const l = e.osc(P, 'sine', rr(4.2, 5.4), t, end), lg = e.G(0); lg.gain.value = 0.14;
    tr.gain.value = 0.86; l.connect(lg); lg.connect(tr.gain);
    env(g.gain, t, a, d, v * 0.4, r, 0.85); os.connect(tr); tr.connect(g); g.connect(dst);
  },
  brass(e, dst, t, m, d, v, o, P) {
    const c = e.ctx, f = mtof(m), a = 0.035, r = o?.r ?? 0.14, end = t + d + r + 0.05;
    const lp = e.bq('lowpass', f * 1.2, 1.4), g = e.G(0), fl = Math.max(f, 260);
    lp.frequency.setValueAtTime(Math.min(fl * 1.5, 12000), t);
    lp.frequency.exponentialRampToValueAtTime(Math.min(fl * (6 + 8 * v), 12000), t + 0.05);
    lp.frequency.setTargetAtTime(Math.min(fl * (3.5 + 5 * v), 12000), t + 0.07, 0.25);
    lp.frequency.setValueAtTime(Math.min(fl * (3.5 + 5 * v), 12000), t + 1.2);
    for (const dt of [-6, 6]) {
      const x = e.osc(P, 'sawtooth', f, t, end); x.detune.value = dt + rr(-2, 2);
      x.frequency.setValueAtTime(f * 0.97, t); x.frequency.exponentialRampToValueAtTime(f, t + 0.04); x.connect(lp);
    }
    env(g.gain, t, a, d, v * 0.32, r, 0.82); lp.connect(g); g.connect(dst);
  },
  bird(e, dst, t, m, d, v, o, P) {
    const c = e.ctx, g = e.G(0), n = 2 + Math.floor(gr() * 4), f0 = rr(2600, 4300);
    let tt = t; g.gain.setValueAtTime(0, t);
    const os = c.createOscillator(); os.frequency.setValueAtTime(f0, t);
    for (let i = 0; i < n; i++) {
      const sd = rr(0.04, 0.09);
      os.frequency.setValueAtTime(f0 * rr(0.9, 1.1), tt); os.frequency.exponentialRampToValueAtTime(f0 * rr(1.15, 1.5), tt + sd * 0.7);
      g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(v * 0.25, tt + 0.008); g.gain.linearRampToValueAtTime(0, tt + sd);
      tt += sd + rr(0.03, 0.12);
    }
    e.reg(P, os, t, tt + 0.05); os.connect(g); g.connect(dst);
  },
  bed(e, dst, t, kind, d, v, o, P) {
    const c = e.ctx, end = t + d + 4.2, g = e.G(0);
    v *= { wind: 1, sea: 1, fire: 1.2, leaves: 2, whisper: 2.4 }[kind] || 1;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 3); g.gain.setValueAtTime(v, t + d); g.gain.linearRampToValueAtTime(0, t + d + 4);
    const lfo = (rate, depth, param) => { const l = e.osc(P, 'sine', rate, t, end), lg = e.G(0); lg.gain.value = depth; l.connect(lg); lg.connect(param); };
    const am = (src, base, rate, depth) => { const x = e.G(0); x.gain.value = base; lfo(rate, depth, x.gain); src.connect(x); x.connect(g); };
    if (kind === 'wind') {
      const s = e.nsrc(P, 'p', t, end), bp = e.bq('bandpass', 480, 0.7); lfo(rr(0.04, 0.07), 260, bp.frequency);
      s.connect(bp); am(bp, 0.6, rr(0.09, 0.14), 0.35);
    } else if (kind === 'sea') {
      const s = e.nsrc(P, 'b', t, end), lp = e.bq('lowpass', 650, 0.6), hp = e.bq('highpass', 140, 0.6); s.connect(hp); hp.connect(lp); am(lp, 0.5, 0.085, 0.35);
      const s2 = e.nsrc(P, 'p', t, end), bp = e.bq('bandpass', 1100, 0.5), x = e.G(0); x.gain.value = 0.45;
      s2.connect(bp); bp.connect(x); am(x, 0.5, 0.085, 0.5);
    } else if (kind === 'fire') {
      const s = e.nsrc(P, 'b', t, end), lp = e.bq('lowpass', 420, 0.6), hp = e.bq('highpass', 110, 0.6); s.connect(hp); hp.connect(lp); am(lp, 0.4, 0.21, 0.25);
      const B = e.buf('crackle', 0); if (B) {
        const cs = c.createBufferSource(); cs.buffer = B.b; cs.loop = true; const hp = e.bq('highpass', 900, 0.7), l2 = e.bq('lowpass', 6000, 0.7), x = e.G(0);
        x.gain.value = 0.38; e.reg(P, cs, t, end); cs.connect(hp); hp.connect(l2); l2.connect(x); x.connect(g);
      }
    } else if (kind === 'leaves') {
      const B = e.buf('rustle', 0); if (B) {
        const cs = c.createBufferSource(); cs.buffer = B.b; cs.loop = true; const bp = e.bq('bandpass', 2600, 0.6);
        e.reg(P, cs, t, end); cs.connect(bp); am(bp, 0.5, 0.13, 0.4);
      }
    } else if (kind === 'whisper') {
      const s = e.nsrc(P, 'p', t, end), x = e.G(0); x.gain.value = 1; s.connect(x);
      [[600, 0.2], [1150, 0.13], [2500, 0.09]].forEach(([f, rt]) => { const bp = e.bq('bandpass', f, 9); lfo(rt * rr(0.8, 1.2), f * 0.25, bp.frequency); x.connect(bp); am(bp, 0.6, rt * 1.7, 0.45); });
    }
    g.connect(dst);
  },
};

/* ------------------------------------------------------------- the engine */
const ARP4 = [[0, 0, 2, 0.9], [1, 4, 1, 0.6], [2, 7, 1, 0.7], [3, 4, 1, 0.55]];
const ARP8 = [[0, 0, 2, 0.9], [0.5, 4], [1, 7], [1.5, 9], [2, 11, 1, 0.7], [2.5, 9], [3, 7], [3.5, 4, 1, 0.5]];
const ARP8B = [[0, 0, 2, 0.9], [0.5, 4], [1, 7], [1.5, 11], [2, 14, 1, 0.65], [2.5, 11], [3, 9], [3.5, 7, 1, 0.5]];
const DRUM = { D: ['doum', 1], d: ['doum', 0.6], t: ['tek', 1.1], k: ['tek', 0.55], T: ['tabor', 0.9], s: ['tabor', 0.42],
  W: ['war', 1], w: ['war', 0.6], A: ['anvil', 0.8], a: ['anvil', 0.4], z: ['zill', 0.5], b: ['bubble', 0.6] };

function makeApi(P, cyc, base) {
  const S = P.spec, spb = 60 / S.bpm, ev = [], key = S.key, md0 = S.mode;
  const R = mulberry(hashStr(P.name) ^ Math.imul(cyc + 1, 2654435761));
  const A = {
    c: cyc, R, ev, spb, r: (a = 0, b = 1) => a + (b - a) * R(), ch: arr => arr[Math.floor(R() * arr.length)],
    n(b, beat, m, dur, v = 0.7, o) { m = N(m); if (m == null) return; ev.push({ t: base + beat * spb, b, m, d: dur * spb, v, o }); },
    mel(b, str, beat, o = {}) {
      const notes = parseMel(str), md = o.remode || o.mode || md0, art = o.art ?? 0.95, v0 = o.v ?? 0.7, k2 = key + (o.tr || 0);
      let t = beat;
      for (let i = 0; i < notes.length; i++) {
        const nt = notes[i], d = nt.d * (o.st || 1);
        if (nt.m != null) {
          let m = nt.m; if (o.remode) m = remode(m, key, md0, o.remode);
          if (o.dia) m = dia(m, o.dia, key, md);
          m += (o.tr || 0) + 12 * (o.oct || 0);
          const pos = ((t % S.bar) + S.bar) % S.bar;
          const v = v0 * (pos < 0.01 ? 1.1 : 1) * (nt.acc ? 1.2 : 1) * (0.93 + 0.12 * R());
          const hum = (R() - 0.5) * 0.018 / spb;
          const nx = notes[i + 1]?.m;
          if ((nt.orn || (o.orn && d >= (o.ornMin || 1) && R() < o.orn)) && i < notes.length - 1) {
            if (nx != null && Math.abs(nx - nt.m) >= 3 && R() < 0.55) {
              const pas = dia(m, Math.sign(nx - nt.m), k2, md);
              A.n(b, t + hum, m, d / 2 * art, v, o.no); A.n(b, t + d / 2, pas, d / 2 * art, v * 0.82, o.no);
            } else {
              const g = Math.min(0.25 * d, 0.1 / spb), up = dia(m, R() < 0.8 ? 1 : -1, k2, md);
              A.n(b, t + hum, m, g, v, o.no); A.n(b, t + hum + g, up, g, v * 0.78, o.no); A.n(b, t + hum + 2 * g, m, (d - 2 * g) * art, v * 0.92, o.no);
            }
          } else A.n(b, t + hum, m, d * art, v, o.no);
        }
        t += d;
      }
      return t;
    },
    seq(b, beat, notes, step, dur, v, o) {
      notes.forEach((nn, i) => A.n(b, beat + i * step, nn, dur, v * (o?.cresc ? 0.6 + 0.4 * i / notes.length : 1) * (0.92 + 0.16 * R()), o));
      return beat + notes.length * step;
    },
    pad(b, beat, roots, bl, steps, oct, v, o) {
      const md = o?.mode || md0;
      for (let i = 0; i < roots.length;) {
        let j = i + 1; while (j < roots.length && roots[j] === roots[i]) j++;
        const r = N(roots[i]) + 12 * oct;
        steps.forEach(st => A.n(b, beat + i * bl, dia(r, st, key, md), (j - i) * bl + (o?.ov ?? 0.15), v, o));
        i = j;
      }
    },
    acc(b, beat, roots, bl, pat, v, o) {
      const md = o?.mode || md0;
      roots.forEach((rt, i) => {
        if (!rt) return; const r = N(rt) + 12 * (o?.oct || 0);
        for (const p of pat) A.n(b, beat + i * bl + p[0] + (R() - 0.5) * 0.012 / spb, dia(r, p[1], key, md), p[2] ?? 1, v * (p[3] ?? 0.6) * (0.9 + 0.2 * R()), o);
      });
    },
    drum(beat, pats, step, v, bars) {
      for (let k = 0; k < bars; k++) {
        const p = pats[k % pats.length], L = p.length;
        for (let i = 0; i < L; i++) { const d = DRUM[p[i]]; if (d) A.n('perc', beat + (k * L + i) * step + (R() - 0.5) * 0.01 / spb, d[0], 0.5, v * d[1] * (0.88 + 0.24 * R())); }
      }
    },
    bed(kind, beat, dur, v) { ev.push({ t: base + beat * spb, b: 'bed', m: kind, d: dur * spb, v }); },
    ring(b, beat, bells, step, rows, v, o) {
      const n = bells.length, row = bells.map((_, i) => i); let t = beat;
      for (let r = 0; r < rows; r++) {
        row.forEach((bi, k) => A.n(b, t + k * step + (R() - 0.5) * 0.02 / spb, bells[bi], 4, v * (k ? 0.85 + 0.15 * R() : 1.05), o));
        t += n * step + (r % 2 ? step : 0);
        for (let i = r % 2; i + 1 < n; i += 2) { const x = row[i]; row[i] = row[i + 1]; row[i + 1] = x; }
      }
      return t;
    },
  };
  return A;
}

class Player {
  constructor(e, name, spec) {
    this.e = e; this.name = name; this.spec = spec; this.buses = {}; this.live = new Set();
    this.q = []; this.qi = 0; this.cyc = 0; this.genEnd = 0; this.lastEnd = 0; this.t0 = 0;
    this.done = false; this.stopped = false; this.finished = false; this.endAt = 0;
    this.fader = e.G(0); this.send = e.G(0); this.fader.connect(e.musicIn); this.send.connect(e.musicRevIn);
  }
  start(t, fade) {
    const k = this.spec.trim ?? 1;
    for (const g of [this.fader.gain, this.send.gain]) { g.setValueAtTime(0, t); g.linearRampToValueAtTime(k, t + Math.max(0.01, fade)); }
    this.t0 = t + 0.04;
  }
  stop(now, fade) {
    if (this.stopped) return; this.stopped = true; this.q = []; this.qi = 0;
    for (const g of [this.fader.gain, this.send.gain]) {
      const cv = g.value; g.cancelScheduledValues(now); g.setValueAtTime(cv, now); g.linearRampToValueAtTime(0, now + Math.max(0.02, fade));
    }
    this.endAt = now + fade + 0.1;
  }
  kill(now) {
    if (this.endAt <= now + 0.08) return;
    for (const g of [this.fader.gain, this.send.gain]) { const cv = g.value; g.cancelScheduledValues(now); g.setValueAtTime(cv, now); g.linearRampToValueAtTime(0, now + 0.05); }
    this.endAt = now + 0.08;
  }
  dispose() {
    for (const n of this.live) { try { n.onended = null; n.stop(); } catch (_) { /* */ } try { n.disconnect(); } catch (_) { /* */ } }
    this.live.clear();
    try { this.fader.disconnect(); this.send.disconnect(); } catch (_) { /* */ }
    for (const k in this.buses) try { this.buses[k].in.disconnect(); } catch (_) { /* */ }
    this.buses = {};
  }
  bus(name) {
    let b = this.buses[name]; if (b) return b;
    const cfg = BUS[name] || BUS.rec, mr = this.spec.mix && this.spec.mix[name], mx = typeof mr === 'number' ? { g: cfg.g * mr } : (mr || {}), e = this.e;
    const inp = e.G(e.solo && !e.solo.includes(name) ? 0 : (mx.g ?? cfg.g)); let node = inp;
    if (cfg.vowel) { const fb = e.formant(mx.vowel || cfg.vowel); node.connect(fb.inp); node = fb.out; }
    for (const f of (mx.f || cfg.f || [])) { const q = e.bq(f[0], f[1], f[2], f[3]); node.connect(q); node = q; }
    if (e.ctx.createStereoPanner) { const p = e.ctx.createStereoPanner(); p.pan.value = mx.pan ?? cfg.pan; node.connect(p); node = p; }
    node.connect(this.fader); const s = e.G(mx.s ?? cfg.s); node.connect(s); s.connect(this.send);
    b = this.buses[name] = { in: inp, cfg }; return b;
  }
  gen() {
    const A = makeApi(this, this.cyc, this.genEnd);
    let beats = 0; try { beats = this.spec.gen(A) || 0; } catch (err) { oops('gen ' + this.name, err); beats = 0; }
    if (beats <= 0) { this.done = true; return; }
    this.cyc++; this.genEnd += beats * A.spb;
    const ev = A.ev.sort((a, b) => a.t - b.t);
    for (const x of ev) {
      this.lastEnd = Math.max(this.lastEnd, x.t + x.d);
      const v = (BUS[x.b] || {}).v;
      if (PITCHED[v]) this.e.warm(v, x.m); else if (v === 'perc') this.e.warm('drum_' + x.m, 0);
    }
    this.q = this.q.slice(this.qi).concat(ev); this.qi = 0;
    if (this.q.length > 1 && ev.length && this.q[0].t > ev[0].t) this.q.sort((a, b) => a.t - b.t);
    if (this.spec.loop === false) this.done = true;
  }
  tick(now, hz) {
    if (this.stopped) return;
    let guard = 0;
    while (!this.done && this.genEnd < now - this.t0 + hz + 3 && guard++ < 50) this.gen();
    while (this.qi < this.q.length) {
      const ev = this.q[this.qi]; let at = this.t0 + ev.t;
      if (at > now + hz) break;
      if (at < now - 0.25) { this.t0 += now - at; at = now; } // fell behind (timer throttled): resync, keep the music
      this.qi++;
      try {
        const b = this.bus(ev.b), fn = V[b.cfg.v];
        if (fn) fn(this.e, b.in, Math.max(at, now), ev.m, ev.d, ev.v, ev.o, this);
      } catch (err) { oops('voice ' + ev.b, err); }
    }
    if (this.qi > 300) { this.q = this.q.slice(this.qi); this.qi = 0; }
    if (this.done && this.qi >= this.q.length && now > this.t0 + this.lastEnd + 1) this.finished = true;
  }
}

class Engine {
  constructor(ctx, offline) {
    const c = this.ctx = ctx; this.off = !!offline;
    this.bufs = new Map(); this.wq = []; this.players = []; this.cur = null; this.lastSfx = {};
    this.sx = { live: new Set() }; this.duckUntil = 0;
    this.master = this.G(1); this.post = this.G(0.92);
    const L = this.lim = c.createDynamicsCompressor();
    L.threshold.value = -6; L.knee.value = 3; L.ratio.value = 20; L.attack.value = 0.002; L.release.value = 0.2;
    const hp = this.bq('highpass', 36, 0.7);
    this.master.connect(hp); hp.connect(L); L.connect(this.post); this.post.connect(c.destination);
    this.musicVol = this.G(1); this.duckG = this.G(1); this.musicIn = this.G(1); this.musicRevIn = this.G(1);
    this.musicIn.connect(this.musicVol); this.musicVol.connect(this.duckG); this.duckG.connect(this.master);
    this.sfxIn = this.G(1); this.sfxRevIn = this.G(1); this.sfxVol = this.G(1);
    this.sfxIn.connect(this.sfxVol); this.sfxVol.connect(this.master);
    this.revM = this.reverb(this.musicRevIn, this.musicIn, 3.8, 3.1, 0.75, 0.45);
    this.revS = this.reverb(this.sfxRevIn, this.sfxIn, 1.9, 1.5, 0.8, 0.5);
    this.nb = { w: this.noise('w'), p: this.noise('p'), b: this.noise('b') };
    const W = h => { const re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1); h.forEach((a, i) => { im[i + 1] = a; }); return c.createPeriodicWave(re, im); };
    this.waves = {
      rec: W([1, 0.13, 0.2, 0.04, 0.06, 0.015, 0.02, 0.008]),
      shawm: W([1, 0.75, 0.9, 0.62, 0.58, 0.42, 0.36, 0.26, 0.2, 0.14, 0.1, 0.07, 0.05, 0.035]),
      organ: W([1, 0.7, 0.42, 0.5, 0.14, 0.32, 0.05, 0.3, 0.05, 0.12, 0, 0.2, 0, 0.06, 0, 0.14]),
      glass: W([1, 0.035, 0.11, 0.012, 0.02]),
    };
    const sc = this.formant('a'); sc.out.connect(this.sfxIn); const ss = this.G(0.55); sc.out.connect(ss); ss.connect(this.sfxRevIn);
    this.sxChoir = sc.inp; sc.inp.gain.value = 1.5;
    this.setVol(MUSIC_DEF, SFX_DEF, true);
  }
  G(v) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  bq(type, f, q = 0.7, gain = 0) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (gain) b.gain.value = gain; return b; }
  reverb(inp, out, dur, t60, bright, wet) {
    const c = this.ctx, sr = c.sampleRate, n = Math.floor(sr * dur), b = c.createBuffer(2, n, sr), pre = Math.floor(sr * 0.016);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch), kd = Math.exp(-6.9 / (t60 * sr)), kb = Math.exp(-1.9 / sr); let lp = 0, ev = 1, br = bright;
      for (let i = pre; i < n; i++) {
        const t = (i - pre) / sr, a = br > 0.05 ? br : 0.05; br *= kb; ev *= kd;
        lp += a * ((Math.random() * 2 - 1) - lp);
        d[i] = lp / Math.sqrt(a / (2 - a)) * ev * (t < 0.01 ? t / 0.01 : 1) * (i > n * 0.9 ? (n - i) / (n * 0.1) : 1);
      }
      for (let k = 0; k < 14; k++) { const i = pre + Math.floor((0.004 + Math.random() * 0.075) * sr); d[i] += (Math.random() - 0.5) * 1.2 * (1 - k / 16); }
    }
    const cv = c.createConvolver(); cv.buffer = b;
    const hp = this.bq('highpass', 170, 0.6), lpf = this.bq('lowpass', 9000, 0.6), g = this.G(wet);
    inp.connect(hp); hp.connect(lpf); lpf.connect(cv); cv.connect(g); g.connect(out);
    return cv;
  }
  noise(kind) {
    const n = BUF_SR * 3, x = 3000, tmp = new Float32Array(n + x); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, br = 0;
    for (let i = 0; i < n + x; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'w') tmp[i] = w * 0.5;
      else if (kind === 'p') { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; tmp[i] = (b0 + b1 + b2 + b3 + b4 + b5 + w * 0.5362) * 0.09; }
      else { br = 0.996 * br + w * 0.06; tmp[i] = br; }
    }
    const buf = this.ctx.createBuffer(1, n, BUF_SR), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = i < x ? tmp[i] * (i / x) + tmp[n + i] * (1 - i / x) : tmp[i];
    let m = 0; for (let i = 0; i < n; i++) m += d[i]; m /= n; let pk = 0; for (let i = 0; i < n; i++) { d[i] -= m; pk = Math.max(pk, Math.abs(d[i])); }
    for (let i = 0; i < n; i++) d[i] *= 0.7 / pk;
    return buf;
  }
  formant(vowel) {
    const inp = this.G(1), sum = this.G(1), F = VOW[vowel] || VOW.a;
    for (const [f, q, g] of F) { const b = this.bq('bandpass', f, q), gg = this.G(g * Math.sqrt(q)); inp.connect(b); b.connect(gg); gg.connect(sum); }
    const lp = this.bq('lowpass', 6500, 0.5); sum.connect(lp);
    return { inp, out: lp };
  }
  buf(kind, m) {
    const q = PITCHED[kind] ? (m & ~1) : m, k = kind + ':' + q;
    let B = this.bufs.get(k); if (B) return B;
    const fn = RENDER[kind]; if (!fn) return null;
    const d = fn(q), b = this.ctx.createBuffer(1, d.length, BUF_SR);
    b.getChannelData(0).set(d);
    B = { b, f0: PITCHED[kind] ? mtof(q) : 1 }; this.bufs.set(k, B); return B;
  }
  warm(kind, m) { if (this.off) return; const q = PITCHED[kind] ? (m & ~1) : m; if (!this.bufs.has(kind + ':' + q) && RENDER[kind]) this.wq.push([kind, m]); }
  pump() { const t0 = (typeof performance !== 'undefined' ? performance.now() : 0); while (this.wq.length) { const [k, m] = this.wq.shift(); this.buf(k, m); if (typeof performance === 'undefined' || performance.now() - t0 > 6) break; } }
  reg(P, n, t, stop, off) {
    if (off) n.start(t, off); else n.start(t);
    n.stop(Math.max(t + 0.01, stop)); P.live.add(n);
    n.onended = () => { P.live.delete(n); try { n.disconnect(); } catch (_) { /* */ } };
  }
  osc(P, w, f, t, stop) { const o = this.ctx.createOscillator(); if (typeof w === 'string') o.type = w; else o.setPeriodicWave(w); o.frequency.value = f; this.reg(P, o, t, stop); return o; }
  nsrc(P, kind, t, stop, rate) {
    const s = this.ctx.createBufferSource(); s.buffer = this.nb[kind] || this.nb.w; s.loop = true; if (rate) s.playbackRate.value = rate;
    s.start(t, gr() * 2.5); s.stop(Math.max(t + 0.01, stop)); P.live.add(s);
    s.onended = () => { P.live.delete(s); try { s.disconnect(); } catch (_) { /* */ } };
    return s;
  }
  setVol(mv, sv, instant) {
    const now = this.ctx.currentTime;
    const set = (g, v) => { if (instant) g.gain.value = v; else { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(v, now, 0.08); } };
    if (mv != null) set(this.musicVol, Math.pow(clamp(mv, 0, 1) / MUSIC_DEF, 1.3));
    if (sv != null) set(this.sfxVol, Math.pow(clamp(sv, 0, 1) / SFX_DEF, 1.3));
  }
  duck(t, db, hold) {
    const g = this.duckG.gain, k = Math.pow(10, db / 20);
    g.cancelScheduledValues(t); g.setTargetAtTime(k, t, 0.06); g.setTargetAtTime(1, t + hold, 0.6);
  }
  playMusic(name, o = {}) {
    if (!own(TRACKS, name)) return; const spec = TRACKS[name];
    const cur = this.cur;
    if (cur && cur.name === name && !cur.stopped && !cur.finished) return;
    const now = this.ctx.currentTime, oneShot = spec.loop === false;
    // a track that barely started (rapid switching) leaves quickly; never keep more than 2 fading tracks
    if (cur) cur.stop(now, o.fadeOut ?? (now - cur.t0 < 1.2 ? 0.35 : oneShot ? 0.8 : 1.8));
    const fading = this.players.filter(p => p.stopped);
    for (let i = 0; i < fading.length - 2; i++) fading[i].kill(now);
    const p = new Player(this, name, spec);
    p.start(now + 0.03, o.fadeIn ?? (oneShot ? 0.05 : cur ? 2.2 : 1.0));
    this.players.push(p); this.cur = p;
    if (this.off) p.tick(now, o.horizon ?? LOOK); else this.tick();
  }
  stopMusic(fade = 1.5) { if (this.cur) { this.cur.stop(this.ctx.currentTime, fade); this.cur = null; } }
  tick() {
    const c = this.ctx; if (c.state !== 'running' && !this.off) return;
    const now = c.currentTime;
    for (let i = this.players.length - 1; i >= 0; i--) {
      const p = this.players[i];
      if (p.stopped) { if (now > p.endAt) { p.dispose(); this.players.splice(i, 1); } } else p.tick(now, LOOK);
    }
    this.pump();
  }
  sfx(name, op) {
    if (!own(SFX, name)) return; const fn = SFX[name];
    op = op || {};
    const c = this.ctx; if (!this.off && c.state !== 'running') return;
    const now = c.currentTime;
    if (!this.off) {
      const gap = SFX_GAP[name] ?? 0.03; if (now - (this.lastSfx[name] ?? -9) < gap) return; this.lastSfx[name] = now;
      if (this.sx.live.size > 260 && (name === 'hover' || name === 'tap' || name === 'cardDraw')) return;
    }
    const t = now + 0.01 + (op.delay || 0);
    const out = this.G(clamp(op.volume ?? 1, 0, 2) * (SFX_LVL[name] ?? 1)), send = this.G(SFX_REV[name] ?? 0.25);
    let node = out;
    if (op.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(op.pan, -1, 1); out.connect(p); node = p; }
    node.connect(this.sfxIn); node.connect(send); send.connect(this.sfxRevIn);
    let dur = 1;
    try { dur = fn(this, out, t, op) || 1; } catch (err) { oops('sfx ' + name, err); }
    const dk = SFX_DUCK[name]; if (dk && (typeof dk !== 'function' || dk(op))) { const [db, hold] = typeof dk === 'function' ? dk(op) : dk; this.duck(t, db, hold); }
    if (!this.off) setTimeout(() => { try { out.disconnect(); send.disconnect(); } catch (_) { /* */ } }, (dur + 0.6 + (op.delay || 0)) * 1000);
  }
  /* --- sfx helpers --- */
  nz(dst, t, dur, o = {}) {
    const s = this.nsrc(this.sx, o.c || 'w', t, t + dur + 0.05, o.rate), f = this.bq(o.ft || 'bandpass', o.f || 1000, o.q ?? 1), g = this.G(0);
    if (o.fp) { f.frequency.setValueAtTime(o.f || 1000, t); for (const [tt, ff] of o.fp) f.frequency.exponentialRampToValueAtTime(ff, t + tt); }
    else if (o.f2) { f.frequency.setValueAtTime(o.f || 1000, t); f.frequency.exponentialRampToValueAtTime(o.f2, t + (o.fd || dur)); }
    const a = o.a ?? 0.004, pk = Math.max(o.g ?? 0.3, 2e-4);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + a);
    if (o.h) g.gain.setValueAtTime(pk, t + a + o.h);
    g.gain.exponentialRampToValueAtTime(1e-4, t + Math.max(dur, a + (o.h || 0) + 0.005));
    s.connect(f); f.connect(g); g.connect(dst); return g;
  }
  tn(dst, t, f, dur, o = {}) {
    const os = this.osc(this.sx, o.w || 'sine', f, t, t + dur + 0.05), g = this.G(0);
    if (o.f2) { os.frequency.setValueAtTime(f, t); os.frequency.exponentialRampToValueAtTime(o.f2, t + (o.fd || dur)); }
    const a = o.a ?? 0.004, pk = Math.max(o.g ?? 0.2, 2e-4);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + a);
    if (o.h) g.gain.setValueAtTime(pk, t + a + o.h);
    g.gain.exponentialRampToValueAtTime(1e-4, t + Math.max(dur, a + (o.h || 0) + 0.005));
    let n = os; if (o.lp) { const l = this.bq('lowpass', o.lp, 0.7); os.connect(l); n = l; }
    n.connect(g); g.connect(dst); return os;
  }
  pb(dst, kind, m, t, o = {}) {
    const B = this.buf(kind, m); if (!B) return;
    const s = this.ctx.createBufferSource(); s.buffer = B.b;
    const rate = (PITCHED[kind] ? mtof(m) / B.f0 : 1) * (o.rate || 1); s.playbackRate.value = rate;
    const full = B.b.duration / rate, off = o.tail ? Math.max(0, full - o.tail) : 0;
    const gv = o.g ?? 0.5, g = this.G(off ? 0 : gv); let n = s;
    if (o.lp) { const l = this.bq('lowpass', o.lp, 0.7); s.connect(l); n = l; }
    if (o.hp) { const h = this.bq('highpass', o.hp, 0.7); n.connect(h); n = h; }
    n.connect(g); g.connect(dst);
    const len = o.len ? Math.min(o.len, full - off) : full - off;
    if (off) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gv, t + 0.04); }
    if (o.len) { g.gain.setValueAtTime(gv, t + Math.max(0.05, len - 0.08)); g.gain.linearRampToValueAtTime(0, t + len); }
    this.reg(this.sx, s, t, t + len, off * rate);
  }
  v(name, dst, t, m, d, vel, o) { try { V[name](this, dst, t, N(m), d, vel, o, this.sx); } catch (err) { oops('v ' + name, err); } }
  chor(t, m, d, vel, a = 0.15, r = 0.9, glide) { this.v('choir', this.sxChoir, t, m, d, vel, { a, r, glide }); }
  bell(dst, t, m, vel, lp) { const n = lp ? this.bq('lowpass', lp, 0.7) : null; if (n) n.connect(dst); this.v('bell', n || dst, t, m, 0, vel); }
  chime(dst, t, m, vel) { this.v('chime', dst, t, m, 0, vel); }
}

/* --------------------------------------------------------------- the music */
const TRACKS = {};
const T = (name, spec) => { spec.name = name; TRACKS[name] = spec; };

/* Main theme "Lanternfall" (D Dorian). a/a2 antecedent-consequent, b/b2 contrasting phrase. */
const TH = {
  a: 'D4:2 A4:2 | G4:1.5 F4:.5 E4:1 D4:1 | F4:1 G4:1 A4:1 C5:1 | B4:2 A4:2',
  a2: 'D4:2 A4:2 | D5:1.5 C5:.5 B4:1 A4:1 | G4:1 F4:1 E4:1.5 F4:.5 | E4:2 D4:2',
  b: 'F4:2 C5:2 | D5:1 C5:1 B4:1 A4:1 | G4:1 A4:1 B4:1 C5:1 | D5:4',
  b2: 'D5:1.5 E5:.5 D5:1 C5:1 | B4:1 A4:1 G4:2 | F4:1 G4:1 A4:1 G4:1 | A4:4',
};
const TH_CH = ['D3', 'D3', 'F3', 'A3', 'D3', 'G3', 'C3', 'D3', 'F3', 'G3', 'C3', 'D3', 'G3', 'E3', 'F3', 'A3'];
const THA = TH.a + ' | ' + TH.a2, THB = TH.b + ' | ' + TH.b2, THF = THA + ' | ' + THB;

T('title', {
  bpm: 66, bar: 4, key: 2, mode: 'dorian', trim: 1, mix: { choirO: 0.47, harp: 2.4, organ: 0.75, bell: 1.5 },
  gen(A) {
    const c = A.c;
    A.n('organ', 0, 'D2', 16.5, 0.45, { a: 2 }); A.n('organ', 0, 'A2', 16.5, 0.35, { a: 2.5 });
    A.n('bell', 0, 'D3', 6, 0.8); A.n('bell', 8, 'A3', 6, 0.5);
    A.n('choirO', 1, 'D3', 15, 0.5, { a: 3 }); A.n('choirO', 4, 'A3', 12, 0.42, { a: 3 });
    A.seq('harp', 12, ['D4', 'E4', 'F4', 'A4', 'B4', 'C5', 'D5', 'E5'], 0.5, 3, 0.5, { cresc: 1 });
    let s = 16;
    const lead = c % 2 ? 'chime' : 'rec';
    A.mel(lead, THF, s, { v: lead === 'rec' ? 0.8 : 0.7, orn: lead === 'rec' ? 0.12 + 0.06 * (c % 3) : 0 });
    if (lead === 'chime') A.mel('harp', THF, s, { v: 0.5, oct: -1 });
    A.pad('choirO', s, TH_CH, 4, [0, 4], 0, 0.36, { a: 1.2 });
    A.pad('organ', s, TH_CH, 4, [0], -1, 0.4, { a: 0.4 });
    A.acc('harp', s, TH_CH.slice(0, 8), 4, c % 2 ? ARP8 : ARP4, 0.42);
    A.acc('harp', s + 32, TH_CH.slice(8), 4, ARP8B, 0.42);
    s += 64;
    A.ring('bell', s, ['D5', 'C5', 'B4', 'A4', 'G4', 'F4', 'E4', 'D4'], 0.5, 3, 0.32);
    A.n('organ', s, 'D2', 16, 0.4, { a: 1 }); A.n('organ', s, 'A2', 16, 0.3, { a: 1 });
    A.n('choirO', s, 'D3', 16, 0.32, { a: 2 }); A.n('choirO', s + 2, 'A3', 14, 0.3, { a: 2 });
    A.seq('harp', s + 13, ['D4', 'F4', 'A4', 'C5', 'D5', 'F5'], 0.5, 3, 0.4, { cresc: 1 });
    s += 16;
    A.mel('choir', THF, s, { v: 0.72, orn: 0.06, art: 1, no: { a: 0.12, r: 0.45 } });
    A.mel('organ', THF, s, { v: 0.26, oct: -1, art: 1 });
    A.pad('choirO', s, TH_CH, 4, [0, 4], 0, 0.3, { a: 1 });
    A.pad('organ', s, TH_CH, 4, [0], -1, 0.38, { a: 0.4 });
    A.acc('harp', s, TH_CH, 4, ARP8, 0.4);
    A.mel(c % 2 ? 'rec2' : 'lute', THB, s + 32, { v: 0.45, dia: -3 });
    A.n('bell', s + 32, 'F3', 4, 0.35); A.n('bell', s + 48, 'G3', 4, 0.3);
    s += 64;
    A.n('choir', s, 'D4', 6, 0.55, { a: 0.3 }); A.n('choirO', s, 'A3', 7, 0.45, { a: 0.3 }); A.n('choirO', s, 'D3', 7, 0.45, { a: 0.3 });
    A.n('organ', s, 'D2', 7, 0.45); A.n('organ', s, 'A2', 7, 0.3);
    A.n('bell', s, 'D3', 6, 0.75); A.seq('harp', s, ['D3', 'A3', 'D4', 'F4', 'A4', 'D5'], 0.25, 4, 0.45);
    return s + 8;
  },
});

const MAP = {
  a: 'D4:1 G4:2 A4:1 B4:2 | C5:1 B4:1 A4:1 G4:3 | A4:1 B4:2 C5:1 D5:2 | E5:2 D5:1 B4:3',
  a2: 'D4:1 G4:2 A4:1 B4:2 | C5:1 B4:1 A4:1 G4:2 F4:1 | E4:1 G4:2 F4:1 D4:2 | G4:6',
  b: 'D5:3 A4:3 | G4:2 F4:1 E4:2 D4:1 | F4:2 G4:1 A4:2 C5:1 | B4:3 A4:3',
  b2: 'D5:3 A4:3 | D5:2 C5:1 B4:2 A4:1 | G4:2 A4:1 B4:2 A4:1 | G4:6',
};
const MAP_CA = ['G2', 'C3', 'D3', 'G2', 'G2', 'C3', 'D3', 'G2'], MAP_CB = ['D3', 'G2', 'F2', 'D3', 'D3', 'D3', 'G2', 'G2'];
const LUTE68 = [[0, 0, 3, 0.95], [1, 7, 1, 0.45], [2, 9, 1, 0.45], [3, 4, 3, 0.75], [4, 7, 1, 0.42], [5, 9, 1, 0.4]];
const LUTE68B = [[0, 0, 3, 0.95], [0.02, 4, 3, 0.5], [2, 7, 1, 0.45], [3, 4, 2, 0.7], [4, 9, 1, 0.45], [5, 7, 1, 0.42]];
const HARP68 = [[0, 0, 3, 0.9], [1, 4], [2, 7], [3, 9, 1, 0.7], [4, 7], [5, 4, 1, 0.5]];

T('map', {
  bpm: 210, bar: 6, key: 7, mode: 'mixolydian', trim: 1, mix: { lute: 1.6, rec2: 2, bed: 1.8, harp: 1.4, perc: 1.6 },
  gen(A) {
    const c = A.c, B = 6, MA = MAP.a + ' | ' + MAP.a2, MB = MAP.b + ' | ' + MAP.b2;
    A.bed('wind', 0, 36 * B, 0.28);
    for (let k = 0; k < 5; k++) A.n('bird', A.r(4, 34) * B, 0, 1, A.r(0.4, 0.9));
    A.acc('lute', 0, ['G2', 'G2'], B, LUTE68, 0.55);
    let s = 12;
    A.n('drone', s, 'G2', 48, 0.3, { a: 2 }); A.n('drone', s, 'D3', 48, 0.24, { a: 2.5 });
    A.mel('rec', MA, s, { v: 0.75, orn: 0.15 + 0.05 * (c % 2) });
    A.acc('lute', s, MAP_CA, B, LUTE68, 0.5);
    s += 48;
    A.mel('rec', MB, s, { v: 0.75, orn: 0.2 });
    A.mel(c % 2 ? 'harp' : 'rec2', MAP.b2, s + 24, { v: 0.42, dia: -2 });
    A.acc('lute', s, MAP_CB, B, LUTE68B, 0.5);
    A.n('drone', s, 'D3', 24, 0.22, { a: 2 });
    s += 48;
    A.mel('lute', MA, s, { v: 0.72, orn: 0.12 });
    A.acc('harp', s, MAP_CA, B, HARP68, 0.38, { oct: c % 2 ? 1 : 0 });
    A.mel('rec2', MAP.a2, s + 24, { v: 0.35, dia: 2 });
    A.drum(s, ['D..t.k', 'D..t.k', 'D..t.k', 'D.kt.k'], 1, 0.38, 8);
    s += 48;
    A.acc('lute', s, ['G2', 'D3'], B, LUTE68, 0.55); A.drum(s, ['D.kt.k', 'D.ktkk'], 1, 0.45, 2);
    A.seq('rec', s + 7, ['D5', 'B4', 'G4'], 1, 0.9, 0.5);
    s += 12;
    A.n('drone', s, 'G2', 48, 0.3, { a: 1 }); A.n('drone', s, 'D3', 48, 0.24, { a: 1 });
    A.mel('rec', MA, s, { v: 0.75, orn: 0.35 });
    A.mel('rec2', MA, s, { v: 0.3, dia: -2 });
    A.acc('lute', s, MAP_CA, B, LUTE68, 0.48); A.acc('harp', s, MAP_CA, B, HARP68, 0.28, { oct: 1 });
    A.drum(s, ['D..t.k', 'D..t.k', 'D..t.k', 'D.kt.k'], 1, 0.33, 8);
    return s + 48;
  },
});

/* Estampie: puncta with ouvert/clos endings (battle) and its darker Phrygian twin (boss). */
const EST = {
  b1: 'D5:2 C5:1 A4:2 G4:1 | A4:1 C5:1 D5:1 E5:2 D5:1 | C5:1 A4:1 G4:1 A4:2 G4:1',
  b2: 'F4:1 G4:1 A4:1 C5:2 A4:1 | G4:1 A4:1 G4:1 F4:2 E4:1 | D4:1 F4:1 A4:1 D5:2 C5:1',
  b3: 'D5:3 E5:3 | F5:2 E5:1 D5:2 C5:1 | D5:1 C5:1 A4:1 G4:2 A4:1',
  ou: 'G4:1 F4:1 G4:1 A4:3', cl: 'G4:1 F4:1 E4:1 D4:3',
};
const EST_CH = { b1: ['D3', 'A2', 'C3'], b2: ['F2', 'C3', 'D3'], b3: ['D3', 'F2', 'G2'] };
const LUTE_DRIVE = [[0, 0, 1, 1], [0.02, 4, 1, 0.55], [1, 7, 1, 0.5], [2, 4, 1, 0.45], [3, 0, 1, 0.85], [3.02, 4, 1, 0.5], [4, 7, 1, 0.5], [5, 9, 1, 0.42]];
function estampie(A, boss) {
  const c = A.c, B = 6, md = boss ? 'phrygian' : 'dorian', rm = boss ? 'phrygian' : null, total = 56 * B;
  A.n('gurdy', 0, 'D3', total, 0.45, { a: 0.8 }); A.n('gurdy', 0, 'A3', total, 0.36, { a: 0.8 });
  if (boss) { A.n('drone', 0, 'D2', total, 0.5, { a: 1 }); A.n('drone', 24 * B, 'Eb3', 8 * B, 0.18, { a: 3 }); }
  for (let b = 2; b < 54; b++) {
    if (b >= 26 && b < 30) continue;
    A.n('buzz', b * B, 'D4', 0.6, 0.5); A.n('buzz', b * B + 3, 'D4', 0.6, 0.42);
    if (b % 4 === 3) A.n('buzz', b * B + 5, 'D4', 0.45, 0.35);
  }
  A.drum(0, ['T.s.s.T.s.s.', 'T.s.s.T.sTss'], 0.5, 0.75, 2);
  if (boss) A.drum(0, ['W.....w.....', 'W.....w..w..'], 0.5, 0.85, 2);
  const plan = boss ? [
    { b: 'b1', lead: c % 2 ? 'shawm' : 'brass', o: { oct: c % 2 ? 0 : -1 }, two: c % 2 ? 'brass' : 'choir', to: { oct: -1, v: c % 2 ? 0.55 : 0.35, art: 1 } },
    { b: 'b2', lead: 'shawm', two: 'brass', to: { dia: -4, v: 0.5 } },
    { b: 'b3', lead: 'brass', two: 'shawm', to: { v: 0.5 } },
    'break',
    { b: 'b1', lead: 'vielle', two: 'brass', to: { oct: -1, v: 0.55 } },
    { b: 'b2', lead: 'shawm', o: { orn: 0.35 }, two: 'choir', to: { dia: -4, v: 0.3, art: 1 } },
    { b: 'b3', lead: 'brass', two: 'shawm', to: { v: 0.55, orn: 0.3 } },
  ] : [
    { b: 'b1', lead: c % 2 ? 'rec' : 'shawm', o: { orn: 0.15 }, two: c % 2 ? 'lute' : null, to: { v: 0.5, oct: -1 } },
    c % 2 ? { b: 'b2', lead: 'shawm', o: { orn: 0.25 }, two: 'rec2', to: { dia: 2, v: 0.4 } } : { b: 'b2', lead: 'rec', o: { orn: 0.2 }, two: 'shawm', to: { dia: -4, v: 0.42 } },
    { b: 'b3', lead: 'shawm', two: 'rec', to: { v: 0.45 } },
    'break',
    { b: 'b1', lead: 'vielle', o: { orn: 0.2 }, two: 'rec', to: { dia: 2, v: 0.38 } },
    { b: 'b2', lead: 'shawm', o: { orn: 0.4 } },
    { b: 'b3', lead: 'shawm', o: { orn: 0.25 }, two: 'lute', to: { v: 0.55 } },
  ];
  const FD = boss ? ['D.....D..k..', 'D..k..D..k.t'] : c % 2 ? ['D.kt.kD.kt.t', 'D..ktkD.t.kt'] : ['D..k.tD.kt.k', 'D.kt.tD.tk.t'], TB = c % 2 ? ['T.sTs.T.s.sz'] : ['T.s.s.T.s.s.'];
  const FILL = 'D.t.D.tDtDtt';
  const WAR = ['W.....w.....', 'W..w..W.....'];
  let s = 12;
  for (const p of plan) {
    if (p === 'break') {
      A.acc('lute', s, ['D3', 'C3', 'D3', 'A2'], B, LUTE_DRIVE, 0.55, { mode: md });
      A.drum(s, ['D.tkt.D.tkt.', 'D.tkt.D.tkt.', 'D.tkt.D.tkt.', FILL], 0.5, 0.8, 4);
      A.drum(s, TB, 0.5, 0.5, 4);
      if (boss) { A.drum(s, ['W..w..W..w..'], 0.5, 0.9, 4); A.n('choir', s, 'D3', 24, 0.45, { a: 2 }); A.n('choir', s, 'A3', 24, 0.38, { a: 2 }); }
      else A.mel(c % 2 ? 'vielle' : 'rec', 'A4:3 G4:1 F4:1 E4:1 | D4:6 | A4:3 C5:1 B4:1 A4:1 | G4:1 F4:1 G4:1 A4:3', s, { v: 0.6, orn: 0.3, no: c % 2 ? { a: 0.025, r: 0.08, vib: 9 } : undefined });
      A.n('perc', s + 18, 'zill', 1, 0.5);
      s += 24; continue;
    }
    const body = EST[p.b], ch = EST_CH[p.b];
    for (let k = 0; k < 2; k++) {
      const line = body + ' | ' + (k ? EST.cl : EST.ou), st = s + k * 24, o = { v: 0.72, ...(p.o || {}), remode: rm };
      A.mel(p.lead, line, st, p.lead === 'vielle' ? { ...o, no: { a: 0.025, r: 0.08, vib: 9 } } : o);
      if (p.two && (k || p.two !== 'choir')) {
        const o2 = { ...o, ...p.to, remode: rm };
        if (p.two === 'choir') o2.no = { a: 0.08, r: 0.3 };
        A.mel(p.two, line, st, o2);
      }
      A.acc('lute', st, [...ch, k ? 'D3' : 'A2'], B, LUTE_DRIVE, boss ? 0.42 : 0.5, { mode: md });
      A.drum(st, [FD[0], FD[1], FD[0], FILL], 0.5, 0.72, 4);
      A.drum(st, TB, 0.5, 0.42, 4);
      if (boss) A.drum(st, WAR, 0.5, 0.85, 4);
      if (boss && k === 0) A.n('choir', st, 'D3', 12, 0.4, { a: 0.15, r: 1.2 });
    }
    A.n('perc', s, 'zill', 1, 0.45);
    s += 48;
  }
  A.n('perc', s, boss ? 'war' : 'doum', 1, 1); A.n('perc', s, 'zill', 1, 0.6);
  A.n('lute', s, 'D3', 6, 0.7); A.n('lute', s, 'A3', 6, 0.5); A.n(boss ? 'brass' : 'shawm', s, boss ? 'D4' : 'D5', 5, 0.6);
  A.drum(s + 6, ['T.s.T.s.TsTs'], 0.5, 0.5, 1);
  return total;
}
T('battle', { bpm: 330, bar: 6, key: 2, mode: 'dorian', trim: 1, gen: A => estampie(A, false) });
T('boss', { bpm: 300, bar: 6, key: 2, mode: 'dorian', trim: 1, mix: { perc: 0.8 }, gen: A => estampie(A, true) });

T('gloam', {
  bpm: 50, bar: 4, key: 2, mode: 'locrian', trim: 1, mix: { choirU: 0.35, rbell: 2.5 },
  gen(A) {
    const B = 4, L = 32 * B;
    A.bed('whisper', 0, L, 0.55);
    A.n('drone', 0, 'D2', L, 0.55, { a: 5, r: 4 }); A.n('drone', 0, 'A2', 15 * B, 0.3, { a: 6, r: 4 });
    A.n('drone', 16 * B, 'Ab2', 16 * B, 0.32, { a: 8, r: 4 });
    const CL = [['D4', 'Eb4', 'A4'], ['C4', 'Db4', 'G4'], ['Bb3', 'B3', 'F4'], ['D4', 'Eb4', 'Ab4']];
    CL.forEach((cl, i) => cl.forEach((nn, j) => A.n('choirU', i * 8 * B + j * 2, nn, 8 * B - 2, 0.42, { a: 7, r: 5 })));
    for (let i = 0; i < 8; i++) {
      const tb = i * 4 * B + 4;
      A.n('rbell', tb - 3.5 / A.spb, i % 2 ? 'Ab3' : 'D4', 4, 0.5);
      A.n('bellDeep', tb, i % 2 ? 'Ab2' : 'D3', 6, 0.8);
    }
    A.mel('glass', THA, 8 * B, { v: 0.65, remode: 'locrian', st: 1, art: 1 });
    A.mel('choirO', 'D4:8 Ab3:8 | G3:8 Eb3:8', 8 * B, { v: 0.35, art: 1, no: { a: 3, r: 3 } });
    for (let b = 16; b < 32; b += 2) { A.n('perc', b * B, 'war', 1, 0.42); A.n('perc', b * B + 0.45, 'war', 1, 0.28); }
    A.n('choir', 24 * B, 'D3', 30, 0.45, { a: 10, r: 5 }); A.n('choir', 24 * B + 4, 'Ab3', 26, 0.4, { a: 10, r: 5 });
    A.n('choir', 26 * B, 'Eb4', 22, 0.32, { a: 9, r: 5 });
    A.mel('glass', 'D5:4 Eb5:4 | D5:2 C5:2 Ab4:4', 26 * B, { v: 0.4, art: 1 });
    return L;
  },
});

const PK = {
  a: 'C5:1 F5:1 G5:1 | A5:2 G5:1 | B5:1 A5:1 G5:1 | E5:3 | D5:1 E5:1 F5:1 | G5:2 A5:1 | G5:1 F5:1 E5:1 | F5:3',
  b: 'A5:2 B5:1 | C6:2 A5:1 | G5:1 A5:1 B5:1 | A5:3 | F5:2 G5:1 | A5:1 G5:1 F5:1 | E5:1 D5:1 E5:1 | F5:3',
};
const PK_CA = ['F2', 'F2', 'G2', 'C3', 'D3', 'C3', 'C3', 'F2'], PK_CB = ['F2', 'A2', 'G2', 'D3', 'F2', 'F2', 'C3', 'F2'];
const HARP34 = [[0, 0, 2, 0.9], [0.5, 4], [1, 7], [1.5, 9, 1, 0.7], [2, 7], [2.5, 4, 1, 0.5]];
T('packs', {
  bpm: 72, bar: 3, key: 5, mode: 'lydian', trim: 1, mix: { chime: 2, harp: 1.9, glass: 0.9 },
  gen(A) {
    const c = A.c, B = 3; let s = 0;
    const sparkle = (st, bars, dens) => {
      const sc = ['F6', 'G6', 'A6', 'C6', 'E6', 'D6', 'B5'];
      for (let i = 0; i < bars * dens; i++) A.n('chime', st + A.r(0, bars * B), A.ch(sc), 2, A.r(0.12, 0.25));
    };
    A.acc('harp', 0, ['F2', 'F2'], B, HARP34, 0.42);
    A.n('glass', 0, 'F4', 6, 0.25, { a: 2 }); A.n('glass', 0, 'C5', 6, 0.2, { a: 2.5 });
    s = 6;
    A.mel('chime', PK.a, s, { v: 0.6 });
    A.acc('harp', s, PK_CA, B, HARP34, 0.4);
    A.pad('glass', s, PK_CA, B, [0, 4], 1, 0.16, { a: 1.5, r: 2 });
    s += 24;
    A.mel('chime', PK.b, s, { v: 0.6 }); A.mel('glass', PK.b, s, { v: 0.22, oct: -1, art: 1 });
    A.acc('harp', s, PK_CB, B, HARP34, 0.4);
    A.pad('choirO', s, PK_CB, B, [0, 4], 1, 0.16, { a: 2 });
    s += 24;
    A.mel('harp', PK.a, s, { v: 0.6, oct: -1 });
    A.acc('harp', s, PK_CA, B, [[0, 0, 2, 0.9], [1, 4], [2, 7]], 0.32);
    A.pad('glass', s, PK_CA, B, [0, 4], 1, 0.14, { a: 1.5, r: 2 });
    sparkle(s, 8, 1.2);
    s += 24;
    A.mel(c % 2 ? 'glass' : 'chime', PK.b, s, { v: c % 2 ? 0.42 : 0.6, orn: 0.15, art: c % 2 ? 1 : 0.95 });
    A.acc('harp', s, PK_CB, B, HARP34, 0.4);
    A.pad('choirO', s, PK_CB, B, [0, 4], 1, 0.14, { a: 2 });
    s += 24;
    A.seq('harp', s, ['F3', 'A3', 'C4', 'E4', 'G4', 'B4', 'C5', 'E5', 'F5', 'A5'], 0.3, 3, 0.4, { cresc: 1 });
    A.n('glass', s, 'F4', 5, 0.22, { a: 1.5 }); A.n('glass', s, 'C5', 5, 0.18, { a: 2 });
    sparkle(s, 2, 2);
    return s + 6;
  },
});

T('victory', {
  bpm: 112, bar: 4, key: 2, mode: 'ionian', loop: false, trim: 1, mix: { harp: 3.2, perc: 2 },
  gen(A) {
    A.n('perc', 0, 'war', 1, 1); A.n('perc', 0, 'zill', 1, 0.5);
    A.drum(0.5, ['.s.s.sTsss.T....', 'T...s.s.TsTs....'], 0.25, 0.6, 2);
    A.mel('brass', 'D5:.5 D5:.25 D5:.25 A5:2 F#5:1 | G5:.5 F#5:.5 E5:.5 D5:.5 E5:1 A4:1 | D5:5', 0, { v: 0.82, art: 0.9 });
    A.mel('brass', 'A4:.5 A4:.25 A4:.25 D5:2 D5:1 | E5:.5 D5:.5 C#5:.5 B4:.5 C#5:1 A4:1 | F#4:5', 0, { v: 0.6, art: 0.9 });
    A.mel('brass', 'D3:1 D3:1 D3:1 A2:1 | G2:2 A2:2 | D3:5', 0, { v: 0.55, art: 0.85 });
    A.n('perc', 4, 'war', 1, 0.7); A.n('perc', 8, 'war', 1, 1); A.n('perc', 8, 'zill', 1, 0.6);
    A.seq('harp', 7.3, ['D4', 'F#4', 'A4', 'D5', 'F#5', 'A5'], 0.11, 3, 0.45, { cresc: 1 });
    A.n('bell', 8, 'D4', 6, 0.75); A.n('bell', 9, 'A4', 6, 0.4);
    A.seq('chime', 8.5, ['D6', 'C#6', 'B5', 'A5', 'G5', 'F#5', 'E5', 'D5'], 0.25, 2, 0.4);
    ['D4', 'F#4', 'A4'].forEach(nn => A.n('choir', 8, nn, 8, 0.5, { a: 0.2, r: 4 }));
    A.n('choirO', 8, 'D3', 9, 0.45, { a: 0.3, r: 4 }); A.n('organ', 8, 'D2', 9, 0.4, { a: 0.3, r: 3.5 }); A.n('organ', 8, 'A2', 9, 0.3, { a: 0.3, r: 3.5 });
    A.n('glass', 12, 'D5', 8, 0.2, { a: 2, r: 4 }); A.n('glass', 12, 'A5', 8, 0.14, { a: 2.5, r: 4 });
    return 26;
  },
});
T('defeat', {
  bpm: 63, bar: 3, key: 2, mode: 'aeolian', loop: false, trim: 1, mix: { choirO: 0.75, harp: 4.5, perc: 2 },
  gen(A) {
    A.n('bellDeep', 0, 'D3', 6, 0.8); A.n('drone', 0, 'D2', 10, 0.45, { a: 1.2, r: 3 });
    A.n('choirO', 0, 'D3', 10, 0.4, { a: 1.5, r: 3.5 }); A.n('choirO', 0.5, 'A3', 9.5, 0.36, { a: 1.5, r: 3.5 });
    A.seq('harp', 0, ['D3', 'A3', 'D4', 'F4'], 0.33, 3, 0.4);
    A.mel('rec', 'A4:1 D5:1.5 C5:.5 | Bb4:1 A4:1 G4:1 | F4:1.5 E4:.5 D4:3', 0.5, { v: 0.75, art: 1 });
    A.n('choirO', 6, 'F3', 5, 0.3, { a: 1.5, r: 3.5 });
    A.n('bellDeep', 7, 'A2', 6, 0.55); A.n('perc', 7, 'war', 1, 0.4);
    A.n('glass', 9, 'D4', 5, 0.18, { a: 2, r: 4 });
    return 16;
  },
});

/* ---- faction themes ---- */
const CON = {
  c1: 'G4:1 A4:1 B4:2 | A4:1 B4:1 C#5:1 D5:1 | B4:2 A4:2 | G4:4',
  c2: 'D5:1 E5:1 D5:1 C#5:1 | B4:1 A4:1 B4:2 | A4:1 G4:1 A4:1 B4:1 | A4:4',
  c3: 'B4:1 C#5:1 D5:2 | E5:1 D5:1 C#5:1 B4:1 | A4:1 B4:1 G4:1 A4:1 | G4:4',
};
T('concord', {
  bpm: 72, bar: 4, key: 7, mode: 'lydian', trim: 1, mix: { choir: 0.75, bell: 4, chime: 2.5 },
  gen(A) {
    const c = A.c, B = 4, verse = CON.c1 + ' | ' + CON.c2 + ' | ' + CON.c3;
    const drone = (s) => { A.n('organ', s, 'G2', 16.2, 0.4, { a: 0.8 }); A.n('organ', s, 'D3', 16.2, 0.3, { a: 1 });
      A.n('organ', s + 16, 'D3', 16.2, 0.36, { a: 0.8 }); A.n('organ', s + 16, 'A2', 16.2, 0.3, { a: 0.8 });
      A.n('organ', s + 32, 'G2', 16.2, 0.4, { a: 0.8 }); A.n('organ', s + 32, 'D3', 16.2, 0.3, { a: 1 }); };
    A.n('bell', 0, 'G3', 6, 0.75); A.n('organ', 0, 'G2', 8.2, 0.35, { a: 2 }); A.n('choirO', 2, 'G3', 6, 0.35, { a: 2 });
    let s = 8;
    drone(s);
    if (c % 2) { A.mel('organ', verse, s, { v: 0.5, art: 0.98 }); A.mel('choir', CON.c2, s + 16, { v: 0.6, oct: -1, art: 1, no: { a: 0.14, r: 0.5 } }); }
    else { A.mel('choir', verse, s, { v: 0.68, art: 1, orn: 0.05, no: { a: 0.14, r: 0.5 } }); A.mel('choirO', verse, s, { v: 0.4, oct: -1, art: 1, no: { a: 0.16, r: 0.5 } }); }
    [16, 32, 48].forEach((x, i) => A.n('chime', s + x - 4, ['G5', 'A5', 'G5'][i], 3, 0.32));
    s += 48;
    A.ring('bell', s, ['E5', 'D5', 'C#5', 'B4', 'A4', 'G4'], 0.5, 5, 0.3);
    A.n('organ', s, 'G2', 16, 0.34, { a: 1 }); A.n('choirO', s, 'D3', 16, 0.28, { a: 2 });
    s += 16;
    drone(s);
    A.mel('choir', verse, s, { v: 0.62, art: 1, no: { a: 0.14, r: 0.5 } });
    A.mel('choirO', verse, s, { v: 0.45, dia: -4, art: 1, no: { a: 0.16, r: 0.5 } });
    A.mel('organ', verse, s, { v: 0.22, oct: -1, art: 1 });
    A.n('bell', s + 16, 'D4', 4, 0.35); A.n('bell', s + 32, 'G3', 4, 0.4);
    s += 48;
    A.n('bell', s, 'G3', 6, 0.7); A.n('chime', s + 1, 'D5', 3, 0.3); A.n('chime', s + 2, 'G5', 3, 0.3);
    A.n('choir', s, 'G3', 7, 0.45, { a: 0.4, r: 2 }); A.n('choirO', s, 'D3', 7, 0.4, { a: 0.4, r: 2 }); A.n('organ', s, 'G2', 7, 0.35, { r: 1.5 });
    return s + 8;
  },
});
const THW = {
  a: 'E4:2 B4:1 A4:2 G4:1 | F#4:1 G4:1 A4:1 B4:3 | D5:2 B4:1 A4:2 F#4:1 | E4:5 -:1',
  a2: 'E4:2 B4:1 A4:2 G4:1 | F#4:1 G4:1 A4:1 B4:2 C#5:1 | D5:1 C#5:1 B4:1 A4:2 F#4:1 | E4:6',
  b: 'G4:2 A4:1 B4:2 D5:1 | E5:3 D5:3 | B4:2 A4:1 G4:2 A4:1 | B4:3 F#4:3',
  b2: 'G4:2 A4:1 B4:2 D5:1 | E5:2 F#5:1 E5:2 D5:1 | B4:1 A4:1 G4:1 F#4:2 D4:1 | E4:6',
};
const THW_A = ['E3', 'D3', 'D3', 'E3', 'E3', 'A2', 'D3', 'E3'], THW_B = ['G2', 'C3', 'G2', 'B2', 'G2', 'A2', 'D3', 'E3'];
const HARP68T = [[0, 0, 3, 0.9], [1, 4], [2, 7], [3, 9, 1, 0.7], [4, 7], [5, 4, 1, 0.5]];
T('thornwood', {
  bpm: 192, bar: 6, key: 4, mode: 'dorian', trim: 1, mix: { rec: 0.85, harp: 2, rec2: 1.4, perc: 3.2 },
  gen(A) {
    const c = A.c, B = 6, TA = THW.a + ' | ' + THW.a2, TB = THW.b + ' | ' + THW.b2;
    A.bed('leaves', 0, 228, 0.5); A.bed('wind', 0, 228, 0.16);
    for (let k = 0; k < 6; k++) A.n('bird', A.r(1, 28) * B, 0, 1, A.r(0.4, 1));
    A.acc('harp', 0, ['E3', 'E3'], B, HARP68T, 0.4);
    A.n('drone', 0, 'E2', 12, 0.25, { a: 2 });
    let s = 12;
    A.mel('rec', TA, s, { v: 0.75, orn: 0.2 });
    A.acc('harp', s, THW_A, B, HARP68T, 0.4);
    A.n('drone', s, 'E2', 48, 0.24, { a: 1 }); A.n('drone', s, 'B2', 48, 0.18, { a: 2 });
    s += 48;
    A.mel('rec', TB, s, { v: 0.75, orn: 0.2 }); A.mel('rec2', TB, s, { v: 0.36, dia: -4 });
    A.acc('harp', s, THW_B, B, HARP68T, 0.38);
    A.drum(s, ['D....kD..k..', 'D....kD..kt.'], 0.5, 0.32, 8);
    s += 48;
    A.acc('harp', s, ['E3', 'D3'], B, HARP68T, 0.42); A.drum(s, ['D.k.t.D.ktk.', 'D.k.t.DtD.t.'], 0.5, 0.45, 2);
    A.seq('rec', s + 6, ['B4', 'E5', 'D5', 'B4'], 1.5, 1.3, 0.5);
    s += 12;
    A.mel(c % 2 ? 'lute' : 'harp', TA, s, { v: 0.6 }); A.mel('rec', TA, s + 24, { v: 0.55, orn: 0.35, oct: 1 });
    A.acc('harp', s, THW_A, B, [[0, 0, 3, 0.9], [2, 4], [3, 7, 1, 0.7], [5, 4, 1, 0.5]], 0.33);
    A.n('drone', s, 'E2', 48, 0.24, { a: 1 }); A.n('drone', s, 'B2', 48, 0.18, { a: 1 });
    A.drum(s, ['D....kD..k..'], 0.5, 0.3, 8);
    s += 48;
    A.mel('rec', TB, s, { v: 0.75, orn: 0.35 }); A.acc('harp', s, THW_B, B, HARP68T, 0.4);
    A.drum(s, ['D.k..kD..k.t', 'D.k..kD.tkt.'], 0.5, 0.4, 8);
    s += 48;
    A.acc('harp', s, ['E3', 'E3'], B, [[0, 0, 3, 0.9], [1.5, 4], [3, 7, 1, 0.6]], 0.36);
    A.seq('rec', s, ['E5', 'D5', 'B4', 'A4', 'B4'], 1, 1, 0.42); A.n('rec', s + 6, 'E4', 5, 0.45);
    return s + 12;
  },
});
const CIN = {
  a: 'E4:1.5 F4:.5 G4:1 F4:1 | E4:2 B3:2 | C4:1 D4:1 E4:1 F4:1 | E4:4',
  a2: 'E4:1.5 F4:.5 G4:1 A4:1 | B4:2 C5:1 B4:1 | A4:1 G4:1 F4:1 G4:1 | E4:4',
  b: 'B4:2 C5:2 | D5:1 C5:1 B4:2 | A4:1 B4:1 C5:1 A4:1 | B4:4',
  b2: 'G4:1 A4:1 B4:1 G4:1 | F4:2 E4:1 F4:1 | G4:1 F4:1 E4:1 D4:1 | E4:4',
};
const CIN_A = ['E3', 'E3', 'C3', 'E3', 'E3', 'G3', 'D3', 'E3'], CIN_B = ['E3', 'D3', 'F3', 'E3', 'C3', 'D3', 'C3', 'E3'];
T('cinder', {
  bpm: 76, bar: 4, key: 4, mode: 'phrygian', trim: 1, mix: { choirO: 0.7, perc: 0.8 },
  gen(A) {
    const c = A.c, B = 4, CA = CIN.a + ' | ' + CIN.a2, CB = CIN.b + ' | ' + CIN.b2, L = 32 * B;
    A.bed('fire', 0, L, 0.5);
    A.n('drone', 0, 'E2', L, 0.5, { a: 3, r: 3 }); A.n('gurdy', 8, 'B2', L - 8, 0.3, { a: 3 });
    const WD = ['W...w.W.W...w...', 'W...w.W.W..ww.w.'], AN = ['....A.......a...', '............A...'];
    A.drum(0, WD, 0.25, 0.85, 2);
    let s = 8;
    A.mel('brass', CA, s, { v: 0.75, oct: -1, orn: 0.08 });
    A.pad('choirO', s, CIN_A, B, [0, 4], 0, 0.3, { a: 0.8 });
    A.drum(s, WD, 0.25, 0.8, 8); A.drum(s, AN, 0.25, 0.6, 8);
    s += 32;
    A.mel('brass', CB, s, { v: 0.75, oct: -1 }); A.mel('shawm', CB, s, { v: 0.45, orn: 0.15 });
    A.pad('choir', s, CIN_B, B, [0, 4], 0, 0.36, { a: 0.4 });
    A.drum(s, WD, 0.25, 0.85, 8); A.drum(s, AN, 0.25, 0.6, 8); A.drum(s, ['T.s.T.s.T.s.Tsss'], 0.25, 0.35, 8);
    s += 32;
    A.drum(s, ['W.w.W.w.W.w.WwWw', 'W...A...W...A.A.'], 0.25, 0.9, 2);
    A.n('choir', s, 'E3', 8, 0.4, { a: 1 }); A.n('choir', s, 'B3', 8, 0.32, { a: 1 });
    s += 8;
    A.mel('shawm', CA, s, { v: 0.62, orn: 0.25 }); A.mel('brass', CA, s, { v: 0.55, dia: -3, oct: c % 2 ? 0 : -1 });
    A.pad('choirO', s, CIN_A, B, [0, 4], 0, 0.32, { a: 0.8 });
    A.drum(s, WD, 0.25, 0.8, 8); A.drum(s, AN, 0.25, 0.6, 8);
    s += 32;
    A.n('brass', s, 'E3', 3, 0.7); A.n('brass', s, 'B3', 3, 0.5); A.n('perc', s, 'war', 1, 1); A.n('perc', s, 'anvil', 1, 0.7);
    A.drum(s + 4, ['W...w...W.w.w.w.', 'W...............'], 0.25, 0.7, 2);
    A.n('choirO', s, 'E3', 12, 0.35, { a: 1, r: 3 });
    return L;
  },
});
const DRW = {
  a: 'A4:2 C5:1 B4:1 | A4:1 G4:1 E4:2 | F4:2 E4:1 D4:1 | E4:4',
  a2: 'A4:2 C5:1 D5:1 | E5:2 D5:1 C5:1 | B4:1 A4:1 G4:1 B4:1 | A4:4',
  b: 'Bb4:2 A4:1 G4:1 | F4:2 Eb4:2 | D4:1 Eb4:1 F4:1 G4:1 | A4:4',
};
const DRW_A = ['A2', 'A2', 'F2', 'E2', 'A2', 'C3', 'G2', 'A2'], DRW_B = ['Bb2', 'Eb3', 'G2', 'A2', 'A2', 'C3', 'G2', 'A2'];
T('drowned', {
  bpm: 54, bar: 4, key: 9, mode: 'aeolian', trim: 1, mix: { choirU: 0.35, harp: 2.8, perc: 3 },
  gen(A) {
    const c = A.c, B = 4, DA = DRW.a + ' | ' + DRW.a2, DB = DRW.b + ' | ' + DRW.a2, L = 28 * B;
    A.bed('sea', 0, L, 0.6);
    for (let i = 0; i < 14; i++) A.n('perc', A.r(0, L), 'bubble', 1, A.r(0.25, 0.5));
    A.n('bellDeep', 0, 'A2', 6, 0.75); A.n('choirU', 0, 'A3', 8, 0.35, { a: 3 }); A.n('choirU', 2, 'E4', 6, 0.3, { a: 3 });
    let s = 8;
    const harpLow = (st, roots) => roots.forEach((r, i) => { A.n('harp', st + i * B, r, 4, 0.4); A.n('harp', st + i * B + 2, dia(N(r), 4, 9, 'aeolian'), 3, 0.28); });
    A.mel('glass', DA, s, { v: 0.62, art: 1, orn: 0.06 });
    A.pad('choirU', s, DRW_A, B, [0, 4], 1, 0.3, { a: 2, r: 2 });
    harpLow(s, DRW_A);
    A.n('bellDeep', s + 16, 'E3', 6, 0.5);
    s += 32;
    A.mel('choirO', DB, s, { v: 0.5, art: 1, no: { a: 0.35, r: 0.8 } });
    A.mel('glass', DB, s + 16, { v: 0.3, oct: 1, art: 1 });
    A.pad('choirU', s, DRW_B, B, [0, 4], 1, 0.28, { a: 2, r: 2 });
    A.n('drone', s, 'A1', 32, 0.4, { a: 4, r: 3 });
    A.n('bellDeep', s, 'Bb2', 6, 0.55); A.n('bellDeep', s + 16, 'A2', 6, 0.6);
    s += 32;
    A.n('bellDeep', s, 'A2', 6, 0.7); A.n('rbell', s + 8 - 3.5 / A.spb, 'E4', 4, 0.4); A.n('bell', s + 8, 'E4', 4, 0.3);
    A.n('choirU', s, 'A3', 8, 0.32, { a: 3 }); A.n('choirU', s + 1, 'E4', 7, 0.26, { a: 3 });
    s += 8;
    A.mel('glass', DA, s, { v: 0.6, art: 1, orn: 0.15, oct: c % 2 ? 1 : 0 });
    A.mel('harp', DA, s + 16, { v: 0.4, oct: -1 });
    A.pad('choirU', s, DRW_A, B, [0, 4], 1, 0.28, { a: 2, r: 2 });
    harpLow(s, DRW_A.slice(0, 4));
    A.n('bellDeep', s, 'A2', 6, 0.55);
    return s + 32;
  },
});

/* ------------------------------------------------------------------- sfx */
const SFX_GAP = { hover: 0.05, tap: 0.025, cardDraw: 0.04, coin: 0.05, packShake: 0.12 };
const SFX_LVL = { summon: 0.75, spellImpact: 0.85, heal: 0.85, packOpen: 0.85, victory: 0.85, legendaryGlow: 0.85 };
const SFX_REV = { tap: 0.04, back: 0.04, hover: 0.03, pageTurn: 0.1, cardDraw: 0.08, cardPickup: 0.06, cardPlace: 0.12, cardFlip: 0.08,
  summon: 0.45, spellCast: 0.55, spellImpact: 0.4, attackSwing: 0.15, hit: 0.18, liegeHit: 0.25, wardBreak: 0.45, heal: 0.55, buff: 0.45,
  debuff: 0.4, death: 0.35, freeze: 0.5, candleLight: 0.25, turnStart: 0.45, enemyTurn: 0.45, endTurn: 0.12, deny: 0.06, coin: 0.25,
  victory: 0.55, defeat: 0.55, packShake: 0.1, sealCrack: 0.15, packOpen: 0.55, cardReveal: 0.5, rareGlow: 0.55, legendaryGlow: 0.6,
  fatigue: 0.6, gloam: 0.7 };
const SFX_DUCK = { victory: [-4, 2.5], defeat: [-4, 2.5], packOpen: [-2.5, 1.2], legendaryGlow: [-3, 1.5], gloam: [-3, 2.5],
  cardReveal: op => (op.rarity === 'legendary' ? [-4, 3.2] : op.rarity === 'rare' ? [-2, 1.2] : null) };
const FK = { /* faction keys for sfx: tonic midi, mode, scale used for arpeggios */
  concord: [62, 'lydian'], thornwood: [64, 'dorian'], cinder: [64, 'phrygian'], drowned: [69, 'aeolian'], gloam: [62, 'locrian'],
};
const fscale = (f, startDeg, n, step = 1, oct = 0) => { const [k, md] = FK[f] || FK.concord; const out = []; for (let i = 0; i < n; i++) out.push(dia(k + 12 * oct, startDeg + i * step, k % 12, md)); return out; };
const fac = op => (FK[op?.faction] ? op.faction : 'concord');
const sub = (e, o, k) => { const g = e.G(k); g.connect(o); return g; };

function swell(e, o, t, dur, f1, f2, g, q = 3, c = 'p') { e.nz(o, t, dur, { f: f1, f2, fd: dur * 0.85, q, g, a: dur * 0.75, c }); }
function shimmer(e, o, t, dur, f, g, rate = 9) {
  const os = e.tn(o, t, f, dur, { g, a: dur * 0.4 }), os2 = e.tn(o, t, f * 1.5, dur, { g: g * 0.6, a: dur * 0.5 });
  const l = e.osc(e.sx, 'sine', rate, t, t + dur + 0.05), lg = e.G(f * 0.012); l.connect(lg); lg.connect(os.frequency); lg.connect(os2.frequency);
}
const SFX = {
  tap(e, o, t) { const p = rr(0.93, 1.07); e.nz(o, t, 0.03, { f: 2600 * p, q: 1.4, g: 0.22, a: 0.0015 }); e.tn(o, t, 880 * p, 0.06, { f2: 600 * p, g: 0.16, a: 0.002 }); return 0.1; },
  back(e, o, t) { const p = rr(0.94, 1.06); e.nz(o, t, 0.035, { f: 1800 * p, q: 1.2, g: 0.2, a: 0.002 }); e.tn(o, t, 640 * p, 0.07, { f2: 430 * p, g: 0.15 }); e.tn(o, t + 0.055, 500 * p, 0.08, { f2: 340 * p, g: 0.1 }); return 0.15; },
  hover(e, o, t) { e.nz(o, t, 0.05, { ft: 'bandpass', f: 3600 * rr(0.9, 1.1), q: 0.8, g: 0.05, a: 0.015 }); e.tn(o, t, 1500 * rr(0.95, 1.05), 0.04, { g: 0.012, a: 0.01 }); return 0.07; },
  pageTurn(e, o, t) {
    const n = 4 + Math.floor(gr() * 3); let tt = t;
    for (let i = 0; i < n; i++) { e.nz(o, tt, rr(0.04, 0.09), { f: rr(1500, 3800), q: rr(0.8, 2), g: rr(0.12, 0.26), a: 0.006 }); tt += rr(0.025, 0.06); }
    e.nz(o, t, 0.34, { f: 800, f2: 2600, q: 0.6, g: 0.24, a: 0.1, c: 'p' });
    e.nz(o, t + 0.27, 0.09, { ft: 'lowpass', f: 700, q: 0.7, g: 0.4, a: 0.004, c: 'p' });
    return 0.45;
  },
  cardDraw(e, o, t) { const p = rr(0.88, 1.12); e.nz(o, t, 0.22, { f: 700 * p, f2: 2800 * p, q: 0.8, g: 0.6, a: 0.07, c: 'p' }); e.nz(o, t + 0.02, 0.15, { ft: 'highpass', f: 4000, q: 0.5, g: 0.05, a: 0.06 }); e.nz(o, t + 0.17, 0.05, { ft: 'lowpass', f: 900, g: 0.25, a: 0.005, c: 'p' }); return 0.3; },
  cardPickup(e, o, t) { const p = rr(0.9, 1.1); e.nz(o, t, 0.11, { f: 1200 * p, f2: 2600 * p, q: 0.8, g: 0.75, a: 0.03, c: 'p' }); e.tn(o, t, 1100 * p, 0.05, { g: 0.05, f2: 1400 * p }); return 0.2; },
  cardPlace(e, o, t) {
    const p = rr(0.92, 1.08); e.tn(o, t, 160 * p, 0.17, { f2: 75, g: 0.45, a: 0.002 }); e.tn(o, t, 420 * p, 0.06, { f2: 260, g: 0.12, a: 0.001 });
    e.nz(o, t, 0.07, { ft: 'lowpass', f: 1500 * p, q: 0.7, g: 0.32, a: 0.001, c: 'p' }); e.nz(o, t, 0.012, { ft: 'highpass', f: 3000, g: 0.1, a: 0.0005 }); return 0.25;
  },
  cardFlip(e, o, t) { const p = rr(0.9, 1.1); e.nz(o, t, 0.05, { f: 2600 * p, q: 1.2, g: 0.33, a: 0.008 }); e.nz(o, t + 0.06, 0.05, { f: 2000 * p, q: 1.2, g: 0.27, a: 0.008 }); e.tn(o, t + 0.065, 700 * p, 0.04, { g: 0.05, f2: 500 * p }); return 0.15; },
  summon(e, o, t, op) {
    const f = fac(op), p = rr(0.97, 1.03); o = sub(e, o, { concord: 0.85, thornwood: 1.35, cinder: 1.7, drowned: 1.8, gloam: 1.6 }[f]);
    e.tn(o, t, 130 * p, 0.35, { f2: 60, g: 0.35, a: 0.004 }); e.nz(o, t, 0.12, { ft: 'lowpass', f: 900, g: 0.2, a: 0.002, c: 'p' });
    if (f === 'concord') {
      e.chime(o, t + 0.02, pick([74, 76, 78]), 0.45); e.bell(o, t, 62, 0.3);
      [62, 69, 74, 78].forEach((m, i) => e.chor(t + 0.03 * i, m, 0.35, 0.42, 0.12, 0.9));
      swell(e, o, t, 0.5, 2000, 7000, 0.04, 1);
    } else if (f === 'thornwood') {
      e.pb(o, 'drum_tek', 0, t, { g: 0.5, rate: rr(0.75, 0.85) }); e.pb(o, 'drum_tek', 1, t + 0.09, { g: 0.35, rate: rr(1.0, 1.1) });
      e.pb(o, 'rustle', 0, t + 0.03, { g: 0.6, hp: 1500, len: 0.6 });
      const m = pick([76, 79, 83]); e.v('rec', o, t + 0.12, m + 2, 0.05, 0.45); e.v('rec', o, t + 0.17, m, 0.45, 0.5);
      e.v('harp', o, t + 0.05, 52, 1, 0.5);
    } else if (f === 'cinder') {
      e.nz(o, t, 0.7, { ft: 'lowpass', f: 250, fp: [[0.25, 2200], [0.7, 400]], q: 1.2, g: 0.5, a: 0.2, c: 'b' });
      e.pb(o, 'crackle', 0, t + 0.05, { g: 0.4, hp: 1200, len: 0.7 });
      e.pb(o, 'drum_anvil', Math.floor(gr() * 3), t + 0.22, { g: 0.32, rate: rr(0.9, 1.05) });
      e.v('brass', o, t + 0.05, 40, 0.35, 0.55);
    } else {
      e.nz(o, t, 0.4, { f: 1200, fp: [[0.06, 3500], [0.4, 600]], q: 1, g: 0.3, a: 0.01 });
      for (let i = 0; i < 5; i++) e.pb(o, 'drum_bubble', i % 3, t + 0.08 + i * rr(0.05, 0.1), { g: 0.25, rate: rr(0.8, 1.4) });
      e.v('glass', o, t + 0.05, pick([69, 72, 76]), 0.4, 0.6, { a: 0.08, r: 0.9 });
    }
    return 1.4;
  },
  spellCast(e, o, t, op) {
    const f = fac(op); o = sub(e, o, f === 'gloam' ? 1.4 : 1); const notes = fscale(f, 0, 6, 1, f === 'cinder' ? -1 : 0);
    swell(e, o, t, 1.0, 300, 5200, 0.12, 4);
    shimmer(e, o, t + 0.1, 0.9, f === 'cinder' ? 880 : 1760, 0.02, 11);
    if (f === 'concord') {
      notes.forEach((m, i) => e.chime(o, t + i * 0.1, m + 12, 0.18 + i * 0.04));
      [62, 69, 74, 78].forEach((m, i) => e.chor(t + 0.05 * i, m, 0.75, 0.42, 0.6, 1.0));
      e.bell(o, t + 0.78, 74, 0.35);
    } else if (f === 'thornwood') {
      notes.concat(fscale(f, 6, 4)).forEach((m, i) => e.v('harp', o, t + i * 0.06, m, 1, 0.3 + i * 0.02));
      e.pb(o, 'rustle', 1, t, { g: 0.6, hp: 1800, len: 1.0 });
      e.v('rec', o, t + 0.62, 83, 0.06, 0.45); e.v('rec', o, t + 0.68, 81, 0.06, 0.45); e.v('rec', o, t + 0.74, 83, 0.5, 0.55);
      e.pb(o, 'drum_tek', 2, t + 0.8, { g: 0.4, rate: 0.8 });
    } else if (f === 'cinder') {
      e.nz(o, t, 1.0, { ft: 'lowpass', f: 250, f2: 3500, fd: 0.85, q: 1.2, g: 1.4, a: 0.7, c: 'p' });
      e.pb(o, 'crackle', 1, t, { g: 0.8, hp: 1200, lp: 7000, len: 1.1 });
      e.tn(o, t, 82, 1.0, { w: 'sawtooth', f2: 164, fd: 0.8, g: 0.3, a: 0.5, lp: 1400 }); e.tn(o, t, 123, 1.0, { w: 'sawtooth', f2: 246, fd: 0.8, g: 0.18, a: 0.6, lp: 1600 });
      e.v('brass', o, t + 0.75, 52, 0.35, 0.6); e.v('brass', o, t + 0.75, 59, 0.35, 0.45);
      e.pb(o, 'drum_anvil', 1, t + 0.8, { g: 0.35 });
    } else if (f === 'drowned') {
      [69, 72, 76, 81].forEach((m, i) => e.v('glass', o, t + i * 0.16, m, 0.5, 0.5, { a: 0.1, r: 1.0 }));
      e.nz(o, t, 1.0, { f: 400, fp: [[0.3, 1600], [0.6, 700], [1.0, 2400]], q: 3, g: 0.2, a: 0.4, c: 'p' });
      for (let i = 0; i < 4; i++) e.pb(o, 'drum_bubble', i % 3, t + 0.1 + i * 0.18, { g: 0.22, rate: 1 + i * 0.2 });
      [57, 64, 69].forEach((m, i) => e.chor(t + 0.5 + i * 0.05, m, 0.4, 0.35, 0.3, 1.0));
    } else {
      e.pb(o, 'rbell', 50, t, { g: 0.7, tail: 1.0 }); [50, 51, 56].forEach(m => e.chor(t, m, 0.8, 0.5, 0.7, 1.0));
    }
    return 2;
  },
  spellImpact(e, o, t, op) {
    const f = fac(op); o = sub(e, o, { concord: 1, thornwood: 1.4, cinder: 1.35, drowned: 1.3, gloam: 1.2 }[f]);
    e.tn(o, t, 95, 0.55, { f2: 40, g: 0.5, a: 0.003 }); e.nz(o, t, 0.4, { ft: 'lowpass', f: 3000, f2: 300, q: 0.8, g: 0.35, a: 0.002, c: 'p' });
    if (f === 'concord') { e.bell(o, t, pick([69, 74]), 0.45); e.nz(o, t, 0.3, { ft: 'highpass', f: 5000, g: 0.06, a: 0.002 }); [62, 66, 69].forEach(m => e.chor(t, m + 12, 0.15, 0.45, 0.02, 0.6)); }
    else if (f === 'thornwood') { e.pb(o, 'drum_tek', 0, t, { g: 0.6, rate: 0.6 }); e.pb(o, 'drum_doum', 0, t, { g: 0.5 }); e.pb(o, 'rustle', 2, t, { g: 0.7, hp: 1200, len: 0.5 }); }
    else if (f === 'cinder') { e.nz(o, t, 0.9, { ft: 'lowpass', f: 3500, f2: 200, q: 0.7, g: 0.6, a: 0.003, c: 'p' }); e.pb(o, 'crackle', 2, t, { g: 0.5, hp: 1000, len: 0.8 }); e.pb(o, 'drum_war', 0, t, { g: 0.5 }); }
    else if (f === 'drowned') { e.nz(o, t, 0.5, { f: 1500, f2: 400, q: 0.7, g: 0.35, a: 0.003 }); e.nz(o, t, 0.3, { ft: 'highpass', f: 3000, f2: 1200, g: 0.1, a: 0.005 }); for (let i = 0; i < 4; i++) e.pb(o, 'drum_bubble', i % 3, t + 0.05 + i * 0.07, { g: 0.3, rate: rr(0.8, 1.3) }); e.v('glass', o, t, 81, 0.2, 0.35, { a: 0.01, r: 0.8 }); }
    else { [38, 39, 44].forEach(m => e.chor(t, m + 12, 0.2, 0.5, 0.02, 1)); }
    return 1.2;
  },
  attackSwing(e, o, t) { const p = rr(0.88, 1.12); e.nz(o, t, 0.3, { f: 350 * p, fp: [[0.16, 1700 * p], [0.3, 600 * p]], q: 1.6, g: 1.1, a: 0.15, c: 'p' }); e.nz(o, t + 0.05, 0.2, { f: 2500 * p, f2: 4000 * p, q: 3, g: 0.12, a: 0.1 }); return 0.35; },
  hit(e, o, t, op) {
    const h = clamp((op.amount ?? 3) / 8, 0, 1.2), v = Math.floor(gr() * 3);
    e.pb(o, 'clang', v, t, { g: 0.28 + 0.18 * h, rate: rr(0.94, 1.08) * (1 - 0.22 * Math.min(h, 1)) });
    e.nz(o, t, 0.025, { ft: 'highpass', f: 2500, g: 0.25, a: 0.0008 });
    e.tn(o, t, 190, 0.22, { f2: 60, g: 0.15 + 0.35 * h, a: 0.002 }); e.nz(o, t, 0.12, { ft: 'lowpass', f: 900, g: 0.1 + 0.3 * h, a: 0.002, c: 'p' });
    if (h > 0.55) { e.pb(o, 'clang', (v + 1) % 3, t + 0.012, { g: 0.2, rate: 0.7 }); e.nz(o, t, 0.2, { ft: 'lowpass', f: 600, g: 0.3 * h, a: 0.002, c: 'b' }); }
    return 0.8;
  },
  liegeHit(e, o, t) {
    e.tn(o, t, 110, 0.55, { f2: 38, g: 0.6, a: 0.003 }); e.tn(o, t, 300, 0.14, { f2: 120, g: 0.25, a: 0.002 });
    e.pb(o, 'clang', Math.floor(gr() * 3), t, { g: 0.35, rate: rr(0.55, 0.65) });
    e.nz(o, t, 0.3, { ft: 'lowpass', f: 1100, f2: 300, g: 0.4, a: 0.002, c: 'p' }); e.nz(o, t, 0.02, { ft: 'highpass', f: 2000, g: 0.2, a: 0.0008 });
    return 0.9;
  },
  wardBreak(e, o, t) {
    e.nz(o, t, 0.035, { ft: 'highpass', f: 2200, g: 0.4, a: 0.0008 });
    e.pb(o, 'shatter', Math.floor(gr() * 3), t, { g: 0.75, rate: rr(1.15, 1.35) });
    e.tn(o, t, 3200, 0.6, { f2: 1300, g: 0.035, a: 0.005 }); e.tn(o, t, 2400, 0.6, { f2: 900, g: 0.03, a: 0.005 });
    e.chime(o, t + 0.02, 95, 0.3); e.chime(o, t + 0.05, 90, 0.26); e.chime(o, t + 0.09, 86, 0.2);
    swell(e, o, t - 0.0, 0.2, 6000, 2000, 0.05, 1, 'w');
    return 1.3;
  },
  heal(e, o, t) {
    [62, 66, 69].forEach((m, i) => e.chor(t + i * 0.04, m + 12, 0.55, 0.42, 0.25, 0.9));
    [74, 78, 81, 86].forEach((m, i) => e.chime(o, t + 0.05 + i * 0.09, m, 0.2 + i * 0.03));
    swell(e, o, t, 0.8, 1500, 6000, 0.03, 1);
    return 1.6;
  },
  buff(e, o, t) {
    const b = pick([74, 76]); [0, 2, 4, 7, 9].forEach((d, i) => e.chime(o, t + i * 0.05, b + d, 0.17 + i * 0.03));
    e.nz(o, t, 0.4, { ft: 'highpass', f: 5000, g: 0.04, a: 0.15 }); shimmer(e, o, t, 0.4, 2400, 0.012, 13);
    return 1.0;
  },
  debuff(e, o, t) {
    const p = rr(0.96, 1.04);
    e.tn(o, t, 440 * p, 0.6, { w: 'sawtooth', f2: 220 * p, g: 0.11, a: 0.02, lp: 1400 }); e.tn(o, t, 466 * p, 0.6, { w: 'sawtooth', f2: 233 * p, g: 0.09, a: 0.02, lp: 1200 });
    e.nz(o, t, 0.6, { ft: 'lowpass', f: 2000, f2: 250, q: 3, g: 0.3, a: 0.03, c: 'p' }); e.tn(o, t, 120, 0.2, { f2: 70, g: 0.3 });
    return 0.9;
  },
  death(e, o, t) {
    e.pb(o, 'shatter', Math.floor(gr() * 3), t, { g: 0.5, rate: rr(0.9, 1.08) });
    e.tn(o, t, 140, 0.25, { f2: 60, g: 0.3 }); e.tn(o, t + 0.05, 1900 * rr(0.95, 1.05), 0.7, { f2: 1200, g: 0.025, a: 0.005 });
    return 1.5;
  },
  freeze(e, o, t) {
    e.pb(o, 'crackle', 1, t, { g: 0.5, hp: 3500, rate: 1.6, len: 0.7 });
    [95, 96, 100].forEach((m, i) => e.v('glass', o, t + i * 0.04, m - 12, 0.4, 0.3, { a: 0.02, r: 0.9 }));
    e.nz(o, t, 0.9, { f: 6000, f2: 2500, q: 2, g: 0.08, a: 0.05 }); e.tn(o, t, 210, 0.4, { w: 'sawtooth', f2: 150, g: 0.04, lp: 700 });
    return 1.3;
  },
  candleLight(e, o, t) {
    const p = rr(0.9, 1.1);
    e.nz(o, t, 0.3, { ft: 'lowpass', f: 180 * p, f2: 1500 * p, fd: 0.12, q: 1.4, g: 0.8, a: 0.05, c: 'p' });
    e.pb(o, 'crackle', Math.floor(gr() * 3), t + 0.08, { g: 0.45, hp: 1500, lp: 7000, len: 0.45, rate: rr(0.9, 1.1) });
    e.tn(o, t + 0.05, 620 * p, 0.35, { g: 0.035, a: 0.06 }); e.tn(o, t + 0.05, 930 * p, 0.3, { g: 0.015, a: 0.06 });
    return 0.6;
  },
  turnStart(e, o, t) {
    e.chime(o, t, 74, 0.38); e.chime(o, t + 0.07, 81, 0.32); e.bell(o, t, 62, 0.25);
    e.v('brass', o, t + 0.02, 69, 0.13, 0.45); e.v('brass', o, t + 0.17, 74, 0.38, 0.55);
    return 1.4;
  },
  enemyTurn(e, o, t) { e.bell(o, t, 57, 0.45, 1300); e.pb(o, 'drum_doum', 0, t, { g: 0.25, rate: 0.8 }); return 1.5; },
  endTurn(e, o, t) {
    const p = rr(0.93, 1.07); e.tn(o, t, 210 * p, 0.14, { f2: 90, g: 0.4, a: 0.002 });
    e.nz(o, t, 0.08, { ft: 'lowpass', f: 900 * p, g: 0.3, a: 0.002, c: 'p' }); e.nz(o, t + 0.01, 0.06, { f: 500, q: 1, g: 0.15, a: 0.01, c: 'b' }); e.nz(o, t, 0.008, { ft: 'highpass', f: 3500, g: 0.08, a: 0.0005 });
    return 0.3;
  },
  deny(e, o, t) { const p = rr(0.95, 1.05); e.tn(o, t, 150 * p, 0.16, { f2: 95, g: 0.35, a: 0.003 }); e.tn(o, t, 300 * p, 0.08, { f2: 200, g: 0.08 }); e.nz(o, t, 0.08, { ft: 'lowpass', f: 500, g: 0.18, a: 0.003, c: 'p' }); return 0.25; },
  coin(e, o, t) { e.pb(o, 'coins', Math.floor(gr() * 3), t, { g: 0.6, rate: rr(0.94, 1.06) }); return 0.9; },
  victory(e, o, t) {
    [50, 57, 62, 66].forEach((m, i) => e.v('brass', o, t + i * 0.012, m + 12 * (i > 1 ? 0 : 0), 0.85, 0.5 - i * 0.04, { r: 0.6 }));
    e.bell(o, t, 62, 0.45); e.chime(o, t + 0.05, 86, 0.25); e.pb(o, 'drum_war', 0, t, { g: 0.6 });
    [62, 66, 69].forEach(m => e.chor(t, m, 0.9, 0.35, 0.1, 1.2));
    return 2;
  },
  defeat(e, o, t) {
    e.v('brass', o, t, 50, 0.5, 0.45); e.v('brass', o, t + 0.5, 45, 0.9, 0.4, { r: 0.6 }); e.v('brass', o, t + 0.5, 50, 0.9, 0.3, { r: 0.6 });
    e.bell(o, t, 50, 0.5, 1200); e.pb(o, 'drum_war', 1, t, { g: 0.45 });
    return 2;
  },
  packShake(e, o, t) {
    let tt = t; for (let i = 0; i < 4; i++) { e.nz(o, tt, rr(0.06, 0.09), { f: rr(1500, 2800), q: 0.9, g: rr(0.5, 0.8), a: 0.012, c: 'p' }); tt += rr(0.08, 0.11); }
    e.nz(o, t, 0.4, { ft: 'lowpass', f: 900, g: 0.25, a: 0.05, c: 'p' }); return 0.5;
  },
  sealCrack(e, o, t) {
    let tt = t; for (let i = 0; i < 3; i++) { e.nz(o, tt, 0.014, { ft: 'highpass', f: 2600, g: 0.45 - i * 0.1, a: 0.0005 }); tt += rr(0.008, 0.025); }
    e.nz(o, t, 0.07, { f: 2100, q: 1.2, g: 0.2, a: 0.002 }); e.tn(o, t, 240, 0.08, { f2: 120, g: 0.18 });
    return 0.25;
  },
  packOpen(e, o, t) {
    swell(e, o, t, 0.55, 500, 6000, 0.15, 2);
    const tb = t + 0.42;
    e.tn(o, tb, 90, 0.6, { f2: 45, g: 0.4, a: 0.004 }); e.nz(o, tb, 0.5, { ft: 'highpass', f: 4000, f2: 1500, g: 0.08, a: 0.004 });
    [74, 78, 81, 86, 88].forEach((m, i) => e.chime(o, tb + i * 0.02, m, 0.3));
    shimmer(e, o, tb, 1.1, 1760, 0.02, 10);
    e.v('glass', o, tb, 74, 0.8, 0.3, { a: 0.05, r: 1.2 }); e.v('glass', o, tb, 81, 0.8, 0.22, { a: 0.05, r: 1.2 });
    return 2.2;
  },
  cardReveal(e, o, t, op) {
    const r = op.rarity || 'common';
    SFX.cardFlip(e, o, t);
    if (r === 'common') { e.chime(o, t + 0.05, pick([74, 76, 78, 81]), 0.18); return 1; }
    if (r === 'uncommon') { const m = pick([74, 76]); e.chime(o, t + 0.05, m, 0.25); e.chime(o, t + 0.12, m + 4, 0.22); return 1.2; }
    if (r === 'rare') {
      [74, 78, 81, 88].forEach((m, i) => e.chime(o, t + 0.05 + i * 0.035, m, 0.32 - i * 0.03)); e.bell(o, t + 0.05, 74, 0.3);
      shimmer(e, o, t + 0.05, 1.2, 2349, 0.018, 12); e.nz(o, t + 0.05, 0.9, { ft: 'highpass', f: 5000, g: 0.04, a: 0.1 });
      return 1.8;
    }
    const tb = t + 0.04;
    e.bell(o, tb, 62, 0.65); e.bell(o, tb, 50, 0.35); e.pb(o, 'drum_war', 0, tb, { g: 0.6 });
    e.tn(o, tb, 70, 1.2, { f2: 45, g: 0.3, a: 0.01 });
    [50, 57, 62, 66, 69, 74].forEach((m, i) => e.chor(tb + i * 0.03, m, 1.6, 0.4, 0.35, 1.6));
    [74, 78, 81, 86, 90, 93, 98].forEach((m, i) => e.chime(o, tb + 0.15 + i * 0.075, m, 0.3 - i * 0.02));
    [81, 86, 90, 86, 81, 78, 74].forEach((m, i) => e.chime(o, tb + 0.9 + i * 0.12, m, 0.14));
    shimmer(e, o, tb, 2.6, 1760, 0.02, 9); e.nz(o, tb, 2.4, { ft: 'highpass', f: 4500, g: 0.04, a: 0.3 });
    e.v('glass', o, tb + 0.2, 74, 1.6, 0.3, { a: 0.4, r: 1.5 }); e.v('glass', o, tb + 0.2, 81, 1.6, 0.2, { a: 0.5, r: 1.5 });
    return 3.6;
  },
  rareGlow(e, o, t) {
    shimmer(e, o, t, 0.9, 1760, 0.05, 12); shimmer(e, o, t, 0.9, 2637, 0.03, 15); e.v('glass', o, t, 81, 0.6, 0.4, { a: 0.5, r: 0.4 });
    e.nz(o, t, 0.9, { ft: 'highpass', f: 4000, g: 0.06, a: 0.6 }); return 1.1;
  },
  legendaryGlow(e, o, t) {
    swell(e, o, t, 1.6, 200, 4500, 0.14, 3);
    [50, 57, 62, 69].forEach(m => e.chor(t, m, 1.25, 0.32, 1.25, 0.5, 1.12));
    let tt = t, gap = 0.22, i = 0; const sc = [74, 76, 78, 81, 83, 86];
    while (tt < t + 1.5) { e.chime(o, tt, sc[i % 6] + (i > 8 ? 12 : 0), 0.08 + 0.15 * (tt - t) / 1.5); tt += gap; gap = Math.max(0.035, gap * 0.82); i++; }
    e.tn(o, t, 50, 1.6, { f2: 70, g: 0.25, a: 1.4 });
    return 1.8;
  },
  fatigue(e, o, t) {
    [[600, 900], [1150, 800], [2500, 2900]].forEach(([f1, f2], i) => e.nz(o, t, 1.2, { f: f1, f2, q: 6, g: [1.1, 0.8, 0.5][i], a: 0.4, c: 'p' }));
    e.tn(o, t, 73, 1.2, { w: 'sawtooth', g: 0.12, a: 0.5, lp: 400 }); e.pb(o, 'rbell', 50, t, { g: 0.2, tail: 1.1, lp: 1200 });
    return 1.5;
  },
  gloam(e, o, t) {
    [38, 39, 44, 50].forEach((m, i) => e.chor(t + i * 0.1, m, 1.6, 0.4, 1.4, 1.5));
    e.pb(o, 'rbell', 50, t, { g: 0.4, lp: 1500, tail: 2.3 });
    e.tn(o, t, 55, 2.5, { w: 'sawtooth', g: 0.1, a: 1.8, lp: 220 });
    e.nz(o, t, 2.6, { ft: 'lowpass', f: 150, f2: 900, q: 1, g: 0.3, a: 2.0, c: 'b' });
    e.bell(o, t + 2.3, 38, 0.5, 900);
    return 4.5;
  },
};

/* --------------------------------------------------------- public wrapper */
let E = null, pending = null, mvol = MUSIC_DEF, svol = SFX_DEF, timer = 0, hooked = false, ignoreSilent = false, silentEl = null;
const isIOS = () => typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
function tick() { try { if (E) E.tick(); } catch (_) { /* */ } }
// ---- lifecycle: iOS Safari can leave the context 'interrupted', 'suspended', or 'running' with a frozen clock after an app
// switch, a call or Siri. Resume when we can; verify the clock really moves; and if it doesn't, rebuild the whole engine on
// the next tap (a new AudioContext must be created inside a user gesture on iOS).
let broken = false, hiddenAt = 0, lastCt = -1, lastWall = 0, checkTimers = [];
function curTrack() { return E && E.cur && !E.cur.stopped && !E.cur.finished && E.cur.spec.loop !== false ? E.cur.name : null; }
function resumeIfNeeded() {
  if (!E) return; const c = E.ctx;
  if (typeof document !== 'undefined' && document.hidden) return;
  if (c.state === 'closed') { broken = true; return; }
  if (c.state !== 'running') { try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* */ } }
  if (silentEl && silentEl.paused) { try { const p = silentEl.play(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* */ } }
}
/** After returning to the page: is the audio clock actually advancing? If not, flag for a rebuild on the next tap. */
function healthCheck(delays = [350, 1200, 3000]) {
  for (const t of checkTimers) clearTimeout(t);
  checkTimers = delays.map((ms) => setTimeout(() => {
    if (!E || (typeof document !== 'undefined' && document.hidden)) return;
    const c = E.ctx, t0 = c.currentTime;
    if (c.state !== 'running') { resumeIfNeeded(); if (ms >= 1200) broken = true; return; }
    setTimeout(() => { if (E && E.ctx === c && c.state === 'running' && c.currentTime - t0 < 0.05) broken = true; }, 250);
  }, ms));
}
function rebuild() {
  if (!E || typeof window === 'undefined') return;
  const old = E, track = curTrack();
  broken = false;
  try { for (const p of old.players) p.kill && p.kill(old.ctx.currentTime); } catch (_) { /* */ }
  try { old.ctx.onstatechange = null; old.ctx.close().catch(() => {}); } catch (_) { /* */ }
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx; try { ctx = new AC({ latencyHint: 'interactive' }); } catch (_) { ctx = new AC(); }
  E = new Engine(ctx, false);
  E.bufs = old.bufs; // rendered instrument buffers aren't tied to a context — keep them
  E.setVol(mvol, svol, true);
  ctx.onstatechange = onState;
  try { const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (_) { /* unlock */ }
  try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* */ }
  if (silentEl) { try { silentEl.pause(); } catch (_) { /* */ } silentEl = null; }
  applySession();
  if (track) E.playMusic(track, { fadeIn: 1.2 });
  healthCheck([600, 2000]);
}
function onState() {
  if (!E) return;
  const st = E.ctx.state;
  if (st === 'running') { tick(); return; }
  // interrupted / suspended while we're visible (call, Siri, another app's audio): try to come back, then verify
  if (typeof document !== 'undefined' && !document.hidden) { resumeIfNeeded(); healthCheck(); }
}
/** Runs inside every tap: the one moment iOS lets us start or restart audio. */
function onGesture() {
  if (!E) return;
  if (broken || E.ctx.state === 'closed') { rebuild(); return; }
  if (navigator.audioSession && ignoreSilent) { try { navigator.audioSession.type = 'playback'; } catch (_) { /* */ } }
  resumeIfNeeded();
  if (E.ctx.state !== 'running') healthCheck([500, 1500]);
}
function onReturn() {
  if (!E || (typeof document !== 'undefined' && document.hidden)) return;
  resumeIfNeeded();
  healthCheck();
}
function applySession() {
  try {
    if (typeof navigator !== 'undefined' && navigator.audioSession) { navigator.audioSession.type = ignoreSilent ? 'playback' : 'auto'; return; }
    if (ignoreSilent && isIOS() && !silentEl && typeof document !== 'undefined') {
      // tiny silent looping WAV moves iOS's audio session to "playback" so the ringer switch doesn't mute
      const n = 800, b = new Uint8Array(44 + n), dv = new DataView(b.buffer), w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
      w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
      dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); w(36, 'data'); dv.setUint32(40, n, true); b.fill(128, 44);
      silentEl = document.createElement('audio'); silentEl.setAttribute('x-webkit-airplay', 'deny'); silentEl.preload = 'auto'; silentEl.loop = true;
      silentEl.src = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
      const p = silentEl.play(); if (p && p.catch) p.catch(() => {});
    } else if (!ignoreSilent && silentEl) { silentEl.pause(); silentEl = null; }
  } catch (_) { /* */ }
}
function hook() {
  if (hooked || typeof document === 'undefined') return; hooked = true;
  // touchend and click count as user activation on every iOS version; pointerdown only on newer ones
  for (const ev of ['pointerdown', 'touchend', 'mousedown', 'click', 'keydown']) document.addEventListener(ev, onGesture, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!E) return;
    try {
      if (document.hidden) { hiddenAt = Date.now(); if (E.ctx.state === 'running') E.ctx.suspend().catch(() => {}); if (silentEl) silentEl.pause(); }
      else onReturn();
    } catch (_) { /* */ }
  });
  addEventListener('pagehide', () => { try { if (E && E.ctx.state === 'running') E.ctx.suspend().catch(() => {}); } catch (_) { /* */ } });
  addEventListener('pageshow', onReturn);
  addEventListener('focus', onReturn);
  // watchdog: while visible, a 'running' context whose clock has stopped is dead
  setInterval(() => {
    if (!E || document.hidden) { lastCt = -1; return; }
    const c = E.ctx, now = Date.now();
    if (c.state === 'running') {
      if (lastCt >= 0 && now - lastWall > 1500 && c.currentTime - lastCt < 0.05) broken = true;
      if (c.currentTime !== lastCt) { lastCt = c.currentTime; lastWall = now; }
    } else { lastCt = -1; lastWall = now; }
  }, 1000);
}
function warmup() {
  if (!E) return;
  const ks = ['drum_doum', 'drum_tek', 'drum_tabor', 'drum_war', 'drum_anvil', 'drum_zill', 'drum_bubble', 'clang', 'coins', 'shatter', 'crackle', 'rustle'];
  for (const k of ks) for (let v = 0; v < 3; v++) E.warm(k, v);
  for (const m of [62, 74, 76, 78, 81, 86, 88, 90, 93, 98, 50, 57, 95]) { E.warm('chime', m); }
  for (const m of [50, 57, 62, 74]) E.warm('bell', m);
}

export const Audio = {
  init() {
    try {
      if (!E) {
        if (typeof window === 'undefined') return;
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        let ctx; try { ctx = new AC({ latencyHint: 'interactive' }); } catch (_) { ctx = new AC(); }
        E = new Engine(ctx, false); E.setVol(mvol, svol, true);
        hook(); timer = setInterval(tick, TICK_MS); warmup();
        ctx.onstatechange = onState;
        try { const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (_) { /* unlock */ }
      }
      applySession();
      resumeIfNeeded();
      if (pending) { const p = pending; pending = null; E.playMusic(p); }
    } catch (_) { /* never throw */ }
  },
  setMusicVolume(v) { try { mvol = clamp(+v || 0, 0, 1); if (E) E.setVol(mvol, null); } catch (_) { /* */ } },
  setSfxVolume(v) { try { svol = clamp(+v || 0, 0, 1); if (E) E.setVol(null, svol); } catch (_) { /* */ } },
  playMusic(track) { try { if (!own(TRACKS, track)) return; if (!E) { pending = track; return; } E.playMusic(track); } catch (_) { /* */ } },
  stopMusic(fadeSec = 1.5) { try { pending = null; if (E) E.stopMusic(Math.max(0.02, +fadeSec || 0)); } catch (_) { /* */ } },
  sfx(name, opts = {}) { try { if (E && own(SFX, name)) E.sfx(name, opts || {}); } catch (_) { /* */ } },
  /** opt-in: on iOS, keep playing when the ringer/silent switch is on (uses navigator.audioSession or a silent <audio> loop) */
  setIgnoreSilentSwitch(on) { try { ignoreSilent = !!on; if (E) applySession(); } catch (_) { /* */ } },
  get ready() { return !!E && E.ctx.state === 'running'; },
  _ctx() { return E && E.ctx; },
  get _broken() { return broken; },
  get track() { return E && E.cur && !E.cur.stopped ? E.cur.name : pending; },
  get musicVolume() { return mvol; },
  get sfxVolume() { return svol; },
  tracks: Object.keys(TRACKS),
  sfxNames: Object.keys(SFX),
  /* ---- test helpers (not needed by the game) ---- */
  _debug() {
    if (!E) return { init: false, errors: ERRS.slice() };
    let live = E.sx.live.size; for (const p of E.players) live += p.live.size;
    return { init: true, state: E.ctx.state, players: E.players.length, active: E.players.filter(p => !p.stopped).length,
      cur: E.cur && E.cur.name, live, sfxLive: E.sx.live.size, buffers: E.bufs.size, warmQueue: E.wq.length,
      queued: E.players.reduce((a, p) => a + p.q.length - p.qi, 0), errors: ERRS.slice() };
  },
  /** live output meter (tests): {rms, peak} in dBFS over the last ~43 ms */
  _meter() {
    if (!E) return null;
    if (!E.an) { E.an = E.ctx.createAnalyser(); E.an.fftSize = 2048; E.post.connect(E.an); E.anBuf = new Float32Array(2048); }
    E.an.getFloatTimeDomainData(E.anBuf); let ss = 0, pk = 0; for (const x of E.anBuf) { ss += x * x; pk = Math.max(pk, Math.abs(x)); }
    return { rms: 20 * Math.log10(Math.sqrt(ss / 2048) + 1e-9), peak: 20 * Math.log10(pk + 1e-9) };
  },
  _cycleSeconds(name) {
    if (!own(TRACKS, name)) return 0; const spec = TRACKS[name];
    const A = makeApi({ spec, name }, 0, 0); return spec.gen(A) * A.spb;
  },
  /** render a track ('title') or sfx ('sfx:spellCast') or a list of timed events offline. resolves to an AudioBuffer */
  async _renderOffline(what, seconds = 10, o = {}) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, sr = o.sampleRate || 44100;
    const ctx = new OAC(2, Math.ceil(sr * seconds), sr), e = new Engine(ctx, true); e.solo = o.solo || null; if (o.nolimit) { e.lim.ratio.value = 1; e.lim.threshold.value = 0; }
    e.setVol(o.musicVolume ?? MUSIC_DEF, o.sfxVolume ?? SFX_DEF, true);
    // mimic the realtime scheduler: suspend every ~0.1 s, run the lookahead tick, resume
    const qd = 128 / sr, at = new Map(), on = (t, fn) => { const k = Math.max(1, Math.round(t / qd)); if (!at.has(k)) at.set(k, []); at.get(k).push(fn); };
    for (let t = 0.1; t < seconds - 0.01; t += 0.1) on(t, () => e.tick());
    if (o.probe) TRACKS.__probe = { name: '__probe', bpm: 60, bar: 4, key: 0, mode: 'ionian', loop: false, gen(A) { for (const [bb, beat, m, d, v, oo] of o.probe) A.n(bb, beat, m, d, v, oo); return seconds; } };
    if (o.music) e.playMusic(o.music, { fadeIn: 0.01 });
    if (typeof what === 'string' && what.startsWith('sfx:')) e.sfx(what.slice(4), { ...(o.opts || {}), delay: (o.opts && o.opts.delay) || 0.05 });
    else if (typeof what === 'string' && TRACKS[what]) e.playMusic(what, { fadeIn: o.fadeIn ?? 0.01 });
    for (const [t, name, op] of (o.events || [])) {
      if (name.startsWith('music:')) on(t, () => e.playMusic(name.slice(6)));
      else if (name === 'stop') on(t, () => e.stopMusic(op || 1.5));
      else on(t, () => e.sfx(name, { ...(op || {}) }));
    }
    for (const [k] of at) if (k * qd >= seconds - 0.003) at.delete(k);
    {
    }
    for (const [k, fns] of at) ctx.suspend(k * qd).then(() => { for (const f of fns) try { f(); } catch (err) { oops('offline', err); } ctx.resume(); });
    return ctx.startRendering();
  },
};
export default Audio;
