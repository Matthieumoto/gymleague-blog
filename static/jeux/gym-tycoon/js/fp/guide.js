// Guidage du tutoriel : où est la cible de l'étape en cours, et la file de chevrons au sol qui y mène. Fonctions pures.
// Aucune coordonnée ici : les lieux viennent du plan du local (Game.plan()) et des points d'action (data/hotspots.js), le
// chemin de Game.playerPath (sim/playerpath.js). Le plan peut changer : les flèches suivent.
import { hotspotOf } from '../data/hotspots.js';
import { ZONE_BY_ID } from '../data/renov.js';
import { BEACONS } from '../data/steps.js';
import { zonePercent, zonesLeft } from '../sim/cleaning.js';
import { INTERACTIONS } from '../sim/interactions.js';
import { PLAYER_ACCESS } from '../sim/geometry.js';
import { actionTarget, aimTargets, wcStand } from '../sim/reach.js';
import { CURTAIN, closingView } from './closing.js';
import { WHEN, stepNow } from './stepnow.js';

export const GUIDE = Object.freeze({
  pitch: 0.56, first: 1.1, stop: 0.62, max: 16,        // m entre deux chevrons, avant le premier, avant la cible ; nombre affiché
  passed: 0.35,                                        // m : un chevron plus près que cela devant le joueur s'efface
  offTrack: 0.6, everyMs: 250,                         // recalcul : écart au tracé (m), au plus 4 fois par seconde
  near: 1.2,                                           // m : plus rien à montrer si la cible est là
  keep: 2,                                             // m : zone à nettoyer déjà montrée, gardée tant qu'aucune autre n'est plus proche de cela
  waveMs: 1500, rampMs: 180,                           // vague de teintes, apparition et disparition d'un chevron
});
const ZONE_CELL = 0.5;
const CORNER = Object.freeze({ cuts: [0.6, 0.45, 0.3, 0.15], arc: [0, 0.25, 0.5, 0.75, 1] });      // m coupés de part et d'autre d'un coin ; points de l'arc
export const CHEVRON_CLEAR = 0.23;                      // m : demi-largeur d'un chevron, il ne mord ni mur ni meuble
const ORANGE = 0xff6a13;
// Table de teintes (pas de mélange linéaire : il vire au rose). Rang 0 : la crête.
const TINTS = Object.freeze([0xffc9a3, 0xff9552, ORANGE, ORANGE, ORANGE, ORANGE, 0xff9552]);

const mid = (b) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
const inside = (p, b) => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1;
const make = (id, kind, point, stand) => Object.freeze({ id, kind, ...BEACONS[id], point: Object.freeze(point), stand: Object.freeze({ x: stand.x, z: stand.z }) });

function actionPlace(state, id) {
  const t = actionTarget(state, id); const fixed = hotspotOf(id);
  if (!t) return null;
  return make(id, 'action', { ...t.point }, fixed ? fixed.stand : wcStand(state, id));
}
const access = (plan, id) => plan.access.find((a) => a.id === id);
const PLACES = Object.freeze({
  pc: (plan) => make('pc', 'pc', { ...mid(plan.pc), y: plan.pc.y1 }, access(plan, 'pc')),
  phone: (plan) => make('phone', 'phone', { ...mid(plan.phone), y: plan.phone.y1 }, access(plan, 'pc')),      // même bureau
  counter: (plan) => make('counter', 'counter', { ...mid(plan.counter), y: plan.counter.y1 }, access(plan, 'counter')),
  reserve: (plan) => make('reserve', 'reserve', { x: RESERVE.x, z: RESERVE.z, y: 0 }, RESERVE),      // les cartons arrivent
});

