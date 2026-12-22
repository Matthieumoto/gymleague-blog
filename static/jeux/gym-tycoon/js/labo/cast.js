// Distribution du labo, partie pure : qui fait quoi, où, et les trajets des gens qui marchent. Treize personnes d'abord : une par
// machine, l'accueil, le badge et deux qui circulent ; trente avec les postes en double, des groupes et d'autres marcheurs.
// id : identifiant de client comme dans le jeu, l'apparence en découle (ui/people-look.js). role : use (poste), badge, pose (geste sur
// place), walk (trajet aller-retour), stand (attend, discute). heading : cap du jeu (0 = +z). Chaque marcheur a son couloir : personne
// ne se croise à moins de 55 cm, et personne ne passe à moins de 80 cm d'un point de vue (tests/tycoon/habitants.test.mjs).
import { DEFS } from '../data/catalog.js';
import { CARRY, carryAt } from '../ui/people-path.js';
import { MACHINES } from './plan.js';

const HALF = Math.PI; const RIGHT = Math.PI / 2; const SHIFT = 1.7;      // s de décalage d'une personne à la suivante
const who = (id, name, o) => Object.freeze({ id, name, ...o });
const use = (id, name, station, o = {}) => who(id, name, { role: 'use', station, ...o });
const walk = (id, name, speed, ...points) => who(id, name, { role: 'walk', route: Object.freeze({ speed, pause: 2.4, points: Object.freeze(points.map(([x, z]) => Object.freeze({ x, z }))) }) });
const stand = (id, name, x, z, heading) => who(id, name, { role: 'stand', x, z, heading });

export const CAST = Object.freeze([
  use('client-144', 'Malik', 'banc-1'), use('client-158', 'Lucie', 'tapis-1'), use('client-160', 'Hugo', 'velo-1'), use('client-178', 'Emma', 'pec-deck'), use('client-252', 'Karim', 'tirage'), use('client-414', 'Nora', 'leg-curl'),
  use('client-425', 'Théo', 'halteres', { x: 2.55, z: 8.72 }), use('client-460', 'Lina', 'kettlebells', { x: 3.95, z: 8.35 }), use('client-484', 'Bruno', 'couloir'),
  who('client-512', 'Clara', { role: 'pose', pose: 'comptoir', x: 3.4, z: 3.17, heading: HALF }), who('client-239', 'Sarah', { role: 'badge', x: 4.64, z: 2.165, heading: 0 }),
  walk('client-527', 'Manon', 1.25, [5.35, 1.65], [5.45, 3.75], [8.6, 3.75]), walk('client-574', 'Iris', 1.15, [1.55, 7.4], [1.6, 5.55], [4.3, 5.5]),
  use('client-698', 'Dylan', 'banc-2'), use('client-768', 'Adam', 'tapis-2'), use('client-802', 'Jade', 'velo-2'),
  stand('client-893', 'Fabien', 2.55, 1.72, 0), stand('client-912', 'Gaëlle', 3.45, 1.55, 0.2), stand('client-1033', 'Rayan', 2.3, 7.35, RIGHT), stand('client-1047', 'Zoé', 2.98, 7.2, -RIGHT - 0.2), stand('client-1066', 'Louis', 2.7, 7.88, HALF),
  stand('client-1067', 'Sami', 0.72, 7.95, -RIGHT), stand('client-1068', 'Hamid', 8.85, 6.45, -0.8), stand('client-1069', 'Yanis', 11.35, 7.95, HALF + 0.4), stand('client-1070', 'Jules', 8.4, 9.2, 0.1), stand('client-1071', 'Nadia', 0.8, 6.6, -RIGHT),
  walk('client-1072', 'Kévin', 1.35, [6.6, 5.75], [9.75, 5.75]), walk('client-1073', 'Inaya', 1.2, [6.6, 0.72], [9.5, 0.72]), stand('client-1074', 'Mathis', 9.35, 7.4, -RIGHT), walk('client-1075', 'Chloé', 1.1, [1.95, 4.65], [4.45, 4.5]),
]);
export const COUNTS = Object.freeze([0, 13, 30]);

// Trajet aller-retour : place, cap et arrêt à l'instant t (s). Une pause à chaque bout, où l'on se retourne avant de repartir.
const READY = 1.1;                   // s avant le départ
export function onRoute({ points, speed, pause }, t) {
  const legs = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.z - points[i].z)); const total = legs.reduce((a, b) => a + b, 0); const go = total / speed; const lap = 2 * (go + pause); const u = ((t % lap) + lap) % lap;
  const out = u < go + pause; const done = Math.min(total, (out ? u : u - go - pause) * speed); const resting = done >= total; let left = out ? done : total - done; let i = 0; while (i < legs.length - 1 && left > legs[i]) { left -= legs[i]; i += 1; }
  const [a, b] = [points[i], points[i + 1]]; const k = Math.min(1, left / legs[i]); const wait = (out ? go + pause : lap) - u; const s = (out ? 1 : -1) * (resting && wait < READY ? -1 : 1);
  return Object.freeze({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, heading: Math.atan2((b.x - a.x) * s, (b.z - a.z) * s), resting });
}
// Geste de badge répété : 2,6 s de geste toutes les 7 s ; again change à chaque passage ; ok : le lecteur a accepté la carte.
const BADGE = Object.freeze({ lap: 7, move: 2.6, read: 1.0, hold: 3.6 });
export function badgeAt(t) { const u = t % BADGE.lap; return Object.freeze({ pose: u < BADGE.move ? 'badge' : 'attente', again: Math.floor(t / BADGE.lap), ok: u > BADGE.read && u < BADGE.hold }); }

// Où se trouve la personne n° i de la distribution à l'instant t : { x, z, heading }. Au couloir de portage, la simulation du jeu laisse le
// client sur place ; l'aller-retour est fait par people3d.js, repris ici pour vérifier les croisements.
export const shiftOf = (i) => i * SHIFT;
export function placeOf(p, i, t) {
  if (p.role === 'walk') return onRoute(p.route, t + shiftOf(i)); if (p.role !== 'use') return p; const m = MACHINES.find((o) => o.id === p.station);
  return Object.freeze({ x: p.x ?? m.x, z: p.z ?? m.z, heading: 0 });
}
export function shownAt(p, i, t) {
  if (p.station !== 'couloir') return placeOf(p, i, t); const m = MACHINES.find((o) => o.id === p.station); const { z } = carryAt(t, DEFS.carry_lane.d / 2 - CARRY.margin); const a = m.rot * RIGHT;
  return Object.freeze({ x: m.x + z * Math.sin(a), z: m.z - z * Math.cos(a), heading: 0 });
}
