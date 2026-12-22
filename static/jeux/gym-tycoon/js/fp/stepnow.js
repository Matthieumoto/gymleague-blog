// L'étape en cours telle qu'elle se présente ce soir : sa version du moment (data/steps.js, unless), et si elle passe avant la caisse ou
// le jour suivant. Fonctions pures, lecture seule : aucune étape n'est jugée ici.
import { LEFT, STEPS } from '../data/steps.js';
import { ZONES } from '../data/renov.js';
import { objectiveOf, retryStage } from '../sim/quests.js';
import { arrivedAtCounter } from '../sim/places.js';
import { curtainBlock } from '../sim/evening.js';
import { zonesLeft } from '../sim/cleaning.js';

// Conditions nommées des cibles (when) et des versions d'une étape (unless).
export const WHEN = Object.freeze({
  waiting: (s) => Object.values(s.visitors).some(arrivedAtCounter),
  returned: (s) => retryStage(s) === 'back',
  empty: (s) => !curtainBlock(s),
  // Tout le monde refusé la veille : aucun avis à ouvrir avant demain.
  noReview: (s) => s.day > 1 && !s.reviews.some((r) => r.visitId),
  retryFailed: (s) => retryStage(s) === 'failed',
});

const listed = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} et ${words.at(-1)}` : words[0]);
const counted = (zones) => ['floor', 'glass', 'web'].map((kind) => [kind, zones.filter((z) => z.kind === kind).length]).filter(([, n]) => n > 0).map(([kind, n]) => `${n}\u00a0${LEFT[kind][n > 1 ? 1 : 0]}`);
// Étape de ménage entamée : ce qui reste prend la place du détail. Rien de fait encore, ou autre étape : le texte écrit.
function withLeft(state, spec) {
  const kind = spec?.target?.zones; if (!kind) return spec;
  const wanted = (z) => (kind === 'any' ? z.kind !== 'sheet' : z.kind === kind); const left = zonesLeft(state).filter(wanted);
  if (!left.length || left.length === ZONES.filter(wanted).length) return spec;
  return { ...spec, detail: `${LEFT.lead}${listed(kind === 'sheet' ? left.map((z) => z.name) : counted(left))}.` };
}

// { key: 'Q07/buy', spec: { title, detail, target } } ou null (journée libre, étape sans texte écrit : spec undefined).
export function stepNow(state) {
  const o = objectiveOf(state); if (!o) return null;
  const base = STEPS[o.quest]?.[o.step];
  return { key: `${o.quest}/${o.step}`, spec: withLeft(state, base?.unless?.find((u) => WHEN[u.when](state)) ?? base) };
}

const SAME = Object.freeze({ cash: 'Q06/pc', next: 'Q07/next' });                             // l'étape demande déjà ce geste
const BEFORE_TOMORROW = Object.freeze(['Q07/review', 'Q08/propose', 'Q08/recover']);          // un clic au PC, sans argent : ce soir ou jamais
// Rideau baissé : l'étape passe-t-elle devant la caisse ('cash') ou le jour suivant ('next') ? target : son lieu, ou null si rien n'est à
// faire maintenant. En salle (fuite, ticket), toujours. Au PC, seulement si elle se fait ce soir : un achat peut attendre demain.
export function stepFirst(id, key, target) {
  if (!target) return false;
  return target.id !== 'pc' || key === SAME[id] || (id === 'next' && BEFORE_TOMORROW.includes(key));
}
