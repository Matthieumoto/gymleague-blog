// Murs et portes posés par le joueur : segments [axe, x, z, type] d'un mètre, gratuits et toujours retirables. validateWall dit non avec la raison ; setWall
// et removeWall remplacent le bloc terrain. Personne ne se retrouve enfermé, aucun poste n'est coupé. Fonctions pures, aucun tirage.
import { DEFS } from '../data/catalog.js';
import { CFG } from '../data/config.js';
import { TERRAIN, TERRAIN_V, WALL, WALL_TEXT } from '../data/terrain.js';
import { fmt } from '../data/texts.js';
import { COUNTER, DOOR, KIOSK, PLAYER_ACCESS, QUEUE_SPOTS, STAFF_ZONES, accessBefore, accessFor, circleHitsBox, cutBefore, footprint, nearReached, overlaps, planIssue, playerGrid, narrowed, queueReach, unreached, walkGrid } from './geometry.js';
import { lotsOf, terrainOpen, wallFits } from './parcels.js';
import { rerouteWalkers } from './relayout.js';
import { segmentBox, siteOf } from './terrain.js';

const BODY = 0.2;                    // m : rayon d'un client
const POCKET = 4;                    // cases de 25 cm : au-delà, un coin coupé de l'entrée est une pièce sans sortie
const DOORWAY = Object.freeze({ x0: DOOR.x0 - 0.2, x1: DOOR.x1 + 0.2, z0: 0, z1: 1.4 });
const no = (code, nom = '') => ({ ok: false, code, message: fmt(WALL_TEXT[code], { nom }) });
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

export const wallsOf = (state) => state.terrain?.murs ?? [];
export const wallsOpen = (state) => TERRAIN.walls && terrainOpen(state);
const at = (murs, [axis, x, z]) => murs.findIndex((m) => m[0] === axis && m[1] === x && m[2] === z);
export const wallAt = (state, seg) => wallsOf(state)[at(wallsOf(state), seg)] ?? null;
// Segment le plus proche d'un point du sol : [axe, x, z].
export function segmentNear({ x, z }) {
  const [rx, rz] = [Math.round(x), Math.round(z)]; return Math.abs(z - rz) <= Math.abs(x - rx) ? [0, Math.floor(x), rz] : [1, rx, Math.floor(z)];
}
const blockOf = (state, murs) => (murs.length || lotsOf(state).length ? { v: TERRAIN_V, lots: lotsOf(state), murs } : undefined);

// Ce qui ne bouge pas : l'aile, le comptoir, la file, l'entrée, l'ancien mur ; puis le joueur et les gens.
function spotIssue(state, seg, box, player) {
  if (overlaps(box, DOORWAY)) return no('door');
  if ([COUNTER, KIOSK, ...STAFF_ZONES].some((b) => overlaps(box, b))) return no('staff');
  if (QUEUE_SPOTS.some((p) => circleHitsBox(p, BODY, box))) return no('queue');
  if (seg[0] === 1 && siteOf(state).walls.some((w) => !w.kind && w.y0 === 0 && overlaps(box, w))) return no('old');      // en travers, il s'y appuie
  if (player && circleHitsBox(player, CFG.player.radius, box)) return no('player');
  return Object.values(state.visitors ?? {}).some((v) => v.state !== 'gone' && circleHitsBox(v, BODY, box)) ? no('person') : null;
}
// La salle d'après : objets encore bien placés, postes, file et accès encore atteints, personne d'enfermé.
function roomIssue(state, murs, player, box = null) {
  const { items } = state; const site = siteOf(state); const next = siteOf({ terrain: blockOf(state, murs) }); const posed = items.filter((i) => !i.stored && DEFS[i.def]);
  const odd = posed.find((i) => planIssue(i.def, i.x, i.z, i.rot, next) && !planIssue(i.def, i.x, i.z, i.rot, site)) ?? (box && posed.find((i) => !DEFS[i.def].walkable && planCovers(i, box)));
  if (odd) return no('item', lower(DEFS[odd.def].name));
  const known = cutBefore(items, site); const cut = unreached(items, walkGrid(items, next), next).find(({ it }) => !known.includes(it.id)); if (cut) return no('cut', lower(cut.def.name));
  const was = queueReach(items, site); if (queueReach(items, next).some((ok, i) => !ok && was[i])) return no('queue');
  const before = accessBefore(items, site); const frames = narrowed(items, next); const after = accessFor(items, frames, next);
  const lost = PLAYER_ACCESS.find((a, i) => before.access[i] && !after.access[i]); if (lost) return no('access', lost.name);
  if (player && nearReached(before.seen, player, site) && !nearReached(after.seen, player, next)) return no('inside');
  const grid = playerGrid(items, [], { frames, site: next }); let shut = 0; for (let i = 0; i < grid.blocked.length; i += 1) if (before.seen[i] && !after.seen[i] && !grid.blocked[i]) shut += 1;
  return shut >= POCKET ? no('sealed') : null;
}
const planCovers = (it, box) => overlaps(box, footprint(DEFS[it.def], it.x, it.z, it.rot));

// seg : [axe, x, z, type]. opts.player : position du joueur, facultative.
export function validateWall(state, seg, { player = null } = {}) {
  if (!wallsOpen(state)) return no('closed'); if (!wallFits(lotsOf(state), seg)) return no('outside');
  const murs = wallsOf(state); const i = at(murs, seg); if (i >= 0 && murs[i][3] === seg[3]) return no('same'); if (i < 0 && murs.length >= WALL.max) return no('max');
  const box = segmentBox(seg); const next = i < 0 ? [...murs, [...seg]] : murs.map((m, k) => (k === i ? [...seg] : m));
  return spotIssue(state, seg, box, WALL.kinds[seg[3]] === 'door' ? null : player) ?? roomIssue(state, next, player, box) ?? { ok: true, murs: next };
}
export function setWall(state, seg, opts) {
  const r = validateWall(state, seg, opts); if (!r.ok) return r;
  state.terrain = blockOf(state, r.murs); rerouteWalkers(state); return { ok: true, message: '' };
}
// Retirer : seuls des casiers appuyés dessus l'empêchent.
export function removeWall(state, seg) {
  if (!wallsOpen(state)) return no('closed'); const murs = wallsOf(state); const i = at(murs, seg); if (i < 0) return no('none');
  const next = murs.filter((_, k) => k !== i); const issue = roomIssue(state, next, null); if (issue) return issue;
  state.terrain = blockOf(state, next); return { ok: true, message: '' };
}
