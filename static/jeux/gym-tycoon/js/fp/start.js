// Départ du joueur : pendant le tutoriel et en fin de soirée, il apparaît face aux flèches, la balise dans le champ. Cible trop
// proche du point d'apparition (le rideau, à lever ou à baisser) : il recule dans la salle pour voir la file de chevrons. Fonction
// pure, sans coordonnée : tout vient de la cible (fp/guide.js) et du chemin du joueur (sim/playerpath.js).
import { pathTrack } from './guide.js';

export const START = Object.freeze({
  far: 4.2,                          // m de marche : assez loin, le joueur reste au point d'apparition
  reach: Object.freeze([4, 4.4, 3.6]),              // m : recul essayé, dans cet ordre
  turns: Object.freeze([-60, -45, -30, -15, 0, 15, 30, 45, 60]),      // degrés autour de la face de la cible
  lead: 2.6,                         // m : le regard vise le chemin à cette distance
  tilt: -0.2,                        // rad : regard un peu baissé, vers le sol
});
const NEAR = 1e-6;
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const lengthOf = (from, points) => pathTrack([from, ...points])?.total ?? 0;

// Places en ligne droite devant la cible, les plus proches de l'entrée d'abord.
function backSpot(spawn, { point, stand }, path) {
  const l = dist(stand, point) || 1; const nx = (stand.x - point.x) / l; const nz = (stand.z - point.z) / l;
  for (const r of START.reach) {
    const spots = START.turns.map((deg) => { const a = (deg * Math.PI) / 180; const c = Math.cos(a); const s = Math.sin(a); return { x: stand.x + r * (nx * c - nz * s), z: stand.z + r * (nx * s + nz * c) }; })
      .filter((p) => { const to = path(spawn, p); return Boolean(to?.length) && dist(to.at(-1), p) < NEAR && path(p, stand)?.length === 1; });
    if (spots.length) return spots.reduce((a, b) => (dist(a, spawn) <= dist(b, spawn) ? a : b));
  }
  return null;
}

// spawn : { x, z, yaw } ; target : fp/guide.js guideNow().target, ou null ; path(de, à) → points ou null. Renvoie { x, z, yaw, pitch }.
export function startPose({ spawn, target = null, path }) {
  const still = Object.freeze({ x: spawn.x, z: spawn.z, yaw: finite(spawn.yaw) ? spawn.yaw : 0, pitch: 0 });
  const direct = target && path(spawn, target.stand); if (!direct?.length) return still;
  const from = lengthOf(spawn, direct) >= START.far ? spawn : backSpot(spawn, target, path) ?? spawn;
  const track = pathTrack([{ x: from.x, z: from.z }, ...path(from, target.stand)]); if (!track) return still;
  const d = Math.min(START.lead, track.total); const s = track.segs.findLast((g) => d >= g.d); const t = d - s.d;
  return Object.freeze({ x: from.x, z: from.z, yaw: Math.atan2(s.x + s.ux * t - from.x, s.z + s.uz * t - from.z), pitch: START.tilt });
}
