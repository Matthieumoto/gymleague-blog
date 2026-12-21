// Plan du local (unité = 1 m), grilles de 25 cm (visiteurs et joueur), validation de pose et chemins (A*). Aucun accès au DOM ni à Three.js.
// Repère : x vers la droite, z s'éloigne de la façade (z = 0), origine au coin avant gauche, y vertical.
import { DEFS } from '../data/catalog.js';
import { CFG } from '../data/config.js';
import { HOTSPOTS } from '../data/hotspots.js';

export const ROOM = Object.freeze({ w: 12, d: 10, h: 3.8 });
export const DOOR = Object.freeze({ x0: 5, x1: 7 });
export const OUTSIDE_SPAWN = Object.freeze({ x: 6, z: -4 });
const EPS = 1e-6;

// --- Plan : l'aile du personnel, à l'avant gauche ---------------------------------------------
// Comptoir face à l'entrée ; derrière lui le passage du personnel, ouvert sur la salle par un portillon ; à sa gauche le bureau
// (bureau, chaise, PC), dont la porte donne sur le passage ; derrière le bureau la réserve, dont la porte donne sur la salle.
// Les murs intérieurs sont des boîtes de WALL_T d'épaisseur ; les cotes ci-dessous sont la seule source des coordonnées.
export const WALL_T = 0.1;
const DOOR_TOP = 2.1;                                     // hauteur sous linteau
const OFFICE_X1 = 2.1; const OFFICE_Z0 = 2.1;             // faces intérieures droite et avant du bureau
const COUNTER_X0 = OFFICE_X1 + WALL_T; const COUNTER_X1 = 3.3; const COUNTER_Z0 = 1.5; const COUNTER_Z1 = 2.1;
const GATE_X1 = 4.2;                                       // face intérieure du mur droit du passage
const WING_Z1 = 4.2;                                       // face intérieure du mur du fond (bureau et passage)
const RESERVE_X1 = 1.95; const RESERVE_Z0 = WING_Z1 + WALL_T; const RESERVE_Z1 = 7.1;
const OFFICE_DOOR = Object.freeze({ z0: 2.5, z1: 3.5 }); const RESERVE_DOOR = Object.freeze({ z0: 5.8, z1: 6.9 });
const box = (id, x0, x1, z0, z1, extra = {}) => Object.freeze({ id, x0, x1, z0, z1, ...extra });
const wall = (id, x0, x1, z0, z1, y0 = 0) => box(id, x0, x1, z0, z1, { y0, y1: ROOM.h });

