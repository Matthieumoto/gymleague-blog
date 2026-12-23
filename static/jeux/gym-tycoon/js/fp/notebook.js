// Le carnet de Louise, partie pure : quelles pages se lisent, lesquelles sont neuves, où est le ruban. Tout vient des missions finies
// (quests.done : { mission: jour }) ; read, l'ensemble des pages déjà lues, vit en mémoire et repart de zéro à chaque ouverture du jeu.
import { PAGES } from '../data/notebook.js';

const NONE = new Set();
const doneOn = (page, state) => (page.after === null ? null : state.quests.done?.[page.after] ?? null);

// Pages lisibles, dans l'ordre du cahier.
export const pagesOf = (state) => Object.freeze(PAGES.filter((p) => p.after === null || doneOn(p, state) !== null));
// Neuve : ouverte par une mission finie aujourd'hui, pas encore lue.
export const isNew = (page, state, read = NONE) => doneOn(page, state) === state.day && !read.has(page.id);
export const newPages = (state, read = NONE) => pagesOf(state).filter((p) => isNew(p, state, read));
// Page où s'ouvre le carnet : la première neuve, sinon la dernière ouverte (last), sinon le début.
export function ribbonOf(state, read = NONE, last = null) {
  const pages = pagesOf(state); return (newPages(state, read)[0] ?? pages.find((p) => p.id === last) ?? pages[0]).id;
}
