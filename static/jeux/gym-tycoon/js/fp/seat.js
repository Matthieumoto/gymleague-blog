// S'asseoir au PC du bureau et se lever : la caméra glisse en SEAT_DURATION secondes (adoucie) de la pose debout vers une pose
// qui cadre l'écran, puis revient. Fonctions pures, temps réel en paramètre ; aucune règle de jeu, rien n'est sauvegardé.
// Pose : { x, y, z, yaw, pitch } dans le repère de la simulation (x à droite, y vertical, z s'éloigne de la façade, cap 0 = +z).
// Phases : standing → sitting → seated → rising → standing. Assis : l'écran du PC s'affiche et la souris est libérée (intégration).
import { wrapAngle } from './controls.js';

export const SEAT_DURATION = 0.6;                    // s réelles
export const SEATED_EYE_HEIGHT = 1.15;               // m : œil d'un adulte assis sur une chaise de bureau
export const SEAT_MARGIN = 1.3;                      // l'écran occupe 1 / 1,3 du cadre
export const SEAT_DISTANCE = Object.freeze({ min: 0.55, max: 0.9 }); // m, de la face de l'écran à l'œil
export const SEAT_PHASES = Object.freeze({ STANDING: 'standing', SITTING: 'sitting', SEATED: 'seated', RISING: 'rising' });
export const MAX_SEAT_DT = 0.1;                      // s : un gel d'image ne termine pas le glissement d'un coup
const MIN_DURATION = 0.05;
const EPS = 1e-9;
const DEG = Math.PI / 180;

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const validPose = (p) => Boolean(p) && ['x', 'y', 'z', 'yaw', 'pitch'].every((k) => finite(p[k]));
const pose = (p) => Object.freeze({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch });

// Adoucissement cubique : départ et arrivée doux, symétrique, borné à [0, 1].
export function easeInOut(t) {
  const x = clamp(finite(t) ? t : 0, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
}

// Angle interpolé par le plus court chemin (traverse ±π sans faire le tour).
export const lerpAngle = (a, b, t) => wrapAngle(a + wrapAngle(b - a) * t);

export const lerpPose = (a, b, t) => Object.freeze({
  x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), yaw: lerpAngle(a.yaw, b.yaw, t), pitch: lerp(a.pitch, b.pitch, t),
});

// Pose qui cadre un écran donné par sa boîte { x0, x1, z0, z1, y0, y1 } (sim/geometry.js PC). L'écran est mince selon un axe :
// on le regarde le long de cet axe, du côté de from (la chaise, ou le joueur ; par défaut côté façade ou côté x petit).
// La distance remplit le cadre (champ vertical fov en degrés, rapport aspect, marge), bornée à SEAT_DISTANCE ; l'œil est à
// eyeHeight et le regard descend vers le centre de l'écran.
export function seatedPose(box, { from = null, eyeHeight = SEATED_EYE_HEIGHT, fov = 75, aspect = 16 / 9, margin = SEAT_MARGIN, distance = SEAT_DISTANCE } = {}) {
  const sizeX = box.x1 - box.x0; const sizeZ = box.z1 - box.z0;
  const cx = (box.x0 + box.x1) / 2; const cz = (box.z0 + box.z1) / 2;
  const y0 = finite(box.y0) ? box.y0 : 0; const y1 = finite(box.y1) ? box.y1 : y0;
  const alongZ = sizeZ <= sizeX;
  const width = alongZ ? sizeX : sizeZ;
  const tanV = Math.tan((clamp(finite(fov) ? fov : 75, 20, 140) * DEG) / 2);
  const fit = Math.max(((y1 - y0) / 2) * margin / tanV, (width / 2) * margin / (tanV * (aspect > 0 ? aspect : 16 / 9)));
  const d = clamp(fit, distance.min, distance.max);
  const pitch = -Math.atan2(eyeHeight - (y0 + y1) / 2, d);
  if (alongZ) {
    const side = from && finite(from.z) && from.z > cz ? 1 : -1;
    return Object.freeze({ x: cx, y: eyeHeight, z: cz + side * (sizeZ / 2 + d), yaw: side < 0 ? 0 : Math.PI, pitch });
  }
  const side = from && finite(from.x) && from.x > cx ? 1 : -1;
  return Object.freeze({ x: cx + side * (sizeX / 2 + d), y: eyeHeight, z: cz, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2, pitch });
}

export const INITIAL_SEAT = Object.freeze({ phase: SEAT_PHASES.STANDING, stand: null, seat: null, from: null, to: null, elapsed: 0, duration: 0, span: 0, pose: null, event: null });
const make = (s) => Object.freeze({ ...INITIAL_SEAT, ...s });
const quiet = (s) => (s.event === null ? s : make({ ...s, event: null }));

// E sur le PC : stand = pose debout actuelle (caméra du corps), seat = seatedPose(PC). Seulement debout.
export function sitDown(state, { stand, seat, duration = SEAT_DURATION } = {}) {
  if (state.phase !== SEAT_PHASES.STANDING || !validPose(stand) || !validPose(seat)) return state;
  const span = finite(duration) && duration > 0 ? duration : SEAT_DURATION;
  return make({ phase: SEAT_PHASES.SITTING, stand: pose(stand), seat: pose(seat), from: pose(stand), to: pose(seat), elapsed: 0, duration: span, span, pose: pose(stand) });
}

// Échap ou « Se lever » : retour vers la pose debout. En plein glissement : demi-tour depuis la pose courante, en autant de
// temps qu'il en a fallu pour venir.
export function standUp(state) {
  if (state.phase === SEAT_PHASES.SEATED) return make({ ...state, phase: SEAT_PHASES.RISING, from: state.seat, to: state.stand, elapsed: 0, duration: state.span, event: null });
  if (state.phase !== SEAT_PHASES.SITTING) return state;
  const back = Math.max(MIN_DURATION, state.span * (state.elapsed / state.duration));
  return make({ ...state, phase: SEAT_PHASES.RISING, from: state.pose, to: state.stand, elapsed: 0, duration: back, event: null });
}

// Une image (dt en secondes réelles). event : 'seated' (afficher l'écran du PC, libérer la souris) ou 'stood' (rendre
// state.stand au corps, afficher « Clique pour reprendre ») à l'image où la phase change, null sinon.
export function seatTick(state, dt) {
  if (state.phase !== SEAT_PHASES.SITTING && state.phase !== SEAT_PHASES.RISING) return quiet(state);
  const elapsed = state.elapsed + (finite(dt) ? clamp(dt, 0, MAX_SEAT_DT) : 0);
  if (elapsed < state.duration - EPS) return make({ ...state, elapsed, pose: lerpPose(state.from, state.to, easeInOut(elapsed / state.duration)), event: null });
  if (state.phase === SEAT_PHASES.SITTING) return make({ ...state, phase: SEAT_PHASES.SEATED, elapsed: state.duration, pose: state.seat, event: 'seated' });
  return make({ ...state, phase: SEAT_PHASES.STANDING, elapsed: state.duration, pose: state.stand, event: 'stood' });
}

// Pose de caméra à rendre (null debout : caméra du corps), et ce que l'intégration en déduit.
export const seatCamera = (state) => (state.phase === SEAT_PHASES.STANDING ? null : state.pose);
export const seatBlocksLook = (state) => state.phase !== SEAT_PHASES.STANDING;
export const monitorOpen = (state) => state.phase === SEAT_PHASES.SEATED;