export const COUNTER = box('counter', COUNTER_X0, COUNTER_X1, COUNTER_Z0, COUNTER_Z1, { name: 'le comptoir', y0: 0, y1: 1.05 });
export const ROOMS = Object.freeze([
  box('passage', COUNTER_X0, GATE_X1, COUNTER_Z1, WING_Z1, { name: 'le passage derrière le comptoir', staffOnly: true }),
  box('office', 0, OFFICE_X1, OFFICE_Z0, WING_Z1, { name: 'le bureau', staffOnly: true }),
  box('reserve', 0, RESERVE_X1, RESERVE_Z0, RESERVE_Z1, { name: 'la réserve', staffOnly: true }),
]);
const roomById = (id) => ROOMS.find((r) => r.id === id);
// Pièce du personnel qui contient le point (x, z) : 'passage' | 'office' | 'reserve', ou null (salle, portillon, dehors).
export function roomAt(p) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return null;
  return ROOMS.find((r) => p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1)?.id ?? null;
}
export const WALLS = Object.freeze([
  wall('office_front', 0, COUNTER_X0, OFFICE_Z0 - WALL_T, OFFICE_Z0),
  wall('office_right_a', OFFICE_X1, COUNTER_X0, OFFICE_Z0, OFFICE_DOOR.z0),
  wall('office_right_b', OFFICE_X1, COUNTER_X0, OFFICE_DOOR.z1, WING_Z1),
  wall('office_door_top', OFFICE_X1, COUNTER_X0, OFFICE_DOOR.z0, OFFICE_DOOR.z1, DOOR_TOP),
  wall('passage_right', GATE_X1, GATE_X1 + WALL_T, COUNTER_Z0, WING_Z1),
  wall('wing_back', 0, GATE_X1 + WALL_T, WING_Z1, RESERVE_Z0),
  wall('reserve_right_a', RESERVE_X1, RESERVE_X1 + WALL_T, RESERVE_Z0, RESERVE_DOOR.z0),
  wall('reserve_right_b', RESERVE_X1, RESERVE_X1 + WALL_T, RESERVE_DOOR.z1, RESERVE_Z1 + WALL_T),
  wall('reserve_door_top', RESERVE_X1, RESERVE_X1 + WALL_T, RESERVE_DOOR.z0, RESERVE_DOOR.z1, DOOR_TOP),
  wall('reserve_back', 0, RESERVE_X1, RESERVE_Z1, RESERVE_Z1 + WALL_T),
]);
export const OPENINGS = Object.freeze([
  box('staff_gate', COUNTER_X1, GATE_X1, COUNTER_Z0, COUNTER_Z1, { name: 'le portillon du personnel', room: 'passage', width: GATE_X1 - COUNTER_X1, y1: COUNTER.y1 }),
  box('office_door', OFFICE_X1, COUNTER_X0, OFFICE_DOOR.z0, OFFICE_DOOR.z1, { name: 'la porte du bureau', room: 'office', width: OFFICE_DOOR.z1 - OFFICE_DOOR.z0, y1: DOOR_TOP }),
  box('reserve_door', RESERVE_X1, RESERVE_X1 + WALL_T, RESERVE_DOOR.z0, RESERVE_DOOR.z1, { name: 'la porte de la réserve', room: 'reserve', width: RESERVE_DOOR.z1 - RESERVE_DOOR.z0, y1: DOOR_TOP }),
]);
const STAFF_GATE = OPENINGS.find((o) => o.id === 'staff_gate');
// Côté personnel du comptoir (D4) : le passage, ou le portillon qui y mène (il est à la même profondeur que le comptoir).
// On sert depuis là ; devant le comptoir ou devant le portillon, on est côté salle.
export function behindCounterAt(p) {
  if (roomAt(p) === 'passage') return true;
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return false;
  return p.x >= STAFF_GATE.x0 && p.x <= STAFF_GATE.x1 && p.z >= STAFF_GATE.z0 && p.z <= STAFF_GATE.z1;
}
// Meubles fixes : solides pour le joueur, ils cachent ce qui est derrière eux. Le PC est posé sur le bureau, face à la chaise.
export const FURNITURE = Object.freeze([
  box('desk', 0.25, 1.55, 3.55, 4.15, { name: 'le bureau', room: 'office', y0: 0, y1: 0.75 }),
  box('chair', 0.675, 1.125, 3.025, 3.475, { name: 'la chaise', room: 'office', y0: 0, y1: 0.95 }),
  box('shelves', 0, 0.45, RESERVE_Z0 + 0.1, RESERVE_Z1 - 0.1, { name: 'les étagères', room: 'reserve', y0: 0, y1: 2.0 }),
]);
export const PC = box('pc', 0.625, 1.175, 4.03, 4.08, { name: 'le PC du bureau', y0: 0.8, y1: 1.15 });
// Téléphone fixe posé sur le bureau, à droite du PC : il sonne là (son positionnel) et se décroche là (E ou T).
export const PHONE = box('phone', 1.22, 1.44, 3.72, 3.92, { name: 'le téléphone du bureau', room: 'office', y0: 0.75, y1: 0.84 });
// Zones du personnel, murs compris : solides pour les clients, interdites à la pose, ouvertes au joueur.
export const STAFF_ZONES = Object.freeze([
  box('staff_gate', COUNTER_X1, GATE_X1 + WALL_T, COUNTER_Z0, COUNTER_Z1, { name: 'le portillon du personnel', staffOnly: true }),
  box('passage', OFFICE_X1, GATE_X1 + WALL_T, COUNTER_Z1, RESERVE_Z0, { name: roomById('passage').name, staffOnly: true }),
  box('office', 0, COUNTER_X0, OFFICE_Z0 - WALL_T, RESERVE_Z0, { name: roomById('office').name, staffOnly: true }),
  box('reserve', 0, RESERVE_X1 + WALL_T, RESERVE_Z0, RESERVE_Z1 + WALL_T, { name: roomById('reserve').name, staffOnly: true }),
]);
// Repères de la vue de dessus actuelle (comptoir, bureau avec le PC, réserve) : mêmes objets, aucune coordonnée recopiée.
export const FIXED = Object.freeze([COUNTER, roomById('office'), roomById('reserve')]);
export const COUNTER_QUEUE = Object.freeze({ x: 2.8, z: 1.0 });
export const WAIT_SPOTS = Object.freeze([{ x: 5.0, z: 1.6 }, { x: 4.3, z: 1.2 }, { x: 5.6, z: 2.0 }]);
// Le joueur apparaît dans la zone de la porte (jamais encombrée), côté accueil, regard vers la salle (cap 0 = +z).
export const PLAYER_SPAWN = Object.freeze({ x: 5.1, z: 1.0, yaw: 0.55 });
// Points d'appui que la validation de pose garde atteignables depuis le point d'apparition.
export const PLAYER_ACCESS = Object.freeze([
  Object.freeze({ id: 'pc', name: 'au PC du bureau', x: 1.625, z: 3.125 }),
  Object.freeze({ id: 'counter', name: 'au comptoir (côté personnel)', x: 2.875, z: 2.625 }),
  Object.freeze({ id: 'breaker', name: 'au disjoncteur', ...HOTSPOTS.breaker.stand }),
  Object.freeze({ id: 'water', name: 'à l’arrivée d’eau', ...HOTSPOTS.water.stand }),
  Object.freeze({ id: 'reserve', name: 'à la porte de la réserve', x: 1.375, z: 6.375 }),
  Object.freeze({ id: 'curtain', name: 'à la commande du rideau', ...HOTSPOTS.curtain.stand }),
]);

