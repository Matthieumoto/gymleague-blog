// Plus court chemin du joueur (module pur) : A* sur la grille du joueur (sim/geometry.js playerGrid, cases de 25 cm, 8 voisins
// sans couper les angles), puis chemin lissé par ligne de vue exacte : le cercle du joueur, un peu élargi, ne touche aucun
// solide le long de chaque segment. Sert aux robots et aux crochets de test, qui marchent ensuite par stepPlayer.
import { CFG } from '../data/config.js';
import { circleHitsBox } from './geometry.js';

const RADIUS = CFG.player.radius;
const CLEARANCE = 0.02;          // marge de la ligne de vue (m) : les points lissés ne frôlent pas les solides
const SAMPLE = 0.05;             // pas d'échantillonnage des segments (m)
const NEAR_RINGS = 4;            // anneaux de cases explorés autour d'un point bloqué (1 m)
const SQRT2 = Math.SQRT2;

const finitePos = (p) => Boolean(p) && Number.isFinite(p.x) && Number.isFinite(p.z);
export const pathLength = (from, path) => { let l = 0; let p = from; for (const q of path ?? []) { l += Math.hypot(q.x - p.x, q.z - p.z); p = q; } return l; };

function shape(grid) {
  const cell = grid.cell ?? CFG.grid; const cols = grid.cols ?? Math.round(12 / cell); const rows = grid.rows ?? grid.blocked.length / cols;
  return { cell, cols, rows };
}
// Le cercle du joueur (élargi de margin) centré en p ne touche aucun solide de la liste.
const circleClear = (solids, p, margin = 0) => !solids.some((b) => circleHitsBox(p, RADIUS + margin - 1e-9, b));
function segmentClear(solids, a, b) {
  const pad = RADIUS + CLEARANCE;
  const near = solids.filter((s) => s.x1 > Math.min(a.x, b.x) - pad && s.x0 < Math.max(a.x, b.x) + pad && s.z1 > Math.min(a.z, b.z) - pad && s.z0 < Math.max(a.z, b.z) + pad);
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / SAMPLE));
  for (let i = 0; i <= n; i += 1) if (!circleClear(near, { x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n }, CLEARANCE)) return false;
  return true;
}

// File de priorité minimale (tas binaire) sur [coût estimé, indice de case].
function heapPush(h, item) {
  h.push(item); let i = h.length - 1;
  while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= item[0]) break; h[i] = h[p]; i = p; }
  h[i] = item;
}
function heapPop(h) {
  const top = h[0]; const last = h.pop();
  if (h.length) {
    let i = 0;
    for (;;) {
      const l = 2 * i + 1; const r = l + 1; let m = i; let mv = last[0];
      if (l < h.length && h[l][0] < mv) { m = l; mv = h[l][0]; }
      if (r < h.length && h[r][0] < mv) m = r;
      if (m === i) break;
      h[i] = h[m]; i = m;
    }
    h[i] = last;
  }
  return top;
}

function makeGrid(grid) {
  const { cell, cols, rows } = shape(grid);
  const free = (c, r) => c >= 0 && c < cols && r >= 0 && r < rows && !grid.blocked[r * cols + c];
  const cellOf = (p) => ({ c: Math.min(cols - 1, Math.max(0, Math.floor(p.x / cell))), r: Math.min(rows - 1, Math.max(0, Math.floor(p.z / cell))) });
  const center = (c, r) => ({ x: (c + 0.5) * cell, z: (r + 0.5) * cell });
  return { cols, free, cellOf, center };
}
// Case libre la plus proche du point (anneaux de cases), la plus proche à distance égale d'anneau ; null si aucune.
function nearestFreeCell(G, p) {
  const s = G.cellOf(p);
  if (G.free(s.c, s.r)) return s;
  for (let k = 1; k <= NEAR_RINGS; k += 1) {
    let best = null; let bd = Infinity;
    for (let dr = -k; dr <= k; dr += 1) for (let dc = -k; dc <= k; dc += 1) {
      if (Math.max(Math.abs(dc), Math.abs(dr)) !== k || !G.free(s.c + dc, s.r + dr)) continue;
      const q = G.center(s.c + dc, s.r + dr); const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bd - 1e-12) { bd = d; best = { c: s.c + dc, r: s.r + dr }; }
    }
    if (best) return best;
  }
  return null;
}

// A* de la case s à la case e : liste des centres de cases (départ compris) ou null.
function astar(G, s, e) {
  const key = (c, r) => r * G.cols + c;
  const h = (c, r) => { const dx = Math.abs(c - e.c); const dz = Math.abs(r - e.r); return dx + dz + (SQRT2 - 2) * Math.min(dx, dz); };
  const g = new Map([[key(s.c, s.r), 0]]); const came = new Map(); const closed = new Set(); const open = [];
  heapPush(open, [h(s.c, s.r), key(s.c, s.r)]);
  while (open.length) {
    const [, k] = heapPop(open);
    if (closed.has(k)) continue;
    closed.add(k);
    const c = k % G.cols; const r = Math.floor(k / G.cols);
    if (c === e.c && r === e.r) {
      const out = [G.center(c, r)]; let cur = k;
      while (came.has(cur)) { cur = came.get(cur); out.push(G.center(cur % G.cols, Math.floor(cur / G.cols))); }
      return out.reverse();
    }
    for (let dr = -1; dr <= 1; dr += 1) for (let dc = -1; dc <= 1; dc += 1) {
      const nc = c + dc; const nr = r + dr;
      if ((!dc && !dr) || !G.free(nc, nr) || (dc && dr && (!G.free(c + dc, r) || !G.free(c, r + dr)))) continue;
      const cost = g.get(k) + (dc && dr ? SQRT2 : 1); const nk = key(nc, nr);
      if (cost < (g.get(nk) ?? Infinity)) { g.set(nk, cost); came.set(nk, k); heapPush(open, [cost + h(nc, nr), nk]); }
    }
  }
  return null;
}

// Lissage : depuis le point courant, le point le plus lointain du chemin encore en ligne de vue.
function smooth(solids, from, pts) {
  const out = []; let anchor = from; let i = 0;
  while (i < pts.length) {
    let j = pts.length - 1;
    while (j > i && !segmentClear(solids, anchor, pts[j])) j -= 1;
    out.push(pts[j]); anchor = pts[j]; i = j + 1;
  }
  return out;
}

// Chemin de from à to sur la grille du joueur : [{ x, z }, …] sans le point de départ, finissant à `to` s'il est libre, sinon au
// centre de la case libre la plus proche. null si l'entrée est invalide ou si aucun chemin n'existe.
// grid : playerGrid(items, extra) ; ses solides (grid.solids) servent à la ligne de vue (sans eux : centres de cases seulement).
export function findPlayerPath(grid, from, to) {
  if (!grid?.blocked || !finitePos(from) || !finitePos(to)) return null;
  const G = makeGrid(grid); const solids = grid.solids ?? [];
  const s = nearestFreeCell(G, from); const e = nearestFreeCell(G, to);
  if (!s || !e) return null;
  const cells = astar(G, s, e);
  if (!cells) return null;
  const goal = G.cellOf(to).c === e.c && G.cellOf(to).r === e.r && circleClear(solids, to) ? { x: to.x, z: to.z } : G.center(e.c, e.r);
  const pts = [...cells.slice(1, -1), goal];
  if (Math.hypot(goal.x - from.x, goal.z - from.z) < 1e-9) return [goal];
  return grid.solids ? smooth(solids, from, pts) : pts;
}
