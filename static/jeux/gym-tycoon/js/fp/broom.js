// Le balai, partie pure : sa vraie longueur, et ce qu'elle permet. Le manche ne s'étire jamais. Il glisse dans la main ; plus loin, le bras se tend et
// le buste se penche ; plus loin encore, la brosse reste où elle peut aller. Repère indifférent (plan ou œil), points { x, y, z }. Testé sous Node.
export const STICK = 1.5;                    // m du collier au bout du manche : un balai d'atelier
export const TAIL = 0.06;                    // m de manche qui dépassent toujours de la main
export const SPAN = STICK - TAIL;            // m, de la main au collier, au plus
export const BROOM_OUT = 2;                  // m à plat, du joueur à la brosse : bras tendu, buste penché
export const FLOOR_REACH = 3.1;              // m de l'œil à ce qu'on frotte au sol : la brosse au plus loin, et la demi-largeur de son trait
export { WEB_REACH } from '../data/renov.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Point du sol frotté : celui qu'on vise, ou le plus loin où le manche va dans la même direction. eye, p : repère du plan.
export function inBroomReach(eye, p, out = BROOM_OUT) {
  const [dx, dz] = [p.x - eye.x, p.z - eye.z]; const flat = Math.hypot(dx, dz);
  return flat <= out ? p : { ...p, x: eye.x + (dx / flat) * out, z: eye.z + (dz / flat) * out };
}

// De combien la main avance, de near (0) vers far (1), pour que le manche atteigne end (le collier) sans s'allonger.
export function slideHand(near, far, end, span = SPAN) {
  const d = { x: far.x - near.x, y: far.y - near.y, z: far.z - near.z }; const o = { x: near.x - end.x, y: near.y - end.y, z: near.z - end.z };
  const c = o.x * o.x + o.y * o.y + o.z * o.z - span * span; if (c <= 0) return 0;
  const a = d.x * d.x + d.y * d.y + d.z * d.z; if (a < 1e-9) return 0;
  const b = d.x * o.x + d.y * o.y + d.z * o.z; const disc = b * b - a * c;
  return clamp01(disc <= 0 ? -b / a : (-b - Math.sqrt(disc)) / a);
}
