// Caisses : on les paie en kg du jeu (jamais d'argent réel), le contenu est tiré au sort. Fonctions pures, état immuable.
// Chaque caisse coûte N secondes de production ; les lots sont exprimés en multiples du prix (espérance ≈ 1,1 × le prix).
import { grantKg, lumpAmount } from './economy.js';

export const CRATES = Object.freeze([
  Object.freeze({ id: 'bronze', name: 'Caisse Bronze', seconds: 120, color: '#cd7f32' }),
  Object.freeze({ id: 'silver', name: 'Caisse Argent', seconds: 600, color: '#9aa4b2' }),
  Object.freeze({ id: 'gold', name: 'Caisse Or', seconds: 2400, color: '#ffc247' }),
]);

// weight : probabilité relative ; lump : multiple du prix rendu en kg ; boost : production ×mult pendant `seconds`.
export const PRIZES = Object.freeze([
  Object.freeze({ rarity: 'common', label: 'Commun', weight: 55, lump: 0.6 }),
  Object.freeze({ rarity: 'rare', label: 'Rare', weight: 30, lump: 1.5 }),
  Object.freeze({ rarity: 'epic', label: 'Épique', weight: 12, lump: 0.5, boost: Object.freeze({ kind: 'boost', seconds: 60, mult: 5 }) }),
  Object.freeze({ rarity: 'legendary', label: 'LÉGENDAIRE', weight: 3, lump: 8 }),
]);
const TOTAL_WEIGHT = PRIZES.reduce((n, p) => n + p.weight, 0);

export const getCrate = (id) => CRATES.find((c) => c.id === id) ?? null;
export const crateCost = (state, crate) => lumpAmount(state, crate.seconds);
export const canOpenCrate = (state, id) => {
  const crate = getCrate(id);
  return crate !== null && state.kg >= crateCost(state, crate);
};

export function rollPrize(rng = Math.random) {
  let r = rng() * TOTAL_WEIGHT;
  for (const prize of PRIZES) {
    r -= prize.weight;
    if (r < 0) return prize;
  }
  return PRIZES[0];
}

// Ouvre une caisse : paie le prix, rend le lot. Renvoie null si inconnue ou trop chère.
// { state, prize, cost, kg, effect } ; `effect` : boost à démarrer côté contrôleur.
export function openCrate(state, id, rng = Math.random) {
  const crate = getCrate(id);
  if (!crate) return null;
  const cost = crateCost(state, crate);
  if (!(state.kg >= cost)) return null;
  const prize = rollPrize(rng);
  const kg = cost * prize.lump;
  const paid = Object.freeze({
    ...state, kg: state.kg - cost,
    counters: Object.freeze({ ...state.counters, crates: state.counters.crates + 1 }),
  });
  return { state: grantKg(paid, kg), prize, cost, kg, effect: prize.boost ?? null };
}
