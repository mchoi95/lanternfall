// Save backup & transfer: the whole chronicle as a portable text code (or a file holding that code).
import { CARDS } from './data/cards.js';
import { FACTION_INFO } from './data/factions.js';
import { BATTLES } from './data/campaign.js';
import { PACKS } from './data/decks.js';

const PREFIX = 'LF1';

function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36).padStart(7, '0');
}
const toB64 = (str) => { const bytes = new TextEncoder().encode(str); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };
const fromB64 = (b64) => { const bin = atob(b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new TextDecoder().decode(bytes); };

/** Everything but device-specific settings. */
export function encodeSave(save) {
  const { settings, ...rest } = save;
  const body = toB64(JSON.stringify(rest));
  return `${PREFIX}-${body}-${hash(body)}`;
}

/** Parse a code (whitespace and line breaks are ignored). Returns { ok, data } or { ok: false, error }. */
export function decodeSave(text) {
  const s = String(text || '').replace(/\s+/g, '');
  const m = s.match(/LF1-([A-Za-z0-9+/=]+)-([0-9a-z]{7})/);
  if (!m) return { ok: false, error: 'That doesn\'t look like a Lanternfall save code. It should begin with “LF1-”.' };
  if (hash(m[1]) !== m[2]) return { ok: false, error: 'This save code is incomplete or was changed — try copying it again in full.' };
  let raw;
  try { raw = JSON.parse(fromB64(m[1])); } catch { return { ok: false, error: 'This save code could not be read.' }; }
  if (!raw || raw.v !== 1) return { ok: false, error: 'This save is from a version of Lanternfall this one cannot read.' };
  return { ok: true, data: sanitize(raw) };
}

const num = (v, lo = 0, hi = 1e9) => Math.max(lo, Math.min(hi, Math.floor(+v || 0)));
const counts = (o, max) => { const out = {}; for (const [id, n] of Object.entries(o || {})) if (CARDS[id]) { const k = num(n, 0, max(id)); if (k) out[id] = k; } return out; };

/** Keep only things this build understands, so a hand-edited or old code can't break the game. */
function sanitize(r) {
  const maxCopy = (id) => (CARDS[id].rarity === 'legendary' ? 1 : 2);
  const faction = ['concord', 'thornwood', 'cinder', 'drowned'].includes(r.faction) ? r.faction : null;
  const decks = (Array.isArray(r.decks) ? r.decks : []).slice(0, 8).map((d, i) => ({
    id: String(d && d.id || 'd' + i).slice(0, 40),
    name: String(d && d.name || 'Banner').slice(0, 28),
    faction: FACTION_INFO[d && d.faction] && d.faction !== 'gloam' && d.faction !== 'neutral' ? d.faction : faction || 'concord',
    cards: (Array.isArray(d && d.cards) ? d.cards : []).filter((id) => CARDS[id]).slice(0, 30),
  }));
  const packs = {};
  for (const [t, n] of Object.entries(r.packs || {})) if (PACKS[t]) { const k = num(n, 0, 999); if (k) packs[t] = k; }
  const ids = new Set(BATTLES.map((b) => b.id));
  const st = r.stats || {};
  return {
    v: 1, started: !!r.started && !!faction, faction,
    gold: num(r.gold), packs,
    collection: counts(r.collection, maxCopy), gilded: counts(r.gilded, () => 99),
    decks, activeDeck: decks.some((d) => d.id === r.activeDeck) ? r.activeDeck : decks[0] ? decks[0].id : null,
    campaign: { done: [...new Set((r.campaign && r.campaign.done || []).filter((id) => ids.has(id)))] },
    stats: { wins: num(st.wins), losses: num(st.losses), games: num(st.games), packsOpened: num(st.packsOpened) },
    skirmishWins: num(r.skirmishWins), seen: typeof r.seen === 'object' && r.seen ? r.seen : {},
    lastBackup: num(r.lastBackup, 0, 1e15) || null,
  };
}

/** One-line description of a save, for confirmations. */
export function describeSave(d) {
  const F = FACTION_INFO[d.faction];
  const cards = Object.values(d.collection).reduce((a, b) => a + b, 0);
  return `${F ? `Sworn to the ${F.short}` : 'No banner chosen'} · ${d.campaign.done.length}/${BATTLES.length} battles won · ${cards} cards · ${d.gold} gold`;
}
