// Rangs selon le total de kg soulevés à vie. Les 8 premiers sont géométriques (×8), les suivants ×32 (Éternel ≈ entrée au Panthéon).
export const RANK_NAMES = Object.freeze([
  'Untrained', 'Novice', 'Bronze', 'Argent', 'Or', 'Platine', 'Diamant', 'Légende',
  'Mythe', 'Titan', 'Colosse', 'Olympien', 'Immortel', 'Demi-dieu', 'Divinité', 'Éternel',
]);
const FIRST_THRESHOLD = 250;
const EARLY_RATIO = 8;
const EARLY_RANKS = 8;
const LATE_RATIO = 32;

export function rankThreshold(index) {
  if (index <= 0) return 0;
  const early = Math.min(index, EARLY_RANKS - 1);
  const base = FIRST_THRESHOLD * EARLY_RATIO ** (early - 1);
  return index < EARLY_RANKS ? base : base * LATE_RATIO ** (index - (EARLY_RANKS - 1));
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
