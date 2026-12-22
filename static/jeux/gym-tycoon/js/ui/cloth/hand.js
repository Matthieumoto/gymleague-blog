// Main virtuelle qui tire le drap (module pur). Repère local du rendu : origine au pied du banc, y vertical, le regard de la
// caméra est (fx, fy, fz) normé, sa droite (rx, rz) horizontale. La main part du point saisi, vient devant la caméra, un peu
// en bas à droite, puis ramène le tissu à côté du joueur. Tout est relatif à la caméra : reculer ou tourner la tête tire sur
// le drap ; immobile, la main avance quand même avec le maintien de E (s de 0 à 1), puis descend (s > 1) avant de lâcher.
const FRONT = Object.freeze({ ahead: 0.62, side: 0.24, down: 0.4 });     // devant la caméra, dans sa vue
const SIDE = Object.freeze({ ahead: 0.6, side: 0.62, down: 0.62 });      // à côté du corps, encore en bas de la vue
const TAIL = Object.freeze({ s: 0.14, down: 0.16, out: 0.1 });           // élan de la fin, après s = 1
const BEND = 0.25;                 // creux de la trajectoire vers le point « devant »
const EASE = Object.freeze({ start: 0.15, power: 3 });                   // l'étoffe résiste, puis vient d'un coup : à mi-geste elle couvre encore l'objet
const REEL = Object.freeze({ from: 0.5, to: 0.72 });                    // à partir de là, la main ramasse l'étoffe
const WALL = 0.3;                  // m entre la main et un mur
const Y_MIN = 0.28; const Y_MAX = 1.9;
const FLIP = 0.2;                  // la droite est bouchée de plus que cela : l'autre côté

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (s) => EASE.start * s + (1 - EASE.start) * s ** EASE.power;
// Part du drap encore libre à l'avancement s : la main le ramasse en fin de geste.
export const reelAt = (s) => { const t = clamp((s - REEL.from) / (1 - REEL.from), 0, 1); return 1 - (1 - REEL.to) * t * t * (3 - 2 * t); };

// Distance horizontale d'un point à l'emprise de l'objet couvert ({ hw, hd } : demi-largeur et demi-profondeur).
export const clearance = (p, body) => Math.hypot(Math.max(0, Math.abs(p.x) - body.hw), Math.max(0, Math.abs(p.z) - body.hd));

// Côté libre du joueur : 1 à droite, -1 à gauche si un mur gêne à droite.
export function freeSide(cam, bounds) {
  const x = cam.x + cam.rx * SIDE.side; const z = cam.z + cam.rz * SIDE.side;
  const lost = Math.abs(x - clamp(x, bounds.x0 + WALL, bounds.x1 - WALL)) + Math.abs(z - clamp(z, bounds.z0 + WALL, bounds.z1 - WALL));
  return lost > FLIP ? -1 : 1;
}

// Fin du geste : à côté du joueur, et assez loin de l'objet pour que le drap l'ait quitté (clear mètres), dans la pièce.
function sidePoint(cam, side, { body, bounds, clear }, out) {
  const flat = Math.hypot(cam.fx, cam.fz) || 1; const hx = cam.fx / flat; const hz = cam.fz / flat;
  out.x = cam.x + cam.rx * SIDE.side * side + hx * SIDE.ahead; out.z = cam.z + cam.rz * SIDE.side * side + hz * SIDE.ahead; out.y = cam.y - SIDE.down;
  const away = Math.hypot(cam.x, cam.z) || 1; const ax = cam.x / away; const az = cam.z / away;
  for (let k = 0; k < 24 && clearance(out, body) < clear; k += 1) { out.x += ax * 0.08; out.z += az * 0.08; }
}

// Position de la main à l'avancement s (0 : saisie, 1 : drap retiré, jusqu'à 1 + TAIL.s : elle s'ouvre). Écrit dans out.
export function handPoint(cam, s, { from, body, bounds, clear, side = null }, out) {
  if (!(s > 0)) { out.x = from.x; out.y = from.y; out.z = from.z; return out; }
  const way = side ?? freeSide(cam, bounds);
  // Haut de la caméra = droite × avant : la main reste au même endroit de l'image quand on lève ou baisse la tête.
  const ux = -cam.rz * cam.fy; const uy = cam.rz * cam.fx - cam.rx * cam.fz; const uz = cam.rx * cam.fy;
  const mx = cam.x + cam.fx * FRONT.ahead + cam.rx * FRONT.side * way - ux * FRONT.down;
  const my = cam.y + cam.fy * FRONT.ahead - uy * FRONT.down;
  const mz = cam.z + cam.fz * FRONT.ahead + cam.rz * FRONT.side * way - uz * FRONT.down;
  sidePoint(cam, way, { body, bounds, clear }, out);
  const e = ease(Math.min(1, s)); const a = (1 - e) * (1 - e); const b = 2 * e * (1 - e); const c = e * e;
  const cx = mx + (mx - (from.x + out.x) / 2) * BEND; const cy = my + (my - (from.y + out.y) / 2) * BEND; const cz = mz + (mz - (from.z + out.z) / 2) * BEND;
  const t = clamp((s - 1) / TAIL.s, 0, 1);
  const x = a * from.x + b * cx + c * out.x + cam.rx * way * TAIL.out * t;
  const y = a * from.y + b * cy + c * out.y - TAIL.down * t;
  const z = a * from.z + b * cz + c * out.z + cam.rz * way * TAIL.out * t;
  out.x = clamp(x, bounds.x0 + WALL, bounds.x1 - WALL); out.y = clamp(y, Y_MIN, Y_MAX); out.z = clamp(z, bounds.z0 + WALL, bounds.z1 - WALL);
  return out;
}
export const TAIL_S = TAIL.s;
