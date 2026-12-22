// Geste « maintenir » (E ou clic) : progression de 0 à 1 sur une durée (retirer un drap : 1,6 s), relâcher ou viser ailleurs
// annule. Durée Infinity : geste continu (frotter au chiffon), actif tant qu'il est tenu. Réducteurs purs, temps réel en
// paramètre ; aucune commande de jeu ici (une commande par geste terminé, décision 2 du plan).
// Réglage « maintenir ou basculer » (fp/settings.js holdMode) :
// - touches brutes ('down' / 'up' / 'release') → holdInput, qui applique le réglage (nextHold de fp/input.js) ;
// - signaux déjà traduits par bindInput (onAction('interact' | 'use', 'start' | 'end')) → holdSet(true | false).
import { nextHold } from './input.js';
import { DRAPE_HOLD_SEC } from '../sim/renov.js';

export const HOLD_SECONDS = Object.freeze({ sheet: DRAPE_HOLD_SEC, curtain: 1.2 });      // s : drap retiré, rideau baissé
export const MAX_HOLD_DT = 0.1;     // s : un gel d'image ne termine pas le maintien d'un coup
export const IDLE_HOLD = Object.freeze({ active: false, target: null, elapsed: 0, duration: 0, progress: 0, event: null });

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const validDuration = (d) => d === Infinity || (finite(d) && d > 0);
const make = (s) => Object.freeze({ ...IDLE_HOLD, ...s });
const quiet = (s) => (s.event === null ? s : make({ ...s, event: null }));
const cancel = (s) => make({ target: s.target, event: 'cancel' });

// Démarre (active) ou arrête le maintien. Démarrer demande une cible (ce qui est visé) et une durée valide.
// event : 'start', 'cancel' (arrêté avant la fin) ou null.
export function holdSet(state, active, { target = null, duration } = {}) {
  if (active && !state.active) {
    if (target === null || target === undefined || !validDuration(duration)) return quiet(state);
    return make({ active: true, target, duration, event: 'start' });
  }
  if (!active && state.active) return cancel(state);
  return quiet(state);
}

// Touche brute ('down', 'up', 'release') avec le réglage holdMode ('hold' par défaut, ou 'toggle').
export const holdInput = (state, edge, { holdMode = 'hold', target, duration } = {}) => holdSet(state, nextHold(state.active, edge, holdMode), { target, duration });

// Une image (dt en secondes réelles). opts.target : ce qui est visé maintenant ; s'il diffère de la cible du geste, annulation
// (non fourni : pas de contrôle). event 'done' à l'image où la durée est atteinte (une seule fois), puis retour au repos.
export function holdTick(state, dt, { target } = {}) {
  if (!state.active) return state.event === null && state.progress === 0 ? state : IDLE_HOLD;
  if (target !== undefined && target !== state.target) return cancel(state);
  const elapsed = state.elapsed + (finite(dt) ? Math.min(MAX_HOLD_DT, Math.max(0, dt)) : 0);
  if (elapsed >= state.duration - 1e-9) return make({ target: state.target, elapsed: state.duration, duration: state.duration, progress: 1, event: 'done' });
  return make({ ...state, elapsed, progress: Number.isFinite(state.duration) ? elapsed / state.duration : 0, event: null });
}

// Progression à montrer dans l'anneau du HUD (0 à 1), ou null : au repos, et pour un geste continu (sans fin).
export function holdRing(state) {
  if (state.event === 'done') return 1;
  return state.active && Number.isFinite(state.duration) ? state.progress : null;
}
