// Disques à afficher pour un poids de barre donné (barre seule = 20 kg).
import { BAR_WEIGHT } from './config.js';

// Convention olympique : valeur, couleur, rayon (m) et épaisseur (m) de dessin.
export const PLATE_TYPES = Object.freeze([
  { kg: 25, name: 'rouge', color: '#d62828', radius: 0.225, thickness: 0.085, text: '#ffffff' },
  { kg: 20, name: 'bleu', color: '#1d4ed8', radius: 0.225, thickness: 0.08, text: '#ffffff' },
  { kg: 15, name: 'jaune', color: '#eab308', radius: 0.225, thickness: 0.07, text: '#1d1d1f' },
  { kg: 10, name: 'vert', color: '#16a34a', radius: 0.225, thickness: 0.06, text: '#ffffff' },
  { kg: 5, name: 'blanc', color: '#f2f2ee', radius: 0.15, thickness: 0.05, text: '#1d1d1f' },
  { kg: 2.5, name: 'noir', color: '#1c1c1e', radius: 0.11, thickness: 0.04, text: '#ffffff' },
  { kg: 1.25, name: 'chrome', color: '#9aa0a6', radius: 0.09, thickness: 0.032, text: '#1d1d1f' },
]);

const EPSILON = 1e-9;

// Renvoie les disques d'UN côté, du plus proche du collier au plus extérieur.
export function platesForWeight(totalKg) {
  const perSideTarget = Math.max(0, (totalKg - BAR_WEIGHT) / 2);
  let left = perSideTarget;
  const perSide = [];
  for (const type of PLATE_TYPES) {
    while (left + EPSILON >= type.kg) {
      perSide.push(type);
      left -= type.kg;
    }
  }
  const sideKg = perSide.reduce((sum, p) => sum + p.kg, 0);
  return {
    perSide,
    values: perSide.map((p) => p.kg),
    exact: Math.abs(BAR_WEIGHT + 2 * sideKg - Math.max(totalKg, BAR_WEIGHT)) < EPSILON,
    totalKg: BAR_WEIGHT + 2 * sideKg,
  };
}
