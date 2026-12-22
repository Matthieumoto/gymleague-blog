// Fin de soirée, partie pure : le rideau tel qu'on le voit, la lumière, l'invite du rideau visé, et ce qu'il reste à faire une fois la
// salle vide. Aucune règle ici : quand le rideau se baisse se décide dans sim/evening.js.
import { at, clockStr } from '../data/config.js';
import { CLOSING } from '../data/steps.js';
import { curtainBlock, curtainFrom, dayWindow } from '../sim/evening.js';
import { fmt } from '../data/texts.js';
import { stepFirst } from './stepnow.js';

export const CURTAIN = 'curtain_down';
const LOWER = 'Baisser le rideau';
const NIGHT = Object.freeze({ from: at(17, 45), to: at(18, 50) });      // la rue passe du jour à la nuit
const LAMPS_LOW = 0.55;                                                  // néons, rideau baissé : on y voit encore pour aller au bureau
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (k) => k * k * (3 - 2 * k);
const closed = (state) => state.phase === 'closed';

// Lames : 'down', 'half' (premier soir, avant l'ouverture) ou 'up'. Portes fermées et clients encore là : le rideau attend.
export function shutterLevel(state) {
  const F = state.quests.flags;
  if (closed(state) || (state.day === 1 && !F.curtain)) return 'down';
  return state.day > 1 || F.clockRunning ? 'up' : 'half';
}

// Part de la soirée passée (0 à 1), d'après les heures du jour ; rideau baissé, elle est finie.
export function eveningShare(state) {
  const { start, end } = dayWindow(state.day);
  return closed(state) ? 1 : clamp01((state.t - start) / (end - start));
}
// Nuit dehors (0 à 1) : elle suit l'heure, et tombe avec le rideau.
export const duskOf = (state) => (closed(state) ? 1 : smooth(clamp01((state.t - NIGHT.from) / (NIGHT.to - NIGHT.from))));
export const lampsOf = (state) => (closed(state) ? LAMPS_LOW : 1);

// Invite du rideau visé. view : Game.curtain(). Tant qu'il ne peut pas se baisser, elle dit pourquoi, sans touche.
export const curtainPrompt = (view) => (view.ready ? { text: LOWER, hold: true } : { text: view.message.replace(/\.$/, ''), info: true });

// Appui trop court sur la commande : comment faire, avec la touche du joueur.
export const holdText = (key) => `Maintiens ${key} pour baisser le rideau.`;

// Ce qu'il reste à faire pour finir la soirée : { id: 'curtain' | 'early' | 'cash' | 'next', title, detail, app } ou null.
// key, target : l'étape en cours ('Q07/buy') et son lieu (fp/guide.js stepTarget), ou null. Le rideau passe devant elle (il ne se baisse
// qu'une fois la salle vide), la caisse aussi, sauf devant un geste en salle ; le jour suivant attend ce qui se fait ce soir.
// early : salle vide, mais trop tôt pour le rideau.
export function closingView(state, { key = null, target = null } = {}) {
  const step = (id) => Object.freeze({ id, title: CLOSING[id].title, detail: CLOSING[id].detail, app: CLOSING[id].target.app ?? null });
  const block = curtainBlock(state);
  if (!block) return step('curtain');
  if (block.code === 'early') return Object.freeze({ id: 'early', title: fmt(CLOSING.early.title, { heure: clockStr(curtainFrom(state.day)) }), detail: block.message, app: null });
  if (block.code !== 'closed') return null;
  const id = state.closedDays.includes(state.day) ? 'next' : 'cash';
  return stepFirst(id, key, target) ? null : step(id);
}
