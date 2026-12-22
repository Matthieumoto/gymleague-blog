// Labo, partie pure : accès local, plan de la salle meublée, points de vue, déplacement. Aucun Three.js, aucun DOM.
// Repère du jeu : x vers la droite, z s'éloigne de la façade, y vertical. Cap 0 = regard vers +z.
// Une machine de rot 0 a son avant vers +z ; rot 1 vers -x, 2 vers la façade, 3 vers +x (comme sim/geometry.js).
import { DEFS } from '../data/catalog.js';

export const isLocalHost = (host) => host === 'localhost' || host === '127.0.0.1';

export const ROOM = Object.freeze({ w: 12, d: 10, h: 3.8 });      // dimensions du local du jeu
export const EYE = 1.65;             // m : hauteur des yeux
export const RADIUS = 0.25;          // m : encombrement du visiteur
export const RAW = Object.freeze({ x: 2, z: 2 });      // coin non rénové : béton nu et mur abîmé
export const RAW_Y = -0.012;         // m : le béton est sous les dalles de caoutchouc
export const ENTRY = 1.25;           // m : bande de parquet le long de la vitrine
export const DESK = Object.freeze({ x: 4.9, z: 5.1 });     // parquet de l'accueil : de x = 0 à DESK.x, jusqu'à z = DESK.z
export const BAY = Object.freeze({ x0: 0.45, x1: 11.55, sill: 0.1 });   // baie vitrée, porte comprise
export const DOOR = Object.freeze({ x0: 5, x1: 7, top: 2.25 });

const spot = (o) => Object.freeze(o);
const at = (id, model, x, z, rot = 0, more = {}) => spot({ id, model, x, z, rot, ...more });
export const PLACES = Object.freeze({
  box: spot({ x: 11.3, z: 8.55 }), sheet: spot({ x: 1.08, z: 0.98 }), old: spot({ plates: spot({ x: 0.34, z: 0.36 }), bench: spot({ x: 0.24, z: 1.38 }) }),
  mirror: spot({ x: 5.25, y: 1.33, w: 6.4, h: 2 }), bar: spot({ x: 2.95, z: 6.45, kgs: Object.freeze([20, 10]) }),
});
// Machines du catalogue. Dans l'ordre où la touche M les montre.
export const MACHINES = Object.freeze([
  at('banc-1', 'bench', 5.35, 7.5), at('tapis-1', 'treadmill', 8.2, 2.35, 2), at('velo-1', 'bike_upright', 10.25, 2.05, 2), at('pec-deck', 'pec_fly', 11.15, 5.2, 1), at('tirage', 'lat_pulldown', 9.75, 8.9, 2), at('leg-curl', 'leg_curl', 10.95, 6.95, 1),
  at('halteres', 'dumbbell_rack', 2.55, 9.7, 2), at('kettlebells', 'kettlebell_rack', 3.95, 9.68, 2), at('couloir', 'carry_lane', 8.2, 4.7, 1), at('banc-2', 'bench', 7.5, 7.5), at('tapis-2', 'treadmill', 9.3, 2.35, 2), at('velo-2', 'bike_upright', 7.2, 2.05, 2),
]);
// Mobilier. y : hauteur de pose. solid : emprise au sol [largeur, profondeur] ; absent = posé sur un meuble ou au mur.
export const FURNITURE = Object.freeze([
  at('comptoir', 'counter', 3.2, 2.6, 2, { solid: [2, 0.6] }), at('caisse', 'till', 3.0, 2.62, 0, { y: 1.05 }), at('terminal', 'terminal', 2.62, 2.62, 0, { y: 1.05 }), at('clochette', 'bell', 3.75, 2.52, 2, { y: 1.05 }),
  at('borne', 'kiosk', 4.65, 2.7, 2, { solid: [0.34, 0.3] }), at('bureau', 'desk', 0.33, 4.2, 3, { solid: [1.3, 0.6] }), at('fauteuil', 'office_chair', 1.12, 4.2, 1, { solid: [0.5, 0.5] }), at('ordinateur', 'computer', 0.31, 4.2, 3, { y: 0.75 }), at('telephone', 'phone', 0.4, 3.72, 3, { y: 0.75 }),
  at('etagere', 'shelf', 0.245, 2.75, 3, { solid: [1.3, 0.45] }), at('horloge', 'clock', 0, 4.2, 3, { y: 2.25 }), at('casiers', 'lockers', 0.27, 6.6, 3, { solid: [2, 0.5] }), at('fontaine', 'water_fountain', 0.2, 7.95, 3, { solid: [0.36, 0.36] }), at('toilettes', 'wc', 0.82, 9.18, 3, { solid: [1.6, 1.6] }),
  at('tableau', 'breaker', 0, 5.3, 3, { y: 1.5 }), at('vanne', 'valve', 0, 1.82, 3, { y: RAW_Y }), at('extincteur', 'extinguisher', 11.885, 3.95, 1, { y: 0.75 }), at('plante-1', 'plant', 11.4, 9.45, 0, { solid: [0.5, 0.5] }), at('plante-2', 'plant', 4.35, 0.48, 2, { solid: [0.5, 0.5] }),
  at('carton-1', 'carton', 0.245, 2.42, 3, { y: 0.145 }), at('carton-2', 'carton', 0.245, 3.0, 3, { y: 0.645 }), at('carton-3', 'carton', 0.27, 2.45, 3, { y: 1.145 }),
]);

