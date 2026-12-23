// Les curieux que la réputation amène : un de plus par soir à certains niveaux, dans la limite de ce que la salle peut accueillir. Tout ce qui les
// concerne se tire à part (sim/rng.js sideDice) : les autres arrivées de la soirée restent les mêmes, au caractère près. Leur identifiant les
// distingue (« e12_1 », premier curieux du jour 12) : aucun champ de plus dans la sauvegarde.
import { ARCHETYPES, ARCH_ORDER, FIRST_NAMES } from '../data/people.js';
import { EXERCISES } from '../data/training.js';
import { DEFS } from '../data/catalog.js';
import { CURIOUS } from '../data/reputation.js';
import { nextFloat, nextInt, pick, hashOf, sideDice } from './rng.js';

const CURIOUS_ID = /^e\d+_\d+$/;
export const isCurious = (personId) => CURIOUS_ID.test(personId);
// Le dé d'une personne : l'aléa de la partie, ou un dé à part pour un curieux (salt : ce qui change d'un tirage à l'autre).
export const diceFor = (state, personId, salt = '') => (isCurious(personId) ? sideDice(state.seed, personId, salt) : state);

const posed = (state) => state.items.filter((i) => !i.stored && i.status !== 'broken' && Object.hasOwn(EXERCISES, i.def));
export const roomFor = (state) => Math.floor(CURIOUS.perStation * posed(state).length);
export const curiousAt = (level) => CURIOUS.levels.filter((l) => level >= l).length;
// Curieux de ce soir : level, le niveau dont les cadeaux sont donnés ; expected : personnes déjà attendues.
export const curiousTonight = (state, expected) => Math.min(curiousAt(state.longue?.salle.frise ?? 0), Math.max(0, roomFor(state) - expected));

// On leur a parlé de la salle : ils viennent pour ce qu'elle a. Sans aucun profil servi, tous les profils.
function profiles(state) {
  const has = (tag) => posed(state).some((i) => DEFS[i.def].provides[tag]); const served = (s) => has(s.need) || Object.keys(s.alts ?? {}).some(has);
  const list = ARCH_ORDER.filter((k) => ARCHETYPES[k].steps.every(served)); return list.length ? list : ARCH_ORDER;
}
// make : makePerson (sim/visits.js) ; arrivalAt : heure pour un nombre de [0, 1] ; taken : prénoms déjà portés ce soir ou par un abonné.
export function curiousArrivals(state, expected, { make, arrivalAt, taken }) {
  const n = curiousTonight(state, expected.length); const out = []; if (n <= 0) return out; const keys = profiles(state); const names = new Set(taken);
  for (let i = 1; i <= n; i += 1) {
    const id = `e${state.day}_${i}`; const dice = sideDice(state.seed, 'curieux', id); const key = pick(dice, keys); const a = ARCHETYPES[key];
    const from = hashOf(state.seed, 'prénom', id) % FIRST_NAMES.length; const name = FIRST_NAMES.map((_, k) => FIRST_NAMES[(from + k) % FIRST_NAMES.length]).find((x) => !names.has(x)) ?? FIRST_NAMES[from]; names.add(name);
    state.people[id] = make({ id, name, limitMin: a.limitMin, patienceMin: a.patienceMin, refMin: 12, acceptAlt: key !== 'runner_strict' && key !== 'upper', rotate: key === 'upper' || key === 'hybrid', budgetCents: 4500,
      fidelity: nextFloat(dice) < 0.4 ? 'fidele' : 'moyen', writes: nextFloat(dice) < 0.35, steps: a.steps, archetype: key, freq: nextInt(dice, 6, 12) });
    out.push({ t: arrivalAt(nextFloat(dice)), personId: id });
  }
  return out;
}
