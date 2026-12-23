// Pensées et paroles des clients : ajoutées au journal de la partie et à la fiche de la personne.
import { THOUGHTS, POSITIVE_IF, phrase } from '../data/texts.js';
import { DEFS } from '../data/catalog.js';
import { pick } from './rng.js';
import { emit } from './state.js';
import { diceFor } from './curious.js';

// Pensées gardées sur la fiche d'une personne : la carte « qui est-ce » n'en montre que 3 (le journal complet est state.thoughts).
const PERSON_THOUGHTS = 3;
const JOURNAL_MAX = 300;

// Texte déjà choisi (raison d'un départ, sim/reasons.js) : aucun tirage au sort.
export function say(state, v, { cause, text, need = null }) {
  const p = state.people[v.personId];
  const th = { id: `th${state.eventSeq}`, day: state.day, t: Math.round(state.t), personId: p.id, visitId: v.id, cause, text, need };
  p.thoughts = [...(p.thoughts ?? []), th].slice(-PERSON_THOUGHTS);
  state.thoughts.push(th);
  if (state.thoughts.length > JOURNAL_MAX) state.thoughts.splice(0, state.thoughts.length - JOURNAL_MAX);
  emit(state, 'ThoughtCreated', { person: p.id, visit: v.id, cause });
  return th;
}

// Une pensée contente ne contredit pas la visite : ni « sans attendre » après une file, ni « depuis ma dernière visite » la première fois.
// causes : une entrée par séance finie, celle-ci comprise ; contrairement à visits, la purge n'y touche pas.
const NO_WAIT_SEC = 60;
const TRUE_OF = Object.freeze({
  noWait: (state, v) => v.waitSec < NO_WAIT_SEC,
  secondBench: (state, v) => (state.people[v.personId].causes?.length ?? 0) > 1 && state.items.filter((i) => !i.stored && DEFS[i.def]?.provides?.bench).length > 1,
});
// Un curieux de plus a son dé à lui : ses pensées ne changent pas les tirages des autres.
const diceOf = (state, v) => diceFor(state, v.personId, `${state.day}:${Math.round(state.t)}`);
// Phrase tirée, ou la suivante de la liste qui est vraie : toujours un seul tirage.
function positiveText(state, v) {
  const list = THOUGHTS.POSITIVE; const from = list.indexOf(pick(diceOf(state, v), list));
  const order = list.map((_, k) => (from + k) % list.length);
  return list[order.find((i) => !POSITIVE_IF[i] || TRUE_OF[POSITIVE_IF[i]](state, v)) ?? from];
}

// Pensée d'une cause, tournure tirée de l'aléa sauvegardé (un tirage, comme toujours).
export function thought(state, v, cause, vars = {}) {
  const known = Object.hasOwn(THOUGHTS, cause) && cause !== 'POSITIVE';
  return say(state, v, { cause, text: phrase(known ? pick(diceOf(state, v), THOUGHTS[cause]) : positiveText(state, v), vars), need: vars.need ?? null });
}
