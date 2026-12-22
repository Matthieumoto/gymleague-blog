// Aperçus du mode local (?local=1&apercu=…) : une partie neuve, menée par ses vraies commandes jusqu'au moment à montrer. Jamais proposés en
// jeu normal, jamais sauvegardés. « salle » : salle abandonnée, courant rétabli, appel de Marc passé, prête à nettoyer.
function readyToClean(game) { game.interact('curtain'); game.interact('breaker'); game.answerCall(game.ringing().id, 'equipped'); }
const PREVIEWS = Object.freeze({ salle: readyToClean, drap: readyToClean });      // drap : ancienne adresse, du temps du banc d'essai
export const PREVIEW_KINDS = Object.freeze(Object.keys(PREVIEWS));

// Mène la partie à l'aperçu demandé ; un nom inconnu ne fait rien.
export function openPreview(game, kind) { if (Object.hasOwn(PREVIEWS, kind ?? '')) PREVIEWS[kind](game); return game; }