// File au comptoir : la première place est COUNTER_QUEUE, les suivantes serpentent vers le mur de gauche, puis le long de la façade.
const QUEUE_SPOTS = Object.freeze([COUNTER_QUEUE, ...[[2.05, 0.9], [1.35, 0.9], [0.65, 0.9], [0.65, 1.65], [1.4, 1.65]].map(([x, z]) => Object.freeze({ x, z }))]);
const OVERFLOW = Object.freeze({ x0: 3.55, z0: 0.45, step: 0.7, perRow: 12, rowStep: 0.6, zMax: ROOM.d - 0.5 });
export function queueSpot(i) {
  if (!Number.isInteger(i) || i < 0) throw new RangeError(`Place dans la file invalide : ${i}.`);
  if (i < QUEUE_SPOTS.length) return QUEUE_SPOTS[i];
  const k = i - QUEUE_SPOTS.length;
  return Object.freeze({ x: OVERFLOW.x0 + (k % OVERFLOW.perRow) * OVERFLOW.step, z: Math.min(OVERFLOW.zMax, OVERFLOW.z0 + Math.floor(k / OVERFLOW.perRow) * OVERFLOW.rowStep) });
}

export const rotVec = (rot) => [[0, 1], [-1, 0], [0, -1], [1, 0]][((rot % 4) + 4) % 4];
export function footprint(def, x, z, rot) {
  const swap = rot % 2 !== 0;
  const hw = (swap ? def.d : def.w) / 2; const hd = (swap ? def.w : def.d) / 2;
  return { x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd };
}
export function useZone(def, x, z, rot) {
  const [fx, fz] = rotVec(rot);
  const off = (def.use.d - def.d) / 2;
  const cx = x + fx * off; const cz = z + fz * off;
  const swap = rot % 2 !== 0;
  const hw = (swap ? def.use.d : def.use.w) / 2; const hd = (swap ? def.use.w : def.use.d) / 2;
  return { x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd };
}
export function accessPoint(def, x, z, rot) {
  const [fx, fz] = rotVec(rot);
  const swap = rot % 2 !== 0;
  const half = (swap ? def.w : def.d) / 2;
  return { x: x + fx * (half + 0.45), z: z + fz * (half + 0.45) };
}
export const overlaps = (a, b) => a.x0 < b.x1 - EPS && a.x1 > b.x0 + EPS && a.z0 < b.z1 - EPS && a.z1 > b.z0 + EPS;
const inside = (r) => r.x0 >= -EPS && r.z0 >= -EPS && r.x1 <= ROOM.w + EPS && r.z1 <= ROOM.d + EPS;
export const snap = (v, g = CFG.grid) => Math.round(v / g) * g;
export function circleHitsBox(p, r, b) {
  const dx = p.x - Math.min(Math.max(p.x, b.x0), b.x1); const dz = p.z - Math.min(Math.max(p.z, b.z0), b.z1);
  return dx * dx + dz * dz < r * r;
}

