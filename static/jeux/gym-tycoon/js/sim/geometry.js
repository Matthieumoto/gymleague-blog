// Géométrie du local (unité = 1 m) : grilles de 25 cm (visiteurs et joueur), validation de pose et chemins (A*), sur le plan de
// sim/plan.js. Aucun accès au DOM ni à Three.js.
// Repère : x vers la droite, z s'éloigne de la façade (z = 0), origine au coin avant gauche, y vertical.
import { DEFS } from '../data/catalog.js';
import { CFG } from '../data/config.js';
import { ROOM, DOOR, COUNTER, WALLS, FURNITURE, KIOSK, STAFF_ZONES, QUEUE_SPOTS, QUEUE_OVERFLOW, PLAYER_SPAWN, PLAYER_ACCESS } from './plan.js';
import { BASE, insideSite, lotAt, siteOf } from './terrain.js';

// Les coordonnées fixes (murs, pièces, meubles, comptoir, file, points d'appui) vivent dans sim/plan.js ; on les lit d'ici.
export * from './plan.js';
const EPS = 1e-6;

// Place dans la file au comptoir : les places de QUEUE_SPOTS, puis des rangées de débordement dans la salle.
export function queueSpot(i) {
  if (!Number.isInteger(i) || i < 0) throw new RangeError(`Place dans la file invalide : ${i}.`);
  if (i < QUEUE_SPOTS.length) return QUEUE_SPOTS[i];
  const k = i - QUEUE_SPOTS.length; const o = QUEUE_OVERFLOW;
  return Object.freeze({ x: o.x0 + (k % o.perRow) * o.step, z: Math.min(o.zMax, o.z0 + Math.floor(k / o.perRow) * o.rowStep) });
}

export const rotVec = (rot) => [[0, 1], [-1, 0], [0, -1], [1, 0]][((rot % 4) + 4) % 4];
export function footprint(def, x, z, rot) {
  const swap = rot % 2 !== 0;
  const hw = (swap ? def.d : def.w) / 2; const hd = (swap ? def.w : def.d) / 2;
  return { x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd };
}
// Zone d'usage : la largeur de la machine (celle du châssis, si la barre dépasse), sur sa profondeur utile : du dos à la place du client. Rien n'est
// réservé sur les côtés.
export function useZone(def, x, z, rot) {
  const [fx, fz] = rotVec(rot); const off = (def.use.d - def.d) / 2;
  return footprint({ w: def.frame ?? def.w, d: def.use.d }, x + fx * off, z + fz * off, rot);
}
// Place du client, devant la machine : la demi-profondeur, quelle que soit la rotation, puis un pas.
const STEP_BACK = 0.45;
export function accessPoint(def, x, z, rot) {
  const [fx, fz] = rotVec(rot); const off = def.d / 2 + STEP_BACK;
  return { x: x + fx * off, z: z + fz * off };
}
export const overlaps = (a, b) => a.x0 < b.x1 - EPS && a.x1 > b.x0 + EPS && a.z0 < b.z1 - EPS && a.z1 > b.z0 + EPS;
export const snap = (v, g = CFG.grid) => Math.round(v / g) * g;
export function circleHitsBox(p, r, b) {
  const dx = p.x - Math.min(Math.max(p.x, b.x0), b.x1); const dz = p.z - Math.min(Math.max(p.z, b.z0), b.z1);
  return dx * dx + dz * dz < r * r;
}

// Emprises des machines posées et franchissables seulement si leur définition le dit (marquages au sol). frames : le châssis seul, pour une
// machine plus large que lui (la barre du banc) ; celle qu'on pose (NEW) compte toujours en entier.
const NEW = '__new';
const framed = (def) => (def.frame ? { ...def, w: def.frame } : def);
function itemBoxes(items, { frames = false } = {}) {
  const out = [];
  for (const it of items) {
    const def = DEFS[it.def];
    if (!def || def.walkable || it.stored) continue;
    out.push({ id: it.id, name: def.name, ...footprint(frames && it.id !== NEW ? framed(def) : def, it.x, it.z, it.rot) });
  }
  return out;
}
// Solides des chemins des clients (comptoir, borne de badge, zones du personnel, machines) ; pour la pose, sans les zones du personnel.
// site : la salle telle qu'elle est (sim/terrain.js) ; ses murs bloquent, sous le linteau d'une porte on passe.
const lowWalls = (site) => site.walls.filter((w) => w.y0 < CFG.player.height);
function solids(items, { forVisitor = true, frames = false, site = BASE } = {}) { return [COUNTER, KIOSK, ...(forVisitor ? STAFF_ZONES : []), ...lowWalls(site), ...itemBoxes(items, { frames })]; }

