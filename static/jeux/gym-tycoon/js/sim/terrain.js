// Le terrain : de quoi la salle est faite, d'après state.terrain = { v, lots: [identifiants, dans l'ordre d'achat], murs: [[axe, x, z, type]] }, absent tant
// que rien n'est acheté. siteOf(state) rend un « site » que la géométrie lit : parcelles, contour, murs, taille de la grille. Sans terrain, c'est toujours
// BASE, la salle d'origine. Fonctions pures, aucun DOM.
import { CFG } from '../data/config.js';
import { LOTS, OPENING, WALL } from '../data/terrain.js';
import { ROOM } from './plan.js';

const F = Object.freeze;
const EPS = 1e-6;
const OUT = 1;                       // m : épaisseur des boîtes qui ferment le contour
const box = (id, x0, x1, z0, z1, extra = {}) => F({ id, x0, x1, z0, z1, ...extra });
const BASE_LOT = box('base', 0, ROOM.w, 0, ROOM.d);
const cells = (m) => Math.round(m / CFG.grid);

export const BASE = F({
  key: '', lots: F([BASE_LOT]), w: ROOM.w, d: ROOM.d, cols: cells(ROOM.w), rows: cells(ROOM.d), walls: F([]),
  // La façade est fermée pour le joueur.
  exterior: F([box('wall_left', -1, 0, -1, ROOM.d + 1), box('wall_right', ROOM.w, ROOM.w + 1, -1, ROOM.d + 1), box('facade', -1, ROOM.w + 1, -1, 0), box('wall_back', -1, ROOM.w + 1, ROOM.d, ROOM.d + 1)]),
});

// --- Contour ---------------------------------------------------------------------------------------------------------------------
// Ce qui reste de [from, to] une fois les intervalles retirés.
const minus = (from, to, cuts) => cuts.reduce((left, [a, b]) => left.flatMap(([s, e]) => [[s, Math.min(e, a)], [Math.max(s, b), e]].filter(([p, q]) => q - p > EPS)), [[from, to]]);
const SIDES = F([
  F({ id: 'left', axis: 'x', at: 'x0', far: 'x1', sign: -1 }), F({ id: 'right', axis: 'x', at: 'x1', far: 'x0', sign: 1 }),
  F({ id: 'front', axis: 'z', at: 'z0', far: 'z1', sign: -1 }), F({ id: 'back', axis: 'z', at: 'z1', far: 'z0', sign: 1 }),
]);
// Faces extérieures : [{ lot, side, axis, sign, at, from, to }], là où aucune autre parcelle ne touche.
export function outline(lots) {
  return lots.flatMap((lot) => SIDES.flatMap((s) => {
    const [a, b] = s.axis === 'x' ? ['z0', 'z1'] : ['x0', 'x1']; const cuts = lots.filter((o) => o !== lot && Math.abs(o[s.far] - lot[s.at]) < EPS).map((o) => [o[a], o[b]]);
    return minus(lot[a], lot[b], cuts).map(([from, to]) => F({ lot: lot.id, side: s.id, axis: s.axis, sign: s.sign, at: lot[s.at], from, to }));
  }));
}
function outer({ lot, side, axis, sign, at, from, to }) {
  const [a, b] = sign < 0 ? [at - OUT, at] : [at, at + OUT]; const id = `${lot}_${side}`;
  return axis === 'x' ? box(id, a, b, from, to) : box(id, from, to, a, b);
}

// --- Murs ------------------------------------------------------------------------------------------------------------------------
// Boîtes d'un segment posé : un mur plein, ou le linteau de la porte. door : le passage laissé libre.
export function segmentBox([axis, x, z, kind]) {
  const half = WALL.thick / 2; const id = `mur:${axis}:${x}:${z}`; const door = WALL.kinds[kind] === 'door'; const extra = { name: door ? 'la porte' : 'le mur', y0: door ? WALL.door : 0, y1: ROOM.h, kind: WALL.kinds[kind] };
  return axis === 0 ? box(id, x, x + 1, z - half, z + half, extra) : box(id, x - half, x + half, z, z + 1, extra);
}
const jamb = (id, z0, z1, y0 = 0) => box(id, OPENING.x, OPENING.x + WALL.thick, z0, z1, { name: 'l’ancien mur', y0, y1: ROOM.h });
const JAMBS = F([jamb('jamb_front', 0, OPENING.z0), jamb('jamb_back', OPENING.z1, ROOM.d), jamb('jamb_top', OPENING.z0, OPENING.z1, OPENING.y0)]);

function build({ lots: ids, murs }) {
  const lots = F([BASE_LOT, ...ids.map((id) => LOTS[id])]); const w = Math.max(...lots.map((l) => l.x1)); const d = Math.max(...lots.map((l) => l.z1));
  return F({ key: `${ids.join(',')}/${murs.map((m) => m.join(',')).join(';')}#`, lots, w, d, cols: cells(w), rows: cells(d), walls: F([...(ids.length ? JAMBS : []), ...murs.map(segmentBox)]), exterior: F(outline(lots).map(outer)) });
}
// Un achat ou un mur remplace le bloc terrain, jamais il ne le modifie : le site d'un bloc est calculé une fois.
const sites = new WeakMap();
export function siteOf(state) {
  const { terrain } = state; if (!terrain) return BASE;
  if (!sites.has(terrain)) sites.set(terrain, build(terrain));
  return sites.get(terrain);
}

// --- Dedans ----------------------------------------------------------------------------------------------------------------------
export const lotAt = (site, x, z) => site.lots.find((l) => x >= l.x0 && x < l.x1 && z >= l.z0 && z < l.z1) ?? null;
// Lu une fois par site, un site ne change jamais : cases de la grille dans une parcelle (1) ou non (0), et murs qui arrêtent quelqu'un debout.
const once = (read) => { const kept = new WeakMap(); return (site) => { if (!kept.has(site)) kept.set(site, read(site)); return kept.get(site); }; };
export const cellsInside = once(({ lots, cols, rows }) => { const inside = new Uint8Array(cols * rows); for (const l of lots) for (let r = cells(l.z0); r < cells(l.z1); r += 1) inside.fill(1, r * cols + cells(l.x0), r * cols + cells(l.x1)); return inside; });
export const lowWalls = once((site) => F(site.walls.filter((w) => w.y0 < CFG.player.height)));
const shared = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0));
// Une boîte tient dans la salle, à cheval sur deux parcelles ou non.
export function insideSite(site, r) {
  if (site === BASE) return r.x0 >= -EPS && r.z0 >= -EPS && r.x1 <= ROOM.w + EPS && r.z1 <= ROOM.d + EPS;
  return shared(r, { x0: -Infinity, x1: Infinity, z0: -Infinity, z1: Infinity }) - site.lots.reduce((sum, l) => sum + shared(r, l), 0) < 1e-4;
}
