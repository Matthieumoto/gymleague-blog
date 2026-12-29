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
  // Capture perdue en jeu : la pause ; pendant un écran modal sans curseur (choix en cercle, pose en main), le voile
  // « Clique pour reprendre » (l'écran modal est annulé par l'interface, le menu pause ne s'ouvre pas).
  lockLost: (s, e) => (s.mode === MODES.PLAY ? make(e?.modal ? MODES.CURSOR : MODES.PAUSE, false) : make(s.mode, s.sheetOpen)),
  lockError: (s) => make(s.mode, s.sheetOpen, ['lockFailed']),
  pauseKey: onPauseKey,
  openSheet: (s) => make(MODES.CURSOR, true, s.mode === MODES.PLAY ? ['releaseLock'] : []),
  closeSheet: (s) => (s.sheetOpen ? make(MODES.CURSOR, false) : s),
  blur: (s) => make(s.mode, s.sheetOpen, ['releaseKeys']),
});

// Réducteur pur : (état, évènement) → nouvel état figé { mode, sheetOpen, effects }. Évènement inconnu → état inchangé.
// lockLost porte modal (booléen) : un écran modal sans curseur était ouvert quand la capture s'est perdue.
export function next(state, event) {
  const handler = HANDLERS[event?.type];
  return handler ? handler(state, event) : state;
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

// Flèches du clavier : elles tournent la tête (le jeu se joue sans souris), sauf celles qu'un joueur a données à une action.
const ARROWS = Object.freeze({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] });
export function heldTurn(held, keys) {
  const used = Object.values(keys); const on = held.filter((c) => Object.hasOwn(ARROWS, c) && !used.includes(c)).map((c) => ARROWS[c]);
  return Object.freeze({ x: on.reduce((a, v) => a + v[0], 0), y: on.reduce((a, v) => a + v[1], 0) });
}

// Geste maintenu (E, clic) : « hold » suit la touche, « toggle » bascule à chaque appui ; « release » relâche tout.
export function nextHold(active, edge, holdMode) {
  if (edge === 'release') return false;
  if (holdMode === 'toggle') return edge === 'down' ? !active : active;
  return edge === 'down';
}

const PRIMARY_BUTTON = 0;
const SECONDARY_BUTTON = 2;
const ESCAPE = 'Escape';
const META_CODES = Object.freeze(['MetaLeft', 'MetaRight']);
const NOOP = () => {};

