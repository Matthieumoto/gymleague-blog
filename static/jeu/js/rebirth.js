// Rebirth (prestige) : remet les kg et les améliorations de saison à zéro, donne des trophées permanents.
import { UPGRADES, TROPHY_DIVISOR, TROPHY_BONUS } from './config.js';

export const REBIRTH_MIN_RATIO = 1.25;   // le Rebirth n'est proposé que s'il augmente la production d'au moins 25 %

export const trophiesFor = (totalKg) => (Number.isFinite(totalKg) && totalKg > 0 ? Math.floor(Math.cbrt(totalKg / TROPHY_DIVISOR)) : 0);
export const trophyBonus = (trophies) => 1 + TROPHY_BONUS * Math.max(0, trophies);
export const claimable = (state) => Math.max(0, trophiesFor(state.totalKg) - state.trophies);

export function rebirthPreview(state) {
  const gain = claimable(state);
  const after = state.trophies + gain;
  const ratio = trophyBonus(after) / trophyBonus(state.trophies);
  return {
    gain, trophiesAfter: after, ratio, bonusBefore: trophyBonus(state.trophies), bonusAfter: trophyBonus(after),
    lost: [...UPGRADES.filter((u) => !u.permanent).map((u) => u.name), 'Bonus à achat unique'],
    kept: ['Chapitres et lieux débloqués', 'Succès et leurs bonus', 'Quêtes, Rivaux, records',
      ...UPGRADES.filter((u) => u.permanent).map((u) => u.name)],
  };
}

export function canRebirth(state) {
  const p = rebirthPreview(state);
  return p.gain >= 1 && p.ratio >= REBIRTH_MIN_RATIO;
}

// Nouvel état après le Rebirth (l'ancien n'est pas modifié). Un Rebirth refusé renvoie le même état.
export function startRebirth(state) {
  if (!canRebirth(state)) return state;
  const levels = Object.fromEntries(UPGRADES.map((u) => [u.id, u.permanent ? state.levels[u.id] : 0]));
  return Object.freeze({
    ...state,
    kg: 0, seasonKg: 0, repFrac: 0,
    levels: Object.freeze(levels),
    perks: Object.freeze({}),
    trophies: state.trophies + claimable(state),
    rebirths: state.rebirths + 1,
  });
}

// Ce qu'il manque pour que le Rebirth soit proposé : trophées visés et kg à vie correspondants.
export function rebirthNeeds(state) {
  const needed = Math.ceil((REBIRTH_MIN_RATIO * trophyBonus(state.trophies) - 1) / TROPHY_BONUS - 1e-9);
  const trophies = Math.max(state.trophies + 1, needed);
  const kg = TROPHY_DIVISOR * trophies ** 3;
  return { trophies, kg, remaining: Math.max(0, kg - state.totalKg) };
}
