// Labo matières, partie pure : accès local, plan du coin de salle, points de vue, déplacement. Aucun Three.js, aucun DOM.
// Repère du jeu : x vers la droite, z s'éloigne de la façade, y vertical. Cap 0 = regard vers +z.

export const isLocalHost = (host) => host === 'localhost' || host === '127.0.0.1';

export const ROOM = Object.freeze({ w: 6, d: 5, h: 3 });
export const EYE = 1.65;             // m : hauteur des yeux
export const RADIUS = 0.25;          // m : encombrement du visiteur
export const RAW = Object.freeze({ x: 2, z: 2 });      // coin non rénové : béton nu et mur abîmé
export const ENTRY = 1;              // m : bande de parquet le long de la vitrine
export const BAY = Object.freeze({ x0: 0.45, x1: 5.55, sill: 0.1 });   // baie vitrée

const spot = (o) => Object.freeze(o);
export const PLACES = Object.freeze({
  bench: spot({ x: 3, z: 2.75, rot: 0 }), rack: spot({ x: 1.05, z: 4.68, rot: Math.PI }), box: spot({ x: 5.35, z: 4.42 }),
  sheet: spot({ x: 1.08, z: 0.98 }), old: spot({ plates: spot({ x: 0.34, z: 0.36 }), bench: spot({ x: 0.24, z: 1.38 }) }), mirror: spot({ x: 2.25, y: 1.33, w: 3.7, h: 2 }),
});
export const KETTLEBELLS = Object.freeze([spot({ kg: 24, x: 2.02, z: 4.62, turn: 0.2 }), spot({ kg: 16, x: 2.34, z: 4.64, turn: -0.35 }), spot({ kg: 8, x: 2.62, z: 4.63, turn: 0.1 })]);

const box = (id, x0, x1, z0, z1) => Object.freeze({ id, x0, x1, z0, z1 });
export const OBSTACLES = Object.freeze([
  box('banc', 2.05, 3.95, 2.09, 3.41), box('ratelier', 0.45, 1.65, 4.42, 4.95), box('kettlebells', 1.85, 2.75, 4.5, 4.78),
  box('caisse', 5.08, 5.62, 4.1, 4.74), box('drap', 0.5, 1.68, 0.4, 1.56), box('disques', 0.05, 0.6, 0.08, 0.64), box('vieux-banc', 0.05, 0.42, 0.88, 1.88),
]);

export const isFree = (x, z) => x >= RADIUS && x <= ROOM.w - RADIUS && z >= RADIUS && z <= ROOM.d - RADIUS
  && !OBSTACLES.some((o) => { const dx = x - Math.min(o.x1, Math.max(o.x0, x)); const dz = z - Math.min(o.z1, Math.max(o.z0, z)); return Math.hypot(dx, dz) < RADIUS; });

const STEP = 0.05;
// Déplacement de (dx, dz) mètres, découpé en petits pas ; un axe bloqué n'arrête pas l'autre : on glisse le long des parois.
export function walk(from, dx, dz) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / STEP)); let { x, z } = from;
  for (let i = 0; i < n; i += 1) { if (isFree(x + dx / n, z)) x += dx / n; if (isFree(x, z + dz / n)) z += dz / n; }
  return { x, z };
}

// Point de vue : position, hauteur des yeux, point regardé [x, y, z] → cap et tangage.
const view = (id, label, x, z, y, at, fov = 70) => {
  const [dx, dy, dz] = [at[0] - x, at[1] - y, at[2] - z];
  return Object.freeze({ id, label, x, z, y, fov, yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) });
};
export const VIEWS = Object.freeze([
  view('ensemble', 'Vue d’ensemble', 5.35, 0.42, EYE, [2.1, 0.95, 3.7], 75),
  view('cuir', 'Banc cuir', 3.68, 1.72, 1.02, [2.98, 0.44, 2.72], 52),
  view('halteres', 'Haltères métal', 1.62, 3.62, 1.12, [1.02, 0.52, 4.7], 50),
  view('miroir', 'Miroir', 4.35, 2.55, EYE, [2.3, 1.2, 5], 70),
  view('matieres', 'Échantillons', 4.25, 2.27, 1.4, [6, 1.37, 2.27], 64),
]);
// Vues de contrôle, pour les captures : ?vue=sol, etc.
export const EXTRA_VIEWS = Object.freeze([
  view('cuir-pres', 'Grain du cuir', 3.36, 2.1, 0.78, [3.02, 0.46, 2.48], 45),
  view('moletage', 'Poignée moletée', 1.0, 4.02, 1.04, [0.99, 0.78, 4.62], 34),
  view('sol', 'Sol rasant', 4.55, 1.75, 0.3, [2.4, 0.02, 3.9], 55),
  view('mur', 'Mur peint', 4.05, 3.45, 1.5, [5.25, 1.42, 5], 62),
  view('abime', 'Mur abîmé', 2.6, 1.5, EYE, [0.2, 1.05, 0.9], 65),
  view('barre', 'Barre et disques', 4.35, 3.55, 1.25, [3.75, 0.98, 3.1], 48),
  view('kettlebell', 'Kettlebells', 2.55, 3.95, 0.62, [2.28, 0.14, 4.65], 50),
  view('vitrine', 'Vitrine', 3.6, 3.9, EYE, [2.9, 1.25, 0], 75),
  view('banc', 'Banc entier', 4.6, 1.35, 1.45, [2.95, 0.55, 2.85], 52),
  view('ratelier', 'Râtelier entier', 2.35, 3.1, 1.5, [1.1, 0.45, 4.7], 52),
]);
export const findView = (id) => [...VIEWS, ...EXTRA_VIEWS].find((v) => v.id === id) ?? VIEWS[0];

// Panneau d'échantillons sur le mur de droite : n plaques, rangées de cinq. z, y : centre de la plaque.
const COLUMNS = 5; const PITCH_Z = 0.46; const PITCH_Y = 0.52; const TOP = 2.2; const FIRST_Z = 1.35; const PLATE = 0.36;
export const sampleSpots = (n) => Array.from({ length: n }, (_, i) => Object.freeze({
  z: FIRST_Z + (COLUMNS - 1 - (i % COLUMNS)) * PITCH_Z, y: TOP - Math.floor(i / COLUMNS) * PITCH_Y, size: PLATE,
}));
