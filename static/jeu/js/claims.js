// Récompenses de quêtes en attente : le joueur les réclame une par une ou toutes d'un coup. Fonctions pures.
import { applyReward } from './rewards.js';
import { lumpAmount } from './economy.js';

export const MAX_PENDING = 30;

// kg que donnerait cette récompense maintenant (0 si ce n'est pas un gain de kg, par exemple une frénésie).
export const rewardKg = (state, reward) => (reward.kind === 'lump' ? lumpAmount(state, reward.seconds) : 0);

// Réclame la récompense n° `index`, ou toutes si `index` est null. Renvoie null s'il n'y a rien à réclamer.
export function claimPending(state, index = null, rng = Math.random) {
  const list = state.pending;
  const all = index === null;
  if (!all && !(Number.isInteger(index) && index >= 0 && index < list.length)) return null;
  const picks = all ? list.map((_, i) => i) : [index];
  if (picks.length === 0) return null;
  let s = state;
  let kg = 0;
  const effects = [];
  picks.forEach((i) => {
    const result = applyReward(s, list[i], rng);
    s = result.state;
    if (result.kg) kg += result.kg;
    if (result.effect) effects.push(result.effect);
  });
  const taken = new Set(picks);
  s = Object.freeze({ ...s, pending: Object.freeze(list.filter((_, i) => !taken.has(i))) });
  return { state: s, kg, effects, count: picks.length };
}
