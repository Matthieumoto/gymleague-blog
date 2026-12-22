// Trajets d'un client que la simulation ne fait pas : faire le tour de sa machine avant de s'y installer, en descendre, puis rejoindre la
// place donnée par la simulation en suivant ses pas. Un guide avance sur une suite de points ; le corps le suit (people-path.js). Partie pure.
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Avance le guide de `step` mètres. route : { x, z, points } ; renvoie la suite, figée.
export function guideAlong({ x, z, points }, step) {
  let at = { x, z }; let left = step; let i = 0;
  while (i < points.length && left > 0) { const d = near(at, points[i]); if (d <= left) { at = { x: points[i].x, z: points[i].z }; left -= d; i += 1; } else { const k = left / d; at = { x: at.x + (points[i].x - at.x) * k, z: at.z + (points[i].z - at.z) * k }; left = 0; } }
  return Object.freeze({ x: at.x, z: at.z, points: Object.freeze(points.slice(i)) });
}
// Longueur qui reste à faire.
export const lengthOf = ({ x, z, points }) => points.reduce(([sum, p], q) => [sum + near(p, q), q], [0, { x, z }])[0];
