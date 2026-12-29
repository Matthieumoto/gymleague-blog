// Attitude d'un client à l'écran, partie pure : le geste qu'il fait et la place où ce geste tombe juste. La simulation arrête les gens à
// un point de sa grille ; pour poser les mains sur le comptoir ou la carte sur le lecteur, l'affichage les rapproche de quelques
// centimètres. Aucune règle, rien ne change dans la simulation.
import { atKiosk } from '../sim/visits.js';
import { COUNTER, COUNTER_QUEUE, KIOSK, BADGE_SPOT } from '../sim/plan.js';

const HANDS = 0.27;                  // m entre l'axe du corps et le bord du comptoir : mains posées à plat
const READER = 0.46;                 // m entre l'axe du corps et le lecteur de la borne
const READER_AT = 0.09;              // m : le lecteur est un peu en avant du milieu de la borne
const THERE = 0.35;                  // m : arrivé à sa place, à peu près
const WAVE = 6;                      // s : la main se lève de nouveau, tant que personne n'a répondu
// Badge : la simulation ne s'arrête qu'une seconde. Le geste part donc en cours de route, un peu plus vite, et finit pendant que le client
// repart ; l'affichage rattrape ensuite. from et rate : départ (s) et vitesse de l'animation ; read : la carte touche ; sec : durée totale.
export const BADGE = Object.freeze({ from: 0.3, rate: 1.5, read: 0.5, sec: 1.4, leash: 1.3 });
const AT_COUNTER = Object.freeze(['counter_wait', 'counter_return']);
const near = (v, p, r) => Math.hypot(v.x - p.x, v.z - p.z) <= r;

const READ_SPOT = Object.freeze({ x: (KIOSK.x0 + KIOSK.x1) / 2 - READER_AT - READER, z: (KIOSK.z0 + KIOSK.z1) / 2 });
const badge = Object.freeze({ ...READ_SPOT, heading: Math.PI / 2, pose: 'badge', again: 0, from: BADGE.from, rate: BADGE.rate });

// v : client { x, z, state… } à sa place affichée ; first : tête de la file du comptoir ; clock : secondes d'affichage ; badged : secondes
// depuis le début du geste de badge, ou null.
// Renvoie { x, z, pose, again } : pose à jouer (people3d.js), ou null ; again change quand le geste doit recommencer ; heading : cap imposé.
export function stanceOf(v, { first = false, clock = 0, badged = null } = {}) {
  if (badged !== null && badged < BADGE.sec && ['approach', 'to_locker'].includes(v.state) && near(v, READ_SPOT, BADGE.leash)) return badge;
  if (v.state === 'wait_decision' && v.askPlayer) return { x: v.x, z: v.z, pose: 'salut', again: Math.floor(clock / WAVE) };
  if (first && AT_COUNTER.includes(v.state) && near(v, COUNTER_QUEUE, THERE)) return { x: COUNTER.x1 + HANDS, z: v.z, pose: 'comptoir', again: 0 };
  if (atKiosk(v) && near(v, BADGE_SPOT, THERE)) return badge;
  return { x: v.x, z: v.z, pose: null, again: 0 };
}

// Pause : devant la fontaine, les mains à sa hauteur ; sous la douche, au milieu du bac, face au mur du fond, le rideau dans le dos. at : milieu de l'objet { x, z } ;
// depth : sa profondeur ; stand : la place où la simulation arrête le client.
export function breakSpot(state, stand, at, depth) {
  const heading = Math.atan2(at.x - stand.x, at.z - stand.z); if (state === 'showering') return { x: at.x, z: at.z, heading, pose: 'comptoir', again: 0 };
  const back = depth / 2 + HANDS; return { x: at.x - Math.sin(heading) * back, z: at.z - Math.cos(heading) * back, heading, pose: 'comptoir', again: 0 };
}

// Charge prise sur un support par le client qui s'en sert, pour la retirer de l'étagère : { kg, count }, ou null. Le râtelier a une place
// par poids, donc une seule se vide pour la paire d'haltères.
const TAKES = Object.freeze({ dumbbell_rack: Object.freeze(['curl', 1]), kettlebell_rack: Object.freeze(['swing', 1]) });
export function takenFrom(def, loads) { const t = Object.hasOwn(TAKES, def) ? TAKES[def] : null; const kg = t && loads?.[t[0]]; return Number.isFinite(kg) ? { kg, count: t[1] } : null; }
