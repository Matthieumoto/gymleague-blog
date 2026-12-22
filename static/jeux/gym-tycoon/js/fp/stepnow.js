// L'étape en cours telle qu'elle se présente ce soir : sa version du moment (data/steps.js, unless), et si elle passe avant la caisse ou
// le jour suivant. Fonctions pures, lecture seule : aucune étape n'est jugée ici.
import { STEPS } from '../data/steps.js';
import { objectiveOf, retryStage } from '../sim/quests.js';
import { arrivedAtCounter } from '../sim/places.js';
import { curtainBlock } from '../sim/evening.js';

// Conditions nommées des cibles (when) et des versions d'une étape (unless).
export const WHEN = Object.freeze({
  waiting: (s) => Object.values(s.visitors).some(arrivedAtCounter),
  returned: (s) => retryStage(s) === 'back',
  empty: (s) => !curtainBlock(s),
  // Tout le monde refusé la veille : aucun avis à ouvrir avant demain.
  noReview: (s) => s.day > 1 && !s.reviews.some((r) => r.visitId),
  retryFailed: (s) => retryStage(s) === 'failed',
});

// { key: 'Q07/buy', spec: { title, detail, target } } ou null (journée libre, étape sans texte écrit : spec undefined).
export function stepNow(state) {
  const o = objectiveOf(state); if (!o) return null;
  const base = STEPS[o.quest]?.[o.step];
  return { key: `${o.quest}/${o.step}`, spec: base?.unless?.find((u) => WHEN[u.when](state)) ?? base };
}

const SAME = Object.freeze({ cash: 'Q06/pc', next: 'Q07/next' });                             // l'étape demande déjà ce geste
const BEFORE_TOMORROW = Object.freeze(['Q07/review', 'Q08/propose', 'Q08/recover']);          // un clic au PC, sans argent : ce soir ou jamais
// Rideau baissé : l'étape passe-t-elle devant la caisse ('cash') ou le jour suivant ('next') ? target : son lieu, ou null si rien n'est à
// faire maintenant. En salle (fuite, ticket), toujours. Au PC, seulement si elle se fait ce soir : un achat peut attendre demain.
export function stepFirst(id, key, target) {
  if (!target) return false;
  return target.id !== 'pc' || key === SAME[id] || (id === 'next' && BEFORE_TOMORROW.includes(key));
}
