// Par où un client monte sur sa machine et par où il en descend, partie pure : la simulation l'arrête devant l'avant de la machine, du côté
// des montants du banc ou de la console du tapis. L'affichage lui fait faire le tour à pied. Aucune règle, rien ne change dans la simulation.
// Repère du modèle : l'avant est -z, comme dans les fichiers .glb ; yaw = rotation.y de Three.js.
import { DEFS } from '../data/catalog.js';
import { footprint } from '../sim/geometry.js';

const QUARTER = Math.PI / 2;
const ROOMY = 0.22;                  // m libres autour des pas : en dessous, on passe de l'autre côté
const spec = (way, at, yaw, more = {}) => Object.freeze({ way: Object.freeze(way), at: Object.freeze(at), yaw, ...more });
// way : points de passage ; at : place d'où l'on s'installe ; yaw : cap à cette place. Le tout côté droit (x > 0), retourné pour l'autre côté.
// side : côté imposé, quand le mécanisme occupe l'autre.
export const BOARDING = Object.freeze({
  bench: spec([[1.26, -0.86], [1.22, -0.12]], [0.62, 0.32], -QUARTER), treadmill: spec([[0.76, -1.24]], [0.76, 0.42], 0.9), bike_upright: spec([[0.6, -0.78]], [0.52, 0.16], 0),
  pec_fly: spec([], [0, -0.98], 0), lat_pulldown: spec([[0.72, -1]], [0.7, -0.4], 0.35), leg_curl: spec([[0.72, -0.95]], [0.6, 0.02], -QUARTER, { side: -1 }),
});

// Chemin d'un côté, dans le repère du modèle : { way: [{ x, z }], at: { x, z }, yaw } ; null pour un poste libre (râteliers, couloir).
export function boardingOf(def, side = 1) {
  if (!Object.hasOwn(BOARDING, def)) return null; const b = BOARDING[def]; const s = b.side ?? (side < 0 ? -1 : 1); const point = ([x, z]) => Object.freeze({ x: x * s + 0, z });
  return Object.freeze({ way: Object.freeze(b.way.map(point)), at: point(b.at), yaw: b.yaw * s + 0 });
}

// Point du modèle → plan du local (z s'éloigne de la façade).
function onFloor(it, { x, z }) { const a = it.rot * QUARTER; const [c, s] = [Math.cos(a), Math.sin(a)]; return { x: it.x + x * c + z * s, z: it.z + x * s - z * c }; }
const gapTo = (p, b) => Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.z0 - p.z, 0, p.z - b.z1));

// Côtés de montée et de descente d'une machine posée : opposés si les deux sont libres (le suivant ne croise pas celui qui part), sinon le plus
// libre. items : objets de la partie ; room : { w, d } ; solids : autres obstacles, en boîtes { x0, x1, z0, z1 }.
export function sidesOf(it, items, { room, solids = [] }) {
  const forced = BOARDING[it.def]?.side; if (forced) return Object.freeze({ in: forced, out: forced }); const boxes = [...solids, ...items.filter((o) => o.id !== it.id && !o.stored && Object.hasOwn(DEFS, o.def) && !DEFS[o.def].walkable).map((o) => footprint(DEFS[o.def], o.x, o.z, o.rot))];
  const free = (side) => { const b = boardingOf(it.def, side); if (!b) return 0; return Math.min(...[...b.way, b.at].map((q) => { const p = onFloor(it, q); return Math.min(p.x, room.w - p.x, p.z, room.d - p.z, ...boxes.map((o) => gapTo(p, o))); })); };
  const [right, left] = [free(1), free(-1)]; if (right >= ROOMY && left >= ROOMY) return Object.freeze({ in: 1, out: -1 }); const best = right >= left ? 1 : -1; return Object.freeze({ in: best, out: best });
}
