// Récompenses communes (quêtes, roue, cadeau du jour) : appliquées à l'état, effets temporaires renvoyés à part.
import { grantKg, lumpAmount } from './economy.js';

// reward : { kind: 'lump', seconds } | { kind: 'frenzy', seconds } | { kind: 'boost', seconds, mult }
export function applyReward(state, reward, rng = Math.random) {
  switch (reward.kind) {
    case 'lump': {
      const kg = lumpAmount(state, reward.seconds);
      return { state: grantKg(state, kg), kg };
    }
    case 'frenzy':
    case 'boost':
      return { state, effect: reward };
    default:
      return { state };
  }
}

export function rewardLabel(reward) {
  switch (reward.kind) {
    case 'lump': return `${Math.round(reward.seconds / 60 * 10) / 10 >= 1 ? `${Math.round(reward.seconds / 60)} min` : `${reward.seconds} s`} de production`.replace('.', ',');
    case 'frenzy': return `Frénésie de critiques (${reward.seconds} s)`;
    case 'boost': return `Production ×${reward.mult} (${reward.seconds} s)`;
    default: return '';
  }
}
