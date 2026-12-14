// Classement : données envoyées et mémoire du joueur. Rien n'est envoyé tant qu'aucun pseudo n'a été choisi.

export const SCORES_URL = '/api-jeu/scores.php';
const PLAYER_KEY = 'gl-clicker-dash'; // à part de la sauvegarde : « Recommencer » ne change pas de joueur
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _.\-]{0,14}[\p{L}\p{N}]$/u; // même règle que le serveur
const MAX_COUNT = 1e9;

export function cleanName(raw) {
  const name = String(raw ?? '').trim();
  return NAME.test(name) ? name : null;
}

export const newPlayerId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

const count = (v) => (Number.isFinite(v) && v > 0 ? Math.min(MAX_COUNT, Math.floor(v)) : 0);

export function scorePayload(state, player) {
  return {
    id: player.id, name: player.name,
    totalKg: Number.isFinite(state.totalKg) && state.totalKg > 0 ? state.totalKg : 0,
    records: count(state.records), crates: count(state.counters?.crates), rebirths: count(state.rebirths),
  };
}

export function loadPlayer(storage) {
  try {
    const data = JSON.parse(storage.getItem(PLAYER_KEY));
    return /^[a-f0-9]{32}$/.test(data?.id) && cleanName(data.name) ? { id: data.id, name: data.name } : null;
  } catch {
    return null; // stockage bloqué ou abîmé : on repart sans pseudo
  }
}

export function savePlayer(storage, player) {
  try {
    if (player) storage.setItem(PLAYER_KEY, JSON.stringify(player));
    else storage.removeItem(PLAYER_KEY);
  } catch {
    // stockage bloqué : le pseudo ne sera pas retenu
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
