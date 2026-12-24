// Visée en première personne (module pur) : depuis l'œil et une direction, la cible la plus proche à portée,
// cachée par les murs intérieurs et les meubles. Cibles : points d'action du tutoriel disponibles (when()), PC et comptoir
// (des lieux), téléphone et carnet du bureau, bonnet du lendemain, zones à nettoyer, cartons et banc de la réserve, machines posées et clients (à inspecter). La position des
// clients est fournie par l'appelant (rendu interpolé).
// Repère : x vers la droite, z s'éloigne de la façade, y vertical. Cap 0 = regard vers +z, cap positif vers +x.
import { DEFS } from '../data/catalog.js';
import { siteOf } from './terrain.js';
import { mainCabin } from './cabins.js';
import { hotspotOf, WC_BOWL, WC_HOTSPOTS, WC_SCREENS, ITEM_HEIGHT, DEFAULT_ITEM_HEIGHT, PERSON } from '../data/hotspots.js';
import { REACH_OF, WEB_REACH } from '../data/renov.js';
import { INTERACTIONS } from './interactions.js';
import { zonesLeft } from './cleaning.js';
import { capOnMat } from './evening.js';
import { isDecision } from './places.js';
import { WALLS, FURNITURE, COUNTER, PC, PHONE, NOTEBOOK, BELL, CAP, footprint, rotVec } from './geometry.js';

export const REACH = 2;                 // m, de l'œil à la cible ; une cible peut avoir la sienne (reach : un balai va plus loin que la main)
export const REACH_MARGIN = 0.5;        // tolérance de interactAt (le rendu interpole, la simulation avance par pas)
const FLOOR_REACH = 3;                  // m : un marquage au sol se vise debout, de haut : 2,5 m devant soi
const PLACE_LABEL = Object.freeze({ pc: 'PC du bureau', counter: 'Comptoir', phone: 'Téléphone du bureau', notebook: 'Carnet', bell: 'Clochette du comptoir', cap: 'Ton bonnet' });
const PERSON_LABEL = 'Client';
const OCCLUDERS = Object.freeze([...WALLS, ...FURNITURE]);
const SHELF = 'shelves';                // un carton posé sur l'étagère se vise entre ses montants
const TIE = 1e-9;

export function viewDir(yaw, pitch) {
  const c = Math.cos(pitch);
  return { x: Math.sin(yaw) * c, y: Math.sin(pitch), z: Math.cos(yaw) * c };
}

const sphere = (p, r) => ({ type: 'sphere', x: p.x, y: p.y, z: p.z, r });
const box3 = (b, y0, y1) => ({ type: 'box', x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y0, y1 });
const centerOf = (s) => (s.type === 'sphere' ? { x: s.x, y: s.y, z: s.z } : { x: (s.x0 + s.x1) / 2, y: (s.y0 + s.y1) / 2, z: (s.z0 + s.z1) / 2 });
const target = (id, kind, label, shape) => ({ id, kind, label, shape, point: centerOf(shape) });

