// Lumière du soir, partie pure : allumage des néons au retour du courant, heure du dehors.
import { HOURS } from '../ui/street-time.js';
import { clockStarted, firstNight } from '../sim/evening.js';

const HOUR = 3600;
export const NEON_START = 1.42;      // s : la lumière est alors stable
// Deux battements courts, puis l'allumage : au plus deux éclats en une seconde (aucun danger pour les personnes photosensibles).
const BEATS = Object.freeze([{ from: 0, to: 0.14, level: 0.7 }, { from: 0.55, to: 0.72, level: 0.85 }]);
const RISE = Object.freeze({ from: 1.12, to: NEON_START });
const GLOW = 0.05;                   // le tube reste à peine rouge entre deux battements
const smooth = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

// Force des néons (0 à 1), t secondes après le retour du courant. still : animations réduites, simple fondu sans battement.
export function neonLevel(t, { still = false } = {}) {
  if (!(t >= 0)) return 0; if (still) return smooth(t / NEON_START);
  const beat = BEATS.find((b) => t >= b.from && t < b.to); if (beat) return beat.level;
  return t < RISE.from ? GLOW : GLOW + (1 - GLOW) * smooth((t - RISE.from) / (RISE.to - RISE.from));
}

// Heure décimale de la partie, bornée aux heures que la rue sait montrer.
export const hourOf = (state) => { const h = state?.t / HOUR; return Number.isFinite(h) ? Math.min(HOURS.max, Math.max(HOURS.min, h)) : HOURS.min; };
// Heure du dehors : celle du jeu ; la première nuit, et une fois le rideau baissé sur la soirée, il fait nuit.
export const skyHour = (state) => (state?.phase === 'closed' || (state?.renov && firstNight(state)) ? HOURS.max : hourOf(state));
// Horloges de la salle : arrêtées tant que celle du jeu ne tourne pas. Au mur, l'heure de la pointe ; au téléphone, 0 h 00, comme après une coupure.
const STOPPED_AT = 18.2;             // 18 h 12
export const wallHour = (state) => (clockStarted(state) ? hourOf(state) : STOPPED_AT);
export const phoneHour = (state) => (clockStarted(state) ? hourOf(state) : 0);
const HOURS_PER_SEC = 1.5;           // le lendemain, le jour revient en deux secondes
// Heure montrée : suit celle du jeu, sans saut quand on passe au jour suivant. current null : première image.
export function approachHour(current, target, dt) {
  if (current === null) return target; const most = HOURS_PER_SEC * dt; const gap = target - current;
  return Math.abs(gap) <= most ? target : current + Math.sign(gap) * most;
}
