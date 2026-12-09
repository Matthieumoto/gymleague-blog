// Prise de masse continue du pratiquant : fondu de la valeur 0..9 et « pump » (fonctions pures, sans three.js).
import { MAX_BUILD } from './scene-pose.js';

export const BUILD_BLEND_S = 0.6;  // durée du fondu quand la masse change
export const PUMP_AMOUNT = 0.05;   // gonflement bref (+5 %) quand la masse franchit un entier
export const PUMP_S = 0.5;         // durée du pump

export const clampBuild = (n) => (Number.isFinite(n) ? Math.min(MAX_BUILD, Math.max(0, n)) : 0);

// Valeur affichée `elapsed` secondes après le début d'un fondu de `from` vers `to` : toujours entre les deux, exacte à la fin.
export function blendBuild(from, to, elapsed) {
  const a = clampBuild(from);
  const b = clampBuild(to);
  const u = Number.isFinite(elapsed) ? Math.min(1, Math.max(0, elapsed / BUILD_BLEND_S)) : 0;
  if (u >= 1) return b;
  return a + (b - a) * (1 - (1 - u) ** 3);
}

// Vrai quand la masse monte et franchit (ou atteint) un entier. `prev` nul = premier réglage : jamais de pump au chargement.
export function crossedUp(prev, next) {
  if (!Number.isFinite(prev) || !Number.isFinite(next)) return false;
  return Math.floor(next) > Math.floor(prev);
}

// Gonflement (fraction) `age` secondes après un pump : 0 → PUMP_AMOUNT → 0.
export function pumpAmount(age) {
  if (!Number.isFinite(age) || age <= 0 || age >= PUMP_S) return 0;
  return PUMP_AMOUNT * Math.sin(Math.PI * (age / PUMP_S));
}
