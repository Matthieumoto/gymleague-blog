// Disques : paliers de matière selon la charge, et rangement sur le manchon (pur, sans three.js).
import { platesForWeight } from './plates.js';

// Zone utile du manchon (m) : du collier intérieur au collier de serrage.
export const SLEEVE = Object.freeze({ start: 0.685, capacity: 0.37 });
export const CLIP_THICKNESS = 0.04;

// Paliers : au-delà de la capacité du manchon, la matière change au lieu d'ajouter des disques.
export const TIERS = Object.freeze([
  Object.freeze({ id: 'bumper', name: 'Bumper', minKg: 0, metal: 0.05, rough: 0.62, tint: null, glow: 0 }),
  Object.freeze({ id: 'competition', name: 'Compétition', minKg: 160, metal: 0.45, rough: 0.3, tint: null, glow: 0 }),
  Object.freeze({ id: 'chrome', name: 'Chrome', minKg: 300, metal: 1, rough: 0.12, tint: '#d9dde3', glow: 0.05 }),
  Object.freeze({ id: 'gold', name: 'Or', minKg: 600, metal: 1, rough: 0.18, tint: '#f1b92c', glow: 0.18 }),
  Object.freeze({ id: 'obsidian', name: 'Obsidienne', minKg: 1200, metal: 0.7, rough: 0.08, tint: '#0f0818', glow: 0.32, glowColor: '#8a4dff' }),
]);

export function plateTier(totalKg) {
  const kg = Number.isFinite(totalKg) ? totalKg : 0;
  let found = TIERS[0];
  for (const tier of TIERS) if (kg >= tier.minKg) found = tier;
  return found;
}

// Disques d'un côté, du collier vers l'extérieur. Si la charge déborde, le manchon reste plein
// (disques étirés pour le remplir) et `overflow` vaut true.
export function packPlates(totalKg) {
  const { perSide } = platesForWeight(totalKg);
  const kept = [];
  let used = 0;
  let overflow = false;
  for (const type of perSide) {
    if (used + type.thickness > SLEEVE.capacity + 1e-9) { overflow = true; break; }
    kept.push(type);
    used += type.thickness;
  }
  const stretch = overflow && used > 0 ? SLEEVE.capacity / used : 1;
  let x = SLEEVE.start;
  const plates = kept.map((type) => {
    const thickness = type.thickness * stretch;
    const x0 = x;
    x += thickness;
    return { type, x0, x1: x, xc: (x0 + x) / 2, thickness, radius: type.radius };
  });
  return {
    plates, overflow, endX: x,
    shownKg: kept.reduce((s, p) => s + p.kg, 0) * 2 + 20,
    tier: plateTier(totalKg),
  };
}

// Position d'un disque sur le côté demandé (+1 proche, -1 loin) : symétrique autour de la barre.
export const mirrorX = (x, side) => side * x;
