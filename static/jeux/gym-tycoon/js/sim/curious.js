// Les curieux que la réputation et l'agrandissement amènent : pour la réputation, un de plus par soir à certains niveaux, dans la limite de ce que la salle peut accueillir. Tout ce qui les
// concerne se tire à part (sim/rng.js sideDice) : les autres arrivées de la soirée restent les mêmes, au caractère près. Leur identifiant les
// distingue (« e12_1 », premier curieux du jour 12) : aucun champ de plus dans la sauvegarde.
import { ARCHETYPES, ARCH_ORDER, FIRST_NAMES } from '../data/people.js';
import { stepsFor } from './wishes.js';
import { EXERCISES } from '../data/training.js';
import { DEFS } from '../data/catalog.js';
import { CURIOUS } from '../data/reputation.js';
import { drawOf } from './rooms.js';
import { nextFloat, nextInt, pick, hashOf, sideDice } from './rng.js';

const CURIOUS_ID = /^e\d+_\d+$/;
export const isCurious = (personId) => CURIOUS_ID.test(personId);
// Le dé d'une personne : l'aléa de la partie, ou un dé à part pour un curieux (salt : ce qui change d'un tirage à l'autre).
export const diceFor = (state, personId, salt = '') => (isCurious(personId) ? sideDice(state.seed, personId, salt) : state);

const posed = (state) => state.items.filter((i) => !i.stored && i.status !== 'broken' && Object.hasOwn(EXERCISES, i.def));
export const curiousAt = (level) => CURIOUS.levels.filter((l) => level >= l).length;
// Curieux que le niveau amène : celui dont les cadeaux sont donnés.
export const curiousPromised = (state) => curiousAt(state.longue?.salle.frise ?? 0);
// Places de la soirée pour des curieux, une fois comptés ceux qu'on attend déjà.
export const roomFor = (state, expected) => Math.max(0, Math.floor(CURIOUS.perStation * posed(state).length) - expected);
// Curieux venus ou attendus aujourd'hui, comptés pour de vrai.
export const curiousToday = (state) => Object.keys(state.people).filter((id) => id.startsWith(`e${state.day}_`)).length;

// De la place à l'heure t : moins de monde arrivé depuis stay minutes que de machines qui marchent. Le curieux vient à l'heure tirée, sinon à la plus
// proche où il y a de la place, avant la pointe le plus souvent. null : la salle est pleine toute la soirée, il ne vient pas.
const { stay, every, from, to } = CURIOUS;
export function freeHour(state, wanted, times) {
  const room = posed(state).length; const free = (t) => times.filter((u) => u > t - stay * 60 && u <= t).length < room;
  const hours = Array.from({ length: Math.floor((to - from) / (every * 60)) + 1 }, (_, i) => from + i * every * 60);
  return [wanted, ...hours.sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted) || a - b)].find(free) ?? null;
}

// On leur a parlé de la salle : ils viennent pour ce qu'elle a. Sans aucun profil servi, tous les profils.
function profiles(state) {
  const has = (tag) => posed(state).some((i) => DEFS[i.def].provides[tag]); const served = (s) => has(s.need) || Object.keys(s.alts ?? {}).some(has);
  const list = ARCH_ORDER.filter((k) => ARCHETYPES[k].steps.every(served)); return list.length ? list : ARCH_ORDER;
}
// expected : [{ t, personId }], le monde déjà attendu ; make : makePerson (sim/visits.js) ; arrivalAt : heure pour un nombre de [0, 1] ;
// nameFrom(rang, personnes de ce soir) : premier prénom libre à partir de ce rang (sim/day.js).
export function curiousArrivals(state, expected, { make, arrivalAt, nameFrom }) {
  const n = Math.min(curiousPromised(state) + drawOf(state).total, roomFor(state, expected.length)); const out = []; if (n <= 0) return out; const times = expected.map((a) => a.t); const keys = profiles(state); const tonight = expected.map((a) => a.personId);
  for (let i = 1; i <= n; i += 1) {
    const id = `e${state.day}_${i}`; const dice = sideDice(state.seed, 'curieux', id); const key = pick(dice, keys); const a = ARCHETYPES[key];
    const t = freeHour(state, arrivalAt(nextFloat(dice)), times); if (t === null) break; times.push(t);
    const name = nameFrom(hashOf(state.seed, 'prénom', id) % FIRST_NAMES.length, tonight); tonight.push(id);
    state.people[id] = make({ id, name, limitMin: a.limitMin, patienceMin: a.patienceMin, refMin: 12, acceptAlt: key !== 'runner_strict' && key !== 'upper', rotate: key === 'upper' || key === 'hybrid', budgetCents: 4500,
      fidelity: nextFloat(dice) < 0.4 ? 'fidele' : 'moyen', writes: nextFloat(dice) < 0.35, steps: stepsFor(state, id, key, (need) => posed(state).some((i) => DEFS[i.def].provides[need])), archetype: key, freq: nextInt(dice, 6, 12) });
    out.push({ t, personId: id });
  }
  return out;
}