const box = (id, x0, x1, z0, z1) => Object.freeze({ id, x0, x1, z0, z1 });
const footprint = (id, x, z, rot, [w, d]) => { const [a, b] = rot % 2 ? [d, w] : [w, d]; return box(id, x - a / 2, x + a / 2, z - b / 2, z + b / 2); };
const inRoom = (b) => box(b.id, Math.max(0, b.x0), Math.min(ROOM.w, b.x1), Math.max(0, b.z0), Math.min(ROOM.d, b.z1));
// Ce qui arrête le visiteur et les clients. Le couloir de portage se traverse ; un banc prend la largeur de sa barre.
export const OBSTACLES = Object.freeze([
  ...MACHINES.filter((m) => !DEFS[m.model].walkable).map((m) => footprint(m.id, m.x, m.z, m.rot, m.model === 'bench' ? [1.9, DEFS.bench.d] : [DEFS[m.model].w, DEFS[m.model].d])),
  ...FURNITURE.filter((f) => f.solid).map((f) => footprint(f.id, f.x, f.z, f.rot, f.solid)),
  footprint('caisse-de-saut', PLACES.box.x, PLACES.box.z, 0, [0.56, 0.66]), footprint('barre-au-sol', PLACES.bar.x, PLACES.bar.z, 0, [2.2, 0.46]),
  box('drap', 0.5, 1.68, 0.4, 1.56), box('disques', 0.05, 0.6, 0.08, 0.64), box('vieux-banc', 0.05, 0.42, 0.88, 1.88),
].map(inRoom));

// Libre pour un corps de rayon r, dans la salle et hors des obstacles ; except : obstacle ignoré.
export const isFree = (x, z, r = RADIUS, except = null) => x >= r && x <= ROOM.w - r && z >= r && z <= ROOM.d - r
  && !OBSTACLES.some((o) => { if (o.id === except) return false; const dx = x - Math.min(o.x1, Math.max(o.x0, x)); const dz = z - Math.min(o.z1, Math.max(o.z0, z)); return Math.hypot(dx, dz) < r; });

const STEP = 0.05;
// Déplacement de (dx, dz) mètres, découpé en petits pas ; un axe bloqué n'arrête pas l'autre : on glisse le long des parois.
export function walk(from, dx, dz) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / STEP)); let { x, z } = from;
  for (let i = 0; i < n; i += 1) { if (isFree(x + dx / n, z)) x += dx / n; if (isFree(x, z + dz / n)) z += dz / n; }
  return { x, z };
}

// Point de vue : position, hauteur des yeux, point regardé [x, y, z] → cap et tangage.
export function view(id, label, x, z, y, [ax, ay, az], fov = 70) {
  const [dx, dy, dz] = [ax - x, ay - y, az - z];
  return Object.freeze({ id, label, x, z, y, fov, yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) });
}

// Panneau d'échantillons sur le mur de droite : n plaques, rangées de cinq. z, y : centre de la plaque.
const COLUMNS = 5; const PITCH_Z = 0.46; const PITCH_Y = 0.52; const TOP = 2.2; const FIRST_Z = 1.35; const PLATE = 0.36;
export const sampleSpots = (n) => Array.from({ length: n }, (_, i) => Object.freeze({
  z: FIRST_Z + (COLUMNS - 1 - (i % COLUMNS)) * PITCH_Z, y: TOP - Math.floor(i / COLUMNS) * PITCH_Y, size: PLATE,
}));