// Zone de la salle abandonnée (data/renov.js) : là où la balise se pose. area : le sol à balayer, on y est arrivé dès qu'on marche dessus.
const ZONE_POINT = Object.freeze({
  sheet: (z) => ({ ...mid(z.box), y: z.box.y1 }), web: (z) => ({ ...z.point }), floor: (z) => ({ ...mid(z.rect), y: 0 }),
  glass: ({ rect: r }) => ({ x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2, z: 0 }),
});
const zonePlace = (z) => Object.freeze({ id: z.id, kind: 'renov', ...BEACONS[z.kind], point: Object.freeze(ZONE_POINT[z.kind](z)), stand: z.stand, area: z.kind === 'floor' ? z.rect : null });
// D'abord ce qui est en cours : la zone sous l'outil (working), puis le sol entamé où le joueur est debout. Sinon la plus proche de lui, à vol
// d'oiseau. keep : cible déjà montrée, gardée tant que l'écart est petit (les flèches ne sautent pas d'une zone à l'autre à chaque pas).
function nearestZone(state, plan, kind, { pos, keep, working }) {
  const from = pos ?? plan.spawn; const far = (z) => Math.hypot(z.stand.x - from.x, z.stand.z - from.z);
  const left = zonesLeft(state, kind === 'any' ? null : kind); if (!left.length) return null;
  const started = (z) => z.kind === 'floor' && zonePercent(state, z.id) > 0 && inside(from, z.rect);
  const now = left.find((z) => z.id === working) ?? left.find(started); if (now) return zonePlace(now);
  const best = left.reduce((a, b) => (far(b) < far(a) ? b : a)); const kept = left.find((z) => z.id === keep?.id);
  return zonePlace(kept && far(kept) <= far(best) + GUIDE.keep ? kept : best);
}
// Matériel à placer : le carton posé par le livreur, ou le banc du chariot, dans la réserve. parcels : Game.parcels().
const TAKE = Object.freeze(['parcel', 'stored']); const LOW = 0.3;      // m : colonne courte, l'étiquette du carton reste lisible
const RESERVE = PLAYER_ACCESS.find((a) => a.id === 'reserve');
function takePlace(state, { parcels }) {
  if (!parcels) return null;
  const t = aimTargets(state, { parcels }).find((x) => TAKE.includes(x.kind) && x.ready !== false); if (!t) return null;
  return Object.freeze({ id: t.id, kind: 'take', low: LOW, ...BEACONS.take, point: Object.freeze({ ...t.point, y: t.shape.y1 }), stand: Object.freeze({ x: RESERVE.x, z: RESERVE.z }) });
}
export const zoneReached = (target, pos) => Boolean(target?.area) && inside(pos, target.area);
// La cible visée vaut-elle celle de l'étape ? Ménage : n'importe quel drap à l'étape des draps, n'importe quelle zone ensuite. Comptoir :
// un client qui y attend aussi (counterIds). Matériel à placer : n'importe quel carton. aimed : { id, kind } ou null.
export function isGoalAim(target, aimed, counterIds = []) {
  if (!target || !aimed) return false; if (target.kind === 'take') return aimed.kind === 'parcel' || Boolean(aimed.ready);
  if (aimed.id === target.id || (target.id === 'counter' && counterIds.includes(aimed.id))) return true;
  return target.kind === 'renov' && aimed.kind === 'renov' && (ZONE_BY_ID[target.id].kind !== 'sheet' || ZONE_BY_ID[aimed.id]?.kind === 'sheet');
}

// Zone d'entraînement : tout ce qui n'est ni pièce du personnel ni comptoir. inTraining : le joueur y est ; trainingCenter : moyenne
// de ses cases.
const closedTo = (plan) => [...plan.staffZones, plan.counter];
export const inTraining = (plan, pos) => !closedTo(plan).some((b) => inside(pos, b));
export function trainingCenter(plan) {
  let n = 0; let sx = 0; let sz = 0;
  const closed = closedTo(plan);
  for (let x = ZONE_CELL / 2; x < plan.room.w; x += ZONE_CELL) for (let z = ZONE_CELL / 2; z < plan.room.d; z += ZONE_CELL) {
    if (closed.some((b) => inside({ x, z }, b))) continue;
    n += 1; sx += x; sz += z;
  }
  return n ? { x: sx / n, z: sz / n } : mid({ x0: 0, x1: plan.room.w, z0: 0, z1: plan.room.d });
}

