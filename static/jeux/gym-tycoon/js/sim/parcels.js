// Parcelles : ce qu'on peut acheter, l'achat, et la lecture du bloc terrain d'une sauvegarde. Règles pures. La géométrie est dans sim/terrain.js.
// Miroir de includes/games_tycoon_terrain.php. Le bloc est remplacé à chaque changement, jamais modifié : sim/terrain.js garde le site par bloc.
import { OFFERS } from '../data/catalog.js';
import { LOTS, PARCELS, TERRAIN, TERRAIN_TEXT, TERRAIN_V, WALL, areaOf } from '../data/terrain.js';
import { fmt } from '../data/texts.js';
import { buyOffer } from './state.js';

const F = Object.freeze;
const refuse = (code) => ({ ok: false, code, message: TERRAIN_TEXT[code] });
export const lotsOf = (state) => state.terrain?.lots ?? [];
const nextTo = (owned, lot) => lot.near.some((id) => id === 'base' || owned.includes(id));
export const terrainOpen = (state) => TERRAIN.on && Boolean(state.quests.done.Q08);

// Prochaine offre, ou null quand tout est à lui.
export const nextParcel = (state) => { const id = PARCELS[lotsOf(state).length]; return id ? OFFERS[id] : null; };
// Toutes les parcelles : [{ id, name, x0, x1, z0, z1, owned, ready }] ; ready : à vendre maintenant.
export function lotList(state) {
  const owned = lotsOf(state); return Object.values(LOTS).map((l) => F({ ...l, owned: owned.includes(l.id), ready: !owned.includes(l.id) && nextTo(owned, l) }));
}
export function buyParcel(state, lotId, { requestId = null } = {}) {
  const lot = Object.hasOwn(LOTS, lotId ?? '') ? LOTS[lotId] : null; if (!lot) return refuse('unknown');
  if (!terrainOpen(state)) return refuse('closed');
  if (requestId !== null && state.ledger.some((e) => e.id === `purchase:${requestId}`)) return { ok: true, duplicate: true, message: '' };
  const owned = lotsOf(state); if (owned.includes(lot.id)) return refuse('owned');
  if (!nextTo(owned, lot)) return refuse('far');
  const r = buyOffer(state, nextParcel(state).id, { requestId }); if (!r.ok || r.duplicate) return r;
  state.terrain = { v: TERRAIN_V, lots: [...owned, lot.id], murs: state.terrain?.murs ?? [] };
  return { ok: true, id: lot.id, message: fmt(TERRAIN_TEXT.bought, { nom: lot.name, m2: areaOf(lot) }) };
}

// --- Bloc lu dans une sauvegarde : les règles du serveur (gl_games_tycoon_terrain) ---------------------------------------------------
const exact = (o, keys) => Boolean(o) && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));
const roomAt = (lots, x, z) => (x >= 0 && x < 12 && z >= 0 && z < 10) || lots.some((id) => { const l = LOTS[id]; return x >= l.x0 && x < l.x1 && z >= l.z0 && z < l.z1; });
const soundLots = (lots) => Array.isArray(lots) && lots.length <= PARCELS.length && new Set(lots).size === lots.length && lots.every((id, i) => typeof id === 'string' && Object.hasOwn(LOTS, id) && nextTo(lots.slice(0, i), LOTS[id]));
// Un segment sépare deux mètres carrés de la salle : jamais sur le contour.
export const wallFits = (lots, m) => Array.isArray(m) && m.length === 4 && m.every(Number.isInteger) && (m[0] === 0 || m[0] === 1) && m[3] >= 0 && m[3] < WALL.kinds.length
  && roomAt(lots, m[1], m[2]) && roomAt(lots, m[1] - m[0], m[2] - (1 - m[0]));
export const soundTerrain = (t) => t === undefined || t === null || (exact(t, ['v', 'lots', 'murs']) && t.v === TERRAIN_V && soundLots(t.lots) && Array.isArray(t.murs) && t.murs.length <= WALL.max
  && t.murs.every((m) => wallFits(t.lots, m)) && new Set(t.murs.map((m) => m.slice(0, 3).join())).size === t.murs.length);
