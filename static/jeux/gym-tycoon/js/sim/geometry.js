// Géométrie du local (unité = 1 m) : grilles de 25 cm (visiteurs et joueur), validation de pose et chemins (A*), sur le plan de
// sim/plan.js. Aucun accès au DOM ni à Three.js.
// Repère : x vers la droite, z s'éloigne de la façade (z = 0), origine au coin avant gauche, y vertical.
import { DEFS } from '../data/catalog.js';
import { CFG } from '../data/config.js';
import { ROOM, DOOR, COUNTER, WALLS, FURNITURE, KIOSK, STAFF_ZONES, QUEUE_SPOTS, QUEUE_OVERFLOW, PLAYER_SPAWN, PLAYER_ACCESS } from './plan.js';

// Les coordonnées fixes (murs, pièces, meubles, comptoir, file, points d'appui) vivent dans sim/plan.js ; on les lit d'ici.
export * from './plan.js';
const EPS = 1e-6;
const box = (id, x0, x1, z0, z1) => Object.freeze({ id, x0, x1, z0, z1 });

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
const inside = (r) => r.x0 >= -EPS && r.z0 >= -EPS && r.x1 <= ROOM.w + EPS && r.z1 <= ROOM.d + EPS;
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
function solids(items, { forVisitor = true, frames = false } = {}) { return [COUNTER, KIOSK, ...(forVisitor ? STAFF_ZONES : []), ...itemBoxes(items, { frames })]; }