export function layoutVersion(items) {
  let h = 17;
  for (const it of items) if (!it.stored) h = (h * 31 + Math.round(it.x * 1000) * 7 + Math.round(it.z * 1000) * 13 + it.rot * 5 + it.id.length) >>> 0;
  return h;
}
// Clé exacte d'une disposition (sans collision) : sert de clé de cache aux grilles et aux solides du joueur.
export const layoutKey = (items) => items.filter((it) => !it.stored).map((it) => `${it.id}:${it.def}:${it.x}:${it.z}:${it.rot}`).join('|');

// --- Grille des visiteurs et A* ------------------------------------------------
const G = CFG.grid;
const OUT_ROWS = 16; // 4 m de trottoir
const idx = (grid, c, r) => (r + OUT_ROWS) * grid.cols + c;
const cellBox = (c, r) => ({ x0: c * G + 0.02, x1: (c + 1) * G - 0.02, z0: r * G + 0.02, z1: (r + 1) * G - 0.02 });
// Cases qu'une boîte peut toucher, à reach m près, une de plus de chaque côté : le test exact reste à faire.
function eachCell({ cols, rows }, b, reach, top, f) {
  const from = (v) => Math.floor((v - reach) / G) - 1; const to = (v) => Math.floor((v + reach) / G) + 1;
  for (let r = Math.max(top, from(b.z0)); r <= Math.min(rows - 1, to(b.z1)); r += 1) for (let c = Math.max(0, from(b.x0)); c <= Math.min(cols - 1, to(b.x1)); c += 1) f(c, r);
}
export function buildGrid(items, opts = {}) {
  const site = opts.site ?? BASE; const { cols, rows } = site; const blocked = new Uint8Array(cols * (rows + OUT_ROWS)); const grid = { blocked, cols, rows, version: layoutVersion(items) };
  const list = solids(items, opts);
  const doorC0 = Math.round(DOOR.x0 / G); const doorC1 = Math.round(DOOR.x1 / G);
  for (let r = -OUT_ROWS; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      let b = false;
      if (r < 0 && (c < doorC0 || c >= doorC1) && r >= -2) b = true;      // façade : on n'entre que par la porte
      if (r < -2 && (c < doorC0 - 8 || c >= doorC1 + 8)) b = true;         // trottoir : couloir limité
      if (r >= 0 && site !== BASE && !lotAt(site, (c + 0.5) * G, (r + 0.5) * G)) b = true;      // hors des parcelles
      blocked[idx(grid, c, r)] = b ? 1 : 0;
    }
  }
  for (const s of list) eachCell(grid, s, 0, -OUT_ROWS, (c, r) => { const k = idx(grid, c, r); if (!blocked[k] && overlaps(cellBox(c, r), s)) blocked[k] = 1; });
  return grid;
}
const cellOf = (grid, p) => ({ c: Math.min(grid.cols - 1, Math.max(0, Math.floor(p.x / G))), r: Math.min(grid.rows - 1, Math.max(-OUT_ROWS, Math.floor(p.z / G))) });
const centerOf = (c, r) => ({ x: (c + 0.5) * G, z: (r + 0.5) * G });

