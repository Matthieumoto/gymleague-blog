// Cadrage de la caméra (pur, sans three.js, testable sous Node).
// On garde la direction 3/4 et la distance ; on cherche le fov vertical et la cible qui font tenir
// les éléments clés (perso, barre et disques, coach, affiche, étagère) dans l'image, quel que soit le ratio.

export const CAM_AZIMUTH = (36 * Math.PI) / 180; // depuis +z vers +x
export const CAM_ELEVATION = (23 * Math.PI) / 180;
export const CAM_DISTANCE = 5.6;
export const BASE_TARGET = Object.freeze([0.15, 1.12, -0.2]);
export const FOV_BOUNDS = Object.freeze({ min: 26, max: 56 });
// Marges (part de la demi-image) : plus larges en haut et à gauche (bulles de l'interface) et en bas.
export const MARGIN = Object.freeze({ left: 0.1, right: 0.05, top: 0.08, bottom: 0.06 });

// Boîtes (min, max) en mètres, repère de la scène, plateau le plus haut (0,18 m) inclus.
const BOXES = Object.freeze({
  lifter: [[-0.55, 0, -0.95], [0.55, 1.35, 1.0]],
  barbell: [[-1.12, 0.85, -0.5], [1.12, 1.75, 0.15]],
  coach: [[1.2, 0, -0.95], [1.95, 2.2, -0.25]],
  poster: [[-2.95, 1.5, -2.62], [-2.05, 2.75, -2.55]],
  shelf: [[-3.05, 0, -1.6], [-2.5, 1.75, -0.45]],
});
export const KEY_BOXES = BOXES;

const corners = ([a, b]) => {
  const out = [];
  [a[0], b[0]].forEach((x) => [a[1], b[1]].forEach((y) => [a[2], b[2]].forEach((z) => out.push([x, y, z]))));
  return out;
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

// Direction cible -> caméra.
export const CAM_DIR = Object.freeze([
  Math.sin(CAM_AZIMUTH) * Math.cos(CAM_ELEVATION), Math.sin(CAM_ELEVATION), Math.cos(CAM_AZIMUTH) * Math.cos(CAM_ELEVATION),
]);

function basis() {
  const fwd = [-CAM_DIR[0], -CAM_DIR[1], -CAM_DIR[2]];
  const right = norm(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  return { fwd, right, up };
}

// Coordonnées d'écran normalisées (-1..1) d'un point, pour une cible, un fov (degrés) et un ratio donnés.
export function project(point, target, fovDeg, aspect, factor = 1) {
  const { fwd, right, up } = basis();
  const pos = [0, 1, 2].map((k) => target[k] + CAM_DIR[k] * CAM_DISTANCE * factor);
  const v = sub(point, pos);
  const depth = dot(v, fwd);
  const t = Math.tan((fovDeg * Math.PI) / 360);
  return { x: dot(v, right) / (depth * t * aspect), y: dot(v, up) / (depth * t), depth };
}

export function keyPoints() {
  return Object.values(BOXES).flatMap(corners);
}

// Renvoie { fov, target } pour un ratio largeur/hauteur.
export function computeFraming(aspect) {
  const a = Number.isFinite(aspect) && aspect > 0.3 ? aspect : 16 / 9;
  const { fwd, right, up } = basis();
  const pts = keyPoints();
  const tanOf = (deg) => Math.tan((deg * Math.PI) / 360);
  let target = [...BASE_TARGET];
  let tanH = tanOf(FOV_BOUNDS.min);
  for (let pass = 0; pass < 8; pass += 1) {
    const pos = [0, 1, 2].map((k) => target[k] + CAM_DIR[k] * CAM_DISTANCE);
    const slopes = pts.map((p) => { const v = sub(p, pos); const d = dot(v, fwd); return [dot(v, right) / d, dot(v, up) / d]; });
    const xs = slopes.map((q) => q[0]); const ys = slopes.map((q) => q[1]);
    const x0 = Math.min(...xs); const x1 = Math.max(...xs); const y0 = Math.min(...ys); const y1 = Math.max(...ys);
    const needX = (x1 - x0) / (a * (2 - MARGIN.left - MARGIN.right));
    const needY = (y1 - y0) / (2 - MARGIN.top - MARGIN.bottom);
    tanH = Math.min(tanOf(FOV_BOUNDS.max), Math.max(needX, needY, tanOf(FOV_BOUNDS.min)));
    // centre de la boîte voulu à l'écran (les marges ne sont pas symétriques)
    const wantX = ((MARGIN.left - MARGIN.right) / 2) * a * tanH;
    const wantY = ((MARGIN.bottom - MARGIN.top) / 2) * tanH;
    const dx = ((x0 + x1) / 2 - wantX) * CAM_DISTANCE;
    const dy = ((y0 + y1) / 2 - wantY) * CAM_DISTANCE;
    target = [0, 1, 2].map((k) => target[k] + right[k] * dx + up[k] * dy);
  }
  return { fov: (2 * Math.atan(tanH) * 180) / Math.PI, target };
}
