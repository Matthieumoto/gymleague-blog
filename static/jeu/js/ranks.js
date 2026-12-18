// Rangs selon le total de kg soulevés à vie. Les 8 premiers sont géométriques (×8), les suivants ×32 (Éternel ≈ entrée au Panthéon),
// puis ×10 au-delà d'Éternel : des rangs réguliers pendant la chasse aux records.
export const RANK_NAMES = Object.freeze([
  'Untrained', 'Novice', 'Bronze', 'Argent', 'Or', 'Platine', 'Diamant', 'Légende',
  'Mythe', 'Titan', 'Colosse', 'Olympien', 'Immortel', 'Demi-dieu', 'Divinité', 'Éternel',
  'Primordial', 'Céleste', 'Astral', 'Solaire', 'Stellaire', 'Comète', 'Nébuleuse', 'Pulsar', 'Quasar', 'Supernova',
  'Hypernova', 'Galactique', 'Amas cosmique', 'Trou noir', 'Singularité', 'Big Bang', 'Univers', 'Multivers', 'Dimension', 'Éternité',
  'Infini', 'Transcendant', 'Omniscient', 'Omnipotent', 'Créateur', 'Absolu', 'Inconcevable', 'Indicible', 'Au-delà', 'Gym League',
]);
const FIRST_THRESHOLD = 250;
const EARLY_RATIO = 8;
const EARLY_RANKS = 8;
const LATE_RATIO = 32;
const LAST_LATE = 15; // Éternel
const BEYOND_RATIO = 10;

export function rankThreshold(index) {
  if (index <= 0) return 0;
  const early = Math.min(index, EARLY_RANKS - 1);
  const base = FIRST_THRESHOLD * EARLY_RATIO ** (early - 1);
  if (index < EARLY_RANKS) return base;
  const late = base * LATE_RATIO ** (Math.min(index, LAST_LATE) - (EARLY_RANKS - 1));
  return late * BEYOND_RATIO ** Math.max(0, index - LAST_LATE);
}

export const RANKS = Object.freeze(
  RANK_NAMES.map((name, index) => Object.freeze({ index, name, threshold: rankThreshold(index) })),
);

export function rankFor(totalKg) {
  const safe = Number.isFinite(totalKg) && totalKg > 0 ? totalKg : 0;
  let index = 0;
  RANKS.forEach((r) => { if (safe >= r.threshold) index = r.index; });
  const current = RANKS[index];
  const next = RANKS[index + 1] ?? null;
  const progress = next ? (safe - current.threshold) / (next.threshold - current.threshold) : 1;
  return { ...current, next, progress, remaining: next ? next.threshold - safe : 0 };
}