// Case libre la plus proche. from : point enfermé dans un solide (machine posée ou élargie autour de lui) ; au-delà d'une case, la sortie est la plus
// courte depuis ce point, pas la première de l'anneau : elle ne traverse pas le mur d'à côté.
function nearestFree(grid, c, r, maxK = 8, from = null) {
  if (!grid.blocked[idx(grid, c, r)]) return { c, r };
  const far = (cc, rr) => { const p = centerOf(cc, rr); return Math.hypot(p.x - from.x, p.z - from.z); };
  for (let k = 1; k <= maxK; k += 1) {
    let best = null;
    for (let dr = -k; dr <= k; dr += 1) for (let dc = -k; dc <= k; dc += 1) {
      const cc = c + dc; const rr = r + dr;
      if (cc < 0 || cc >= grid.cols || rr < -OUT_ROWS || rr >= grid.rows || grid.blocked[idx(grid, cc, rr)]) continue;
      if (k === 1 || !from) return { c: cc, r: rr };
      const d = far(cc, rr); if (!best || d < best.d - EPS) best = { c: cc, r: rr, d };
    }
    if (best) return { c: best.c, r: best.r };
  }
  return null;
}

// File des cases à visiter : la moins chère d'abord, et à prix égal la première ajoutée.
function heap() {
  const list = []; let count = 0; const before = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]); const swap = (i, j) => { [list[i], list[j]] = [list[j], list[i]]; };
  return {
    get size() { return list.length; },
    push(cost, c, r) { list.push([cost, count, c, r]); count += 1; let i = list.length - 1; while (i > 0) { const up = (i - 1) >> 1; if (!before(list[i], list[up])) break; swap(i, up); i = up; } },
    pop() {
      const top = list[0]; const last = list.pop(); if (!list.length) return top; list[0] = last; let i = 0;
      for (;;) { const l = 2 * i + 1; let best = i; if (l < list.length && before(list[l], list[best])) best = l; if (l + 1 < list.length && before(list[l + 1], list[best])) best = l + 1; if (best === i) return top; swap(i, best); i = best; }
    },
  };
}
// Chemin en points (m) ou null si impossible. Jamais de téléportation : l'appelant gère l'impasse.
export function findPath(grid, from, to) {
  const s0 = cellOf(grid, from); const e0 = cellOf(grid, to);
  const s = nearestFree(grid, s0.c, s0.r, 8, from); const e = nearestFree(grid, e0.c, e0.r, 1);   // l'arrivée ne se déplace pas : un poste muré reste inaccessible
  if (!s || !e) return null;
  const key = (c, r) => idx(grid, c, r);
  const open = heap(); open.push(0, s.c, s.r); const g = new Map([[key(s.c, s.r), 0]]); const came = new Map();
  const h = (c, r) => { const dx = Math.abs(c - e.c); const dz = Math.abs(r - e.r); return (dx + dz) + (Math.SQRT2 - 2) * Math.min(dx, dz); };
  const closed = new Set();
  while (open.size) {
    const [, , c, r] = open.pop();
    const k = key(c, r);
    if (closed.has(k)) continue;
    closed.add(k);
    if (c === e.c && r === e.r) {
      const pts = [centerOf(c, r)]; let cur = k;
      while (came.has(cur)) { cur = came.get(cur); const cc = cur % grid.cols; const rr = Math.floor(cur / grid.cols) - OUT_ROWS; pts.push(centerOf(cc, rr)); }
      pts.reverse();
      return smooth(grid, pts, from, to);
    }
    for (let dr = -1; dr <= 1; dr += 1) for (let dc = -1; dc <= 1; dc += 1) {
      if (!dc && !dr) continue;
      const nc = c + dc; const nr = r + dr;
      if (nc < 0 || nc >= grid.cols || nr < -OUT_ROWS || nr >= grid.rows || grid.blocked[key(nc, nr)]) continue;
      if (dc && dr && (grid.blocked[key(c + dc, r)] || grid.blocked[key(c, r + dr)])) continue; // pas de coupe d'angle
      const cost = g.get(k) + (dc && dr ? Math.SQRT2 : 1);
      const nk = key(nc, nr);
      if (cost < (g.get(nk) ?? Infinity)) { g.set(nk, cost); came.set(nk, k); open.push(cost + h(nc, nr), nc, nr); }
    }
  }
  return null;
}
// Ce que findPath atteint depuis un point, sans tracer les chemins : (to) → vrai ou faux. Un seul remplissage pour toutes les arrivées.
export function reacher(grid, from) {
  const s0 = cellOf(grid, from); const s = nearestFree(grid, s0.c, s0.r, 8, from); const seen = new Uint8Array(grid.blocked.length); const shut = (c, r) => c < 0 || c >= grid.cols || r < -OUT_ROWS || r >= grid.rows || grid.blocked[idx(grid, c, r)];
  const todo = s ? [[s.c, s.r]] : []; if (s) seen[idx(grid, s.c, s.r)] = 1;
  while (todo.length) {
    const [c, r] = todo.pop();
    for (let dr = -1; dr <= 1; dr += 1) for (let dc = -1; dc <= 1; dc += 1) { const [nc, nr] = [c + dc, r + dr]; if ((!dc && !dr) || shut(nc, nr) || seen[idx(grid, nc, nr)] || (dc && dr && (shut(nc, r) || shut(c, nr)))) continue; seen[idx(grid, nc, nr)] = 1; todo.push([nc, nr]); }
  }
  return (to) => { const e0 = cellOf(grid, to); const e = nearestFree(grid, e0.c, e0.r, 1); return Boolean(e) && seen[idx(grid, e.c, e.r)] === 1; };
}
function lineClear(grid, a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (G / 2));
  for (let i = 0; i <= n; i += 1) {
    const p = { x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n };
    const { c, r } = cellOf(grid, p);
    if (grid.blocked[idx(grid, c, r)]) return false;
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
const INSIDE = Object.freeze([...WALLS.filter((w) => w.y0 < CFG.player.height)]); const FIXTURES = Object.freeze([COUNTER, ...FURNITURE]);
// Solides du joueur (boîtes au sol) : murs extérieurs, murs intérieurs sous les linteaux, comptoir, meubles, machines posées. frames : voir narrowed.
export const playerBlockers = (items, { site = BASE, frames = narrowed(items, site) } = {}) => [...site.exterior, ...INSIDE, ...lowWalls(site), ...FIXTURES, ...itemBoxes(items, { frames })];

const pidx = (grid, c, r) => r * grid.cols + c;
// extra : boîtes au sol hors simulation qui bloquent aussi le joueur. La grille garde ses solides (chemins lissés).
export function playerGrid(items, extra = [], opts = {}) {
  const list = [...playerBlockers(items, opts), ...extra];
  const { cols, rows } = opts.site ?? BASE; const blocked = new Uint8Array(cols * rows); const grid = { blocked, solids: list, cols, rows, cell: G };
  for (const b of list) eachCell(grid, b, PLAYER_R, 0, (c, r) => { const k = pidx(grid, c, r); if (!blocked[k] && circleHitsBox(centerOf(c, r), PLAYER_R - 1e-9, b)) blocked[k] = 1; });
  return grid;
}
const playerCell = (grid, p) => ({ c: Math.min(grid.cols - 1, Math.max(0, Math.floor(p.x / G))), r: Math.min(grid.rows - 1, Math.max(0, Math.floor(p.z / G))) });
// Cases atteintes depuis un point (8 voisins, sans couper les angles). Point de départ bloqué : rien n'est atteint.
export function reachableCells(grid, from) {
  const seen = new Uint8Array(grid.cols * grid.rows);
  const s = playerCell(grid, from);
  if (grid.blocked[pidx(grid, s.c, s.r)]) return seen;
  const stack = [[s.c, s.r]]; seen[pidx(grid, s.c, s.r)] = 1;
  const free = (c, r) => c >= 0 && c < grid.cols && r >= 0 && r < grid.rows && !grid.blocked[pidx(grid, c, r)];
  while (stack.length) {
    const [c, r] = stack.pop();
    for (let dr = -1; dr <= 1; dr += 1) for (let dc = -1; dc <= 1; dc += 1) {
      const nc = c + dc; const nr = r + dr;
      if ((!dc && !dr) || !free(nc, nr) || seen[pidx(grid, nc, nr)]) continue;
      if (dc && dr && (!free(c + dc, r) || !free(c, r + dr))) continue;
      seen[pidx(grid, nc, nr)] = 1; stack.push([nc, nr]);
    }
  }
  return seen;
}
// grid : celle qui a donné seen, ou un site (mêmes cols et rows).
export const cellReached = (seen, p, grid = BASE) => { const { c, r } = playerCell(grid, p); return seen[pidx(grid, c, r)] === 1; };
// Le joueur peut se tenir contre un mur, dans une case bloquée : les cases voisines comptent.
export const nearReached = (seen, p, site = BASE) => [-1, 0, 1].some((dr) => [-1, 0, 1].some((dc) => { const x = p.x + dc * G; const z = p.z + dr * G; return x > 0 && z > 0 && x < site.w && z < site.d && cellReached(seen, { x, z }, site); }));

const seenFrom = (items, frames, site) => { const grid = playerGrid(items, [], { frames, site }); return { grid, seen: reachableCells(grid, PLAYER_SPAWN) }; };
// Cases libres que le joueur atteignait et n'atteint plus. before, after : accessFor.
export function shutCells(before, after) { let n = 0; for (let i = 0; i < after.seen.length; i += 1) if (before.seen[i] && !after.seen[i] && !after.blocked[i]) n += 1; return n; }
// Où va le joueur depuis le point d'apparition : { seen (cases atteintes), access (un booléen par point d'appui) }.
export function accessFor(items, frames = false, site = BASE) { const { grid, seen } = seenFrom(items, frames, site); return { seen, blocked: grid.blocked, access: PLAYER_ACCESS.map((a) => cellReached(seen, a, site)) }; }
// Lecture d'une disposition en place, gardée par sa clé (la pose en cours change à chaque image : elle n'est pas mise en cache).
const LAYOUT_CACHE_MAX = 8;
function byLayout(read) {
  const cache = new Map();
  return (items, site = BASE) => {
    const key = site.key + layoutKey(items);
    if (!cache.has(key)) { if (cache.size >= LAYOUT_CACHE_MAX) cache.clear(); cache.set(key, read(items, site)); }
    return cache.get(key);
  };
}
const accessWide = byLayout((items, site) => accessFor(items, false, site));

// --- Validation de pose -------------------------------------------------------
// Renvoie { ok:true } ou { ok:false, code, message } : chaque refus nomme l'obstacle précis.
const no = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });
// Postes gardés joignables. Dans une salle agrandie, toutes les machines comptent ; dans celle d'origine, la liste de toujours : une pose acceptée le reste.
const STATION_DEFS = Object.freeze(['bench', 'dumbbell_rack', 'bike_upright', 'kettlebell_rack', 'treadmill', 'lockers', 'wc']);
const DOOR_POINT = Object.freeze({ x: 6, z: 0.6 });