// Emprises des machines posées et franchissables seulement si leur définition le dit (marquages au sol).
function itemBoxes(items) {
  const out = [];
  for (const it of items) {
    const def = DEFS[it.def];
    if (!def || def.walkable || it.stored) continue;
    out.push({ id: it.id, name: def.name, ...footprint(def, it.x, it.z, it.rot) });
  }
  return out;
}
// Solides des chemins des clients (comptoir, zones du personnel, machines) ; pour la pose, sans les zones du personnel.
function solids(items, { forVisitor = true } = {}) { return [COUNTER, ...(forVisitor ? STAFF_ZONES : []), ...itemBoxes(items)]; }

export function layoutVersion(items) {
  let h = 17;
  for (const it of items) if (!it.stored) h = (h * 31 + Math.round(it.x * 4) * 7 + Math.round(it.z * 4) * 13 + it.rot * 5 + it.id.length) >>> 0;
  return h;
}
// Clé exacte d'une disposition (sans collision) : sert de clé de cache aux grilles et aux solides du joueur.
export const layoutKey = (items) => items.filter((it) => !it.stored).map((it) => `${it.id}:${it.def}:${it.x}:${it.z}:${it.rot}`).join('|');

// --- Grille des visiteurs et A* ------------------------------------------------
const G = CFG.grid;
const COLS = Math.round(ROOM.w / G); const ROWS = Math.round(ROOM.d / G);
const OUT_ROWS = 16; // 4 m de trottoir
const idx = (c, r) => (r + OUT_ROWS) * COLS + c;
export function buildGrid(items, opts = {}) {
  const blocked = new Uint8Array(COLS * (ROWS + OUT_ROWS));
  const list = solids(items, opts);
  const doorC0 = Math.round(DOOR.x0 / G); const doorC1 = Math.round(DOOR.x1 / G);
  for (let r = -OUT_ROWS; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const cell = { x0: c * G + 0.02, x1: (c + 1) * G - 0.02, z0: r * G + 0.02, z1: (r + 1) * G - 0.02 };
      let b = false;
      if (r < 0 && (c < doorC0 || c >= doorC1) && r >= -2) b = true;      // façade : on n'entre que par la porte
      if (r < -2 && (c < doorC0 - 8 || c >= doorC1 + 8)) b = true;         // trottoir : couloir limité
      if (!b) for (const s of list) if (overlaps(cell, s)) { b = true; break; }
      blocked[idx(c, r)] = b ? 1 : 0;
    }
  }
  return { blocked, version: layoutVersion(items) };
}
const cellOf = (p) => ({ c: Math.min(COLS - 1, Math.max(0, Math.floor(p.x / G))), r: Math.min(ROWS - 1, Math.max(-OUT_ROWS, Math.floor(p.z / G))) });
const centerOf = (c, r) => ({ x: (c + 0.5) * G, z: (r + 0.5) * G });

function nearestFree(grid, c, r, maxK = 8) {
  if (!grid.blocked[idx(c, r)]) return { c, r };
  for (let k = 1; k <= maxK; k += 1) for (let dr = -k; dr <= k; dr += 1) for (let dc = -k; dc <= k; dc += 1) {
    const cc = c + dc; const rr = r + dr;
    if (cc < 0 || cc >= COLS || rr < -OUT_ROWS || rr >= ROWS) continue;
    if (!grid.blocked[idx(cc, rr)]) return { c: cc, r: rr };
  }
  return null;
}

