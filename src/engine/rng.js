// Deterministic, cloneable RNG (mulberry32). State lives in the game state object.
export function rngNext(s) {
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const rngInt = (s, n) => Math.floor(rngNext(s) * n);
export const rngPick = (s, arr) => (arr.length ? arr[rngInt(s, arr.length)] : undefined);
export function rngShuffle(s, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rngInt(s, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
