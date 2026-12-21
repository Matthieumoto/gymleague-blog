// Entrées de la première personne : automate des modes (réducteur pur) et liant DOM mince.
// Modes : menu (avant le premier clic), play (« jeu », souris capturée), cursor (« curseur », feuille ou écran ouvert,
// souris libre), pause (Échap). La capture de la souris n'est demandée QUE dans un clic de l'utilisateur.
import { DEFAULT_KEYS } from './keys.js';

export const MODES = Object.freeze({ MENU: 'menu', PLAY: 'play', CURSOR: 'cursor', PAUSE: 'pause' });
const NO_EFFECTS = Object.freeze([]);
export const INITIAL_INPUT = Object.freeze({ mode: MODES.MENU, sheetOpen: false, effects: NO_EFFECTS });
export const LOCK_ERROR_MESSAGE = 'La souris n’a pas pu être capturée. Clique à nouveau dans la salle.';

const make = (mode, sheetOpen, effects = NO_EFFECTS) => Object.freeze({ mode, sheetOpen, effects: Object.freeze([...effects]) });
const veilUp = (s) => s.mode === MODES.CURSOR && !s.sheetOpen;

function onClick(s) {
  if (s.mode === MODES.MENU || veilUp(s)) return make(s.mode, s.sheetOpen, ['requestLock']);
  return make(s.mode, s.sheetOpen);
}

function onPauseKey(s) {
  if (s.mode === MODES.PLAY) return make(MODES.PAUSE, false, ['releaseLock']);
  if (s.mode === MODES.PAUSE) return make(MODES.CURSOR, false);
  if (s.mode === MODES.CURSOR) return s.sheetOpen ? make(MODES.CURSOR, false) : make(MODES.PAUSE, false);
  return make(s.mode, s.sheetOpen);
}

function onLockAcquired(s) {
  if (s.sheetOpen) return make(MODES.CURSOR, true, ['releaseLock']);
  return make(MODES.PLAY, false);
}

const HANDLERS = Object.freeze({
  click: onClick,
  resume: (s) => (s.mode === MODES.PAUSE || s.mode === MODES.MENU || veilUp(s) ? make(s.mode, s.sheetOpen, ['requestLock']) : make(s.mode, s.sheetOpen)),
  lockAcquired: onLockAcquired,
  lockLost: (s) => (s.mode === MODES.PLAY ? make(MODES.PAUSE, false) : make(s.mode, s.sheetOpen)),
  lockError: (s) => make(s.mode, s.sheetOpen, ['lockFailed']),
  pauseKey: onPauseKey,
  openSheet: (s) => make(MODES.CURSOR, true, s.mode === MODES.PLAY ? ['releaseLock'] : []),
  closeSheet: (s) => (s.sheetOpen ? make(MODES.CURSOR, false) : s),
  blur: (s) => make(s.mode, s.sheetOpen, ['releaseKeys']),
});

// Réducteur pur : (état, évènement) → nouvel état figé { mode, sheetOpen, effects }. Évènement inconnu → état inchangé.
export function next(state, event) {
  const handler = HANDLERS[event?.type];
  return handler ? handler(state) : state;
}

// Ce que l'interface doit montrer dans cet état (le HUD le reçoit tel quel).
export function describeMode(state) {
  const play = state.mode === MODES.PLAY;
  let veil = null;
  if (state.mode === MODES.MENU) veil = 'start';
  else if (veilUp(state)) veil = 'resume';
  return Object.freeze({ reticle: play, veil, pause: state.mode === MODES.PAUSE, movement: play });
}

// Le temps de jeu court-il ? Oui en jeu, et sous un écran ouvert (feuille, vue plan, fiche : la salle vit derrière, une feuille
// qui attend une réponse met elle-même le jeu en pause). Non avant le premier clic, sous le voile « Clique pour reprendre »
// ni dans le menu pause : le joueur n'est pas aux commandes.
export const simRuns = (state) => state.mode === MODES.PLAY || (state.mode === MODES.CURSOR && state.sheetOpen);

// --- touches tenues (copies figées) ---
export const keyDown = (held, code) => (held.includes(code) ? held : Object.freeze([...held, code]));
export const keyUp = (held, code) => (held.includes(code) ? Object.freeze(held.filter((c) => c !== code)) : held);
export function heldActions(held, keys) {
  const on = (a) => held.includes(keys[a]);
  return Object.freeze({ forward: on('forward'), back: on('back'), left: on('left'), right: on('right'), run: on('run') });
}

// Geste maintenu (E, clic) : « hold » suit la touche, « toggle » bascule à chaque appui ; « release » relâche tout.
export function nextHold(active, edge, holdMode) {
  if (edge === 'release') return false;
  if (holdMode === 'toggle') return edge === 'down' ? !active : active;
  return edge === 'down';
}

const PRIMARY_BUTTON = 0;
const ESCAPE = 'Escape';
const META_CODES = Object.freeze(['MetaLeft', 'MetaRight']);
const NOOP = () => {};

