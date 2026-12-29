// Coque de la salle réaliste, partie pure (aucun Three.js) : néons, lampes, sols, faces des murs, ombre des angles et lumière du
// jour reçue par chaque point. Tout est calculé d'après le plan du local (Game.plan()) : aucune coordonnée recopiée.
// Repère du jeu : x vers la droite, z s'éloigne de la façade (z = 0), y vertical.
import { parquetZones, facadePiers, facadeSpans, facadePanels } from './layout.js';
import { cornerShade } from '../ui/pbr-uv.js';
import { OPENING, WALL } from '../data/terrain.js';
import { outline } from '../sim/terrain.js';

export const DOOR_HEAD = 2.3;        // m : hauteur sous traverse de la porte de façade
export const KICK = 0.1;             // m : soubassement de la façade
export const NEON = Object.freeze({ length: 1.26, width: 0.13 });
const NEON_GRID = Object.freeze({ x: [0.135, 0.385, 0.615, 0.865], z: [0.18, 0.5, 0.82] });      // parts de la salle
const ANNEX_NEONS = Object.freeze({ x: [0.125, 0.375, 0.625, 0.875], z: [0.18, 0.5, 0.82] });
const LAMP_GRID = Object.freeze({ x: [0.258, 0.742], z: [0.18, 0.5, 0.82] });
const ROOM_LAMP = 0.2;               // une petite pièce fermée demande moins de lumière que la salle
const CLEAR = 1.7;                   // m entre une lampe et une cloison : plus près, le mur serait brûlé
const STAFF = Object.freeze(['office', 'passage', 'reserve']);
const FRONT = 0.02;                  // m devant une face, pour savoir ce qui la touche

const byId = (list, id) => list.find((e) => e.id === id);
const center = (r) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
const holds = (b, x, z) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;
const freeze = (list) => Object.freeze(list.map((o) => Object.freeze(o)));
const grid = ({ x, z }, { w, d }) => z.flatMap((fz) => x.map((fx) => ({ x: w * fx, z: d * fz })));
const fullWalls = (plan) => plan.walls.filter((w) => w.y1 >= plan.room.h);

// Néons du plafond : une grille dans la salle, un au milieu de chaque pièce du personnel. turn : tube posé le long de z.
export function neonSpots(plan) {
  const box = (p) => ({ x0: p.x - NEON.length / 2, x1: p.x + NEON.length / 2, z0: p.z - NEON.width / 2, z1: p.z + NEON.width / 2 });
  const hall = grid(NEON_GRID, plan.room).filter((p) => !plan.staffZones.some((s) => overlaps(box(p), s))).map((p) => ({ ...p, room: 'hall', turn: false }));
  const rooms = STAFF.map((id) => { const r = byId(plan.rooms, id); return { ...center(r), room: id, turn: r.x1 - r.x0 < NEON.length * 1.2 }; });
  return freeze([...hall, ...rooms]);
}
// Lampes calculées : une pour deux néons dans la salle, une par pièce fermée. Leur nombre ne change jamais en cours de partie.
export function lampSpots(plan) {
  const wing = plan.walls.find((w) => w.id === 'wing_back'); const away = (p) => (p.z < wing.z1 ? { ...p, x: Math.max(p.x, wing.x1 + CLEAR) } : p);
  return freeze([...grid(LAMP_GRID, plan.room).map((p) => ({ ...away(p), room: 'hall', power: 1 })), ...['office', 'reserve'].map((id) => ({ ...center(byId(plan.rooms, id)), room: id, power: ROOM_LAMP }))]);
}

// Sols, sans chevauchement : parquet de l'accueil et du bureau (mêmes zones que le bruit des pas), béton de la réserve, caoutchouc.
export function floorZones(plan) {
  const { w, d } = plan.room; const parquet = parquetZones(plan); const reserve = byId(plan.rooms, 'reserve'); const back = byId(plan.walls, 'wing_back').z1; const right = Math.max(...parquet.map((z) => z.x1));
  return freeze([
    ...parquet.map((z) => ({ name: 'parquet', x0: z.x0, x1: z.x1, z0: z.z0, z1: z.z1 })), { name: 'beton', x0: reserve.x0, x1: reserve.x1, z0: reserve.z0, z1: reserve.z1 },
    { name: 'caoutchouc', x0: right, x1: w, z0: 0, z1: back }, { name: 'caoutchouc', x0: 0, x1: w, z0: back, z1: d },
  ]);
}