// Chemin en points (m) ou null si impossible. Jamais de téléportation : l'appelant gère l'impasse.
export function findPath(grid, from, to) {
  const s0 = cellOf(from); const e0 = cellOf(to);
  const s = nearestFree(grid, s0.c, s0.r); const e = nearestFree(grid, e0.c, e0.r, 1);   // l'arrivée ne se déplace pas : un poste muré reste inaccessible
  if (!s || !e) return null;
  const key = (c, r) => idx(c, r);
  const open = [[0, s.c, s.r]]; const g = new Map([[key(s.c, s.r), 0]]); const came = new Map();
  const h = (c, r) => { const dx = Math.abs(c - e.c); const dz = Math.abs(r - e.r); return (dx + dz) + (Math.SQRT2 - 2) * Math.min(dx, dz); };
  const closed = new Set();
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i += 1) if (open[i][0] < open[bi][0]) bi = i;
    const [, c, r] = open.splice(bi, 1)[0];
    const k = key(c, r);
    if (closed.has(k)) continue;
    closed.add(k);
    if (c === e.c && r === e.r) {
      const pts = [centerOf(c, r)]; let cur = k;
      while (came.has(cur)) { cur = came.get(cur); const cc = cur % COLS; const rr = Math.floor(cur / COLS) - OUT_ROWS; pts.push(centerOf(cc, rr)); }
      pts.reverse();
      return smooth(grid, pts, from, to);
    }
    for (let dr = -1; dr <= 1; dr += 1) for (let dc = -1; dc <= 1; dc += 1) {
      if (!dc && !dr) continue;
      const nc = c + dc; const nr = r + dr;
      if (nc < 0 || nc >= COLS || nr < -OUT_ROWS || nr >= ROWS || grid.blocked[key(nc, nr)]) continue;
      if (dc && dr && (grid.blocked[key(c + dc, r)] || grid.blocked[key(c, r + dr)])) continue; // pas de coupe d'angle
      const cost = g.get(k) + (dc && dr ? Math.SQRT2 : 1);
      const nk = key(nc, nr);
      if (cost < (g.get(nk) ?? Infinity)) { g.set(nk, cost); came.set(nk, k); open.push([cost + h(nc, nr), nc, nr]); }
    }
  }
  return null;
}
function lineClear(grid, a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (G / 2));
  for (let i = 0; i <= n; i += 1) {
    const p = { x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n };
    const { c, r } = cellOf(p);
    if (grid.blocked[idx(c, r)]) return false;
  }
  return true;
}
function smooth(grid, pts, from, to) {
  const out = []; let i = 0;
  const first = { x: from.x, z: from.z };
  let anchor = first;
  while (i < pts.length) {
    let j = pts.length - 1;
    while (j > i && !lineClear(grid, anchor, pts[j])) j -= 1;
    out.push(pts[j]); anchor = pts[j]; i = j + 1;
  }
  const last = out[out.length - 1];
  if (!last || Math.hypot(last.x - to.x, last.z - to.z) > 0.01) out.push({ x: to.x, z: to.z });
  return out;
}
export const pathLength = (from, path) => { let l = 0; let p = from; for (const q of path ?? []) { l += Math.hypot(q.x - p.x, q.z - p.z); p = q; } return l; };

// --- Grille du joueur : une case est libre si un cercle du rayon du joueur centré sur elle ne touche aucun solide ------
const PLAYER_R = CFG.player.radius;
const EXTERIOR = Object.freeze([
  box('wall_left', -1, 0, -1, ROOM.d + 1), box('wall_right', ROOM.w, ROOM.w + 1, -1, ROOM.d + 1),
  box('facade', -1, ROOM.w + 1, -1, 0), box('wall_back', -1, ROOM.w + 1, ROOM.d, ROOM.d + 1),   // la façade est fermée pour le joueur
]);
const PLAYER_STATIC = Object.freeze([...EXTERIOR, ...WALLS.filter((w) => w.y0 < CFG.player.height), COUNTER, ...FURNITURE]);
// Solides du joueur (boîtes au sol) : murs extérieurs, murs intérieurs sous les linteaux, comptoir, meubles, machines posées.
export const playerBlockers = (items) => [...PLAYER_STATIC, ...itemBoxes(items)];