// Marquages au sol : on marche dessus, rien ne s'y pose.
const flatBoxes = (items) => items.filter((it) => !it.stored && DEFS[it.def]?.walkable).map((it) => ({ id: it.id, name: DEFS[it.def].name, ...footprint(DEFS[it.def], it.x, it.z, it.rot) }));
function staffIssue(fp) {
  const staff = STAFF_ZONES.find((s) => overlaps(fp, s));
  return staff ? no('staff', `C’est l’espace du personnel (${staff.name}) : rien ne s’y pose.`, { with: staff.id }) : null;
}
// Aucun objet n'en recouvre un autre, marquage au sol compris, ni le comptoir, ni la borne. Se toucher est permis. frames : châssis seuls.
function overlapIssue(fp, items, frames = false, site = BASE) {
  const s = [...solids(items, { forVisitor: false, frames, site }), ...flatBoxes(items)].find((b) => overlaps(fp, b));
  return s ? no('overlap', `Superposition avec ${s.name}.`, { with: s.id }) : staffIssue(fp);
}
// Paires d'objets posés qui se recouvrent déjà (partie d'avant cette règle) : [{ a, b }], emprises { id, name, … }. Un objet du plan peut être b.
export function stackedPairs(items) {
  const own = [...itemBoxes(items), ...flatBoxes(items)]; const fixed = [COUNTER, KIOSK];
  return own.flatMap((a, i) => [...own.slice(i + 1), ...fixed].filter((b) => overlaps(a, b)).map((b) => ({ a, b })));
}
// Place gardée devant une machine déjà posée : rien ne s'y pose. À côté et derrière elle, on se colle.
function depthIssue(def, fp, items) {
  if (def.walkable) return null;
  const it = items.find((o) => !o.stored && DEFS[o.def] && !DEFS[o.def].walkable && overlaps(fp, useZone(DEFS[o.def], o.x, o.z, o.rot)));
  return it ? no('zone_taken', `Laisse la place devant ${DEFS[it.def].name} : on s’en sert de ce côté.`, { with: it.id }) : null;
}
// Contre un mur : ceux du contour, ou un mur posé. known : objet déjà en place, l'ancien mur de droite compte encore, même ouvert.
function againstWall(fp, site, known) {
  const near = 0.3; const old = fp.x0 < near || fp.z0 < near || fp.x1 > BASE.w - near || fp.z1 > BASE.d - near; if (site === BASE || (known && old && fp.x1 < BASE.w + EPS && fp.z1 < BASE.d + EPS)) return old;
  const wide = { x0: fp.x0 - near, x1: fp.x1 + near, z0: fp.z0 - near, z1: fp.z1 + near }; return [...site.exterior, ...lowWalls(site)].some((w) => overlaps(wide, w));
}
function roomIssue(def, x, z, rot, fp, items, site = BASE, known = false) {
  const doorBox = { x0: DOOR.x0 - 0.2, x1: DOOR.x1 + 0.2, z0: 0, z1: 1.4 };
  if (!def.walkable && overlaps(fp, doorBox)) return no('door', 'La sortie serait condamnée : laisse la porte dégagée.');
  if (!def.walkable && site.walls.some((w) => w.kind === 'door' && overlaps(fp, w))) return no('doorway', 'C’est le passage d’une porte : laisse-le libre.');
  if (def.id === 'lockers') {
    if (!againstWall(fp, site, known)) return no('wall', 'Les casiers se posent contre un mur.');
  }
  if (def.walkable) return null;
  const zone = useZone(def, x, z, rot);
  if (!insideSite(site, zone)) return no('zone_outside', 'Le client n’aurait pas la place devant : tourne-la, ou recule-la du mur.');
  const s = solids(items, { site }).find((b) => overlaps(zone, b));
  return s ? no('zone_blocked', `Il faut de la place devant : ${s.name} gêne.`, { with: s.id }) : null;
}
// File au comptoir : une place est libre si le corps du client n'y touche aucune machine (l'arrivée d'un chemin peut tomber dans
// une case bloquée, à côté d'une case libre : findPath seul ne suffit pas) et si un chemin y mène depuis la porte.
const BODY_R = 0.2;
export const spotHolder = (items, spot, opts) => itemBoxes(items, opts).find((b) => circleHitsBox(spot, BODY_R, b))?.id ?? null;
const spotFree = (items, reach, spot, opts) => spotHolder(items, spot, opts) === null && reach(spot);
const spotsFree = (items, opts) => { const reach = reacher(buildGrid(items, opts), DOOR_POINT); return QUEUE_SPOTS.map((spot) => spotFree(items, reach, spot, opts)); };
// Une pose ne prend ni ne rend injoignable aucune place encore libre (une file déjà gênée ne bloque pas les autres poses).
function queueIssue(items, probeItems, probeGrid, opts) {
  let before = null; const reach = reacher(probeGrid, DOOR_POINT);
  for (const [i, spot] of QUEUE_SPOTS.entries()) {
    if (spotFree(probeItems, reach, spot, opts)) continue;
    before ??= spotsFree(items, opts);
    if (!before[i]) continue;
    const taken = spotHolder(probeItems, spot, opts) !== null;
    return no('queue', `Cette pose ${taken ? 'gênerait' : 'couperait'} la file d’attente du comptoir (place ${i + 1}).`);
  }
  return null;
}
// Postes que les clients n'atteignent pas depuis la porte : [{ it, def }].
const isStation = (def, site) => (site === BASE ? STATION_DEFS.includes(def.id) : Object.keys(def.provides ?? {}).length > 0);
const stationsOf = (items, site) => items.map((it) => ({ it, def: DEFS[it.def] })).filter(({ it, def }) => def && !it.stored && !def.walkable && isStation(def, site));
export function unreached(items, grid, site = BASE) { const reach = reacher(grid, DOOR_POINT); return stationsOf(items, site).filter(({ it, def }) => !reach(accessPoint(def, it.x, it.z, it.rot))); }
// Le banc compte pour sa vraie largeur, barre comprise. Dans une partie d'avant cette règle, une machine peut être serrée contre ses disques, ou eux
// contre la file : si un poste, un accès du joueur ou une place de la file se perdait, le châssis seul compte, comme avant.
export const narrowed = byLayout((items, site) => {
  if (!items.some((it) => !it.stored && DEFS[it.def]?.frame)) return false;
  const lost = (now, was) => now.some((ok, i) => !ok && was[i]);
  return unreached(items, buildGrid(items, { site }), site).length > unreached(items, buildGrid(items, { frames: true, site }), site).length || lost(accessWide(items, site).access, accessFor(items, true, site).access) || lost(spotsFree(items, { site }), spotsFree(items, { frames: true, site }));
});
// La disposition en place, telle qu'on y circule : postes coupés, accès du joueur.
export const cutBefore = byLayout((items, site) => unreached(items, walkGrid(items, site), site).map(({ it }) => it.id));
export const accessBefore = byLayout((items, site) => (narrowed(items, site) ? accessFor(items, true, site) : accessWide(items, site)));
// Grille des clients pour la disposition en place.
export const walkGrid = (items, site = BASE) => buildGrid(items, { frames: narrowed(items, site), site });
// Accessibilité des clients : le nouveau poste et tous les existants restent atteignables depuis la porte, la file aussi. Un poste déjà coupé (vieille
// partie) ne bloque pas les autres poses.
function visitorIssue(probeItems, items, site) {
  const opts = { frames: narrowed(items, site), site }; const grid = buildGrid(probeItems, opts); const known = cutBefore(items, site);
  const cut = unreached(probeItems, grid, site).find(({ it }) => !known.includes(it.id));
  if (cut) return no('unreachable', cut.it.id === NEW ? `Personne ne pourrait atteindre ${cut.def.name} : aucun chemin jusqu’au poste.` : `Cette pose couperait l’accès à ${cut.def.name}.`, { with: cut.it.id });
  return queueIssue(items, probeItems, grid, opts);
}
const ROOMY = 16;                    // cases de 25 cm où le joueur tient : au-delà, une pose coupe une pièce, pas un recoin (salle agrandie)
// Accès du joueur : une pose ne coupe pas un point d'appui encore atteint depuis le point d'apparition, et ne l'enferme pas dans un coin.
function playerAccessIssue(items, probeItems, player, site) {
  const before = accessBefore(items, site); const after = accessFor(probeItems, narrowed(items, site), site);
  const lost = PLAYER_ACCESS.find((a, i) => before.access[i] && !after.access[i]);
  if (lost) return no('player_access', `Cette pose couperait ton accès ${lost.name}.`, { with: lost.id });
  if (player && nearReached(before.seen, player, site) && !nearReached(after.seen, player, site)) return no('player', 'Tu serais enfermé derrière : pose-la depuis l’autre côté.');
  return site !== BASE && shutCells(before, after) >= ROOMY ? no('sealed', 'Cette pose fermerait le passage : tu ne pourrais plus aller derrière.') : null;
}