// Face verticale : origin (coin bas, là où commence u), n (normale), w et h (mètres). u = (−n.z, n.x) : l'image n'est jamais en miroir.
const face = (id, wall, n, x0, x1, z0, z1, y0, y1) => {
  const w = n.x ? z1 - z0 : x1 - x0; const origin = { x: n.x ? (n.x > 0 ? x1 : x0) : n.z > 0 ? x1 : x0, z: n.x ? (n.x > 0 ? z0 : z1) : n.z > 0 ? z1 : z0 };
  return Object.freeze({ id, wall, n: Object.freeze(n), origin: Object.freeze(origin), w, h: y1 - y0, y0 });
};
const LEFT = { x: -1, z: 0 }; const RIGHT = { x: 1, z: 0 }; const TOWARD = { x: 0, z: -1 }; const AWAY = { x: 0, z: 1 };
// Murs extérieurs, vus de la salle.
export function outerFaces(plan) {
  const { w, d, h } = plan.room;
  return Object.freeze([face('wall_left', 'wall_left', RIGHT, 0, 0, 0, d, 0, h), face('wall_right', 'wall_right', LEFT, w, w, 0, d, 0, h), face('wall_back', 'wall_back', TOWARD, 0, w, d, d, 0, h)]);
}
// --- Parcelles (sim/terrain.js) : murs vus de dedans, ancien mur de droite ouvert, néons, et ce qui fait de l'ombre dans les angles ---
export const annexFaces = (site, h) => outline(site.lots).filter((o) => o.lot !== 'base').map((o) => ({ side: o.side, axis: o.axis, sign: o.sign, face: o.axis === 'x' ? face(`${o.lot}_${o.side}`, o.side, { x: -o.sign, z: 0 }, o.at, o.at, o.from, o.to, 0, h) : face(`${o.lot}_${o.side}`, o.side, { x: 0, z: -o.sign }, o.from, o.to, o.at, o.at, 0, h) }));
// Bouts de mur restants (room : côté salle, annex : côté parcelle), leurs tranches, et le linteau des deux côtés.
export function openingFaces({ d, h }) {
  const { x, z0, z1, y0 } = OPENING; const x1 = x + WALL.thick; const at = (id, n, a, b, lo, hi) => (n.x ? face(id, 'wall_right', n, n.x < 0 ? x : x1, n.x < 0 ? x : x1, a, b, lo, hi) : face(id, 'wall_right', n, x, x1, a, a, lo, hi));
  return Object.freeze({ room: [at('jambe_r0', LEFT, 0, z0, 0, h), at('jambe_r1', LEFT, z1, d, 0, h)], annex: [at('jambe_a0', RIGHT, 0, z0, 0, h), at('jambe_a1', RIGHT, z1, d, 0, h)],
    ends: [at('bout_0', AWAY, z0, z0, 0, y0), at('bout_1', TOWARD, z1, z1, 0, y0), at('bout_2', AWAY, d, d, 0, h)], top: [at('linteau_r', LEFT, z0, z1, y0, h), at('linteau_a', RIGHT, z0, z1, y0, h)] });
}
export const annexNeons = (site) => freeze(site.lots.filter((l) => l.id !== 'base').flatMap((l) => ANNEX_NEONS.z.flatMap((fz) => ANNEX_NEONS.x.map((fx) => ({ x: l.x0 + (l.x1 - l.x0) * fx, z: l.z0 + (l.z1 - l.z0) * fz, room: l.id, turn: false })))));
export const siteBoxes = (plan, site) => [...site.exterior, ...site.walls.filter((w) => !w.kind), ...plan.walls];
// Cloisons pleine hauteur et linteaux : chaque face, sauf celles qui touchent un autre mur ou le dehors.
export function innerFaces(plan) {
  const { w, d } = plan.room; const walls = fullWalls(plan);
  const open = (box, n, y) => { const x = n.x ? (n.x > 0 ? box.x1 : box.x0) + n.x * FRONT : (box.x0 + box.x1) / 2; const z = n.z ? (n.z > 0 ? box.z1 : box.z0) + n.z * FRONT : (box.z0 + box.z1) / 2; return x > 0 && x < w && z > 0 && z < d && !walls.some((o) => o !== box && y > o.y0 && y < o.y1 && holds(o, x, z)); };
  return Object.freeze(walls.flatMap((b) => [['l', LEFT], ['r', RIGHT], ['t', TOWARD], ['a', AWAY]].filter(([, n]) => open(b, n, (b.y0 + b.y1) / 2)).map(([k, n]) => face(`${b.id}:${k}`, b.id, n, b.x0, b.x1, b.z0, b.z1, b.y0, b.y1))));
}
export const lowWalls = (plan) => Object.freeze(plan.walls.filter((w) => w.y1 < plan.room.h));

