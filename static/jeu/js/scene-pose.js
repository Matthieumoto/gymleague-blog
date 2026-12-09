// Géométrie pure du pratiquant et de la barre (mètres, sans three.js, testable sous Node).
// Repères : x = axe de la barre (côté proche de la caméra = +1), y = haut, z = axe du banc (tête vers -z).
import { solveTwoBone } from './kinematics.js';

export const BENCH_TOP = 0.46; // hauteur du dessus du banc
export const ARM_LEN = Object.freeze({ upper: 0.3, fore: 0.27 });
export const BAR = Object.freeze({
  halfLength: 1.1, shaftRadius: 0.0125, gripHalf: 0.45, sleeveStart: 0.655, sleeveRadius: 0.025,
});
export const SHOULDER_Z = -0.4; // épaules au-dessus de ce z
export const BAR_Z_BOTTOM = -0.32; // la barre descend vers le bas de la poitrine
export const GRIP_FLARE = 0.09; // mains un peu plus larges que les épaules
const LOCKOUT_RATIO = 0.97; // bras presque tendus en haut (toujours atteignable)
export const MAX_BUILD = 9;

// Torse (centre z, longueur), hanches et tête : repères communs au personnage et aux tests.
export const TORSO_Z = -0.24;
export const TORSO_LEN = 0.52;
export const HIP_Y = BENCH_TOP + 0.08;
export const HEAD = Object.freeze({ z: -0.74, size: 0.26, scale: 1.18 });
export const HEAD_FRONT_Z = HEAD.z + (HEAD.size * HEAD.scale) / 2; // face avant du cube de la tête côté torse

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;

// Dimensions du corps selon le physique 0..9, décimal accepté (de plus en plus massif).
// `pump` (0..0,05) gonfle les sections des muscles ; il ne touche jamais la hauteur du torse ni les épaules,
// donc la barre et les bras restent où ils sont. La tête et les mains gardent une taille fixe (pas ici).
export function buildDims(build, pump = 0) {
  const t = clamp(Number.isFinite(build) ? build : 0, 0, MAX_BUILD) / MAX_BUILD;
  const k = 1 + (Number.isFinite(pump) ? Math.max(0, pump) : 0);
  const torsoH = lerp(0.2, 0.26, t);
  const pecT = lerp(0.008, 0.03, t);
  const shoulderX = lerp(0.235, 0.335, t);
  const upperBase = lerp(0.085, 0.15, t);
  const thighT = lerp(0.14, 0.19, t) * k;
  const deltH = lerp(0.06, 0.1, t);
  return {
    t, torsoH, pecT, shoulderX, upperT: upperBase * k,
    foreT: lerp(0.075, 0.125, t) * k,
    thighT, shinT: thighT * 0.85,
    torsoW: (2 * shoulderX - upperBase * 0.9) * k,
    shoulderY: BENCH_TOP + torsoH * 0.9,
    chestTop: BENCH_TOP + torsoH + pecT, // dessus des pectoraux : la barre s'y pose
    deltT: lerp(0.1, 0.19, t) * k, deltH, deltY: BENCH_TOP + torsoH + pecT - deltH / 2, // épaule : dessus au niveau des pecs
    trapW: lerp(0.14, 0.26, t) * k, trapH: lerp(0.03, 0.07, t), trapZ: -0.47, trapLen: 0.1,
  };
}

// Jambe `side` : hanche, genou, cheville (pieds au sol, genoux hauts).
export function legPose(side, build) {
  const { t } = buildDims(build);
  return {
    hip: { x: side * (0.1 + 0.03 * t), y: HIP_Y + 0.04, z: 0.13 },
    knee: { x: side * (0.19 + 0.02 * t), y: 0.68, z: 0.58 },
    ankle: { x: side * (0.2 + 0.02 * t), y: 0.1, z: 0.8 },
  };
}

// Centre de la barre pour une profondeur (0 = bras tendus, 1 = barre sur la poitrine).
export function barPoint(depth, build = 0) {
  const d = clamp(Number.isFinite(depth) ? depth : 0, 0, 1);
  const dims = buildDims(build);
  const reach = (ARM_LEN.upper + ARM_LEN.fore) * LOCKOUT_RATIO;
  const topY = dims.shoulderY + Math.sqrt(reach * reach - GRIP_FLARE * GRIP_FLARE);
  const bottomY = dims.chestTop + BAR.shaftRadius + 0.006;
  return { x: 0, y: lerp(topY, bottomY, d), z: lerp(SHOULDER_Z, BAR_Z_BOTTOM, d) };
}

// Bras `side` (+1 proche, -1 loin) résolu dans son plan vertical : l'épaule est fixe, la main est sur la barre.
const NO_OFFSET = Object.freeze({ x: 0, y: 0, z: 0 });

export function armPose(side, depth, build = 0, offset = NO_OFFSET) {
  const dims = buildDims(build);
  const bar = barPoint(depth, build);
  const shoulder = { x: side * dims.shoulderX, y: dims.shoulderY, z: SHOULDER_Z };
  const grip = { x: side * (dims.shoulderX + GRIP_FLARE) + offset.x, y: bar.y + offset.y, z: bar.z + offset.z };
  const hx = grip.x - shoulder.x;
  const hz = grip.z - shoulder.z;
  const hl = Math.hypot(hx, hz);
  const ux = hl > 1e-9 ? hx / hl : side;
  const uz = hl > 1e-9 ? hz / hl : 0;
  const sol = solveTwoBone({ x: 0, y: shoulder.y }, { x: hl, y: grip.y }, ARM_LEN.upper, ARM_LEN.fore, -1);
  const toWorld = (p) => ({ x: shoulder.x + ux * p.x, y: p.y, z: shoulder.z + uz * p.x });
  return { shoulder, elbow: toWorld(sol.elbow), wrist: toWorld(sol.wrist), grip, reached: sol.reached };
}
