// Effets de « jus » (logique pure) : critiques, combo, plaque dorée, apparence des nombres flottants.
import {
  COMBO_PER_CLICK, COMBO_DECAY_PER_SEC, COMBO_TIERS, CRIT_MULTIPLIER,
  GOLDEN_MIN_DELAY_S, GOLDEN_MAX_DELAY_S, GOLDEN_BOOST_MULT, GOLDEN_BOOST_SECONDS, GOLDEN_FRENZY_SECONDS,
  GOLDEN_LUMP_SECONDS,
} from './config.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Jauge de combo 0..1 : chaque poussée l'augmente, elle retombe de façon exponentielle.
export const comboHit = (gauge) => clamp01(gauge + COMBO_PER_CLICK);
export function comboDecay(gauge, dtSeconds) {
  const next = gauge * Math.exp(-COMBO_DECAY_PER_SEC * Math.max(0, dtSeconds));
  return next < 0.005 ? 0 : next;
}

// Palier courant : index -1 (aucun) à 4 et multiplicateur de gains.
export function comboTier(gauge) {
  let index = -1;
  COMBO_TIERS.forEach((t, i) => { if (gauge >= t.min) index = i; });
  return { index, mult: index >= 0 ? COMBO_TIERS[index].mult : 1 };
}

// Tirage d'une poussée : critique ×5 (garanti pendant la frénésie). `rng` injecté pour les tests.
export function rollRep(critChance, combo, frenzy, rng = Math.random) {
  const crit = frenzy || rng() < critChance;
  const tier = comboTier(combo);
  return { crit, tierIndex: tier.index, mult: tier.mult * (crit ? CRIT_MULTIPLIER : 1) };
}

export const goldenDelay = (rng = Math.random) => GOLDEN_MIN_DELAY_S + rng() * (GOLDEN_MAX_DELAY_S - GOLDEN_MIN_DELAY_S);

// Récompense de la plaque dorée : 40 % ×7 pendant 30 s, 30 % cadeau de kg, 30 % frénésie de critiques.
export const GOLDEN_REWARDS = Object.freeze([
  { kind: 'boost', weight: 0.4, seconds: GOLDEN_BOOST_SECONDS, mult: GOLDEN_BOOST_MULT },
  { kind: 'lump', weight: 0.3, seconds: GOLDEN_LUMP_SECONDS },
  { kind: 'frenzy', weight: 0.3, seconds: GOLDEN_FRENZY_SECONDS },
]);

export function goldenReward(rng = Math.random) {
  let r = rng();
  for (const reward of GOLDEN_REWARDS) {
    r -= reward.weight;
    if (r < 0) return reward;
  }
  return GOLDEN_REWARDS.at(-1);
}

// Effets temporaires (temps de jeu en secondes) : { boosts: [{ mult, until }], frenzyUntil }.
// Rien ne s'écrase : le même multiplicateur allonge sa durée, des multiplicateurs différents s'additionnent (×3 et ×7 = ×10).
export const noBoosts = Object.freeze({ boosts: Object.freeze([]), frenzyUntil: 0 });
export const activeBoosts = (state, now) => state.boosts.filter((b) => now < b.until);
export function startBoost(state, reward, now) {
  if (reward.kind === 'frenzy') return Object.freeze({ ...state, frenzyUntil: Math.max(now, state.frenzyUntil) + reward.seconds });
  if (reward.kind !== 'boost' || !(reward.mult > 1) || !(reward.seconds > 0)) return state;
  const active = activeBoosts(state, now);
  const same = active.find((b) => b.mult === reward.mult);
  const next = Object.freeze({ mult: reward.mult, until: (same ? same.until : now) + reward.seconds });
  const boosts = same ? active.map((b) => (b === same ? next : b)) : [...active, next];
  return Object.freeze({ ...state, boosts: Object.freeze(boosts) });
}
export function boostFactor(state, now) {
  const active = activeBoosts(state, now);
  return active.length ? active.reduce((sum, b) => sum + b.mult, 0) : 1;
}
export const frenzyActive = (state, now) => now < state.frenzyUntil;

// Nombres flottants : taille (px SVG) et palier de couleur selon la valeur relative à une poussée normale.
export function floatStyle(ratio, crit = false) {
  const r = Number.isFinite(ratio) && ratio > 1 ? ratio : 1;
  const size = Math.round(Math.min(46, 22 + 7 * Math.log2(r)));
  let tier = r >= 8 ? 3 : r >= 2 ? 2 : r > 1.05 ? 1 : 0;
  if (crit) tier = 4;
  return { size: crit ? Math.max(size, 40) : size, tier };
}
