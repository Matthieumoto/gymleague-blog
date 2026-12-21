// Coordonnées de texture à l'échelle réelle et ombrage des angles : calculs purs sur des tableaux de nombres (aucun Three.js).
// Convention de tout le jeu, modèles .glb compris : 1 unité d'UV = 1 carreau de la matière. La répétition reste donc à (1, 1),
// et une seule matière sert à tous les objets.

// Projette chaque triangle sur le plan le plus proche de sa normale. positions : x, y, z par sommet, sans index.
// tile : mètres par carreau. turn : tourne le motif d'un quart de tour (fil du bois, lames). offset : décale le motif (carreaux).
export function projectUv(positions, tile, { turn = false, offset = [0, 0] } = {}) {
  const uv = new Float32Array((positions.length / 3) * 2);
  for (let i = 0; i < positions.length; i += 9) {
    const p = (k, a) => positions[i + k * 3 + a];
    const e = [0, 1, 2].map((a) => p(1, a) - p(0, a)); const f = [0, 1, 2].map((a) => p(2, a) - p(0, a));
    const nx = Math.abs(e[1] * f[2] - e[2] * f[1]); const ny = Math.abs(e[2] * f[0] - e[0] * f[2]); const nz = Math.abs(e[0] * f[1] - e[1] * f[0]);
    for (let k = 0; k < 3; k += 1) {
      const [x, y, z] = [p(k, 0), p(k, 1), p(k, 2)];
      const [u, v] = ny >= nx && ny >= nz ? [x, -z] : nx >= nz ? [-z, y] : [x, y];
      const at = ((i / 3) + k) * 2;
      uv[at] = (turn ? v : u) / tile + offset[0]; uv[at + 1] = (turn ? -u : v) / tile + offset[1];
    }
  }
  return uv;
}

const CORNER_DEPTH = 0.42;  // part de lumière perdue au creux d'un angle
const CORNER_REACH = 0.42;  // m : distance à laquelle l'ombre s'efface
// Ombre douce d'un angle de pièce : distances (m) aux parois voisines → facteur de lumière, 1 = pleine lumière.
export const cornerShade = (distances) => distances.reduce((k, d) => k * (1 - CORNER_DEPTH * Math.exp(-Math.max(0, d) / CORNER_REACH)), 1);