const pidx = (c, r) => r * COLS + c;
// extra : boîtes au sol hors simulation qui bloquent aussi le joueur (banc de l'aperçu). La grille garde ses solides (chemins lissés).
export function playerGrid(items, extra = []) {
  const list = [...playerBlockers(items), ...extra];
  const blocked = new Uint8Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r += 1) for (let c = 0; c < COLS; c += 1) {
    const p = centerOf(c, r);
    if (list.some((b) => circleHitsBox(p, PLAYER_R - 1e-9, b))) blocked[pidx(c, r)] = 1;
  }
  return { blocked, solids: list, cols: COLS, rows: ROWS, cell: G };
}
const playerCell = (p) => ({ c: Math.min(COLS - 1, Math.max(0, Math.floor(p.x / G))), r: Math.min(ROWS - 1, Math.max(0, Math.floor(p.z / G))) });
// Cases atteintes depuis un point (8 voisins, sans couper les angles). Point de départ bloqué : rien n'est atteint.
export function reachableCells(grid, from) {
  const seen = new Uint8Array(COLS * ROWS);
  const s = playerCell(from);
  if (grid.blocked[pidx(s.c, s.r)]) return seen;
  const stack = [[s.c, s.r]]; seen[pidx(s.c, s.r)] = 1;
  const free = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS && !grid.blocked[pidx(c, r)];
  while (stack.length) {
    const [c, r] = stack.pop();
    for (let dr = -1; dr <= 1; dr += 1) for (let dc = -1; dc <= 1; dc += 1) {
      const nc = c + dc; const nr = r + dr;
      if ((!dc && !dr) || !free(nc, nr) || seen[pidx(nc, nr)]) continue;
      if (dc && dr && (!free(c + dc, r) || !free(c, r + dr))) continue;
      seen[pidx(nc, nr)] = 1; stack.push([nc, nr]);
    }
  }
  return seen;
}
export const cellReached = (seen, p) => { const { c, r } = playerCell(p); return seen[pidx(c, r)] === 1; };

const accessFor = (items) => { const seen = reachableCells(playerGrid(items), PLAYER_SPAWN); return PLAYER_ACCESS.map((a) => cellReached(seen, a)); };
// Accès de la disposition en place, en cache (la pose en cours change à chaque image : elle n'est pas mise en cache).
const accessCache = new Map();
const ACCESS_CACHE_MAX = 8;
function accessBefore(items) {
  const key = layoutKey(items);
  if (!accessCache.has(key)) {
    if (accessCache.size >= ACCESS_CACHE_MAX) accessCache.clear();
    accessCache.set(key, accessFor(items));
  }
  return accessCache.get(key);
}

// --- Validation de pose -------------------------------------------------------
// Renvoie { ok:true } ou { ok:false, code, message } : chaque refus nomme l'obstacle précis.
const no = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });
const STATION_DEFS = Object.freeze(['bench', 'dumbbell_rack', 'bike_upright', 'kettlebell_rack', 'treadmill', 'lockers', 'wc']);
const DOOR_POINT = Object.freeze({ x: 6, z: 0.6 });

