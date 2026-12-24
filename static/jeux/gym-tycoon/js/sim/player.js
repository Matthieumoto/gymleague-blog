// Joueur en première personne : un cercle au sol qui glisse le long des solides. Module pur (aucun DOM, aucun Three.js,
// aucun temps réel) : l'appelant fournit le déplacement voulu pour l'image, la fonction renvoie la position atteinte.
// La position du joueur reste hors sauvegarde (décision 1).
import { CFG } from '../data/config.js';
import { circleHitsBox, playerBlockers, layoutKey } from './geometry.js';
import { BASE } from './terrain.js';

export const PLAYER = CFG.player;
export const SUBSTEP = PLAYER.radius / 2;        // aucun sous-pas plus long que la moitié du rayon : pas de traversée possible
const RESOLVE_PASSES = 4;                         // passes de dégagement par sous-pas (coins rentrants)
const PEN_TOLERANCE = 1e-9;
const SOLIDS_CACHE_MAX = 8;
export const APART = 0.45;                        // m : du centre du joueur à celui d'une personne debout

// Solides du joueur pour une disposition, en cache par clé de disposition (même disposition : même tableau).
const solidsCache = new Map();
export function playerSolids(items, site = BASE) {
  const key = site.key + layoutKey(items);
  if (!solidsCache.has(key)) {
    if (solidsCache.size >= SOLIDS_CACHE_MAX) solidsCache.clear();
    solidsCache.set(key, Object.freeze(playerBlockers(items, { site })));
  }
  return solidsCache.get(key);
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// Pénétration du cercle dans une boîte (null si aucune), et position dégagée de cette boîte. solids : où ne pas ressortir.
function pushOut(p, b, r, solids = []) {
  const qx = clamp(p.x, b.x0, b.x1); const qz = clamp(p.z, b.z0, b.z1);
  const dx = p.x - qx; const dz = p.z - qz; const d = Math.hypot(dx, dz);
  if (d >= r) return null;
  if (d > 0) return { x: qx + (dx / d) * r, z: qz + (dz / d) * r, pen: r - d };
  // Centre dans la boîte : sortie par la face la plus proche qui donne sur du libre, jamais dans le mur ou la machine d'à côté s'il y a mieux.
  const exits = [[p.x - b.x0, -1, 0], [b.x1 - p.x, 1, 0], [p.z - b.z0, 0, -1], [b.z1 - p.z, 0, 1]].sort((e, f) => e[0] - f[0]).map(([depth, ex, ez]) => ({ x: p.x + ex * (depth + r), z: p.z + ez * (depth + r), pen: depth + r }));
  const clear = (radius) => exits.find((e) => !solids.some((s) => s !== b && circleHitsBox(e, radius, s)));
  return clear(r - PEN_TOLERANCE) ?? clear(PEN_TOLERANCE) ?? exits[0];
}
function maxPenetration(p, solids, r) {
  let worst = 0;
  for (const b of solids) { const o = pushOut(p, b, r); if (o && o.pen > worst) worst = o.pen; }
  return worst;
}
function resolve(p, solids, r) {
  let cur = p; let hit = false;
  for (let pass = 0; pass < RESOLVE_PASSES; pass += 1) {
    let moved = false;
    for (const b of solids) {
      const o = pushOut(cur, b, r, solids);
      if (o && o.pen > PEN_TOLERANCE) { cur = { x: o.x, z: o.z }; moved = true; hit = true; }
    }
    if (!moved) break;
  }
  return { p: cur, hit };
}

// Personnes debout ({ x, z }) : on glisse autour. Déjà plus près (elle vient d'arriver sur le joueur) : tout pas qui éloigne reste permis.
const farther = (from, p, people) => people.every((c) => Math.hypot(p.x - c.x, p.z - c.z) >= Math.min(APART, Math.hypot(from.x - c.x, from.z - c.z)) - 1e-6);
function around(from, p, people) {
  return people.reduce((q, c) => {
    const least = Math.min(APART, Math.hypot(from.x - c.x, from.z - c.z)); const d = Math.hypot(q.x - c.x, q.z - c.z); if (d >= least) return q;
    const [ux, uz] = d > 1e-6 ? [(q.x - c.x) / d, (q.z - c.z) / d] : [1, 0]; return { x: c.x + ux * least, z: c.z + uz * least };
  }, p);
}

// Un pas : position + déplacement voulu → position atteinte { x, z, blocked }. Sous-pas, glissement le long des solides,
// jamais de traversée : un sous-pas qui laisserait le joueur plus enfoncé qu'avant est annulé.
export function stepPlayer(pos, delta, solids, { radius = PLAYER.radius, among = [] } = {}) {
  const start = { x: pos.x, z: pos.z };
  const dx = delta?.x; const dz = delta?.z;
  if (!Number.isFinite(dx) || !Number.isFinite(dz)) return { ...start, blocked: false };
  const len = Math.hypot(dx, dz);
  if (len === 0) return { ...start, blocked: false };
  const n = Math.ceil(len / Math.min(SUBSTEP, radius / 2));
  const sx = dx / n; const sz = dz / n;
  let p = start; let blocked = false; let pen = maxPenetration(p, solids, radius);
  for (let i = 0; i < n; i += 1) {
    const { p: next, hit } = resolve(around(p, { x: p.x + sx, z: p.z + sz }, among), solids, radius); if (!farther(p, next, among)) { blocked = true; continue; }
    const nextPen = maxPenetration(next, solids, radius);
    blocked ||= hit;
    if (nextPen > pen + PEN_TOLERANCE) { blocked = true; continue; }
    p = next; pen = nextPen;
  }
  return { x: p.x, z: p.z, blocked };
}