// Un client se tient là : la machine tomberait sur lui. Le temps est arrêté pendant une pose, il ne passera pas tout seul.
function personIssue(state, def, fp) {
  const there = !def.walkable && Object.values(state.visitors ?? {}).some((v) => v.state !== 'gone' && circleHitsBox(v, BODY_R, fp));
  return there ? no('person', 'Quelqu’un se tient là : pose-la à côté, ou annule et attends qu’il passe.') : null;
}
// Machine reprise puis reposée exactement où elle était : rien ne change dans la salle, même si une règle de place plus récente la refuserait là. Sauf si
// elle y recouvre un autre objet : annuler l'y remet, la poser non. Les châssis seuls comptent, comme quand elle y a été posée.
const atHome = (state, id, x, z, rot, items) => id !== null && state.items.some((it) => it.id === id && !it.stored && it.x === x && it.z === z && it.rot === rot && !overlapIssue(footprint(framed(DEFS[it.def]), x, z, rot), items, true));

// opts.player : position du joueur { x, z }, facultative ; une pose ne le recouvre pas.
export function validatePlacement(state, defId, x, z, rot, ignoreId = null, opts = {}) {
  const def = DEFS[defId];
  if (!def) return no('unknown', 'Référence inconnue.');
  const items = state.items.filter((it) => it.id !== ignoreId);
  const fp = footprint(def, x, z, rot); const site = siteOf(state);
  const player = opts?.player; const onPlayer = player && !def.walkable && circleHitsBox(player, PLAYER_R, fp) ? no('player', 'Tu es juste à cet endroit : recule un peu pour poser ici.') : null;
  const done = { ok: true, footprint: fp, zone: useZone(def, x, z, rot), access: accessPoint(def, x, z, rot) };
  if (atHome(state, ignoreId, x, z, rot, items)) return onPlayer ?? done;
  if (!insideSite(site, fp)) return no('outside', 'Ça dépasse du local.');
  const issue = overlapIssue(fp, items, false, site) ?? depthIssue(def, fp, items) ?? onPlayer ?? personIssue(state, def, fp) ?? roomIssue(def, x, z, rot, fp, items, site);
  if (issue) return issue;
  const probeItems = [...items, { id: NEW, def: defId, x, z, rot, stored: false }];
  return visitorIssue(probeItems, items, site) ?? (def.walkable ? null : playerAccessIssue(items, probeItems, player, site)) ?? done;
}

