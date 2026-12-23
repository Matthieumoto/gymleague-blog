// Pose en main, en première personne : la machine suit le point du sol visé par le réticule (au plus 4 m), aimantée à 50 ou
// 25 cm (M), collée aux murs et aux voisines (sim/magnet.js, donné par l'appelant : settle), pivotée d'un quart de tour (R). Fonctions pures, aucun DOM ni Three.js. La validité vient toujours de
// validatePlacement (sim/geometry.js, via Game.canPlace) ; ghostLook ne fait que la mettre en forme pour le fantôme et le HUD.
// Repère de la simulation : x à droite, y vertical, z s'éloigne de la façade ; cap 0 = +z, tangage < 0 = regard vers le bas.

export const PLACE_MAX_DISTANCE = 4;                 // m, mesurés au sol depuis le joueur
export const SNAP_STEPS = Object.freeze([0.5, 0.25]); // m : aimant normal puis fin
export const DEFAULT_SNAP = 0.5;
export const ROTATIONS = 4;
// R et M ne sont pas réaffectables. M est KeyM en QWERTY et Semicolon en AZERTY ; repli sur le caractère tapé (e.key).
// Annuler : Retour arrière (la souris reste capturée) ou Échap (le navigateur libère alors la souris) ; clic droit aussi.
export const PLACE_KEYS = Object.freeze({ rotate: Object.freeze(['KeyR']), snap: Object.freeze(['KeyM', 'Semicolon']), cancel: Object.freeze(['Backspace', 'Escape']) });
const KEY_CHARS = Object.freeze({ r: 'rotate', m: 'snap' });
const DECIMALS = 1e4;
const CLIP_STEP = 0.05;                              // m : pas de la recherche du pied du mur
export const HIDDEN_MESSAGE = 'Un mur cache cet endroit. Vise un sol que tu vois.';

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const tidy = (v) => Math.round(v * DECIMALS) / DECIMALS;

// Point du sol (y = 0) sous le réticule. Au-delà de maxDistance, ou en regardant à l'horizontale ou vers le haut, le point
// reste à maxDistance dans l'axe du regard (clamped : true) : le fantôme ne disparaît jamais. Œil invalide : null.
export function aimFloor({ eye, yaw = 0, pitch = 0, maxDistance = PLACE_MAX_DISTANCE } = {}) {
  if (!eye || !finite(eye.x) || !finite(eye.y) || !finite(eye.z) || !finite(yaw) || !finite(pitch)) return null;
  const reach = finite(maxDistance) && maxDistance > 0 ? maxDistance : PLACE_MAX_DISTANCE;
  const sp = Math.sin(pitch); const cp = Math.cos(pitch);
  let distance = reach; let clamped = true;
  if (sp < -1e-6 && eye.y > 0) {
    const ground = (eye.y / -sp) * cp;
    if (ground <= reach) { distance = ground; clamped = false; }
  }
  return Object.freeze({ x: eye.x + Math.sin(yaw) * distance, z: eye.z + Math.cos(yaw) * distance, distance, clamped });
}

// Visée coupée au premier mur. visible(p) dit si le point du sol p { x, z } se voit depuis l'œil (ligne de vue, fournie par
// l'appelant). Point caché : on garde le dernier point visible du trajet au sol depuis le joueur (au pied du mur), marqué
// hidden : le fantôme y paraît refusé et rien ne se pose. Point visible, ou pas de test : visée inchangée.
export function clipAim(aim, eye, visible, step = CLIP_STEP) {
  if (!aim || typeof visible !== 'function' || visible(aim)) return aim;
  const dx = aim.x - eye.x; const dz = aim.z - eye.z; const len = Math.hypot(dx, dz);
  let last = { x: eye.x, z: eye.z };
  for (let d = step; d < len; d += step) {
    const p = { x: eye.x + (dx * d) / len, z: eye.z + (dz * d) / len };
    if (!visible(p)) break;
    last = p;
  }
  return Object.freeze({ ...aim, x: tidy(last.x), z: tidy(last.z), distance: tidy(Math.hypot(last.x - eye.x, last.z - eye.z)), hidden: true });
}

// Aimant : centre arrondi au pas (sans erreur d'arrondi visible). Pas invalide : point brut.
export function snapToGrid(point, step) {
  if (!(finite(step) && step > 0)) return Object.freeze({ x: point.x, z: point.z });
  return Object.freeze({ x: tidy(Math.round(point.x / step) * step), z: tidy(Math.round(point.z / step) * step) });
}

