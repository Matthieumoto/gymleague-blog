// Sauvegarde locale d'avant le compte (gl-clicker-v2, repli gl-clicker-v1) : lecture SANS aucun gain, SANS aucune écriture.
// Le brut est conservé tel quel. L'import est toujours une décision du joueur.
import { SAVE_KEY, LEGACY_SAVE_KEY } from './config.js';
import { parse, serialize } from './save.js';
import { rankFor } from './ranks.js';

const read = (storage, key) => { try { return storage.getItem(key); } catch { return null; } };
export const HANDLED_KEY = 'gl-clicker-account'; // empreintes de parties locales déjà traitées (importées, refusées)

function digest(text) { // empreinte légère (pas de sécurité) pour ne pas reposer deux fois la même question
  let a = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) { a ^= text.charCodeAt(i); a = Math.imul(a, 0x01000193) >>> 0; }
  return `${text.length}-${a.toString(16)}`;
}

function inspectOne(storage, key, now) {
  const raw = read(storage, key);
  if (raw === null) return { key, status: 'absent', raw: null };
  const { state, status } = parse(raw, now);
  return { key, raw, status: status === 'ok' ? 'valid' : status, state: status === 'ok' ? state : null, hash: digest(raw) };
}

// { v2, v1, usable } ; usable = fiche proposée à l'import (v2 valide, sinon v1 valide : récupération explicite).
export function inspectLocal(storage, now = Date.now()) {
  const v2 = inspectOne(storage, SAVE_KEY, now);
  const v1 = inspectOne(storage, LEGACY_SAVE_KEY, now);
  let usable = null;
  if (v2.status === 'valid') usable = { ...v2, source: 'v2' };
  else if (v1.status === 'valid') usable = { ...v1, source: 'v1', recovery: v2.status === 'corrupt' };
  return { v2, v1, usable, hasAny: v2.status !== 'absent' || v1.status !== 'absent' };
}

export function handledHashes(storage) {
  try { const list = JSON.parse(read(storage, HANDLED_KEY)); return Array.isArray(list) ? list.filter((s) => typeof s === 'string') : []; } catch { return []; }
}
export function markHandled(storage, hash) {
  try { storage.setItem(HANDLED_KEY, JSON.stringify([...new Set([...handledHashes(storage), hash])].slice(-8))); } catch { /* stockage bloqué */ }
}
export function removeLocal(storage) {
  try { storage.removeItem(SAVE_KEY); storage.removeItem(LEGACY_SAVE_KEY); } catch { /* rien à retirer */ }
}

// Fiche comparable (partie locale ou du compte) : date, rang, kilos à vie, trophées, Rebirth.
export function ficheOf(state, savedAtMs) {
  return {
    savedAt: savedAtMs ?? state.lastSeen, rank: rankFor(state.totalKg).name, totalKg: state.totalKg,
    trophies: state.trophies, rebirths: state.rebirths, chapter: state.stage + 1,
  };
}

// Charge utile d'import : l'état nettoyé (sans droits achetés) et l'original brut.
export function importPayload(local, now = Date.now()) {
  const clean = { ...local.state, entitlements: Object.freeze({}) };
  return { state: serialize(clean, local.state.lastSeen > 0 ? local.state.lastSeen : now), original: local.raw.length <= 200000 ? local.raw : null };
}
