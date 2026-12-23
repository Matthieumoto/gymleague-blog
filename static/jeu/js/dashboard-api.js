// Classement : données envoyées. Tout joueur connecté y figure ; sans pseudo choisi, le serveur lui donne un nom neutre.

export const SCORES_URL = '/api-jeu/scores.php';
const LEGACY_KEY = 'gl-clicker-dash'; // pseudo choisi avant les comptes : repris une fois sur le compte, puis retiré
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _.\-]{0,14}[\p{L}\p{N}]$/u; // même règle que le serveur
const MAX_COUNT = 1e9;

export function cleanName(raw) {
  const name = String(raw ?? '').trim();
  return NAME.test(name) ? name : null;
}

// Identifiant du classement tiré de la référence opaque du compte : le même sur tous les appareils, sans rien stocker.
export async function accountPlayerId(accountRef) {
  if (!accountRef || !globalThis.crypto?.subtle) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`bench-classement|${accountRef}`));
  return [...new Uint8Array(digest)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const count = (v) => (Number.isFinite(v) && v > 0 ? Math.min(MAX_COUNT, Math.floor(v)) : 0);

// name : seulement pour changer de pseudo. replaces : ancien identifiant de ce navigateur, à fondre dans le compte.
export function scorePayload(state, { id, name, replaces }) {
  return {
    id, ...(name ? { name } : {}), ...(replaces ? { replaces } : {}),
    totalKg: Number.isFinite(state.totalKg) && state.totalKg > 0 ? state.totalKg : 0,
    records: count(state.records), crates: count(state.counters?.crates), rebirths: count(state.rebirths),
  };
}

export function legacyPlayerId(storage) {
  try {
    const id = JSON.parse(storage.getItem(LEGACY_KEY))?.id;
    return /^[a-f0-9]{32}$/.test(id) ? id : null;
  } catch {
    return null; // stockage bloqué ou abîmé : rien à reprendre
  }
}

export function forgetLegacy(storage) {
  try {
    storage.removeItem(LEGACY_KEY);
  } catch {
    // stockage bloqué : la reprise sera simplement redemandée, sans effet
  }
}

// { status, data } ; status 0 = serveur injoignable.
export async function callScores(body) {
  try {
    const res = await fetch(SCORES_URL, body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' });
    const data = await res.json();
    return { status: res.status, data };
  } catch {
    return { status: 0, data: null };
  }
}
