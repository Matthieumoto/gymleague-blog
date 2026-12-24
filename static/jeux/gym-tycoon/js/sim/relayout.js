// Plan du local changé (J1a, puis aile tournée vers la salle en J1c) : au chargement d'une sauvegarde, les objets posés qu'un ancien plan acceptait et que le plan
// actuel refuse sont rangés dans le stock, comme le joueur le ferait (pickUpItem) : dans un mur ou une pièce du personnel,
// sur la porte, poste devenu injoignable, place de la file au comptoir prise ou coupée. Pur et déterministe ; aucun effet sur une
// disposition valide. Rien de nouveau dans la sauvegarde (aucune version de plan) : refait à chaque chargement, il suffit.
import { DEFS } from '../data/catalog.js';
import { planIssue, stationIssue, queueReach, queueSpot, spotHolder, inStaffZone, walkGrid, findPath, footprint, narrowed, stackedPairs, COUNTER, COUNTER_QUEUE, KIOSK, STAFF_ZONES } from './geometry.js';
import { siteOf } from './terrain.js';
import { DEMO_TEXT } from '../data/texts.js';
import { pickUpItem } from './state.js';
import { badgeTarget } from './visits.js';

const MAX_ROUNDS = 64;   // garde-fou : un objet rangé par tour
const NONE = Object.freeze([]);
export const NO_RELAYOUT = Object.freeze({ moved: NONE, stuck: NONE });

const placedItems = (state) => state.items.filter((it) => !it.stored);
const without = (items, id) => items.filter((it) => it.id !== id);

// Objet posé sur la première place gênée de la file, sinon celui dont le retrait la rend atteinte (le plus récent d'abord) ;
// null si la file est entière.
function queueBlocker(state) {
  const cut = queueReach(state.items, siteOf(state)).indexOf(false);
  if (cut < 0) return null;
  const list = placedItems(state).reverse(); const on = spotHolder(state.items, queueSpot(cut), { frames: narrowed(state.items, siteOf(state)) });
  const item = on !== null ? list.find((it) => it.id === on) : list.find((it) => queueReach(without(state.items, it.id), siteOf(state))[cut]);
  return item ? { item, code: 'queue' } : null;
}
function nextAccessIssue(state) {
  const st = stationIssue(state.items, siteOf(state));
  if (!st) return queueBlocker(state);
  const item = placedItems(state).find((it) => it.id === st.with);
  return item ? { item, code: st.code } : null;
}

// Client enregistré là où le plan a mis depuis un mur, le comptoir ou une pièce du personnel (l'ancienne file, par exemple) :
// il reprend sa place dans la file, ou se tient devant le comptoir, et garde la suite de son chemin. Qui s'entraîne ne bouge pas.
const inCounter = (p) => p.x > COUNTER.x0 && p.x < COUNTER.x1 && p.z > COUNTER.z0 && p.z < COUNTER.z1;
const walledIn = (p) => inStaffZone(p) || inCounter(p);
const AT_STATION = Object.freeze(['use', 'queued']);
function freeStrandedVisitors(state) {
  for (const v of Object.values(state.visitors)) {
    if (AT_STATION.includes(v.state) || !walledIn(v)) continue;
    const rank = state.queue.indexOf(v.id); const spot = rank < 0 ? COUNTER_QUEUE : queueSpot(rank);
    v.x = spot.x; v.z = spot.z;
    if (v.path) { v.path = v.path.slice(v.pathI ?? 0).filter((p) => !walledIn(p)); v.pathI = 0; }
  }
}