// Liant DOM : écoute clavier, souris et capture ; ne contient aucune règle de jeu.
// onChange(view, state, previous) à chaque changement de mode ; onAction(action, phase) pour 'interact', 'use' et 'wait'
// ('start' / 'end', une fois par appui), 'plan', 'phone', 'move', 'train', 'jump' et 'cancel' ('press') ; onLook(dx, dy) en jeu seulement ;
// onLockError(message) ; onGesture() dans chaque clic de l'utilisateur, avant la demande de capture (y débloquer le son :
// audio.unlock()) ; captureKey(e) en jeu, avant tout : un écran modal sans curseur (choix en cercle, pose en main) qui prend
// la touche renvoie true, et personne d'autre ne la lit ; isModal() : un tel écran est-il ouvert ?
// Échap : dans un vrai navigateur, il fait TOUJOURS sortir de la capture de la souris (la page ne peut pas l'empêcher), et la
// touche elle-même n'arrive pas toujours. Pendant un écran modal, la perte de capture mène donc au voile « Clique pour
// reprendre », pas au menu pause : que le navigateur ait avalé Échap (l'écran est encore ouvert) ou qu'il l'ait livré avant
// (captureKey l'a déjà fermé, ce qui est noté ici). Le clic droit envoie 'cancel' et garde la souris capturée.
export function bindInput({ target, doc = globalThis.document, win = globalThis.window, getSettings, onChange = NOOP, onLook = NOOP, onAction = NOOP, onLockError = NOOP, onKeySeen = NOOP, onGesture = NOOP, captureKey = () => false, isModal = () => false }) {
  let state = INITIAL_INPUT;
  let quiet = false;           // reprise tentée après coup (écran fermé par Échap) : refusée, le voile suffit, sans message
  let escapeInModal = false;   // Échap pressé pendant un écran modal : la perte de capture qui suit vient de lui
  let held = Object.freeze([]);
  const holds = { interact: false, use: false, wait: false };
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
    for (const action of Object.keys(holds)) setHold(action, 'release');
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
    lockFailed: () => { if (!quiet) onLockError(LOCK_ERROR_MESSAGE); },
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
    if (state.mode === MODES.PLAY && e.code === ESCAPE) escapeInModal = Boolean(isModal());
    if (state.mode === MODES.PLAY && captureKey(e)) { e.preventDefault(); return; }
    const k = keys();
    // Échap ferme toujours l'écran ouvert (feuille, menu pause), même si la pause est reliée à une autre touche ;
    // en jeu, le navigateur le garde pour libérer la souris (perte de capture → pause).
    const escapeCloses = e.code === ESCAPE && state.mode !== MODES.PLAY;
    if (e.code === k.pause || escapeCloses) { if (state.mode === MODES.PLAY) e.preventDefault(); dispatch({ type: 'pauseKey' }); return; }
    if (state.mode !== MODES.PLAY) return;
    if (e.code === k.plan) { e.preventDefault(); if (!e.repeat) onAction('plan', 'press'); return; }
    for (const action of ['phone', 'move', 'train', 'jump', 'stats']) if (e.code === k[action]) { e.preventDefault(); if (!e.repeat) onAction(action, 'press'); return; }
    if (e.code === k.interact) { if (!e.repeat) setHold('interact', 'down'); return; }
    if (e.code === k.wait) { if (!e.repeat) setHold('wait', 'down'); return; }
    if (e.metaKey && !META_CODES.includes(e.code)) return; // raccourci Cmd du système, pas un déplacement
    held = keyDown(held, e.code);
  }
  function onKeyUp(e) {
    // macOS n'envoie pas le relâchement d'une touche pressée avec Cmd : relâcher Cmd libère tout.
    held = META_CODES.includes(e.code) ? Object.freeze([]) : keyUp(held, e.code);
    if (state.mode !== MODES.PLAY) return;
    for (const action of ['interact', 'wait']) if (e.code === keys()[action]) setHold(action, 'up');
  }
  function onMouse(edge) {
    return (e) => {
      if (state.mode !== MODES.PLAY) return;
      if (e.button === PRIMARY_BUTTON) setHold('use', edge);
      else if (e.button === SECONDARY_BUTTON && edge === 'down' && isModal()) onAction('cancel', 'press');
    };
  }
  function onLockChange() {
    if (doc.pointerLockElement === target) { escapeInModal = false; dispatch({ type: 'lockAcquired' }); return; }
    const modal = Boolean(isModal()) || escapeInModal;
    escapeInModal = false;
    dispatch({ type: 'lockLost', modal });
  }

  const gesture = (type, soft = false) => { quiet = soft; onGesture(); dispatch({ type }); };
  listen(target, 'click', () => gesture('click'));
  listen(doc, 'pointerlockchange', onLockChange);
  listen(doc, 'pointerlockerror', () => dispatch({ type: 'lockError' }));
  listen(doc, 'mousemove', (e) => { if (state.mode === MODES.PLAY) onLook(e.movementX ?? 0, e.movementY ?? 0); });
  listen(doc, 'mousedown', onMouse('down'));
  listen(doc, 'mouseup', onMouse('up'));
  listen(doc, 'contextmenu', (e) => { if (state.mode === MODES.PLAY) e.preventDefault(); });
  listen(doc, 'visibilitychange', () => { if (doc.visibilityState === 'hidden') dispatch({ type: 'blur' }); });
  listen(win, 'keydown', onKeyDown);
  listen(win, 'keyup', onKeyUp);
  listen(win, 'blur', () => dispatch({ type: 'blur' }));

  return {
    get state() { return state; },
    get held() { return held; },
    get actions() { return heldActions(held, keys()); },
    get turn() { return heldTurn(held, keys()); },
    // E ou le bouton gauche est tenu, et aucune action immédiate ne l'a pris (drop).
    get pressing() { return holds.interact || holds.use; },
    // À appeler depuis un gestionnaire de clic (voile « Clique pour reprendre », bouton Reprendre) : demande la capture.
    // quiet : la capture est tentée sans être sûre, un refus ne dit rien.
    click: ({ quiet: soft = false } = {}) => gesture('click', soft),
    resume: () => gesture('resume'),
    openSheet: () => dispatch({ type: 'openSheet' }),
    closeSheet: () => dispatch({ type: 'closeSheet' }),
    pause: () => dispatch({ type: 'pauseKey' }),
    // Geste fini de lui-même, ou action immédiate : avec le réglage « basculer », l'appui suivant recommence au lieu de relâcher.
    drop: (action) => { holds[action] = false; },
    // Capture simulée, réservée aux crochets de test du mode local (navigateur sans tête : aucune vraie capture possible).
    emulateLock: () => dispatch({ type: 'lockAcquired' }),
    dispose: () => { listeners.splice(0).forEach(([node, type, fn]) => node.removeEventListener(type, fn)); releaseAll(); },
  };
}
