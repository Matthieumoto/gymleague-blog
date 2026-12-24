// Repères du décor tirés du plan du local (Game.plan(), donc des exports de sim/geometry.js) : aucune coordonnée recopiée.
// Fonctions pures, sans Three.js : sols, objets posés (téléphone, clochette, caisse), coque, luminaires.
// Repère : x vers la droite, z s'éloigne de la façade (z = 0), y vertical.
import { HOTSPOTS } from '../data/hotspots.js';

const byId = (list, id) => list.find((e) => e.id === id);
const zone = (x0, x1, z0, z1) => Object.freeze({ x0, x1, z0, z1 });
const spot = (x, y, z) => Object.freeze({ x, y, z });
const ON_TOP = 0.02;                 // un objet posé dépasse de 2 cm du plateau
const MAX_PANEL = 1.6;               // m : largeur maximale d'un vitrage de façade entre deux montants

// Zones de parquet : l'accueil d'un seul tenant (passage, comptoir et devant du comptoir, jusqu'à la porte) et le bureau.
export function parquetZones(plan) {
  const office = byId(plan.rooms, 'office'); const back = byId(plan.walls, 'wing_back');
  return Object.freeze([
    zone(office.x1, plan.door.x0, 0, back.z1),
    zone(office.x0, office.x1, office.z0, office.z1),
  ]);
}

// Téléphone du bureau : sur le plateau, à droite de l'écran, côté chaise.
export function phoneSpot(plan) {
  const desk = byId(plan.furniture, 'desk');
  return spot(desk.x1 - 0.22, desk.y1 + ON_TOP, desk.z0 + 0.25);
}
// Clochette : côté clients (salle) du comptoir ; caisse : côté personnel (passage), à gauche du client qu'on sert.
export function bellSpot(plan) {
  const c = plan.counter;
  return spot(c.x1 - 0.14, c.y1 + ON_TOP, c.z0 + 0.35);
}
export function tillSpot(plan) {
  const c = plan.counter;
  return spot(c.x0 + 0.2, c.y1 + ON_TOP, c.z1 - 0.4);
}
// Rideau de la porte, au milieu des lames : le regard s'y pose quand elles descendent.
const SHUTTER_MID = 1.3;
export const shutterSpot = (plan) => spot((plan.door.x0 + plan.door.x1) / 2, SHUTTER_MID, 0);
// Écran de la borne de badge : au sommet du meuble, tourné vers l'entrée (−x). Sert au rendu et au bip positionnel.
export function kioskSpot(plan) {
  const k = byId(plan.furniture, 'kiosk');
  return spot(k.x0, k.y1 - 0.12, (k.z0 + k.z1) / 2);
}
// Châssis du banc sous son drap, tant qu'il dort dans la réserve : au chariot.
export const storedSpot = () => spot(HOTSPOTS.trolley.x, 0, HOTSPOTS.trolley.z);

// Murs extérieurs de la salle (la façade est vitrée, voir facadeSpans) avec leur normale sortante.
export function exteriorWalls(plan, t) {
  const { w, d, h } = plan.room;
  const wall = (id, x0, x1, z0, z1, nx, nz) => Object.freeze({ id, x0, x1, z0, z1, y0: 0, y1: h, n: Object.freeze({ x: nx, z: nz }) });
  return Object.freeze([
    wall('wall_left', -t, 0, -t, d + t, -1, 0),
    wall('wall_right', w, w + t, -t, d + t, 1, 0),
    wall('wall_back', -t, w + t, d, d + t, 0, 1),
  ]);
}
// Trumeaux pleins de la façade : un par commande fixée sur la façade (rideau), jamais devant la porte.
const PIER_HALF = 0.35;
const FACADE_DEPTH = 0.1;
export function facadePiers(plan) {
  const door = plan.door;
  return Object.freeze(Object.entries(HOTSPOTS).filter(([, h]) => h.z < FACADE_DEPTH && (h.x < door.x0 || h.x > door.x1))
    .map(([id, h]) => Object.freeze({ id, x0: Math.max(0, h.x - PIER_HALF), x1: Math.min(plan.room.w, h.x + PIER_HALF) }))
    .map((p) => (p.x1 > door.x0 && p.x0 < door.x0 ? { ...p, x1: door.x0 } : p.x0 < door.x1 && p.x1 > door.x1 ? { ...p, x0: door.x1 } : p))
    .sort((a, b) => a.x0 - b.x0));
}
// Vitrages de la façade : de part et d'autre de la porte, moins les trumeaux.
export function facadeSpans(plan, piers = []) {
  const cuts = [...piers, { x0: plan.door.x0, x1: plan.door.x1 }].sort((a, b) => a.x0 - b.x0);
  const spans = []; let x = 0;
  for (const c of cuts) { if (c.x0 > x) spans.push({ x0: x, x1: c.x0 }); x = Math.max(x, c.x1); }
  if (x < plan.room.w) spans.push({ x0: x, x1: plan.room.w });
  return spans;
}
// Vitrages coupés au droit des cloisons qui touchent la façade ; frosted : le bureau est derrière (film dépoli, on ne voit pas
// dedans depuis la rue, le jour passe).
export function facadePanels(plan, spans) {
  const cuts = plan.walls.filter((w) => w.z0 < FACADE_DEPTH && w.y1 >= plan.room.h);
  const office = byId(plan.rooms, 'office');
  const parts = cuts.reduce((list, w) => list.flatMap((s) => (w.x0 <= s.x0 || w.x1 >= s.x1 ? [s] : [{ x0: s.x0, x1: w.x0 }, { x0: w.x1, x1: s.x1 }])), [...spans]);
  return Object.freeze(parts.map((s) => Object.freeze({ x0: s.x0, x1: s.x1, frosted: office.z0 < FACADE_DEPTH && s.x0 >= office.x0 && s.x1 <= office.x1 })));
}
// Montants intermédiaires d'un vitrage : panneaux égaux, aucun plus large que maxPanel.
export function mullionXs(span, maxPanel = MAX_PANEL) {
  const n = Math.ceil((span.x1 - span.x0) / maxPanel - 1e-9);
  return Array.from({ length: Math.max(0, n - 1) }, (_, i) => span.x0 + ((i + 1) * (span.x1 - span.x0)) / n);
}

