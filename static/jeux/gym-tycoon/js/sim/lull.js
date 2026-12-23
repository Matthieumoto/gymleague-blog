// Le creux d'avant le premier client : tout est prêt, personne n'est attendu avant un long moment. L'horloge peut alors avancer d'elle-même jusqu'à un
// peu avant son arrivée (Game.leap). Chaque seconde de jeu est simulée comme d'habitude : mêmes arrivées, mêmes tirages, même caisse. Lectures pures.
import { CFG } from '../data/config.js';
import { clockStarted, curtainFrom, firstArrival } from './evening.js';

const OPEN = Object.freeze(['preopen', 'open']);
// { from, to, first } en secondes de jeu, ou null : quelqu'un est déjà venu ou est là, ou l'attente est courte.
export function firstLull(state) {
  if (!clockStarted(state) || !OPEN.includes(state.phase) || Object.keys(state.visitors).length) return null;
  const next = state.schedule?.find((a) => state.people[a.personId]); if (!next || firstArrival(state) !== next.t) return null;
  const to = next.t - CFG.lull.lead; return to - state.t >= CFG.lull.least ? Object.freeze({ from: state.t, to, first: next.t }) : null;
}
// Une journée raccourcie de ce creux reste assez longue pour le serveur (CFG.open) : durée réelle la plus courte possible, si le reste de la soirée
// passait à la vitesse de la touche « laisser passer le temps ». spent : secondes réelles déjà jouées aujourd'hui.
export const shortestDay = (state, spent) => spent + Math.max(0, curtainFrom(state) - state.t) / CFG.speeds.wait;
