// Contrôles de la première personne : fonctions pures (aucun DOM, aucun Three.js, aucun temps réel).
// Repère de la simulation : x vers la droite, z s'éloigne de la façade. Cap 0 = regard vers +z (fond de la salle),
// cap positif = tourner à droite (vers +x). Rendu : P(x, z, y) = Vector3(x, y, -z).
// Les collisions restent dans sim/player.js : ici on ne produit qu'une intention de vitesse.

export const WALK_SPEED = 2.3;                 // m/s réels
export const RUN_SPEED = 4.2;                  // m/s réels
export const LOOK_RAD_PER_PX = 0.002;          // radians par pixel de souris à la sensibilité 1
export const MAX_PITCH = (85 * Math.PI) / 180; // tangage borné à ±85°
export const MAX_MOUSE_DELTA = 300;            // pixels par évènement : écrête les pics à la capture de la souris
export const STEP_LENGTH = Object.freeze({ walk: 0.95, run: 1.35 }); // mètres par pas (sons de pas, balancement)
export const BOB_AMPLITUDE = 0.025;            // mètres : balancement de tête léger
export const SURFACES = Object.freeze({ PARQUET: 'parquet', RUBBER: 'rubber' });

const TWO_PI = Math.PI * 2;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const finiteOr = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

export const forwardVector = (yaw) => Object.freeze({ x: Math.sin(yaw), z: Math.cos(yaw) });
export const rightVector = (yaw) => Object.freeze({ x: Math.cos(yaw), z: -Math.sin(yaw) });

// Ramène un angle dans ]-π, π].
export function wrapAngle(a) {
  const r = ((a + Math.PI) % TWO_PI + TWO_PI) % TWO_PI - Math.PI;
  return r === -Math.PI ? Math.PI : r;
}

// Intention de déplacement : touches tenues + cap → vitesse monde (m/s). Diagonale normalisée, touches opposées annulées.
export function moveIntent(actions, yaw, { walkSpeed = WALK_SPEED, runSpeed = RUN_SPEED } = {}) {
  const ahead = (actions.forward ? 1 : 0) - (actions.back ? 1 : 0);
  const side = (actions.right ? 1 : 0) - (actions.left ? 1 : 0);
  const len = Math.hypot(ahead, side);
  if (len === 0) return Object.freeze({ x: 0, z: 0, speed: 0, moving: false, running: false });
  const running = Boolean(actions.run);
  const speed = running ? runSpeed : walkSpeed;
  const f = forwardVector(yaw); const r = rightVector(yaw);
  const k = speed / len;
  return Object.freeze({ x: (f.x * ahead + r.x * side) * k, z: (f.z * ahead + r.z * side) * k, speed, moving: true, running });
}

// Regard : mouvement de la souris (pixels) → nouveau cap et tangage. Souris vers le bas = regard vers le bas, sauf inversion.
export function look(view, dx, dy, { sensitivity = 1, invertY = false } = {}) {
  const k = LOOK_RAD_PER_PX * finiteOr(sensitivity, 1);
  const mx = clamp(finiteOr(dx, 0), -MAX_MOUSE_DELTA, MAX_MOUSE_DELTA);
  const my = clamp(finiteOr(dy, 0), -MAX_MOUSE_DELTA, MAX_MOUSE_DELTA);
  const yaw = wrapAngle(view.yaw + mx * k);
  const pitch = clamp(view.pitch + (invertY ? my : -my) * k, -MAX_PITCH, MAX_PITCH);
  return Object.freeze({ yaw, pitch });
}

// Regard au clavier : turn { x, y } vaut -1, 0 ou 1 (flèches tenues), dt en secondes réelles. Sans touche : même objet.
export const TURN_RATE = Object.freeze({ yaw: 2, pitch: 1.2 });      // rad/s
export function turnBy(view, turn, dt) {
  if (!(turn?.x || turn?.y) || !(dt > 0)) return view;
  return Object.freeze({ yaw: wrapAngle(view.yaw + turn.x * TURN_RATE.yaw * dt), pitch: clamp(view.pitch + turn.y * TURN_RATE.pitch * dt, -MAX_PITCH, MAX_PITCH) });
}

// Regard qui glisse vers un but { yaw, pitch } par le plus court côté : null une fois arrivé. rate en 1/s.
export function glideLook(view, goal, dt, rate) {
  const k = 1 - Math.exp(-rate * Math.max(0, finiteOr(dt, 0))); const dy = wrapAngle(goal.yaw - view.yaw); const dp = goal.pitch - view.pitch;
  if (Math.hypot(dy, dp) < 0.01) return null;
  return Object.freeze({ yaw: wrapAngle(view.yaw + dy * k), pitch: clamp(view.pitch + dp * k, -MAX_PITCH, MAX_PITCH) });
}

// Angles d'Euler de la caméra Three.js (ordre YXZ) pour ce cap et ce tangage.
export const cameraEuler = (yaw, pitch) => Object.freeze({ x: pitch, y: -yaw, z: 0, order: 'YXZ' });

// Foulée : accumule la distance parcourue et compte les pas franchis. phase ∈ [0, 1) dans le pas en cours.
export function strideAdvance(stride, distance, stepLength) {
  const d = Math.max(0, finiteOr(distance, 0));
  if (!(stepLength > 0)) return Object.freeze({ stride, steps: 0, phase: 0 });
  const total = stride + d;
  const steps = Math.floor(total / stepLength);
  const rest = total - steps * stepLength;
  return Object.freeze({ stride: rest, steps, phase: rest / stepLength });
}

// Balancement de tête : décalage vertical (m), bas à la pose du pied, haut à mi-foulée, nul à l'arrêt ou désactivé.
export function headBob(phase, speedFactor, enabled, amplitude = BOB_AMPLITUDE) {
  if (!enabled) return 0;
  const k = clamp(finiteOr(speedFactor, 0), 0, 1);
  if (k === 0) return 0;
  return (-amplitude * k * (1 + Math.cos(TWO_PI * phase))) / 2;
}

// Lissage exponentiel indépendant de la cadence d'images (vitesse ressentie, retour du balancement à zéro).
export function smoothToward(current, target, dt, rate) {
  if (!(dt > 0) || current === target) return current;
  return target + (current - target) * Math.exp(-rate * dt);
}

const inside = (r, p) => r !== null && typeof r === 'object'
  && [r.x0, r.z0, r.x1, r.z1].every((v) => typeof v === 'number')
  && p.x >= r.x0 && p.x < r.x1 && p.z >= r.z0 && p.z < r.z1;

// Surface sous les pieds (timbre des pas). Frontière : un z (parquet en deçà, côté façade) ou une liste de zones de parquet.
export function surfaceAt(pos, boundary) {
  if (typeof boundary === 'number') return pos.z < boundary ? SURFACES.PARQUET : SURFACES.RUBBER;
  if (Array.isArray(boundary) && boundary.some((r) => inside(r, pos))) return SURFACES.PARQUET;
  return SURFACES.RUBBER;
}