// --- Plan seul et disposition posée (chargement d'une sauvegarde d'avant le plan actuel : sim/relayout.js) -----------------
// Défaut d'une pose vis-à-vis du plan seul, sans les autres machines : murs extérieurs, comptoir, pièces du personnel, porte,
// zone d'usage. Une pose qu'un ancien plan acceptait peut être refusée par le plan actuel. Une machine plus large que son châssis a pu être posée
// quand lui seul comptait : c'est lui qu'on juge ici, jamais pour une nouvelle pose. Un marquage au sol pouvait passer sous le comptoir : il y reste.
export function planIssue(defId, x, z, rot, site = BASE) {
  if (!Object.hasOwn(DEFS, defId)) return no('unknown', 'Référence inconnue.');
  const def = framed(DEFS[defId]); const fp = footprint(def, x, z, rot);
  if (!insideSite(site, fp)) return no('outside', 'Ça dépasse du local.');
  return (def.walkable ? staffIssue(fp) : overlapIssue(fp, [], false, site)) ?? roomIssue(def, x, z, rot, fp, [], site, true);
}
// Premier poste posé injoignable depuis la porte ({ code: 'unreachable', with }) ou null. Dans la salle d'origine, une parcelle achetée ne rend pas le jugement
// plus sévère : une machine acceptée avant y reste.
export function stationIssue(items, site = BASE) { const cut = unreached(items, walkGrid(items, site), site).find(({ it, def }) => STATION_DEFS.includes(def.id) || it.x > ROOM.w || it.z > ROOM.d); return cut ? no('unreachable', `Personne ne peut atteindre ${cut.def.name}.`, { with: cut.it.id }) : null; }
// Places de la file au comptoir libres et atteintes depuis la porte, dans l'ordre de la file.
export const queueReach = (items, site = BASE) => spotsFree(items, { frames: narrowed(items, site), site });
