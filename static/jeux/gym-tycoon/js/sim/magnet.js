// Aimant de pose : à moins de 20 cm d'un mur ou d'une voisine, le bord touche le bord et les façades s'alignent, hors de la grille s'il le faut.
// Viser un mur, ou presser contre une voisine, colle aussi : la machine ne s'y enfonce jamais. Le côté où l'on se tient ne se colle pas.
// Une aide au geste, pas une règle : validatePlacement (sim/geometry.js) juge seul la position rendue. Fonctions pures.
import { DEFS } from '../data/catalog.js';
import { ROOM, COUNTER, KIOSK, STAFF_ZONES, footprint, rotVec, useZone } from './geometry.js';

export const MAGNET = 0.2;                           // m : sous ce jour, on colle
const TOUCH = 0.05;                                  // m : deux machines se font face sur au moins cela pour être voisines
const SLACK = 1e-6;
const DECIMALS = 1e4;
const AXES = Object.freeze(['x', 'z']);
const ROOM_END = Object.freeze({ x: ROOM.w, z: ROOM.d });
const tidy = (v) => Math.round(v * DECIMALS) / DECIMALS;
const other = (a) => (a === 'x' ? 'z' : 'x');
const lo = (b, a) => b[`${a}0`]; const hi = (b, a) => b[`${a}1`];
const near = (list) => list.reduce((best, c) => (!best || Math.abs(c.by) < Math.abs(best.by) ? c : best), null);
// Enfoncée : le déplacement qui dégage de tout, s'il va d'un seul côté. Sinon le bord le plus proche.
function choose(list) {
  const pushed = list.filter((c) => c.push); const one = pushed.length && pushed.every((c) => Math.sign(c.by) === Math.sign(pushed[0].by));
  return one ? pushed.reduce((best, c) => (Math.abs(c.by) > Math.abs(best.by) ? c : best)) : near(pushed.length ? pushed : list);
}

// L'aile du personnel et le comptoir, d'un seul tenant : dos au mur de la réserve, on se colle comme contre un mur.
const parts = [COUNTER, ...STAFF_ZONES];
const WING = Object.freeze({ id: 'wing', x0: 0, z0: 0, x1: Math.max(...parts.map((b) => b.x1)), z1: Math.max(...parts.map((b) => b.z1)) });

// Côté où l'on se tient : { a: 'x' | 'z', s: 1 | −1 } ; null pour un marquage au sol, qui se colle de partout.
function frontOf(def, rot) {
  if (def.use.d <= def.d) return null; const [fx, fz] = rotVec(rot);
  return fx ? { a: 'x', s: fx } : { a: 'z', s: fz };
}
const isFront = (front, a, s) => front?.a === a && front.s === s;

// Voisines d'une machine : emprises des objets posés, avec leur façade ; et places gardées devant elles, dont on se décale sans s'y coller (keep).
function neighbours(items, ignoreId) {
  return items.filter((it) => !it.stored && it.id !== ignoreId && DEFS[it.def]).map((it) => ({ id: it.id, flat: Boolean(DEFS[it.def].walkable), ...footprint(DEFS[it.def], it.x, it.z, it.rot), front: frontOf(DEFS[it.def], it.rot) }));
}
function placesKept(items, ignoreId) {
  return items.filter((it) => !it.stored && it.id !== ignoreId && DEFS[it.def] && !DEFS[it.def].walkable).map((it) => ({ id: `place:${it.id}`, of: it.id, ...useZone(DEFS[it.def], it.x, it.z, it.rot), front: null, keep: true }));
}