// Client en marche sur un chemin d'un ancien plan : l'abonné qui n'a pas encore badgé vise la borne d'aujourd'hui (chemin refait au
// pas suivant) ; un chemin qui traverse un meuble ou une pièce du personnel est refait vers la même arrivée, sinon laissé tel quel
// (jamais remis à null : aller aux casiers sans chemin prendrait un second casier). Un chemin du plan actuel ne change pas. extra : emprises à
// contourner en plus, comme une machine qui vient d'être posée.
const SKIN = 0.05;                                           // m : un chemin lissé peut raser un angle
const SOLIDS = Object.freeze([COUNTER, KIOSK, ...STAFF_ZONES]);
const EPS = 0.05;
function crosses(a, b, box) {
  let t0 = 0; let t1 = 1;
  for (const [p, d, lo, hi] of [[a.x, b.x - a.x, box.x0 + SKIN, box.x1 - SKIN], [a.z, b.z - a.z, box.z0 + SKIN, box.z1 - SKIN]]) {
    if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return false; continue; }
    const u = (lo - p) / d; const w = (hi - p) / d;
    t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w));
  }
  return t0 < t1;
}
// Un mur posé est plus mince que cette tolérance : on l'épaissit, sinon il ne barrerait aucun chemin.
const thick = (w) => ({ ...w, x0: w.x0 - SKIN, x1: w.x1 + SKIN, z0: w.z0 - SKIN, z1: w.z1 + SKIN });
const blockedPath = (v, rest, solids) => rest.some((q, i) => solids.some((s) => crosses(i ? rest[i - 1] : v, q, s)));
export function rerouteWalkers(state, extra = []) {
  let grid = null; const badgeAt = badgeTarget(state); const solids = [...SOLIDS, ...siteOf(state).walls.filter((w) => w.y0 === 0).map(thick), ...extra];
  for (const v of Object.values(state.visitors)) {
    const rest = v.path?.slice(v.pathI ?? 0) ?? []; if (!rest.length) continue;
    const end = rest[rest.length - 1];
    if (v.state === 'approach' && v.member && Math.hypot(end.x - badgeAt.x, end.z - badgeAt.z) > EPS) { v.path = null; v.pathI = 0; continue; }
    if (!blockedPath(v, rest, solids)) continue;
    grid ??= walkGrid(state.items, siteOf(state));
    const path = findPath(grid, { x: v.x, z: v.z }, end);
    if (path) { v.path = path; v.pathI = 0; }
  }
}

// Machine posée pendant que des clients marchent : ceux dont le chemin la traverse la contournent. Aucun tirage.
export function clearPaths(state, item) {
  const def = DEFS[item.def]; if (def && !def.walkable) rerouteWalkers(state, [footprint(def, item.x, item.z, item.rot)]);
}

// Range les objets mal placés. Renvoie { moved, stuck } : [{ id, def, name, code }] rangés, et ceux qu'on n'a pas pu ranger
// (quelqu'un s'en sert : ils le seront à un prochain chargement, ou par le joueur). stacked, s'il y en a : objets qui se recouvrent, permis par une
// règle plus ancienne ; ils restent où ils sont, le joueur les déplace quand il veut.
export function storeMisplaced(state) {
  freeStrandedVisitors(state);
  const moved = []; const stuck = [];
  const store = (item, code) => {
    const entry = Object.freeze({ id: item.id, def: item.def, name: DEFS[item.def]?.name ?? item.def, code });
    const ok = pickUpItem(state, item.id).ok;
    (ok ? moved : stuck).push(entry);
    return ok;
  };
  for (const it of placedItems(state)) {
    const issue = planIssue(it.def, it.x, it.z, it.rot, siteOf(state));
    if (issue) store(it, issue.code);
  }
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const issue = nextAccessIssue(state);
    if (!issue || stuck.some((s) => s.id === issue.item.id) || !store(issue.item, issue.code)) break;
  }
  rerouteWalkers(state);
  const stacked = stackedPairs(state.items); if (!moved.length && !stuck.length && !stacked.length) return NO_RELAYOUT;
  return Object.freeze({ moved: Object.freeze(moved), stuck: Object.freeze(stuck), ...(stacked.length ? { stacked: Object.freeze(stacked) } : {}) });
}

// Texte affiché au joueur après le chargement ; '' s'il n'y a rien à dire. key : touche « déplacer ».
export function relayoutMessage(r, { key = 'B' } = {}) {
  const names = (list) => (list ?? []).map((m) => m.name).join(', ');
  const parts = r?.returned ? [DEMO_TEXT.gone] : [];
  if (r?.moved?.length) parts.push(`Nouveau plan du local : ${names(r.moved)} rangé(s) dans le stock. Repose-les depuis le PC (Stock et salle).`);
  if (r?.stuck?.length) parts.push(`${names(r.stuck)} est mal placé : range-le dès qu’il est libre (PC, Stock et salle).`);
  if (r?.stacked?.length) { const [{ a, b }] = r.stacked; parts.push(`${a.name} et ${b.name} se chevauchent${r.stacked.length > 1 ? ', et d’autres aussi' : ''} : vise l’un des deux et appuie sur ${key} pour le déplacer.`); }
  return parts.join(' ');
}
