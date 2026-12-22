// Visée en première personne (module pur) : depuis l'œil et une direction, la cible la plus proche à portée,
// cachée par les murs intérieurs et les meubles. Cibles : points d'action du tutoriel disponibles (when()), PC et comptoir
// (des lieux), téléphone du bureau, machines posées et clients (à inspecter). La position des clients est fournie par l'appelant (rendu interpolé).
// Repère : x vers la droite, z s'éloigne de la façade, y vertical. Cap 0 = regard vers +z, cap positif vers +x.
import { DEFS } from '../data/catalog.js';
import { HOTSPOTS, WC_HOTSPOTS, ITEM_HEIGHT, DEFAULT_ITEM_HEIGHT, PERSON } from '../data/hotspots.js';
import { INTERACTIONS } from './interactions.js';
import { WALLS, FURNITURE, COUNTER, PC, PHONE, footprint, rotVec } from './geometry.js';

export const REACH = 2;                 // m, de l'œil à la cible
export const REACH_MARGIN = 0.5;        // tolérance de interactAt (le rendu interpole, la simulation avance par pas)
const PLACE_LABEL = Object.freeze({ pc: 'PC du bureau', counter: 'Comptoir', phone: 'Téléphone du bureau' });
const PERSON_LABEL = 'Client';
const OCCLUDERS = Object.freeze([...WALLS, ...FURNITURE]);
const TIE = 1e-9;

export function viewDir(yaw, pitch) {
  const c = Math.cos(pitch);
  return { x: Math.sin(yaw) * c, y: Math.sin(pitch), z: Math.cos(yaw) * c };
}

const sphere = (p, r) => ({ type: 'sphere', x: p.x, y: p.y, z: p.z, r });
const box3 = (b, y0, y1) => ({ type: 'box', x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y0, y1 });
const centerOf = (s) => (s.type === 'sphere' ? { x: s.x, y: s.y, z: s.z } : { x: (s.x0 + s.x1) / 2, y: (s.y0 + s.y1) / 2, z: (s.z0 + s.z1) / 2 });
const target = (id, kind, label, shape) => ({ id, kind, label, shape, point: centerOf(shape) });
// Cible d'une boîte au sol { x0, x1, z0, z1, y0, y1 } : sert aux éléments hors simulation (aperçu du drap).
export const boxTarget = (id, kind, label, b) => target(id, kind, label, box3(b, b.y0, b.y1));

// Point posé sur la cabine WC, dans son repère (side vers sa droite, fwd vers sa face avant).
function wcPoint(it, h) {
  const [fx, fz] = rotVec(it.rot); const rx = fz; const rz = -fx;
  return { x: it.x + fx * h.fwd + rx * h.side, y: h.y, z: it.z + fz * h.fwd + rz * h.side };
}
// Forme d'un point d'action, disponible ou non (when() n'est pas lu) ; null s'il n'a aucun point (cabine WC absente, id inconnu).
export function actionTarget(state, id) {
  if (!Object.hasOwn(INTERACTIONS, id)) return null;
  const { label } = INTERACTIONS[id];
  if (Object.hasOwn(HOTSPOTS, id)) return target(id, 'action', label, sphere(HOTSPOTS[id], HOTSPOTS[id].r));
  const onWc = Object.hasOwn(WC_HOTSPOTS, id) ? WC_HOTSPOTS[id] : null;
  const wc = onWc && state.items.find((i) => i.def === 'wc' && !i.stored);
  return wc ? target(id, 'action', label, sphere(wcPoint(wc, onWc), onWc.r)) : null;
}
function actionTargets(state) {
  return Object.keys(INTERACTIONS).filter((id) => INTERACTIONS[id].when(state)).map((id) => actionTarget(state, id)).filter(Boolean);
}
function itemTargets(state) {
  return state.items.filter((it) => !it.stored && DEFS[it.def]).map((it) => {
    const def = DEFS[it.def];
    return target(it.id, 'item', def.name, box3(footprint(def, it.x, it.z, it.rot), 0, ITEM_HEIGHT[def.id] ?? DEFAULT_ITEM_HEIGHT));
  });
}
const personBox = (p) => ({ x0: p.x - PERSON.radius, x1: p.x + PERSON.radius, z0: p.z - PERSON.radius, z1: p.z + PERSON.radius });
function personTargets(persons) {
  return (persons ?? []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z))
    .map((p) => target(p.id, 'person', p.label ?? PERSON_LABEL, box3(personBox(p), 0, PERSON.height)));
}

