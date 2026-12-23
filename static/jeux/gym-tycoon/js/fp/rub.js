// Essuyer une machine, partie pure : du plan du local au repère du modèle, pièce visée, avancement du frottement.
// Repère du modèle (.glb) : x vers la gauche de qui lui fait face, y vertical, avant = −z (data/pieces.js) ; son sens : data/facing.js.
import { rotVec } from '../sim/geometry.js';
import { modelRot } from '../data/facing.js';
import { PIECES } from '../data/pieces.js';
import { REACH_OF } from '../data/renov.js';
import { FLOOR_REACH } from './broom.js';
import { rayBox } from './pick.js';

export const GROW = 0.04;                    // m : une barre fine se vise à 4 cm près
export const NEAR_COS = Math.cos((25 * Math.PI) / 180);      // pièce la plus proche du regard, à 25° au plus
export const IDLE_GAIN = 0.3;                // chiffon immobile : on avance encore, trois fois moins vite
export const FULL_SPEED = 0.35;              // m/s de frottement qui donnent le plein rythme
const ARM = 0.4;                             // m : on se penche un peu au-delà de la portée
export const BY_HAND = Object.freeze({ cloth: REACH_OF.cloth + ARM, broom: FLOOR_REACH });      // m de l'œil au point frotté
const MAX_DT = 0.1;                          // s
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function toModel(item, p) { const [fx, fz] = rotVec(modelRot(item)); const [dx, dz] = [p.x - item.x, p.z - item.z]; return { x: dx * fz - dz * fx, y: p.y, z: -(dx * fx + dz * fz) }; }
export function toPlan(item, p) { const [fx, fz] = rotVec(modelRot(item)); return { x: item.x + p.x * fz - p.z * fx, y: p.y, z: item.z - p.x * fx - p.z * fz }; }
const turn = (item, d) => toModel({ ...item, x: 0, z: 0 }, d);

export const boxesOf = (item, id) => PIECES[item.def]?.pieces.find((p) => p.id === id)?.boxes ?? [];
const grown = (b, by) => ({ x0: b.x0 - by, x1: b.x1 + by, y0: b.y0 - by, y1: b.y1 + by, z0: b.z0 - by, z1: b.z1 + by });
// Point de la boîte le plus proche du rayon, à quelques centimètres près : le rayon à la hauteur du centre, ramené dans la boîte.
function closest(b, eye, dir) {
  const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: (b.z0 + b.z1) / 2 }; const t = Math.max(0, (c.x - eye.x) * dir.x + (c.y - eye.y) * dir.y + (c.z - eye.z) * dir.z);
  return { x: clamp(eye.x + dir.x * t, b.x0, b.x1), y: clamp(eye.y + dir.y * t, b.y0, b.y1), z: clamp(eye.z + dir.z * t, b.z0, b.z1) };
}

// Pièce frottée : la boîte sous le réticule, sinon la pièce non finie la plus proche du regard, sinon celle que la règle conseille
// (wipeView.next) ; celles à portée de l'outil passent d'abord. eye et dir (unitaire) dans le repère du plan. Renvoie { id, point, normal (plan),
// touched, far (hors de portée : il faut s'approcher) }, ou null s'il ne reste rien.
export function pieceAt(item, wipeView, eye, dir) {
  const [o, d] = [toModel(item, eye), turn(item, dir)]; const all = (wipeView.pieces ?? []).filter((p) => !p.done).flatMap((p) => boxesOf(item, p.id).map((b) => ({ id: p.id, b })));
  const max = BY_HAND[wipeView.tool] ?? BY_HAND.cloth; const close = all.filter(({ b }) => span(closest(b, o, d), o) <= max); const far = close.length === 0; const left = far ? all : close;
  let hit = null; for (const { id, b } of left) { const t = rayBox(o, d, grown(b, GROW)); if (t !== null && (!hit || t < hit.t)) hit = { id, t, b }; }
  if (hit) return { ...found(item, hit.id, hit.b, inside(hit.b, { x: o.x + d.x * hit.t, y: o.y + d.y * hit.t, z: o.z + d.z * hit.t }), o, true), far };
  let near = null; for (const { id, b } of left) { const p = closest(b, o, d); const v = [p.x - o.x, p.y - o.y, p.z - o.z]; const cos = (v[0] * d.x + v[1] * d.y + v[2] * d.z) / (Math.hypot(...v) || 1); if (cos >= NEAR_COS && (!near || cos > near.cos)) near = { id, b, p, cos }; }
  if (near) return { ...found(item, near.id, near.b, near.p, o, false), far };
  const next = left.find((x) => x.id === wipeView.next) ?? left[0]; if (!next) return null;
  return { ...found(item, next.id, next.b, closest(next.b, o, d), o, false), far };
}
const span = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
// Face frottée : celle de la boîte la plus tournée vers l'œil, parmi les plus larges ; une assise se frotte par le dessus.
function found(item, id, b, p, o, touched) {
  const size = [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0]; const v = [o.x - p.x, o.y - p.y, o.z - p.z]; const l = Math.hypot(...v) || 1; const area = [size[1] * size[2], size[0] * size[2], size[0] * size[1]]; const most = Math.max(...area); const score = v.map((c, k) => (Math.abs(c) / l) * (0.25 + area[k] / most)); const k = score.indexOf(Math.max(...score));
  const n = [0, 0, 0]; n[k] = Math.sign(v[k]) || 1; return { id, point: toPlan(item, p), normal: toPlan({ ...item, x: 0, z: 0 }, { x: n[0], y: n[1], z: n[2] }), touched };
}
const inside = (b, p) => ({ x: clamp(p.x, b.x0, b.x1), y: clamp(p.y, b.y0, b.y1), z: clamp(p.z, b.z0, b.z1) });

// Avancement d'une pièce, de 0 à 1. dt : s réelles ; speed : m/s du chiffon sur la pièce ; sec : durée de la pièce ; assist : nettoyage
// assisté, le geste compte sans bouger la souris.
export function rubStep(progress, { dt, speed = 0, sec, assist = false }) {
  const gain = assist ? 1 : IDLE_GAIN + (1 - IDLE_GAIN) * clamp((Number.isFinite(speed) ? speed : 0) / FULL_SPEED, 0, 1);
  return Math.min(1, progress + (clamp(Number.isFinite(dt) ? dt : 0, 0, MAX_DT) * gain) / sec);
}
