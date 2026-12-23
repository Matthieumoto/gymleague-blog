// Aperçus du mode local (?local=1&apercu=…) : une partie neuve, menée par ses vraies commandes jusqu'au moment à montrer. Jamais proposés en
// jeu normal, jamais sauvegardés. « salle » : salle abandonnée, courant rétabli, appel de Marc passé, prête à nettoyer.
import { gain } from './reputation.js';

function readyToClean(game) { game.interact('curtain'); game.interact('breaker'); game.answerCall(game.ringing().id, 'equipped'); }
// Corps et réputation posés d'un coup, pour régler l'image (Game.devProgress, développement seulement) : forces de 5 à 100, finies en séances. Ce
// qui n'est pas donné ne bouge pas ; les cadeaux des niveaux gagnés arrivent par la vraie règle.
export function setProgress(state, { finies = null, ...stats } = {}) {
  const set = Object.entries(stats).filter(([k, v]) => ['force', 'endurance', 'mobilite'].includes(k) && Number.isFinite(v)).map(([k, v]) => [k, Math.round(Math.min(100, Math.max(5, v)) * 100)]);
  state.body = { ...state.body, ...Object.fromEntries(set) };
  if (Number.isInteger(finies)) gain(state, 'finies', finies - state.longue.salle.finies);
  return { ok: true, message: '' };
}

const PREVIEWS = Object.freeze({ salle: readyToClean, drap: readyToClean });      // drap : ancienne adresse, du temps du banc d'essai
export const PREVIEW_KINDS = Object.freeze(Object.keys(PREVIEWS));

// Mène la partie à l'aperçu demandé ; un nom inconnu ne fait rien.
export function openPreview(game, kind) { if (Object.hasOwn(PREVIEWS, kind ?? '')) PREVIEWS[kind](game); return game; }