// Cibles visables dans l'état : persons = [{ id, x, z, label? }] (positions du rendu) ; extra = cibles hors simulation (boxTarget).
export function aimTargets(state, { persons = [], extra = [] } = {}) {
  return [
    ...actionTargets(state),
    target('pc', 'pc', PLACE_LABEL.pc, box3(PC, PC.y0, PC.y1)),
    target('counter', 'counter', PLACE_LABEL.counter, box3(COUNTER, COUNTER.y0, COUNTER.y1)),
    target('phone', 'phone', PLACE_LABEL.phone, box3(PHONE, PHONE.y0, PHONE.y1)),
    ...itemTargets(state),
    ...personTargets(persons),
    ...(extra ?? []),
  ];
}
export const findTarget = (state, id, opts = {}) => aimTargets(state, opts).find((t) => t.id === id) ?? null;

// Distance de l'œil au point le plus proche de la forme d'une cible (0 si l'œil est dedans).
export function targetDistance(t, eye) {
  const s = t.shape;
  if (s.type === 'sphere') return Math.max(0, Math.hypot(eye.x - s.x, eye.y - s.y, eye.z - s.z) - s.r);
  const c = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  return Math.hypot(eye.x - c(eye.x, s.x0, s.x1), eye.y - c(eye.y, s.y0, s.y1), eye.z - c(eye.z, s.z0, s.z1));
}

// Rayon contre une boîte alignée (méthode des tranches) : distance d'entrée dans [0, maxT] ou null.
function rayBox(o, d, b, maxT) {
  let t0 = 0; let t1 = maxT;
  for (const [oa, da, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]]) {
    if (Math.abs(da) < 1e-12) { if (oa < lo || oa > hi) return null; continue; }
    let a = (lo - oa) / da; let c = (hi - oa) / da;
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    if (t0 > t1) return null;
  }
  return t0;
}
function raySphere(o, d, s, maxT) {
  const ox = o.x - s.x; const oy = o.y - s.y; const oz = o.z - s.z;
  const b = ox * d.x + oy * d.y + oz * d.z; const c = ox * ox + oy * oy + oz * oz - s.r * s.r;
  if (c <= 0) return 0;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t >= 0 && t <= maxT ? t : null;
}
const rayHit = (o, d, shape, maxT) => (shape.type === 'sphere' ? raySphere(o, d, shape, maxT) : rayBox(o, d, shape, maxT));
const finite3 = (v) => Boolean(v) && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

// Cible visée : { id, kind, label, dist } ou null (rien à portée, ou un mur ou un meuble devant).
export function aimAt(state, eye, dir, { persons = [], reach = REACH, extra = [] } = {}) {
  if (!finite3(eye) || !finite3(dir)) return null;
  const len = Math.hypot(dir.x, dir.y, dir.z);
  if (len < 1e-9) return null;
  const d = { x: dir.x / len, y: dir.y / len, z: dir.z / len };
  let best = null;
  for (const t of aimTargets(state, { persons, extra })) {
    const dist = rayHit(eye, d, t.shape, reach);
    if (dist !== null && (!best || dist < best.dist - TIE)) best = { id: t.id, kind: t.kind, label: t.label, dist };
  }
  if (!best) return null;
  const hidden = OCCLUDERS.some((b) => { const t = rayBox(eye, d, b, best.dist); return t !== null && t < best.dist - TIE; });
  return hidden ? null : best;
}