// Déplacements d'un axe qui font toucher un bord : murs, aile du personnel, voisines. box : emprise au point visé ; at : ce point.
// Un marquage au sol se colle aussi devant une machine : on marche dessus pour y aller.
function contacts(a, { box, at, front, around, flat = false, walls = true, keep = false }) {
  const b = other(a); const out = []; const faces = (o) => Math.min(hi(box, b), hi(o, b)) - Math.max(lo(box, b), lo(o, b)) > TOUCH;
  const add = (by, o, gap) => out.push({ by, id: o?.id ?? null, of: o?.of ?? o?.id ?? null, push: gap < -SLACK });
  if (walls) {
    if (!isFront(front, a, -1) && lo(box, a) < MAGNET) add(-lo(box, a), null, lo(box, a));
    if (!isFront(front, a, 1) && hi(box, a) > ROOM_END[a] - MAGNET) add(ROOM_END[a] - hi(box, a), null, ROOM_END[a] - hi(box, a));
  }
  for (const o of walls ? [WING, KIOSK, ...around] : around) {
    if (!faces(o)) continue; const any = flat || o.flat; const most = keep || o.keep ? 0 : MAGNET;      // place gardée : on s'en écarte, elle n'attire pas
    // Bord bas contre le bord haut de l'obstacle, puis l'inverse : jour de moins de 20 cm, ou machine enfoncée alors que le point visé est dehors.
    const before = lo(box, a) - hi(o, a); if (before < most && at[a] >= hi(o, a) && (any || (!isFront(front, a, -1) && !isFront(o.front, a, 1)))) add(-before, o, before);
    const after = lo(o, a) - hi(box, a); if (after < most && at[a] <= lo(o, a) && (any || (!isFront(front, a, 1) && !isFront(o.front, a, -1)))) add(after, o, after);
  }
  return out;
}
// Façades alignées avec la voisine touchée sur l'autre axe : même sens, l'avant contre l'avant ; sinon le bord le plus proche.
function alignment(a, box, mate, front) {
  const edges = [{ by: lo(mate, a) - lo(box, a), s: -1 }, { by: hi(mate, a) - hi(box, a), s: 1 }]; const same = front?.a === a && mate.front?.a === a && mate.front.s === front.s;
  const ahead = same ? edges.filter((e) => e.s === front.s && Math.abs(e.by) <= MAGNET) : [];
  return near(ahead.length ? ahead : edges.filter((e) => Math.abs(e.by) <= MAGNET));
}
// Enfoncée dans un même obstacle sur les deux axes, on ne ressort que par le plus court.
function oneWay(x, z) {
  if (!x || !z || x.of === null || x.of !== z.of) return [x, z];
  return Math.abs(x.by) <= Math.abs(z.by) ? [x, null] : [null, z];
}
const snapTo = (v, step) => (step > 0 ? Math.round(v / step) * step : v);

// Position rendue pour le point visé : { x, z }. step : pas de la grille (0 : aucun), pour l'axe que rien ne retient ; items : objets de la partie.
export function settle(defId, point, rot, { step = 0, items = [], ignoreId = null } = {}) {
  const def = DEFS[defId]; if (!def) return Object.freeze({ x: point.x, z: point.z });
  const front = frontOf(def, rot); const machines = neighbours(items, ignoreId); const around = def.walkable ? machines : [...machines, ...placesKept(items, ignoreId)]; const solid = machines.filter((o) => !o.flat); const pos = { x: point.x, z: point.z }; const held = { x: null, z: null };
  // Bords de la machine ; et, sur les côtés, sa propre place devant elle, qu'une voisine ne doit pas mordre.
  const edges = (a, at) => choose([...contacts(a, { box: footprint(def, pos.x, pos.z, rot), at, front, around, flat: Boolean(def.walkable) }), ...(front && front.a !== a ? contacts(a, { box: useZone(def, pos.x, pos.z, rot), at, front, around: solid, walls: false, keep: true }) : [])]);
  const read = (a) => edges(a, point);
  const hold = (a, c) => { if (!c) return; pos[a] += c.by; held[a] = c; };
  const [x, z] = oneWay(read('x'), read('z')); hold('x', x); hold('z', z);
  // Axe libre : la voisine touchée l'aligne, sinon la grille ; et la grille ne laisse pas non plus un jour trop fin.
  for (const a of AXES) {
    if (held[a]) continue; const mate = machines.find((o) => o.id === held[other(a)]?.id);
    const line = () => (mate ? alignment(a, footprint(def, pos.x, pos.z, rot), mate, front) : null);
    const free = line(); if (free) { pos[a] += free.by; held[a] = { ...free, id: null }; continue; }
    pos[a] = snapTo(point[a], step); const late = line() ?? edges(a, { ...pos, [a]: point[a] }); if (late) { pos[a] += late.by; held[a] = late; }
  }
  return Object.freeze({ x: tidy(pos.x), z: tidy(pos.z) });
}

// Place d'où vient la machine en main, si on la vise à peu près, dans le même sens : l'endroit où la reposer sans rien changer. null sinon. C'est
// validatePlacement qui dit si elle peut encore y aller : pas si elle y recouvre un autre objet.
const HOME = 0.5;                                    // m
export function homeSpot(items, id, point, rot) {
  const it = items.find((i) => i.id === id && !i.stored && i.rot === rot);
  return it && Math.hypot(it.x - point.x, it.z - point.z) <= HOME ? Object.freeze({ x: it.x, z: it.z }) : null;
}

// Rotation qui met le dos au mur visé, ou null loin des murs : la plus proche des quatre façades de la salle, puis le mur de la réserve.
export function backTo(defId, point) {
  const def = DEFS[defId]; if (!def) return null; const reach = def.d / 2 + MAGNET;
  const walls = [{ by: point.z, rot: 0 }, { by: point.x, rot: 3 }, { by: ROOM.d - point.z, rot: 2 }, { by: ROOM.w - point.x, rot: 1 }];
  if (point.x < WING.x1 && point.z >= WING.z1) walls.push({ by: point.z - WING.z1, rot: 0 });
  const best = walls.reduce((a, w) => (w.by < a.by ? w : a)); return best.by <= reach ? best.rot : null;
}
