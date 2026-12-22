// Réponse à une action du joueur : ce qui se voit, ce qui s'entend, ce qui s'écrit. fp/feedback.js décide (module pur) ; ici on
// branche le HUD, les effets et le son. Toutes les commandes du jeu passent par là, en première personne comme en vue plan.
import { feedbackFor } from '../fp/feedback.js';
import { actionTarget } from '../sim/reach.js';

const MACHINE_Y = 0.9;               // coche posée au milieu d'une machine

// tell(result, action, { point, written }) : point d'effet imposé (pose), written : refus déjà écrit dans le panneau ouvert.
// Renvoie result tel quel, pour enchaîner.
export function createTell({ game, hud, audio }) {
  return function tell(result, action = null, { point = null, written = false } = {}) {
    const f = feedbackFor(action, result, { written });
    const at = point ? { y: MACHINE_Y, ...point } : actionTarget(game.state, action)?.point ?? null;
    if (f.effect && at) hud.effects.burst(f.effect, at);
    if (f.sound) audio.play(f.sound, { at });
    if (f.heard) hud.announce(f.heard);
    if (f.text) hud.flash(f.text, { tone: f.tone }); else if (result?.ok) hud.clearFlash();       // un ancien refus ne traîne pas
    return result;
  };
}
