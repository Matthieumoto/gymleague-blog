// Une pièce entière d'un geste : un rectangle au sol, ses murs et une porte. Tout ou rien : la salle d'après est jugée une fois, avec les règles d'un mur
// (sim/walls.js), et un refus dit pourquoi. Les murs du local, l'ancien mur et ceux déjà posés servent de côtés. Fonctions pures, aucun tirage.
import { OPENING, ROOM_MIN, WALL } from '../data/terrain.js';
import { DOOR } from './plan.js';
import { lotsOf, wallFits } from './parcels.js';
import { rerouteWalkers } from './relayout.js';
import { lotAt, segmentBox, siteOf } from './terrain.js';
import { at, blockOf, no, roomIssue, spotIssue, wallsOf, wallsOpen } from './walls.js';

const [SOLID, PASSAGE] = [WALL.kinds.indexOf('wall'), WALL.kinds.indexOf('door')];
const ENTRY = Object.freeze({ x: (DOOR.x0 + DOOR.x1) / 2, z: 0 }); const BREACH = Object.freeze({ x: OPENING.x, z: (OPENING.z0 + OPENING.z1) / 2 });
const range = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
// Deux coins quelconques, en mètres entiers : { x0, x1, z0, z1 }.
export const rectOf = (a, b) => ({ x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) });
const sidesOf = ({ x0, x1, z0, z1 }) => [range(x0, x1).map((x) => [0, x, z0]), range(x0, x1).map((x) => [0, x, z1]), range(z0, z1).map((z) => [1, x0, z]), range(z0, z1).map((z) => [1, x1, z])];
const isOld = (site, [axis, x, z]) => axis === 1 && x === OPENING.x && site.walls.some((w) => !w.kind && w.y0 === 0 && z >= w.z0 && z < w.z1);
const middle = ([axis, x, z]) => (axis === 0 ? { x: x + 0.5, z } : { x, z: z + 0.5 });
// Côté par côté, le segment du milieu, du plus proche de l'entrée (l'ouverture de l'ancien mur, dans une parcelle) au plus loin.
function doorSpots(sides, { x1 }) {
  const from = x1 > OPENING.x ? BREACH : ENTRY; const far = (s) => { const m = middle(s); return Math.hypot(m.x - from.x, m.z - from.z); };
  return sides.filter((s) => s.length).map((s) => s[Math.floor(s.length / 2)]).sort((a, b) => far(a) - far(b));
}

// rect : rectOf. Renvoie { ok, murs (la liste d'après), added (segments posés) } ou un refus.
export function validateRoom(state, rect, { player = null } = {}) {
  if (!wallsOpen(state)) return no('closed'); const { x0, x1, z0, z1 } = rect; if (![x0, x1, z0, z1].every(Number.isInteger)) return no('outside');
  if (x1 - x0 < ROOM_MIN || z1 - z0 < ROOM_MIN) return no('small');
  const site = siteOf(state); if (x1 > site.w || z1 > site.d || range(x0, x1).some((x) => range(z0, z1).some((z) => !lotAt(site, x + 0.5, z + 0.5)))) return no('outside');
  const murs = wallsOf(state); const lots = lotsOf(state); const sides = sidesOf(rect).map((side) => side.filter((s) => wallFits(lots, [...s, SOLID]) && !isOld(site, s)));
  const open = sides.map((side) => side.filter((s) => at(murs, s) < 0)); const fresh = open.flat(); if (!fresh.length) return no('same');
  if (murs.length + fresh.length > WALL.max) return no('max');
  for (const s of fresh) { const issue = spotIssue(state, [...s, SOLID], segmentBox([...s, SOLID]), player); if (issue) return issue; }
  // Une porte déjà là suffit ; sinon la première place qui laisse tout le monde passer.
  const has = sides.flat().some((s) => murs[at(murs, s)]?.[3] === PASSAGE); let first = null;
  for (const door of has ? [null] : doorSpots(open, rect)) {
    const added = fresh.map((s) => [...s, s === door ? PASSAGE : SOLID]); const next = [...murs, ...added]; const issue = roomIssue(state, next, player, added.map(segmentBox)); if (!issue) return { ok: true, murs: next, added }; first ??= issue;
  }
  return first.code === 'sealed' ? no('shut') : first;
}
export function setRoom(state, rect, opts) {
  const r = validateRoom(state, rect, opts); if (!r.ok) return r;
  state.terrain = blockOf(state, r.murs); rerouteWalkers(state); return { ok: true, message: '', added: r.added };
}