// Point posé sur la cabine WC, dans son repère (side vers sa droite, fwd vers sa face avant).
function wcPoint(it, { side, fwd, y = 0 }) {
  const [fx, fz] = rotVec(it.rot); const rx = fz; const rz = -fx;
  return { x: it.x + fx * fwd + rx * side, y, z: it.z + fz * fwd + rz * side };
}
// Parois de la cabine, posées dans la salle : elles cachent ses propres points (le lavabo ne se vise pas à travers la porte).
const wcScreens = (it) => WC_SCREENS.map((s) => {
  const a = wcPoint(it, { side: s.side0, fwd: s.fwd0 }); const b = wcPoint(it, { side: s.side1, fwd: s.fwd1 });
  return { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z), y0: s.y0, y1: s.y1 };
});
const wcPlaced = mainCabin;
// Où se tenir (x, z) pour atteindre un point de la cabine posée.
export const wcStand = (state, id) => { const it = wcPlaced(state); const h = it && WC_HOTSPOTS[id]; if (!h) return null; const { x, z } = wcPoint(it, { side: h.side, fwd: h.stand }); return { x, z }; };
// Milieu de la cuvette de la cabine posée, ou null.
export const wcBowl = (state) => { const it = wcPlaced(state); return it && wcPoint(it, WC_BOWL); };
// Forme d'un point d'action, disponible ou non (when() n'est pas lu) ; null s'il n'a aucun point (cabine WC absente, id inconnu).
export function actionTarget(state, id) {
  if (!Object.hasOwn(INTERACTIONS, id)) return null;
  const { label } = INTERACTIONS[id];
  const fixed = hotspotOf(id);
  if (fixed) return target(id, 'action', label, sphere(fixed, fixed.r));
  const onWc = Object.hasOwn(WC_HOTSPOTS, id) ? WC_HOTSPOTS[id] : null;
  const wc = onWc && wcPlaced(state);
  // host : la machine qui porte ce point ; screens : ses parois.
  return wc ? { ...target(id, 'action', label, sphere(wcPoint(wc, onWc), onWc.r)), host: wc.id, screens: wcScreens(wc) } : null;
}
function actionTargets(state) {
  return Object.keys(INTERACTIONS).filter((id) => INTERACTIONS[id].when(state)).map((id) => actionTarget(state, id)).filter(Boolean);
}
function itemTargets(state) {
  return state.items.filter((it) => !it.stored && DEFS[it.def]).map((it) => {
    const def = DEFS[it.def];
    return { ...target(it.id, 'item', def.name, box3(footprint(def, it.x, it.z, it.rot), 0, ITEM_HEIGHT[def.id] ?? DEFAULT_ITEM_HEIGHT)), ...(def.walkable ? { reach: FLOOR_REACH } : {}) };
  });
}
const personBox = (p) => ({ x0: p.x - PERSON.radius, x1: p.x + PERSON.radius, z0: p.z - PERSON.radius, z1: p.z + PERSON.radius });
function personTargets(persons) {
  return (persons ?? []).filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z))
    .map((p) => target(p.id, 'person', p.label ?? PERSON_LABEL, box3(personBox(p), 0, PERSON.height)));
}

// Zones de la salle abandonnée qui restent à nettoyer. Le drap est un peu plus grand que ce qu'il couvre : il passe devant. Le sol et la vitre
// sont des boîtes très plates.
const FLAT = 0.02;
const ZONE_SHAPE = Object.freeze({
  sheet: (z) => box3(z.box, z.box.y0, z.box.y1), web: (z) => sphere(z.point, z.r),
  glass: (z) => box3({ ...z.rect, z0: 0, z1: FLAT }, z.rect.y0, z.rect.y1), floor: (z) => box3(z.rect, -FLAT, FLAT / 2),
});
const zoneTargets = (state) => zonesLeft(state).map((z) => ({ ...target(z.id, 'renov', z.name, ZONE_SHAPE[z.kind](z)), reach: z.kind === 'web' ? WEB_REACH : REACH_OF[z.tool] ?? REACH }));

// Clochette du comptoir, une fois le drap retiré : elle sonne, rien ne change dans la partie.
const bellTargets = (state) => (zonesLeft(state).some((z) => z.id === BELL.sheet) ? [] : [target('bell', 'bell', PLACE_LABEL.bell, sphere(BELL, BELL.r))]);

// Bonnet sur le paillasson, tant que personne ne l'a ramassé (cap : la mémoire du jeu, Game.capTaken).
const capTargets = (state, cap) => (cap && capOnMat(state) ? [{ ...target('cap', 'cap', PLACE_LABEL.cap, sphere(CAP, CAP.r)), reach: CAP.reach }] : []);

