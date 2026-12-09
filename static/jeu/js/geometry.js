// Géométrie de la scène (viewBox 1600×900) et pose du pratiquant pour une profondeur de barre donnée.
import { solveTwoBone } from './kinematics.js';

export const VIEW = Object.freeze({ w: 1600, h: 900 });
export const FLOOR_Y = 790;
export const WALL_BASE_Y = 640;
// Projection oblique : décalage écran par mètre de profondeur (côté loin = haut gauche).
export const DEPTH = Object.freeze({ x: -170, y: -85 });
export const proj = (p, z) => ({ x: p.x + DEPTH.x * z, y: p.y + DEPTH.y * z });

export const ARM = Object.freeze({ upper: 92, fore: 80 });
export const SHOULDER_MID = Object.freeze({ x: 712, y: 618 });
// Épaules et mains dans le même plan de profondeur : les deux bras ont la même cinématique.
export const SHOULDER_Z = 0.26;
export const GRIP_Z = 0.26;
export const BAR_TOP_X = 706;
export const BAR_X_TRAVEL = 44;
export const BAR_Y_TOP = 452;
export const BAR_Y_BOTTOM = 586;
export const SLEEVE_START_Z = 0.62;
export const SLEEVE_END_Z = 1.12;

export function barCenter(depth) {
  const d = Math.min(1, Math.max(0, depth));
  return { x: BAR_TOP_X + BAR_X_TRAVEL * d, y: BAR_Y_TOP + (BAR_Y_BOTTOM - BAR_Y_TOP) * d };
}

// Pose complète pour une profondeur donnée. `breath` décale les épaules (px).
export function computePose(depth, breath = 0) {
  const c = barCenter(depth);
  const shoulderMid = { x: SHOULDER_MID.x, y: SHOULDER_MID.y - breath };
  const sides = { near: -1, far: 1 };
  const out = { bar: c };
  Object.entries(sides).forEach(([name, sign]) => {
    const shoulder = proj(shoulderMid, sign * SHOULDER_Z);
    const grip = proj(c, sign * GRIP_Z);
    const { elbow, wrist } = solveTwoBone(shoulder, grip, ARM.upper, ARM.fore, 1);
    out[name] = { shoulder, elbow, wrist, grip };
  });
  return out;
}
