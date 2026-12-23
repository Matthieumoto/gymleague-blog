// Machine rendue à sa place alors que le joueur s'y tient (déplacement annulé) : où le mettre. Fonction pure ; la position du joueur reste hors sauvegarde.
import { PLAYER_SPAWN, circleHitsBox, reachableCells } from './geometry.js';
import { findPlayerPath, pathLength } from './playerpath.js';
import { PLAYER } from './player.js';

const TOUCH = 0.01;                  // m : frôler un bord n'est pas être dedans

// before, after : grilles du joueur (playerGrid) sans la machine, puis avec elle. Renvoie la case libre la plus proche à pied, d'où l'on rejoint
// l'entrée : jamais derrière un mur. null si rien ne gêne le joueur.
export function standClear(pos, { before, after }) {
  if (!after.solids.some((b) => circleHitsBox(pos, PLAYER.radius - TOUCH, b))) return null;
  const seen = reachableCells(after, PLAYER_SPAWN); const known = seen.some(Boolean); const { cell, cols } = after;
  const free = [...after.blocked.keys()].filter((i) => (known ? seen[i] : !after.blocked[i]))
    .map((i) => { const x = ((i % cols) + 0.5) * cell; const z = (Math.floor(i / cols) + 0.5) * cell; return { x, z, far: Math.hypot(x - pos.x, z - pos.z) }; }).sort((a, b) => a.far - b.far);
  let best = null;
  for (const c of free) {
    if (best && c.far >= best.walk) break; const path = findPlayerPath(before, pos, c); if (!path) continue;
    const walk = pathLength(pos, path); if (!best || walk < best.walk) best = { x: c.x, z: c.z, walk };
  }
  const to = best ?? free[0]; return to ? Object.freeze({ x: to.x, z: to.z }) : null;
}
