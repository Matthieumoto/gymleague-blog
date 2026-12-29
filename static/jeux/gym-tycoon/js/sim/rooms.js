// Pièces reconnues : ce que les murs et les portes du joueur ferment, nommé d'après ce qu'il y a dedans. Rien n'est sauvegardé : un nom, une surface, un endroit
// où l'écrire, et le vestiaire dont les clients se servent (sim/breaks.js). La grande salle, celle de l'entrée, n'est pas une pièce. Fonctions pures.
import { DEFS } from '../data/catalog.js';
import { DRAW, OPENING, ROOM_NAMES as N } from '../data/terrain.js';
import { layoutKey } from './geometry.js';
import { DOOR } from './plan.js';
import { lotAt, siteOf } from './terrain.js';

const START = [Math.floor((DOOR.x0 + DOOR.x1) / 2), 0]; const id = (x, z) => `${x},${z}`;
const STEPS = Object.freeze([[1, 0], [-1, 0], [0, 1], [0, -1]]);
// Bord entre deux cases d'un mètre, écrit comme un segment de mur.
const edge = (x, z, dx, dz) => (dx ? `1:${dx > 0 ? x + 1 : x}:${z}` : `0:${x}:${dz > 0 ? z + 1 : z}`);
function closedEdges(state, site) {
  const old = site.lots.length > 1 ? Array.from({ length: 10 }, (_, z) => z).filter((z) => z < OPENING.z0 || z >= OPENING.z1).map((z) => `1:${OPENING.x}:${z}`) : []; return new Set([...(state.terrain?.murs ?? []).map(([a, x, z]) => `${a}:${x}:${z}`), ...old]);
}
function fill(site, shut, from, seen) {
  const cells = []; const todo = [from]; seen.add(id(...from));
  while (todo.length) { const [x, z] = todo.pop(); cells.push([x, z]); for (const [dx, dz] of STEPS) { const [nx, nz] = [x + dx, z + dz]; if (seen.has(id(nx, nz)) || !lotAt(site, nx + 0.5, nz + 0.5) || shut.has(edge(x, z, dx, dz))) continue; seen.add(id(nx, nz)); todo.push([nx, nz]); } }
  return cells;
}
// Le nom suit le contenu : casiers avec un banc ou une douche, cardio en majorité, fonte en majorité, WC seuls.
export function kindOf(defs) {
  const has = (d) => defs.includes(d); const gear = defs.filter((d) => !DEFS[d].comfort && DEFS[d].family !== 'Services'); const cardio = gear.filter((d) => DEFS[d].provides.cardio).length;
  if (has('lockers') && (has('wait_bench') || has('shower'))) return 'changing'; if (cardio >= 2 && cardio * 2 > gear.length) return 'cardio'; if (gear.length - cardio >= 2 && cardio * 2 < gear.length) return 'weights';
  if (has('wc') && !gear.length) return 'toilets'; return defs.length ? 'room' : 'empty';
}
// [{ kind, name, area (m²), x, z, ids }] : ids, les objets posés dedans ; x, z, le milieu de la case la plus au centre.
export function roomsOf(state) {
  if (!state.terrain?.murs.length) return []; const site = siteOf(state); const shut = closedEdges(state, site); const seen = new Set(); fill(site, shut, START, seen); const rooms = [];
  for (const l of site.lots) for (let x = l.x0; x < l.x1; x += 1) for (let z = l.z0; z < l.z1; z += 1) {
    if (seen.has(id(x, z))) continue; const cells = fill(site, shut, [x, z], seen); const own = new Set(cells.map((c) => id(...c))); const mid = [0, 1].map((k) => cells.reduce((s, c) => s + c[k], 0) / cells.length);
    const best = cells.reduce((a, c) => (Math.hypot(c[0] - mid[0], c[1] - mid[1]) < Math.hypot(a[0] - mid[0], a[1] - mid[1]) ? c : a)); const inside = state.items.filter((i) => !i.stored && DEFS[i.def] && own.has(id(Math.floor(i.x), Math.floor(i.z)))); const kind = kindOf(inside.map((i) => i.def));
    rooms.push({ kind, name: N[kind], area: cells.length, x: best[0] + 0.5, z: best[1] + 0.5, ids: inside.map((i) => i.id) });
  }
  return rooms;
}
// Le vestiaire : { ids (objets de tous les vestiaires fermés), shower }, ou null. Gardé tant que rien ne bouge.
const kept = new Map(); const KEPT = 8;
export function changingRoom(state) {
  if (!state.terrain?.murs.length) return null; const key = siteOf(state).key + layoutKey(state.items); if (kept.has(key)) return kept.get(key);
  const ids = new Set(roomsOf(state).filter((r) => r.kind === 'changing').flatMap((r) => r.ids)); const room = ids.size ? Object.freeze({ ids, shower: state.items.some((i) => i.def === 'shower' && ids.has(i.id)) }) : null;
  if (kept.size >= KEPT) kept.clear(); kept.set(key, room); return room;
}
// Curieux de plus par soir grâce à l'agrandissement : { lots, rooms, total }. Sans parcelle ni mur, zéro.
export function drawOf(state) {
  if (!state.terrain) return { lots: 0, rooms: 0, total: 0 };
  const kinds = new Set(roomsOf(state).map((r) => r.kind).filter((k) => DRAW.kinds.includes(k)));
  const lots = DRAW.lot * state.terrain.lots.length; const rooms = DRAW.room * kinds.size + (changingRoom(state)?.shower ? DRAW.shower : 0); return { lots, rooms, total: lots + rooms };
}