// Distance horizontale d'un point à une boîte.
const gap = (b, x, z) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));
const outside = ({ w, d }) => [{ x0: -1, x1: 0, z0: -1, z1: d + 1 }, { x0: w, x1: w + 1, z0: -1, z1: d + 1 }, { x0: -1, x1: w + 1, z0: d, z1: d + 1 }];
const alongX = (b) => b.x1 - b.x0 > b.z1 - b.z0;
// Ombre douce des angles au point p d'une surface de normale n : 1 = pleine lumière. Seul ce qui est devant la face compte (un mur ne
// s'assombrit pas lui-même), et deux pans du même alignement ne comptent qu'une fois.
export function shadeAt(plan, p, n, boxes = [...outside(plan.room), ...plan.walls]) {
  const flat = Math.abs(n.y) > 0.5; const behind = (b) => !flat && (n.x > 0 ? b.x1 <= p.x : n.x < 0 ? b.x0 >= p.x : n.z > 0 ? b.z1 <= p.z : b.z0 >= p.z);
  const near = [Infinity, Infinity]; for (const b of boxes) { if (behind(b) || p.y < (b.y0 ?? 0) || p.y > (b.y1 ?? Infinity)) continue; const k = alongX(b) ? 1 : 0; near[k] = Math.min(near[k], gap(b, p.x, p.z)); }
  return cornerShade([...near, ...(flat ? [] : [p.y, plan.room.h - p.y])].filter(Number.isFinite));
}

// Vitrages fixes de la façade { x0, x1, y0, y1 } : la porte est derrière son rideau, l'imposte au-dessus reste claire.
export function glassPanes(plan) {
  const top = plan.room.h; const { door } = plan;
  return freeze([...facadePanels(plan, facadeSpans(plan, facadePiers(plan))).map((s) => ({ x0: s.x0, x1: s.x1, y0: KICK, y1: top })), { x0: door.x0, x1: door.x1, y0: DOOR_HEAD, y1: top }]);
}
// Le segment ab traverse-t-il la boîte ? Méthode des dalles, en trois dimensions.
function crosses(b, a, dx, dy, dz) {
  let t0 = 0.001; let t1 = 0.999;
  for (const [p, d, lo, hi] of [[a.x, dx, b.x0, b.x1], [a.y, dy, b.y0, b.y1], [a.z, dz, b.z0, b.z1]]) { if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return false; continue; } const u = (lo - p) / d; const v = (hi - p) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); if (t0 >= t1) return false; }
  return true;
}
const CELL = 0.9;                    // m : pas des points pris sur les vitres
const CLOSE = 0.2;                   // m² : contre la vitre, la distance ne descend pas plus bas
// Part de la lumière du ciel reçue au point p (0 à 1), par les vitrages, cloisons comprises. Sert quand le courant est coupé.
export function skyAt(plan, p, n, panes = glassPanes(plan)) {
  let sum = 0;
  for (const g of panes) {
    const nx = Math.max(1, Math.round((g.x1 - g.x0) / CELL)); const ny = Math.max(1, Math.round((g.y1 - g.y0) / (CELL * 1.6))); const area = ((g.x1 - g.x0) * (g.y1 - g.y0)) / (nx * ny);
    for (let i = 0; i < nx; i += 1) for (let j = 0; j < ny; j += 1) {
      const dx = g.x0 + ((i + 0.5) * (g.x1 - g.x0)) / nx - p.x; const dy = g.y0 + ((j + 0.5) * (g.y1 - g.y0)) / ny - p.y; const dz = -p.z; const r2 = Math.max(CLOSE, dx * dx + dy * dy + dz * dz); const facing = (dx * n.x + dy * n.y + dz * n.z) / Math.sqrt(r2);
      if (facing <= 0 || dz >= 0 || plan.walls.some((w) => crosses(w, p, dx, dy, dz))) continue; sum += (area * facing * (-dz / Math.sqrt(r2))) / (Math.PI * r2);
    }
  }
  return Math.min(1, sum);
}
