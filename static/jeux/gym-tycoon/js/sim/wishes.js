// Envies : une fois le premier soir et ses missions finis (Q08), une part des nouveaux clients vient aussi pour une machine du lot 1. Choix par
// hachage de la graine et de l'identifiant : aucun tirage, la suite de la partie ne change pas. Une fois choisi, c'est écrit sur la fiche.
import { hashOf } from './rng.js';
import { LOT1 } from '../data/lot1.js';
import { ARCHETYPES, WISHES } from '../data/people.js';

// has(besoin) : la salle le propose. Les curieux viennent pour ce qu'elle a déjà ; les autres demandent même ce qui manque.
export function stepsFor(state, id, archetype, has = () => true) {
  const { steps } = ARCHETYPES[archetype]; const wish = Object.hasOwn(WISHES, archetype) ? WISHES[archetype] : null;
  if (!wish || !LOT1.on || !state.quests?.done?.Q08 || !has(wish.step.need) || hashOf(state.seed, 'envie', id) % 100 >= wish.percent) return steps;
  return wish.instead ? steps.map((s) => (s.need === wish.instead ? wish.step : s)) : [...steps, wish.step];
}