// Cartons de la réserve (sim/storage.js), et le banc rangé sur le chariot une fois sorti de son drap. ready : le banc se pose (kit acheté).
const parcelTargets = (parcels) => (parcels ?? []).map((p) => ({ ...target(p.id, 'parcel', p.name, box3(p.slot.box, p.slot.box.y0, p.slot.box.y1)), through: SHELF, uid: p.uid, def: p.def }));
const BENCH_ON_TROLLEY = Object.freeze({ half: 0.55, z0: -0.7, z1: 0.42, y0: 0.16, y1: 1.1 });      // m, autour du milieu du chariot
function storedTargets(state) {
  if (!state.quests?.flags?.chassisOut) return []; const { x, z } = hotspotOf('trolley'); const b = BENCH_ON_TROLLEY;
  return state.items.filter((it) => it.stored && it.def === 'bench').slice(0, 1).map((it) => ({ ...target(it.id, 'stored', DEFS[it.def].name, box3({ x0: x - b.half, x1: x + b.half, z0: z + b.z0, z1: z + b.z1 }, b.y0, b.y1)), ready: Boolean(it.serviceable), def: it.def }));
}

// Cibles visables dans l'état : persons = [{ id, x, z, label? }] (positions du rendu) ; cap : false une fois le bonnet ramassé ; parcels : Game.parcels().
export function aimTargets(state, { persons = [], cap = true, parcels = [] } = {}) {
  return [
    ...actionTargets(state),
    target('pc', 'pc', PLACE_LABEL.pc, box3(PC, PC.y0, PC.y1)),
    target('counter', 'counter', PLACE_LABEL.counter, box3(COUNTER, COUNTER.y0, COUNTER.y1)),
    target('phone', 'phone', PLACE_LABEL.phone, box3(PHONE, PHONE.y0, PHONE.y1)),
    target('notebook', 'notebook', PLACE_LABEL.notebook, box3(NOTEBOOK, NOTEBOOK.y0, NOTEBOOK.y1)),
    ...bellTargets(state),
    ...capTargets(state, cap),
    ...zoneTargets(state),
    ...parcelTargets(parcels),
    ...storedTargets(state),
    ...itemTargets(state),
    ...personTargets(persons),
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

// Cibles touchées par le rayon. Un point posé sur une machine passe avant la boîte de cette machine, qui l'enferme (rank : la distance
// de la boîte), mais pas avant ce qui se tient devant elle.
function hitsOf(targets, eye, d, reach) {
  const hits = targets.map((t) => ({ t, dist: rayHit(eye, d, t.shape, t.reach ?? reach) })).filter((h) => h.dist !== null);
  const seen = hits.filter(({ t, dist }) => !t.screens?.some((b) => { const at = rayBox(eye, d, b, dist); return at !== null && at < dist - TIE; }));
  return seen.map((h) => { const box = h.t.host ? hits.find((o) => o.t.id === h.t.host) : null; return { ...h, rank: box ? Math.min(h.dist, box.dist - 2 * TIE) : h.dist }; });
}

// Cible visée : { id, kind, label, dist, ready? } ou null (rien à portée, ou un mur ou un meuble devant).
export function aimAt(state, eye, dir, { persons = [], reach = REACH, cap = true, parcels = [] } = {}) {
  if (!finite3(eye) || !finite3(dir)) return null;
  const len = Math.hypot(dir.x, dir.y, dir.z);
  if (len < 1e-9) return null;
  const d = { x: dir.x / len, y: dir.y / len, z: dir.z / len };
  const hits = hitsOf(aimTargets(state, { persons, cap, parcels }), eye, d, reach); const nearest = (list) => list.reduce((a, h) => (!a || h.rank < a.rank - TIE ? h : a), null);
  let first = nearest(hits);
  // Main levée derrière quelqu'un qui passe : c'est à elle qu'on répond, pas au passant.
  if (first?.t.kind === 'person' && !isDecision(state.visitors?.[first.t.id])) first = nearest(hits.filter((h) => h.t.kind === 'person' && isDecision(state.visitors?.[h.t.id]))) ?? first;
  if (!first) return null;
  const best = { id: first.t.id, kind: first.t.kind, label: first.t.label, dist: first.dist, ...(first.t.kind === 'stored' ? { ready: first.t.ready } : {}) };
  const { walls } = siteOf(state); const hidden = (walls.length ? [...OCCLUDERS, ...walls] : OCCLUDERS).some((b) => { if (b.id === first.t.through) return false; const t = rayBox(eye, d, b, best.dist); return t !== null && t < best.dist - TIE; });
  return hidden ? null : best;
}