// Cible de l'étape en cours : { id, kind: 'action' | 'pc' | 'phone' | 'counter' | 'reserve' | 'zone' | 'renov' | 'take', label, icon, point { x, y, z }, stand
// { x, z } }, ou null (étape sans lieu, journée libre). placing : une machine est en main, la cible devient la zone de pose. pos : le joueur
// (sinon le point d'apparition), keep : cible montrée jusqu'ici, et working : zone sous l'outil, pour choisir la zone à nettoyer.
export function stepTarget(state, { plan, placing = false, pos = null, keep = null, working = null, parcels = null } = {}) {
  const now = stepNow(state); const spec = now?.spec?.target;
  if (!now || !plan) return null;
  if (placing) { const c = trainingCenter(plan); return make('zone', 'zone', { ...c, y: 0 }, c); }
  if (!spec) return null;
  if (spec.when && !WHEN[spec.when](state)) return null;
  if (spec.zones) return nearestZone(state, plan, spec.zones, { pos, keep, working });
  if (spec.actions) { const id = spec.actions.find((a) => INTERACTIONS[a].when(state)); return id ? actionPlace(state, id) : null; }
  return (spec.take && takePlace(state, { parcels })) || PLACES[spec.place](plan);
}
// Où mener le joueur maintenant, avec ou sans mission : { target, closing }. Salle vide, le rideau passe devant l'étape en cours, puis la
// caisse et le jour suivant (fp/closing.js closingView). closing : ce que la carte d'objectif en dit.
// fetch : une livraison attend dans la réserve ; elle passe avant l'étape, sauf si celle-ci demande encore un achat.
export function guideNow(state, { plan, placing = false, pos = null, keep = null, working = null, parcels = null, fetch = false } = {}) {
  const mission = stepTarget(state, { plan, placing, pos, keep, working, parcels }); const now = stepNow(state); const lead = fetch && !placing && now?.spec?.target?.app !== 'catalog' ? takePlace(state, { parcels }) : null;
  const closing = placing ? null : closingView(state, { key: now?.key, target: mission });
  if (closing?.id === 'curtain') return { target: actionPlace(state, CURTAIN), closing };
  return { target: closing?.app ? PLACES.pc(plan) : lead ?? mission, closing };
}

