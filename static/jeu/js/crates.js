// Caisses : on les paie en kg du jeu (jamais d'argent réel), le contenu est tiré au sort. Fonctions pures, état immuable.
// Chaque caisse coûte N secondes de production ; les lots sont exprimés en multiples du prix (la moitié des tirages perd le prix, sans jamais descendre sous 0 kg).
import { grantKg, lumpAmount } from './economy.js';

export const CRATES = Object.freeze([
  Object.freeze({ id: 'crate', name: 'Caisse', seconds: 300, color: '#ff6a13' }),
]);

// weight : probabilité relative ; lump : multiple du prix rendu en kg ; boost : production ×mult pendant `seconds`.
export const PRIZES = Object.freeze([
  Object.freeze({ rarity: 'lose', label: 'Perdu', tile: 'PERDU', weight: 56, lump: 0, color: '#4a4a50' }),
  Object.freeze({ rarity: 'common', label: 'Gagné', tile: '×1,2', weight: 25, lump: 1.2, color: '#34c759' }),
  Object.freeze({ rarity: 'rare', label: 'Rare', tile: '×2,5', weight: 12, lump: 2.5, color: '#2f9bff' }),
  Object.freeze({ rarity: 'epic', label: 'Épique', tile: '×6', weight: 5, lump: 6, color: '#af52de', boost: Object.freeze({ kind: 'boost', seconds: 60, mult: 5 }) }),
  Object.freeze({ rarity: 'legendary', label: 'LÉGENDAIRE', tile: '×15', weight: 2, lump: 15, color: '#ffd60a' }),
]);
const TOTAL_WEIGHT = PRIZES.reduce((n, p) => n + p.weight, 0);

// Ouverture en masse : boutons ×10 et ×100, MAX (plafonné), bandeaux affichés par lots.
export const CRATE_AMOUNTS = Object.freeze([10, 100]);
export const CRATE_BATCH = 20;
export const CRATE_MAX = 1000;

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
