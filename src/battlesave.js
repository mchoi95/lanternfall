// Autosave for the battle in progress, so leaving the app (and iOS unloading the page) never loses a fight.
const KEY = 'lanternfall.battle.v1';

/** desc: how to rebuild the battle's surroundings (campaign battle id, or skirmish foe). */
export function saveBattle(desc, S, tips) {
  if (!desc || !S || S.over) return;
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, t: Date.now(), desc, tips: tips || {}, state: { ...S, ev: [] } })); } catch {}
}
export function loadBattle() {
  try {
    const b = JSON.parse(localStorage.getItem(KEY));
    if (b && b.v === 1 && b.state && !b.state.over && b.state.players && b.desc) return b;
  } catch {}
  return null;
}
export function clearBattle() { try { localStorage.removeItem(KEY); } catch {} }
