// Persistent player state in localStorage.
import { CARDS } from './data/cards.js';
import { STARTERS, DUST } from './data/decks.js';
const KEY = 'lanternfall.save.v1';
const DEFAULT = () => ({
  v: 1, started: false, faction: null, gold: 0, packs: {}, collection: {}, gilded: {}, decks: [], activeDeck: null,
  campaign: { done: [] }, stats: { wins: 0, losses: 0, games: 0, packsOpened: 0 },
  settings: { music: 0.55, sfx: 0.8, difficulty: 'standard', tilt: true, reduceMotion: false, speed: 1, ignoreSilent: true },
  seen: {}, lastBackup: null,
});
export let save = load();
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) return { ...DEFAULT(), ...s, settings: { ...DEFAULT().settings, ...s.settings } }; } catch {}
  return DEFAULT();
}
export function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} }
export function resetSave() { save = DEFAULT(); persist(); }
/** Replace the chronicle with an imported one, keeping this device's settings. */
export function replaceSave(data) { save = { ...DEFAULT(), ...data, settings: save.settings }; persist(); }
export function markBackedUp() { save.lastBackup = Date.now(); persist(); }

export const maxCopies = (id) => (CARDS[id].rarity === 'legendary' ? 1 : 2);
export const owned = (id) => save.collection[id] || 0;
/** Add a card; returns { isNew, dust } (copies beyond the deck limit become gold). */
export function addCard(id, gilded = false) {
  const have = owned(id);
  if (gilded) save.gilded[id] = (save.gilded[id] || 0) + 1;
  if (have >= maxCopies(id)) { const d = DUST[CARDS[id].rarity]; save.gold += d; return { isNew: false, dust: d }; }
  save.collection[id] = have + 1;
  return { isNew: have === 0, dust: 0 };
}
export function addPacks(list) { for (const t of list) save.packs[t] = (save.packs[t] || 0) + 1; }
export const packCount = () => Object.values(save.packs).reduce((a, b) => a + b, 0);

export function startNewGame(faction) {
  save = DEFAULT();
  save.started = true;
  save.faction = faction;
  for (const id of STARTERS[faction]) save.collection[id] = Math.min(maxCopies(id), (save.collection[id] || 0) + 1);
  const deck = { id: 'd' + Date.now(), name: 'Banner of ' + { concord: 'Solenne', thornwood: 'the Wyrdwood', cinder: 'Hollowpeak', drowned: 'Saltmere' }[faction], faction, cards: [...STARTERS[faction]] };
  save.decks = [deck];
  save.activeDeck = deck.id;
  save.packs = { [faction]: 1, realm: 2 };
  save.gold = 50;
  persist();
}
export const activeDeck = () => save.decks.find((d) => d.id === save.activeDeck) || save.decks[0];
export function deckValid(d) {
  if (!d || d.cards.length !== 30) return false;
  const counts = {};
  for (const id of d.cards) { counts[id] = (counts[id] || 0) + 1; if (counts[id] > Math.min(maxCopies(id), owned(id))) return false; }
  return true;
}