export function layoutVersion(items) {
  let h = 17;
  for (const it of items) if (!it.stored) h = (h * 31 + Math.round(it.x * 1000) * 7 + Math.round(it.z * 1000) * 13 + it.rot * 5 + it.id.length) >>> 0;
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

// Case libre la plus proche. from : point enfermé dans un solide (machine posée ou élargie autour de lui) ; au-delà d'une case, la sortie est la plus
// courte depuis ce point, pas la première de l'anneau : elle ne traverse pas le mur d'à côté.
function nearestFree(grid, c, r, maxK = 8, from = null) {
  if (!grid.blocked[idx(c, r)]) return { c, r };
  const far = (cc, rr) => { const p = centerOf(cc, rr); return Math.hypot(p.x - from.x, p.z - from.z); };
  for (let k = 1; k <= maxK; k += 1) {
    let best = null;
    for (let dr = -k; dr <= k; dr += 1) for (let dc = -k; dc <= k; dc += 1) {
      const cc = c + dc; const rr = r + dr;
      if (cc < 0 || cc >= COLS || rr < -OUT_ROWS || rr >= ROWS || grid.blocked[idx(cc, rr)]) continue;
      if (k === 1 || !from) return { c: cc, r: rr };
      const d = far(cc, rr); if (!best || d < best.d - EPS) best = { c: cc, r: rr, d };
    }
    if (best) return { c: best.c, r: best.r };
  }
  return null;
}

// Chemin en points (m) ou null si impossible. Jamais de téléportation : l'appelant gère l'impasse.
export function findPath(grid, from, to) {
  const s0 = cellOf(from); const e0 = cellOf(to);
  const s = nearestFree(grid, s0.c, s0.r, 8, from); const e = nearestFree(grid, e0.c, e0.r, 1);   // l'arrivée ne se déplace pas : un poste muré reste inaccessible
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
// Solides du joueur (boîtes au sol) : murs extérieurs, murs intérieurs sous les linteaux, comptoir, meubles, machines posées. frames : voir narrowed.
export const playerBlockers = (items, { frames = narrowed(items) } = {}) => [...PLAYER_STATIC, ...itemBoxes(items, { frames })];

const pidx = (c, r) => r * COLS + c;
// extra : boîtes au sol hors simulation qui bloquent aussi le joueur. La grille garde ses solides (chemins lissés).
export function playerGrid(items, extra = [], opts = {}) {
  const list = [...playerBlockers(items, opts), ...extra];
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
// Le joueur peut se tenir contre un mur, dans une case bloquée : les cases voisines comptent.
const nearReached = (seen, p) => [-1, 0, 1].some((dr) => [-1, 0, 1].some((dc) => { const x = p.x + dc * G; const z = p.z + dr * G; return x > 0 && z > 0 && x < ROOM.w && z < ROOM.d && cellReached(seen, { x, z }); }));

// Où va le joueur depuis le point d'apparition : { seen (cases atteintes), access (un booléen par point d'appui) }.
function accessFor(items, frames = false) { const seen = reachableCells(playerGrid(items, [], { frames }), PLAYER_SPAWN); return { seen, access: PLAYER_ACCESS.map((a) => cellReached(seen, a)) }; }
// Lecture d'une disposition en place, gardée par sa clé (la pose en cours change à chaque image : elle n'est pas mise en cache).
const LAYOUT_CACHE_MAX = 8;
function byLayout(read) {
  const cache = new Map();
  return (items) => {
    const key = layoutKey(items);
    if (!cache.has(key)) { if (cache.size >= LAYOUT_CACHE_MAX) cache.clear(); cache.set(key, read(items)); }
    return cache.get(key);
  };
}
const accessWide = byLayout((items) => accessFor(items));

// --- Validation de pose -------------------------------------------------------
// Renvoie { ok:true } ou { ok:false, code, message } : chaque refus nomme l'obstacle précis.
const no = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });
const STATION_DEFS = Object.freeze(['bench', 'dumbbell_rack', 'bike_upright', 'kettlebell_rack', 'treadmill', 'lockers', 'wc']);
const DOOR_POINT = Object.freeze({ x: 6, z: 0.6 });

// Marquages au sol : on marche dessus, rien ne s'y pose.
const flatBoxes = (items) => items.filter((it) => !it.stored && DEFS[it.def]?.walkable).map((it) => ({ id: it.id, name: DEFS[it.def].name, ...footprint(DEFS[it.def], it.x, it.z, it.rot) }));
function staffIssue(fp) {
  const staff = STAFF_ZONES.find((s) => overlaps(fp, s));
  return staff ? no('staff', `C’est l’espace du personnel (${staff.name}) : rien ne s’y pose.`, { with: staff.id }) : null;
}
// Aucun objet n'en recouvre un autre, marquage au sol compris, ni le comptoir, ni la borne. Se toucher est permis. frames : châssis seuls.
function overlapIssue(fp, items, frames = false) {
  const s = [...solids(items, { forVisitor: false, frames }), ...flatBoxes(items)].find((b) => overlaps(fp, b));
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
function roomIssue(def, x, z, rot, fp, items) {
  const doorBox = { x0: DOOR.x0 - 0.2, x1: DOOR.x1 + 0.2, z0: 0, z1: 1.4 };
  if (!def.walkable && overlaps(fp, doorBox)) return no('door', 'La sortie serait condamnée : laisse la porte dégagée.');
  if (def.id === 'lockers') {
    const near = fp.x0 < 0.3 || fp.z0 < 0.3 || fp.x1 > ROOM.w - 0.3 || fp.z1 > ROOM.d - 0.3;
    if (!near) return no('wall', 'Les casiers se posent contre un mur.');
  }
  if (def.walkable) return null;
  const zone = useZone(def, x, z, rot);
  if (!inside(zone)) return no('zone_outside', 'Le client n’aurait pas la place devant : tourne-la, ou recule-la du mur.');
  const s = solids(items).find((b) => overlaps(zone, b));
  return s ? no('zone_blocked', `Il faut de la place devant : ${s.name} gêne.`, { with: s.id }) : null;
}
// File au comptoir : une place est libre si le corps du client n'y touche aucune machine (l'arrivée d'un chemin peut tomber dans
// une case bloquée, à côté d'une case libre : findPath seul ne suffit pas) et si un chemin y mène depuis la porte.
const BODY_R = 0.2;
export const spotHolder = (items, spot, opts) => itemBoxes(items, opts).find((b) => circleHitsBox(spot, BODY_R, b))?.id ?? null;
const spotFree = (items, grid, spot, opts) => spotHolder(items, spot, opts) === null && Boolean(findPath(grid, DOOR_POINT, spot));
const spotsFree = (items, opts) => { const grid = buildGrid(items, opts); return QUEUE_SPOTS.map((spot) => spotFree(items, grid, spot, opts)); };
// Une pose ne prend ni ne rend injoignable aucune place encore libre (une file déjà gênée ne bloque pas les autres poses).
function queueIssue(items, probeItems, probeGrid, opts) {
  let before = null;
  for (const [i, spot] of QUEUE_SPOTS.entries()) {
    if (spotFree(probeItems, probeGrid, spot, opts)) continue;
    before ??= spotsFree(items, opts);
    if (!before[i]) continue;
    const taken = spotHolder(probeItems, spot, opts) !== null;
    return no('queue', `Cette pose ${taken ? 'gênerait' : 'couperait'} la file d’attente du comptoir (place ${i + 1}).`);
  }
  return null;
}
// Postes que les clients n'atteignent pas depuis la porte : [{ it, def }].
const stationsOf = (items) => items.map((it) => ({ it, def: DEFS[it.def] })).filter(({ it, def }) => def && !it.stored && !def.walkable && STATION_DEFS.includes(def.id));
const unreached = (items, grid) => stationsOf(items).filter(({ it, def }) => !findPath(grid, DOOR_POINT, accessPoint(def, it.x, it.z, it.rot)));
// Le banc compte pour sa vraie largeur, barre comprise. Dans une partie d'avant cette règle, une machine peut être serrée contre ses disques, ou eux
// contre la file : si un poste, un accès du joueur ou une place de la file se perdait, le châssis seul compte, comme avant.
export const narrowed = byLayout((items) => {
  if (!items.some((it) => !it.stored && DEFS[it.def]?.frame)) return false;
  const lost = (now, was) => now.some((ok, i) => !ok && was[i]);
  return unreached(items, buildGrid(items)).length > unreached(items, buildGrid(items, { frames: true })).length || lost(accessWide(items).access, accessFor(items, true).access) || lost(spotsFree(items), spotsFree(items, { frames: true }));
});
// La disposition en place, telle qu'on y circule : postes coupés, accès du joueur.
const cutBefore = byLayout((items) => unreached(items, walkGrid(items)).map(({ it }) => it.id));
const accessBefore = byLayout((items) => (narrowed(items) ? accessFor(items, true) : accessWide(items)));
// Grille des clients pour la disposition en place.
export const walkGrid = (items) => buildGrid(items, { frames: narrowed(items) });
// Accessibilité des clients : le nouveau poste et tous les existants restent atteignables depuis la porte, la file aussi. Un poste déjà coupé (vieille
// partie) ne bloque pas les autres poses.
function visitorIssue(probeItems, items) {
  const opts = { frames: narrowed(items) }; const grid = buildGrid(probeItems, opts); const known = cutBefore(items);
  const cut = unreached(probeItems, grid).find(({ it }) => !known.includes(it.id));
  if (cut) return no('unreachable', cut.it.id === NEW ? `Personne ne pourrait atteindre ${cut.def.name} : aucun chemin jusqu’au poste.` : `Cette pose couperait l’accès à ${cut.def.name}.`, { with: cut.it.id });
  return queueIssue(items, probeItems, grid, opts);
}
// Accès du joueur : une pose ne coupe pas un point d'appui encore atteint depuis le point d'apparition, et ne l'enferme pas dans un coin.
function playerAccessIssue(items, probeItems, player) {
  const before = accessBefore(items); const after = accessFor(probeItems, narrowed(items));
  const lost = PLAYER_ACCESS.find((a, i) => before.access[i] && !after.access[i]);
  if (lost) return no('player_access', `Cette pose couperait ton accès ${lost.name}.`, { with: lost.id });
  return player && nearReached(before.seen, player) && !nearReached(after.seen, player) ? no('player', 'Tu serais enfermé derrière : pose-la depuis l’autre côté.') : null;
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
  const fp = footprint(def, x, z, rot);
  const player = opts?.player; const onPlayer = player && !def.walkable && circleHitsBox(player, PLAYER_R, fp) ? no('player', 'Tu es juste à cet endroit : recule un peu pour poser ici.') : null;
  const done = { ok: true, footprint: fp, zone: useZone(def, x, z, rot), access: accessPoint(def, x, z, rot) };
  if (atHome(state, ignoreId, x, z, rot, items)) return onPlayer ?? done;
  if (!inside(fp)) return no('outside', 'Ça dépasse du local.');
  const issue = overlapIssue(fp, items) ?? depthIssue(def, fp, items) ?? onPlayer ?? personIssue(state, def, fp) ?? roomIssue(def, x, z, rot, fp, items);
  if (issue) return issue;
  const probeItems = [...items, { id: NEW, def: defId, x, z, rot, stored: false }];
  return visitorIssue(probeItems, items) ?? (def.walkable ? null : playerAccessIssue(items, probeItems, player)) ?? done;
}

// --- Plan seul et disposition posée (chargement d'une sauvegarde d'avant le plan actuel : sim/relayout.js) -----------------
// Défaut d'une pose vis-à-vis du plan seul, sans les autres machines : murs extérieurs, comptoir, pièces du personnel, porte,
// zone d'usage. Une pose qu'un ancien plan acceptait peut être refusée par le plan actuel. Une machine plus large que son châssis a pu être posée
// quand lui seul comptait : c'est lui qu'on juge ici, jamais pour une nouvelle pose. Un marquage au sol pouvait passer sous le comptoir : il y reste.
export function planIssue(defId, x, z, rot) {
  if (!Object.hasOwn(DEFS, defId)) return no('unknown', 'Référence inconnue.');
  const def = framed(DEFS[defId]); const fp = footprint(def, x, z, rot);
  if (!inside(fp)) return no('outside', 'Ça dépasse du local.');
  return (def.walkable ? staffIssue(fp) : overlapIssue(fp, [])) ?? roomIssue(def, x, z, rot, fp, []);
}
// Premier poste posé injoignable depuis la porte ({ code: 'unreachable', with }) ou null.
export function stationIssue(items) { const [cut] = unreached(items, walkGrid(items)); return cut ? no('unreachable', `Personne ne peut atteindre ${cut.def.name}.`, { with: cut.it.id }) : null; }
// Places de la file au comptoir libres et atteintes depuis la porte, dans l'ordre de la file.
export const queueReach = (items) => spotsFree(items, { frames: narrowed(items) });
