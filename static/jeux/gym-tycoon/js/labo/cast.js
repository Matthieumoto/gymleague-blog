// Distribution du labo, partie pure : qui fait quoi, où, et les trajets des gens qui marchent. Treize personnes d'abord : une par
// machine, l'accueil, le badge et deux qui circulent ; trente avec les postes en double, des groupes et d'autres marcheurs.
// id : identifiant de client comme dans le jeu, l'apparence en découle (ui/people-look.js). role : use (poste), pose (geste sur place), walk (trajet aller-retour), stand (attend, discute). heading : cap du jeu (0 = +z).

const HALF = Math.PI; const RIGHT = Math.PI / 2;
const who = (id, name, o) => Object.freeze({ id, name, ...o });
const use = (id, name, station, o = {}) => who(id, name, { role: 'use', station, ...o });
const walk = (id, name, speed, ...points) => who(id, name, { role: 'walk', route: Object.freeze({ speed, pause: 2.4, points: Object.freeze(points.map(([x, z]) => Object.freeze({ x, z }))) }) });
const stand = (id, name, x, z, heading) => who(id, name, { role: 'stand', x, z, heading });

// Allers et retours dans le couloir de portage, charges en main.
const CARRY = Object.freeze({ speed: 1.05, pause: 0.9, points: Object.freeze([Object.freeze({ x: 6.55, z: 4.7 }), Object.freeze({ x: 9.85, z: 4.7 })]) });

export const CAST = Object.freeze([
  use('client-144', 'Malik', 'banc-1'), use('client-158', 'Lucie', 'tapis-1'), use('client-160', 'Hugo', 'velo-1'), use('client-178', 'Emma', 'pec-deck'), use('client-252', 'Karim', 'tirage'), use('client-414', 'Nora', 'leg-curl'),
  use('client-425', 'Théo', 'halteres', { x: 2.55, z: 8.72, heading: 0 }), use('client-460', 'Lina', 'kettlebells', { x: 3.95, z: 8.35, heading: 0 }), use('client-484', 'Bruno', 'couloir', { route: CARRY }),
  who('client-512', 'Clara', { role: 'pose', pose: 'comptoir', x: 3.4, z: 3.17, heading: HALF }), who('client-513', 'Sami', { role: 'badge', x: 4.64, z: 2.165, heading: 0 }),
  walk('client-527', 'Manon', 1.25, [5.75, 1.0], [5.75, 5.75], [8.6, 5.95]), walk('client-596', 'Yanis', 1.15, [1.15, 7.1], [1.15, 5.55], [5.35, 5.6], [5.35, 3.0]),
  use('client-698', 'Dylan', 'banc-2'), use('client-768', 'Adam', 'tapis-2'), use('client-802', 'Jade', 'velo-2'),
  stand('client-893', 'Fabien', 2.55, 1.72, 0), stand('client-912', 'Gaëlle', 3.45, 1.55, 0.2), stand('client-1033', 'Rayan', 5.45, 3.95, RIGHT), stand('client-1047', 'Zoé', 6.15, 3.8, -RIGHT - 0.2), stand('client-1066', 'Louis', 5.85, 4.55, HALF),
  stand('client-1067', 'Iris', 0.72, 7.95, -RIGHT), stand('client-1068', 'Hamid', 8.75, 6.3, -0.8), stand('client-1069', 'Sarah', 11.35, 7.95, HALF + 0.4), stand('client-1070', 'Jules', 6.42, 6.35, 0.1), stand('client-1071', 'Nadia', 0.85, 6.2, -RIGHT),
  walk('client-1072', 'Kévin', 1.35, [9.55, 6.1], [9.45, 5.75], [6.1, 5.75], [5.6, 6.1], [4.25, 6.0]), walk('client-1073', 'Inaya', 1.2, [3.7, 7.35], [1.55, 7.3], [1.5, 5.7], [4.6, 5.6]),
  walk('client-1074', 'Mathis', 1.3, [11.55, 3.1], [11.55, 4.2], [10.55, 3.8], [6.6, 3.72]), walk('client-1075', 'Chloé', 1.1, [6.35, 1.6], [6.45, 0.75], [4.95, 0.75], [4.95, 1.75]),
]);
export const COUNTS = Object.freeze([0, 13, 30]);

// Trajet aller-retour : place, cap et arrêt à l'instant t (s). Une pause à chaque bout.
export function onRoute({ points, speed, pause }, t) {
  const legs = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.z - points[i].z)); const total = legs.reduce((a, b) => a + b, 0); const go = total / speed; const lap = 2 * (go + pause); const u = ((t % lap) + lap) % lap;
  const out = u < go + pause; const done = Math.min(total, (out ? u : u - go - pause) * speed); const resting = done >= total; let left = out ? done : total - done; let i = 0; while (i < legs.length - 1 && left > legs[i]) { left -= legs[i]; i += 1; }
  const [a, b] = [points[i], points[i + 1]]; const k = Math.min(1, left / legs[i]); const s = out ? 1 : -1;
  return Object.freeze({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, heading: Math.atan2((b.x - a.x) * s, (b.z - a.z) * s), resting });
}
// Geste de badge répété : 2,6 s de geste toutes les 7 s ; again change à chaque passage ; ok : le lecteur a accepté la carte.
const BADGE = Object.freeze({ lap: 7, move: 2.6, read: 1.0, hold: 3.6 });
export function badgeAt(t) { const u = t % BADGE.lap; return Object.freeze({ pose: u < BADGE.move ? 'badge' : 'attente', again: Math.floor(t / BADGE.lap), ok: u > BADGE.read && u < BADGE.hold }); }