// --- Tracé ---------------------------------------------------------------------------------
const between = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t });
const lengthOf = (p, q) => Math.hypot(q.x - p.x, q.z - p.z);
// Arc d'un coin p entre a et b, coupé à cut mètres (jamais plus de la moitié d'un côté).
function cornerArc(a, p, b, cut) {
  const from = between(p, a, Math.min(0.5, cut / (lengthOf(p, a) || 1))); const to = between(p, b, Math.min(0.5, cut / (lengthOf(p, b) || 1)));
  return CORNER.arc.map((t) => between(between(from, p, t), between(p, to, t), t));
}
// Coins adoucis : la file de chevrons tourne au lieu de casser. Les deux bouts restent en place. clear(p) : un chevron tient-il
// là ? L'arc se resserre tant qu'il toucherait un mur ou un meuble ; sans place, le coin reste vif.
export function smoothCorners(points, clear = () => true) {
  const pts = points.map((p) => ({ x: p.x, z: p.z }));
  return pts.flatMap((p, i) => {
    if (i === 0 || i === pts.length - 1) return [p];
    for (const cut of CORNER.cuts) { const arc = cornerArc(pts[i - 1], p, pts[i + 1], cut); if (arc.every(clear)) return arc; }
    return [p];
  });
}
// Segments orientés avec leur distance depuis le départ ; null si le tracé n'a aucune longueur.
export function pathTrack(points) {
  const segs = []; let total = 0;
  for (let i = 1; i < (points?.length ?? 0); i += 1) {
    const p = points[i - 1]; const q = points[i]; const l = Math.hypot(q.x - p.x, q.z - p.z);
    if (l < 1e-6) continue;
    segs.push(Object.freeze({ x: p.x, z: p.z, ux: (q.x - p.x) / l, uz: (q.z - p.z) / l, l, d: total })); total += l;
  }
  return segs.length ? Object.freeze({ segs: Object.freeze(segs), total }) : null;
}
// Chevrons comptés depuis la cible : un recalcul du tracé ne fait pas sauter ceux qui restent valables.
export function chevronSlots(track, { pitch, first, stop } = GUIDE) {
  if (!track) return [];
  const out = [];
  for (let k = 0, d = track.total - stop; d >= first - 1e-9; k += 1, d = track.total - stop - k * pitch) {
    if (k > 0 && d < first - 1e-9) break;
    const s = track.segs.findLast((x) => d >= x.d) ?? track.segs[0]; const t = d - s.d;
    out.unshift(Object.freeze({ k, d, x: s.x + s.ux * t, z: s.z + s.uz * t, ux: s.ux, uz: s.uz }));
  }
  return out;
}
// Projection du joueur sur le tracé : distance parcourue s et écart off.
export function progressOn(track, pos) {
  let best = { s: 0, off: Infinity };
  for (const g of track.segs) {
    const t = Math.min(g.l, Math.max(0, (pos.x - g.x) * g.ux + (pos.z - g.z) * g.uz));
    const off = Math.hypot(pos.x - g.x - g.ux * t, pos.z - g.z - g.uz * t);
    if (off < best.off) best = { s: g.d + t, off };
  }
  return best;
}
// Marche restante jusqu'à la cible (m), écart au tracé compris ; null sans tracé. La ligne droite traverserait les murs.
export const walkLeft = (track, pos) => { if (!track) return null; const { s, off } = progressOn(track, pos); return track.total - s + off; };
export const routeKey = (t) => `${t.id}:${t.stand.x}:${t.stand.z}`;
// Faut-il recalculer le chemin ? route : { key, grid, track, at }. Une nouvelle cible se trace tout de suite.
export function needsRoute(route, { target, grid, pos, now }) {
  if (!route || route.key !== routeKey(target)) return true;
  if (now - route.at < GUIDE.everyMs) return false;
  if (route.grid !== grid) return true;
  return !route.track || progressOn(route.track, pos).off > GUIDE.offTrack;
}
// Teinte du chevron de rang k (compté depuis la cible) : une crête claire avance vers la cible.
export function waveTint(k, ms, { still = false } = {}) {
  if (still) return ORANGE;
  const n = TINTS.length; const step = Math.floor((ms / GUIDE.waveMs) * n) % n;
  return TINTS[(k + step + 1) % n];
}
// Que montrer ? busy : un écran, le PC, un appel, le comptoir ou le cercle est ouvert. distance : à pied jusqu'à la cible (m).
// arrived : machine en main et joueur dans la salle (il pose où il veut), ou debout sur le sol à balayer.
// cleaning : cible du ménage. Arrivé, elle est encore à trouver (la poussière est à ses pieds, la toile au-dessus de sa tête) : la balise reste, sans
// flèches, tant qu'il ne vise rien à nettoyer (useful) ; inHand : il la vise ou la nettoie, plus rien ne gêne.
const SHOWN = Object.freeze({ arrows: true, beacon: true });
const HIDDEN = Object.freeze({ arrows: false, beacon: false });
const FOUND = Object.freeze({ arrows: false, beacon: true });
export function guideShown({ enabled, view, busy, distance, arrived = false, cleaning = false, inHand = false, useful = false }) {
  if (!enabled || view !== 'fp' || busy || !Number.isFinite(distance)) return HIDDEN;
  const there = arrived || distance < GUIDE.near;
  if (!cleaning) return there ? HIDDEN : SHOWN;
  if (inHand || (there && useful)) return HIDDEN;
  return there ? FOUND : SHOWN;
}