function overlapIssue(def, fp, items) {
  if (!def.walkable) for (const s of solids(items, { forVisitor: false })) if (overlaps(fp, s)) return no('overlap', `Superposition avec ${s.name}.`, { with: s.id });
  for (const it of items) {
    const od = DEFS[it.def];
    if (od?.walkable && def.walkable && !it.stored && overlaps(fp, footprint(od, it.x, it.z, it.rot))) return no('overlap', `Superposition avec ${od.name}.`, { with: it.id });
  }
  const staff = STAFF_ZONES.find((s) => overlaps(fp, s));
  return staff ? no('staff', `C’est l’espace du personnel (${staff.name}) : rien ne s’y pose.`, { with: staff.id }) : null;
}
function roomIssue(def, x, z, rot, fp, items) {
  const doorBox = { x0: DOOR.x0 - 0.2, x1: DOOR.x1 + 0.2, z0: 0, z1: 1.4 };
  if (!def.walkable && overlaps(fp, doorBox)) return no('door', 'La sortie serait condamnée : laisse la porte dégagée.');
  if (def.id === 'lockers') {
    const near = fp.x0 < 0.3 || fp.z0 < 0.3 || fp.x1 > ROOM.w - 0.3 || fp.z1 > ROOM.d - 0.3;
    if (!near) return no('wall', 'Les casiers se posent contre un mur.');
  }
  if (def.walkable) return null;
  const zone = useZone(def, x, z, rot);
  if (!inside(zone)) return no('zone_outside', def.id === 'bench' ? 'Le débattement de la barre dépasse du local.' : 'La zone d’utilisation dépasse du local.');
  const s = solids(items).find((b) => overlaps(zone, b));
  return s ? no('zone_blocked', def.id === 'bench' ? `Le débattement de la barre est bloqué par ${s.name}.` : `La zone d’utilisation est obstruée par ${s.name}.`, { with: s.id }) : null;
}
// File au comptoir : une pose ne rend injoignable aucune place encore atteinte (une file déjà coupée ne bloque pas les autres poses).
function queueIssue(items, probeGrid) {
  let before = null;
  for (const [i, spot] of QUEUE_SPOTS.entries()) {
    if (findPath(probeGrid, DOOR_POINT, spot)) continue;
    before ??= buildGrid(items);
    if (findPath(before, DOOR_POINT, spot)) return no('queue', `Cette pose couperait la file d’attente du comptoir (place ${i + 1}).`);
  }
  return null;
}
// Accessibilité des clients : le nouveau poste et tous les existants restent atteignables depuis la porte, la file aussi.
function visitorIssue(probeItems, items = null) {
  const grid = buildGrid(probeItems);
  for (const it of probeItems) {
    const d = DEFS[it.def];
    if (!d || it.stored || d.walkable || !STATION_DEFS.includes(d.id)) continue;
    if (!findPath(grid, DOOR_POINT, accessPoint(d, it.x, it.z, it.rot))) {
      return no('unreachable', it.id === '__new' ? `Personne ne pourrait atteindre ${d.name} : aucun chemin jusqu’au poste.` : `Cette pose couperait l’accès à ${d.name}.`, { with: it.id });
    }
  }
  return items ? queueIssue(items, grid) : null;
}
// Accès du joueur : une pose ne coupe pas un point d'appui encore atteint depuis le point d'apparition.
function playerAccessIssue(items, probeItems) {
  const before = accessBefore(items); const after = accessFor(probeItems);
  const lost = PLAYER_ACCESS.find((a, i) => before[i] && !after[i]);
  return lost ? no('player_access', `Cette pose couperait ton accès ${lost.name}.`, { with: lost.id }) : null;
}

// opts.player : position du joueur { x, z }, facultative ; une pose ne le recouvre pas.
export function validatePlacement(state, defId, x, z, rot, ignoreId = null, opts = {}) {
  const def = DEFS[defId];
  if (!def) return no('unknown', 'Référence inconnue.');
  const items = state.items.filter((it) => it.id !== ignoreId);
  const fp = footprint(def, x, z, rot);
  if (!inside(fp)) return no('outside', 'Ça dépasse du local.');
  const early = overlapIssue(def, fp, items);
  if (early) return early;
  const player = opts?.player;
  if (player && !def.walkable && circleHitsBox(player, PLAYER_R, fp)) return no('player', 'Tu es juste à cet endroit : recule un peu pour poser ici.');
  const issue = roomIssue(def, x, z, rot, fp, items);
  if (issue) return issue;
  const probeItems = [...items, { id: '__new', def: defId, x, z, rot, stored: false }];
  const blocked = visitorIssue(probeItems, items) ?? (def.walkable ? null : playerAccessIssue(items, probeItems));
  if (blocked) return blocked;
  return { ok: true, footprint: fp, zone: useZone(def, x, z, rot), access: accessPoint(def, x, z, rot) };
}

// --- Plan seul et disposition posée (chargement d'une sauvegarde d'avant le plan actuel : sim/relayout.js) -----------------
// Défaut d'une pose vis-à-vis du plan seul, sans les autres machines : murs extérieurs, comptoir, pièces du personnel, porte,
// zone d'usage. Une pose qu'un ancien plan acceptait peut être refusée par le plan actuel.
export function planIssue(defId, x, z, rot) {
  if (!Object.hasOwn(DEFS, defId)) return no('unknown', 'Référence inconnue.');
  const def = DEFS[defId]; const fp = footprint(def, x, z, rot);
  if (!inside(fp)) return no('outside', 'Ça dépasse du local.');
  return overlapIssue(def, fp, []) ?? roomIssue(def, x, z, rot, fp, []);
}
// Premier poste posé injoignable depuis la porte ({ code: 'unreachable', with }) ou null.
export const stationIssue = (items) => visitorIssue(items);
// Places de la file au comptoir atteintes depuis la porte, dans l'ordre de la file.
export function queueReach(items) {
  const grid = buildGrid(items);
  return QUEUE_SPOTS.map((spot) => Boolean(findPath(grid, DOOR_POINT, spot)));
}