// Liant DOM : écoute clavier, souris et capture ; ne contient aucune règle de jeu.
// onChange(view, state, previous) à chaque changement de mode ; onAction(action, phase) pour 'interact' et 'use'
// ('start' / 'end', une fois par appui) et 'plan' ('press') ; onLook(dx, dy) en jeu seulement ; onLockError(message) ;
// onGesture() dans chaque clic de l'utilisateur, avant la demande de capture (y débloquer le son : audio.unlock()).
export function bindInput({ target, doc = globalThis.document, win = globalThis.window, getSettings, onChange = NOOP, onLook = NOOP, onAction = NOOP, onLockError = NOOP, onKeySeen = NOOP, onGesture = NOOP }) {
  let state = INITIAL_INPUT;
  let held = Object.freeze([]);
  const holds = { interact: false, use: false };
  const settings = () => getSettings?.() ?? {};
  const keys = () => settings().keys ?? DEFAULT_KEYS;
  const listeners = [];
  const listen = (node, type, fn) => { node.addEventListener(type, fn); listeners.push([node, type, fn]); };

  function setHold(action, edge) {
    const was = holds[action];
    holds[action] = nextHold(was, edge, settings().holdMode);
    if (holds[action] !== was) onAction(action, holds[action] ? 'start' : 'end');
  }
  function releaseAll() {
    held = Object.freeze([]);
    setHold('interact', 'release'); setHold('use', 'release');
  }
  function requestLock() {
    try {
      if (typeof target.requestPointerLock !== 'function') throw new Error('capture indisponible');
      const p = target.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => dispatch({ type: 'lockError' }));
    } catch {
      dispatch({ type: 'lockError' });
    }
  }
  const EFFECTS = {
    requestLock,
    releaseLock: () => { if (doc.pointerLockElement === target) doc.exitPointerLock?.(); },
    releaseKeys: releaseAll,
    lockFailed: () => onLockError(LOCK_ERROR_MESSAGE),
  };

  function dispatch(event) {
    const prev = state;
    const out = next(state, event);
    state = make(out.mode, out.sheetOpen);
    if (state.mode !== MODES.PLAY && prev.mode === MODES.PLAY) releaseAll();
    if (state.mode !== prev.mode || state.sheetOpen !== prev.sheetOpen) onChange(describeMode(state), state, prev);
    out.effects.forEach((e) => EFFECTS[e]?.());
  }

  function onKeyDown(e) {
    onKeySeen(e);
    const k = keys();
    // Échap ferme toujours l'écran ouvert (feuille, menu pause), même si la pause est reliée à une autre touche ;
    // en jeu, le navigateur le garde pour libérer la souris (perte de capture → pause).
    const escapeCloses = e.code === ESCAPE && state.mode !== MODES.PLAY;
    if (e.code === k.pause || escapeCloses) { if (state.mode === MODES.PLAY) e.preventDefault(); dispatch({ type: 'pauseKey' }); return; }
    if (state.mode !== MODES.PLAY) return;
    if (e.code === k.plan) { e.preventDefault(); if (!e.repeat) onAction('plan', 'press'); return; }
    if (e.code === k.interact) { if (!e.repeat) setHold('interact', 'down'); return; }
    if (e.metaKey && !META_CODES.includes(e.code)) return; // raccourci Cmd du système, pas un déplacement
    held = keyDown(held, e.code);
  }
  function onKeyUp(e) {
    // macOS n'envoie pas le relâchement d'une touche pressée avec Cmd : relâcher Cmd libère tout.
    held = META_CODES.includes(e.code) ? Object.freeze([]) : keyUp(held, e.code);
    if (state.mode === MODES.PLAY && e.code === keys().interact) setHold('interact', 'up');
  }
  function onMouse(edge) {
    return (e) => { if (state.mode === MODES.PLAY && e.button === PRIMARY_BUTTON) setHold('use', edge); };
  }

  const gesture = (type) => { onGesture(); dispatch({ type }); };
  listen(target, 'click', () => gesture('click'));
  listen(doc, 'pointerlockchange', () => dispatch({ type: doc.pointerLockElement === target ? 'lockAcquired' : 'lockLost' }));
  listen(doc, 'pointerlockerror', () => dispatch({ type: 'lockError' }));
  listen(doc, 'mousemove', (e) => { if (state.mode === MODES.PLAY) onLook(e.movementX ?? 0, e.movementY ?? 0); });
  listen(doc, 'mousedown', onMouse('down'));
  listen(doc, 'mouseup', onMouse('up'));
  listen(doc, 'visibilitychange', () => { if (doc.visibilityState === 'hidden') dispatch({ type: 'blur' }); });
  listen(win, 'keydown', onKeyDown);
  listen(win, 'keyup', onKeyUp);
  listen(win, 'blur', () => dispatch({ type: 'blur' }));

  return {
    get state() { return state; },
    get held() { return held; },
    get actions() { return heldActions(held, keys()); },
    // À appeler depuis un gestionnaire de clic (voile « Clique pour reprendre », bouton Reprendre) : demande la capture.
    click: () => gesture('click'),
    resume: () => gesture('resume'),
    openSheet: () => dispatch({ type: 'openSheet' }),
    closeSheet: () => dispatch({ type: 'closeSheet' }),
    pause: () => dispatch({ type: 'pauseKey' }),
    // Capture simulée, réservée aux crochets de test du mode local (navigateur sans tête : aucune vraie capture possible).
    emulateLock: () => dispatch({ type: 'lockAcquired' }),
    dispose: () => { listeners.splice(0).forEach(([node, type, fn]) => node.removeEventListener(type, fn)); releaseAll(); },
  };
}
