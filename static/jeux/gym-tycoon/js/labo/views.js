// Points de vue du labo : vues d'ensemble (touches 1 à 8), une vue par machine (touche M), vues de contrôle pour les captures.
// Partie pure, testée sous Node.
import { DEFS } from '../data/catalog.js';
import { EYE, MACHINES, view } from './plan.js';

export const VIEWS = Object.freeze([
  view('ensemble', 'Vue d’ensemble', 11.45, 0.5, 1.8, [4.7, 0.95, 6.6], 78),
  view('accueil', 'Accueil', 5.6, 0.75, EYE, [2.7, 1.0, 3.5], 66),
  view('cardio', 'Cardio et rue', 11.4, 3.7, 1.62, [8.1, 0.98, 1.25], 72),
  view('force', 'Musculation', 5.55, 5.95, EYE, [9.9, 0.95, 7.9], 74),
  view('miroir', 'Miroir', 6.4, 8.72, EYE, [6.05, 1.32, 10], 74),
  view('rue', 'Vitrine', 5.7, 5.7, EYE, [6.2, 1.35, 0], 75),
  view('charges', 'Charges libres', 4.6, 6.35, 1.6, [2.9, 0.75, 9.6], 66),
  view('matieres', 'Échantillons', 10.9, 2.95, 1.45, [12, 1.35, 2.15], 78),
]);

// Machine vue de trois quarts : décalage de l'œil dans le repère de la machine [droite, hauteur, devant] et hauteur regardée.
const shot = (eye, look, fov) => Object.freeze({ eye: Object.freeze(eye), look: Object.freeze(look), fov });
const SHOTS = Object.freeze({
  bench: shot([1.5, 1.5, -1.65], [0.05, 0.72, 0.1], 54), treadmill: shot([-1.55, 1.62, -1.35], [0, 0.98, 0.1], 60), bike_upright: shot([-1.45, 1.5, -1.1], [0, 0.98, 0.15], 62),
  pec_fly: shot([1.1, 1.45, -1.9], [0, 0.98, -0.05], 58), lat_pulldown: shot([1.2, 1.45, -1.95], [0, 1.02, -0.1], 60), leg_curl: shot([-1.35, 1.3, -1.7], [0, 0.72, 0.02], 58),
  dumbbell_rack: shot([0.7, 1.5, -2.75], [-0.3, 0.9, -0.6], 54), kettlebell_rack: shot([0.95, 1.45, -2.75], [-0.2, 0.85, -0.9], 56), carry_lane: shot([1.7, 1.45, -1.2], [0, 0.8, 0.35], 64),
});
// Place propre à une machine quand sa voisine gêne la vue de trois quarts.
const OWN = Object.freeze({ 'tapis-1': shot([1.3, 1.7, 2.0], [-0.05, 1.0, -0.15], 60), 'velo-2': shot([1.55, 1.5, -1.0], [0, 0.98, 0.15], 62) });
export const MACHINE_VIEWS = Object.freeze(MACHINES.map((m) => {
  const { eye, look, fov } = OWN[m.id] ?? SHOTS[m.model]; const [c, s] = [Math.cos(m.rot * Math.PI / 2), Math.sin(m.rot * Math.PI / 2)];
  // Repère de la machine (Three : avant vers -z) → repère du jeu.
  const place = ([x, y, z]) => [m.x + x * c + z * s, y, m.z - (z * c - x * s)]; const [ex, ey, ez] = place(eye);
  return view(m.id, DEFS[m.model].name, ex, ez, ey, place(look), fov);
}));

// Vues de contrôle, pour les captures : ?vue=sol, etc.
export const EXTRA_VIEWS = Object.freeze([
  view('ensemble-fond', 'Depuis le fond', 11.3, 9.0, 1.85, [4.2, 0.9, 2.2], 78), view('ensemble-gauche', 'Depuis les casiers', 1.0, 5.45, 1.75, [8.8, 0.95, 5.4], 78), view('abime', 'Coin en travaux', 3.0, 1.55, EYE, [0.3, 0.95, 0.85], 65),
  view('cuir-pres', 'Grain du cuir', 7.86, 6.85, 0.78, [7.52, 0.46, 7.23], 45), view('sol', 'Sol rasant', 9.2, 6.1, 0.3, [6.4, 0.05, 8.6], 55), view('barre', 'Barre et disques', 8.85, 6.35, 1.25, [8.3, 0.98, 7.85], 48),
  view('bureau', 'Bureau', 2.05, 4.75, 1.55, [0.4, 0.95, 3.9], 60), view('casiers', 'Casiers', 1.95, 5.6, 1.5, [0.3, 0.95, 7.0], 66), view('sortie', 'Depuis le comptoir', 3.0, 3.35, EYE, [5.4, 1.2, 0], 72), view('vitrine', 'Vitrine de près', 8.75, 0.95, EYE, [8.0, 1.25, -6], 75),
]);
const ALL = Object.freeze([...VIEWS, ...MACHINE_VIEWS, ...EXTRA_VIEWS]);
export const findView = (id) => ALL.find((v) => v.id === id) ?? VIEWS[0];
