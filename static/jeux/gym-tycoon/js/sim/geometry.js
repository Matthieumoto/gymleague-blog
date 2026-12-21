// Plan du local (unité = 1 m), grille de 25 cm, validation de pose et chemins (A*). Aucun accès au DOM ni à Three.js.
// Repère : x vers la droite, z s'éloigne de la façade (z = 0), origine au coin avant gauche, y vertical.
import { DEFS } from '../data/catalog.js';
import { CFG } from '../data/config.js';

export const ROOM = Object.freeze({ w: 12, d: 10, h: 3.8 });
export const DOOR = Object.freeze({ x0: 5, x1: 7 });
export const OUTSIDE_SPAWN = Object.freeze({ x: 6, z: -4 });
export const FIXED = Object.freeze([
  { id: 'counter', name: 'le comptoir', x0: 1.6, x1: 4.0, z0: 1.5, z1: 2.1 },
  { id: 'reserve', name: 'la réserve', x0: 0, x1: 1.5, z0: 1.0, z1: 3.0 },
  { id: 'staff', name: 'l’espace du bureau', x0: 1.6, x1: 4.2, z0: 2.1, z1: 3.0, staffOnly: true },
]);
export const COUNTER_QUEUE = Object.freeze({ x: 2.8, z: 1.0 });
export const PLAYER_SPAWN = Object.freeze({ x: 3.0, z: 2.55 });
export const WAIT_SPOTS = Object.freeze([{ x: 5.0, z: 1.6 }, { x: 4.3, z: 1.2 }, { x: 5.6, z: 2.0 }]);
const EPS = 1e-6;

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

// Éléments solides (pour les chemins) : meubles non franchissables + éléments fixes.
function solids(items, { forVisitor = true } = {}) {
  const out = FIXED.filter((f) => forVisitor || !f.staffOnly).map((f) => ({ id: f.id, name: f.name, ...f }));
  for (const it of items) {
    const def = DEFS[it.def];
    if (!def || def.walkable || it.stored) continue;
    out.push({ id: it.id, name: def.name, ...footprint(def, it.x, it.z, it.rot) });
  }
  return out;
}

export function layoutVersion(items) {
  let h = 17;
  for (const it of items) if (!it.stored) h = (h * 31 + Math.round(it.x * 4) * 7 + Math.round(it.z * 4) * 13 + it.rot * 5 + it.id.length) >>> 0;
  return h;
}

// --- Grille et A* ---------------------------------------------------------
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

// --- Validation de pose -------------------------------------------------------
// Renvoie { ok:true } ou { ok:false, code, message } : chaque refus nomme l'obstacle précis.
export function validatePlacement(state, defId, x, z, rot, ignoreId = null) {
  const def = DEFS[defId];
  if (!def) return { ok: false, code: 'unknown', message: 'Référence inconnue.' };
  const items = state.items.filter((it) => it.id !== ignoreId);
  const fp = footprint(def, x, z, rot);
  if (!inside(fp)) return { ok: false, code: 'outside', message: 'Ça dépasse du local.' };
  for (const s of solids(items, { forVisitor: false })) if (!def.walkable && overlaps(fp, s)) return { ok: false, code: 'overlap', message: `Superposition avec ${s.name}.`, with: s.id };
  for (const it of items) {
    const od = DEFS[it.def];
    if (od?.walkable && def.walkable && !it.stored && overlaps(fp, footprint(od, it.x, it.z, it.rot))) return { ok: false, code: 'overlap', message: `Superposition avec ${od.name}.`, with: it.id };
  }
  const doorBox = { x0: DOOR.x0 - 0.2, x1: DOOR.x1 + 0.2, z0: 0, z1: 1.4 };
  if (!def.walkable && overlaps(fp, doorBox)) return { ok: false, code: 'door', message: 'La sortie serait condamnée : laisse la porte dégagée.' };
  if (def.id === 'lockers') {
    const near = fp.x0 < 0.3 || fp.z0 < 0.3 || fp.x1 > ROOM.w - 0.3 || fp.z1 > ROOM.d - 0.3;
    if (!near) return { ok: false, code: 'wall', message: 'Les casiers se posent contre un mur.' };
  }
  const zone = useZone(def, x, z, rot);
  if (!inside(zone) && !def.walkable) return { ok: false, code: 'zone_outside', message: def.id === 'bench' ? 'Le débattement de la barre dépasse du local.' : 'La zone d’utilisation dépasse du local.' };
  for (const s of solids(items, { forVisitor: false })) {
    if (overlaps(zone, s) && !(def.walkable)) return { ok: false, code: 'zone_blocked', message: def.id === 'bench' ? `Le débattement de la barre est bloqué par ${s.name}.` : `La zone d’utilisation est obstruée par ${s.name}.`, with: s.id };
  }
  // Accessibilité : le nouveau poste et tous les existants restent atteignables depuis la porte.
  const probe = { ...state, items: [...items, { id: '__new', def: defId, x, z, rot, stored: false }] };
  const grid = buildGrid(probe.items);
  const doorPoint = { x: 6, z: 0.6 };
  for (const it of probe.items) {
    const d = DEFS[it.def];
    if (!d || it.stored || d.walkable) continue;
    if (!['bench', 'dumbbell_rack', 'bike_upright', 'kettlebell_rack', 'treadmill', 'lockers', 'wc'].includes(d.id)) continue;
    const ap = accessPoint(d, it.x, it.z, it.rot);
    if (!findPath(grid, doorPoint, ap)) {
      const label = it.id === '__new' ? d.name : d.name;
      return { ok: false, code: 'unreachable', message: it.id === '__new' ? `Personne ne pourrait atteindre ${label} : aucun chemin jusqu’au poste.` : `Cette pose couperait l’accès à ${label}.`, with: it.id };
    }
  }
  return { ok: true, footprint: fp, zone, access: accessPoint(def, x, z, rot) };
}
