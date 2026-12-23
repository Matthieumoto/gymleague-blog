// Ce que l'affichage dit du moment, partie pure : jour, heure et caisse (pilule, menu pause, barre du PC), et la fenêtre de Marc, en face.
// La première nuit ne donne ni jour ni heure : la simulation, elle, attend toujours à 17 h 30.
import { clockStr } from '../data/config.js';
import { clockStarted, firstNight } from '../sim/evening.js';
import { CONDITIONS } from '../sim/quests.js';

export const NIGHT = 'un soir d’octobre';
export const BEFORE = 'Avant l’ouverture';
const FIRST_CALL = 'marc_intro';

// { clock (texte, '' : rien à écrire), day (numéro, null : aucun), cash (la caisse se montre-t-elle ?), phrase (« jour 1, 18 h 23 ») }.
export function momentOf(state) {
  if (firstNight(state)) return Object.freeze({ clock: '', day: null, cash: CONDITIONS.callAnswered(state, FIRST_CALL), phrase: NIGHT });
  const open = clockStarted(state); const clock = open ? clockStr(state.t) : BEFORE;
  return Object.freeze({ clock, day: state.day, cash: true, phrase: `jour ${state.day}, ${open ? clock : BEFORE.toLocaleLowerCase('fr')}` });
}

// La fenêtre du premier étage : allumée quand il voit revenir la lumière, puis chaque soir jusqu'à la caisse clôturée. Aucun texte n'en parle.
export function windowLit(state) {
  if (firstNight(state)) return Boolean(state.quests.flags.power);
  return clockStarted(state) && !state.closedDays.includes(state.day);
}
