// Choix en cercle d'une décision (D7), câblé pour app.js : ouverture sur la main levée visée, souris (mouvements bruts, souris
// toujours capturée), touches 1/2/3 et Entrée, clic ou E pour valider ; clic droit, Retour arrière ou Échap pour annuler.
// La règle reste dans la simulation :
// game.decisionView(visitId) dit ce qui est proposé, game.intervene(visitId, choix) décide. Le temps ne s'arrête pas (D3).
import { CFG } from '../data/config.js';
import { CLOSED_RADIAL, openRadialFromView, radialMove, radialKey, radialConfirm, radialCancel, radialSync } from '../fp/radial.js';

// Touches que le cercle prend tant qu'il est ouvert (personne d'autre ne les lit). Échap annule aussi quand le navigateur le
// livre, mais il libère alors la souris : le voile « Clique pour reprendre » suit (fp/input.js), jamais le menu pause.
export const RADIAL_KEYS = Object.freeze(['Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3', 'Enter', 'NumpadEnter', 'Space', 'Backspace', 'Escape']);
const NOOP = () => {};
const goneMessage = (name) => `${name || 'Ce client'} n’attend plus ta réponse.`;

// hud.setRadial(état | null) ; onResult(résultat { ok, message }, outcome) après un choix ou une fermeture d'office.
export function createRadialControl({ game, hud, onResult = NOOP }) {
  let state = CLOSED_RADIAL;

  function apply(next) {
    if (next === state) return false;
    const name = state.name;
    state = next;
    const o = state.outcome;
    if (o) state = CLOSED_RADIAL;
    hud.setRadial(state.open ? state : null);
    if (o?.type === 'choose') onResult(game.intervene(o.visitId, o.choice), o);
    else if (o?.type === 'gone') onResult({ ok: false, message: goneMessage(name) }, o);
    else if (o?.type === 'cancel') onResult({ ok: true, message: '' }, o);
    return true;
  }

  return {
    get open() { return state.open; },
    get visitId() { return state.visitId; },
    get state() { return state; },
    // E sur un client qui lève la main : false si la simulation ne lui connaît aucune décision en attente.
    start(visitId) { return apply(openRadialFromView(game.decisionView(visitId))) && state.open; },
    move(dx, dy) { apply(radialMove(state, dx, dy)); },
    // Touche (e.code) : true si le cercle la prend.
    key(code) {
      if (!state.open || !RADIAL_KEYS.includes(code)) return false;
      apply(radialKey(state, code));
      return true;
    },
    // Clic ou E : valide le secteur choisi (rien sans secteur).
    confirm() { return apply(radialConfirm(state)); },
    cancel() { apply(radialCancel(state)); },
    // À chaque image : fermeture d'office si le client n'attend plus, options à jour.
    // Le compte à rebours (hud.setRadialTime) suit le temps réel qui reste au client.
    sync() {
      if (!state.open) return;
      const view = game.decisionView(state.visitId);
      if (view) hud.setRadialTime?.(view.realSecondsLeft, view.secondsLeft / CFG.decisionTimeoutSec);
      apply(radialSync(state, view));
    },
  };
}