const inside = (p, b) => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1;
const center = (r) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
const STAFF_ROOMS = Object.freeze(['office', 'passage', 'reserve']);

// Luminaires du plafond : une grille dans la salle (hors pièces du personnel), un panneau au centre de chaque pièce.
export function ceilingFixtures(plan) {
  const { w, d } = plan.room;
  const hall = [0.25, 0.5, 0.75].flatMap((fx) => [0.18, 0.5, 0.82].map((fz) => ({ x: w * fx, z: d * fz, room: 'hall' })))
    .filter((p) => !plan.staffZones.some((s) => inside(p, s)));
  const rooms = STAFF_ROOMS.map((id) => ({ ...center(byId(plan.rooms, id)), room: id }));
  return Object.freeze([...hall, ...rooms].map((f) => Object.freeze(f)));
}
// Sources de lumière (peu nombreuses : coût du rendu) : deux dans la salle, une par pièce fermée.
export function roomLights(plan) {
  const { w, d } = plan.room;
  return Object.freeze([
    { x: w * 0.38, z: d * 0.5, room: 'hall' }, { x: w * 0.78, z: d * 0.5, room: 'hall' },
    { ...center(byId(plan.rooms, 'office')), room: 'office' }, { ...center(byId(plan.rooms, 'reserve')), room: 'reserve' },
  ].map((l) => Object.freeze(l)));
}

// Porte intérieure ouverte à 90° dans sa pièce (mur le long de z, comme le bureau et la réserve) : battant contre le
// chambranle du fond (z1), ou contre celui de devant (z0) s'il cacherait un meuble de la pièce. Poignée au bout libre.
const LEAF_T = 0.04;                 // épaisseur du battant
const LEAF_GAP = 0.005;              // jeu entre battant et chambranle
const LEAF_CLEAR = 0.15;             // dégagement voulu devant un meuble
const boxesOverlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
export function doorLeaf(plan, opening, { clearance = LEAF_CLEAR } = {}) {
  const room = byId(plan.rooms, opening.room);
  const intoLow = (room.x0 + room.x1) / 2 < opening.x0;
  const [x0, x1] = intoLow ? [opening.x0 - opening.width + 0.02, opening.x0] : [opening.x1, opening.x1 + opening.width - 0.02];
  const free = intoLow ? x0 : x1;
  const sides = [
    { hinge: 'z1', z0: opening.z1 - LEAF_GAP - LEAF_T, z1: opening.z1 - LEAF_GAP },
    { hinge: 'z0', z0: opening.z0 + LEAF_GAP, z1: opening.z0 + LEAF_GAP + LEAF_T },
  ];
  const furniture = plan.furniture.filter((f) => f.room === opening.room);
  const clear = (s) => furniture.every((f) => !boxesOverlap({ x0, x1, z0: s.z0 - clearance, z1: s.z1 + clearance }, f));
  const side = sides.find(clear) ?? sides[0];
  const handleZ = side.hinge === 'z1' ? side.z0 - 0.02 : side.z1 + 0.02;
  return Object.freeze({ x0, x1, z0: side.z0, z1: side.z1, hinge: side.hinge, handle: Object.freeze({ x: free + (intoLow ? 0.13 : -0.13), z: handleZ }) });
}

// Ligne de vue au sol entre deux points : aucun mur plein (linteaux au-dessus des yeux et muret en dessous exclus) ne la coupe.
// Sert à ne nommer en première personne que les clients qu'on voit vraiment. Méthode des dalles sur chaque mur.
const EYE_LEVEL = 1.7;
function segmentHitsBox(a, b, box) {
  let t0 = 0; let t1 = 1;
  for (const [p, d, lo, hi] of [[a.x, b.x - a.x, box.x0, box.x1], [a.z, b.z - a.z, box.z0, box.z1]]) {
    if (Math.abs(d) < 1e-12) { if (p <= lo || p >= hi) return false; continue; }
    const ta = (lo - p) / d; const tb = (hi - p) / d;
    t0 = Math.max(t0, Math.min(ta, tb)); t1 = Math.min(t1, Math.max(ta, tb));
    if (t0 >= t1) return false;
  }
  return true;
}
// walls : aussi ceux d'une salle agrandie (sightWalls).
export const sightWalls = (plan, site) => (site?.key ? [...plan.walls, ...site.walls, ...site.exterior] : plan.walls);
export function lineOfSight(plan, from, to, walls = plan.walls) {
  return walls.filter((w) => (w.y0 ?? 0) < EYE_LEVEL && (w.y1 ?? Infinity) > EYE_LEVEL).every((w) => !segmentHitsBox(from, to, w));
}