export const toggleSnap = (step) => (step === SNAP_STEPS[0] ? SNAP_STEPS[1] : SNAP_STEPS[0]);

export function rotateQuarter(rot, dir = 1) {
  const r = finite(rot) ? Math.round(rot) : 0; const d = finite(dir) ? Math.round(dir) : 1;
  return (((r + d) % ROTATIONS) + ROTATIONS) % ROTATIONS;
}

// Touche de pose : 'rotate', 'snap', 'cancel' ou null. code = e.code, key = e.key (facultatif).
export function placingKeyAction(code, key = '') {
  if (PLACE_KEYS.rotate.includes(code)) return 'rotate';
  if (PLACE_KEYS.snap.includes(code)) return 'snap';
  if (PLACE_KEYS.cancel.includes(code)) return 'cancel';
  const ch = typeof key === 'string' ? key.toLowerCase() : '';
  return Object.hasOwn(KEY_CHARS, ch) ? KEY_CHARS[ch] : null;
}

// État de pose : machine du stock (uid) ou déjà posée (itemId), référence def, rotation, pas de l'aimant, dernière visée.
export function startPlacing({ def, uid, itemId, rot = 0, step = DEFAULT_SNAP } = {}) {
  return Object.freeze({ def, uid, itemId, rot: rotateQuarter(rot, 0), step: SNAP_STEPS.includes(step) ? step : DEFAULT_SNAP, aim: null, x: null, z: null, clamped: false, distance: 0, hidden: false });
}

// settle(point, état) : position rendue pour le point visé ; sans lui, la grille seule.
const gridOnly = (point, state) => snapToGrid(point, state.step);
const withAim = (state, aim, settle = gridOnly) => {
  const s = settle(aim, state);
  return Object.freeze({ ...state, aim, x: s.x, z: s.z, clamped: aim.clamped, distance: aim.distance, hidden: Boolean(aim.hidden) });
};

// À chaque image : view = { eye { x, y, z }, yaw, pitch, maxDistance? } (caméra du corps). Visée invalide : état inchangé.
// visible(p) (facultatif) : ligne de vue de l'œil vers un point du sol ; la visée s'arrête alors au premier mur (clipAim). against : le joueur est du
// côté où l'on pose ; viser ce mur, c'est viser son pied, et la machine s'y colle.
export function placingAim(state, view, { visible = null, settle, against = false } = {}) {
  const aim = aimFloor(view); if (!aim) return state;
  const cut = clipAim(aim, view.eye, visible); return withAim(state, against && cut.hidden ? Object.freeze({ ...cut, hidden: false }) : cut, settle);
}

// R ou M : pivote, ou change l'aimant ; la machine reprend sa place depuis le point brut (elle ne saute pas de deux crans, et tournée contre un mur
// elle s'y colle encore).
export function placingKey(state, action, { settle } = {}) {
  if (action !== 'rotate' && action !== 'snap') return state;
  const next = Object.freeze(action === 'rotate' ? { ...state, rot: rotateQuarter(state.rot) } : { ...state, step: toggleSnap(state.step) });
  return next.aim && (action === 'snap' || settle) ? withAim(next, next.aim, settle) : next;
}

// Argument de Game.place (le joueur est passé pour que rien ne se pose sur lui). null tant que rien n'est visé, ou que le
// point visé est caché par un mur.
export function placementCommand(state, player) {
  if (state.hidden || !finite(state.x) || !finite(state.z)) return null;
  return Object.freeze({ itemId: state.itemId, uid: state.uid, x: state.x, z: state.z, rot: state.rot, player: player ? { x: player.x, z: player.z } : null });
}

// Rappel des touches, selon le pas de l'aimant.
export const placementHint = (step) => `Clic pour poser · R pour pivoter · M : aimant ${Math.round((step === SNAP_STEPS[1] ? SNAP_STEPS[1] : SNAP_STEPS[0]) * 100)} cm · Tab : vue plan · clic droit pour annuler`;

// Fantôme et HUD d'après le résultat de validatePlacement : vert, ou rouge hachuré avec le message précis du refus.
export function ghostLook(result, { step = DEFAULT_SNAP } = {}) {
  const hint = placementHint(step);
  if (result?.ok) return Object.freeze({ ok: true, tone: 'ok', hatched: false, message: 'Clic pour poser ici.', hint });
  const message = typeof result?.message === 'string' && result.message ? result.message : 'Impossible de poser ici.';
  return Object.freeze({ ok: false, tone: 'refused', hatched: true, message, hint });
}
