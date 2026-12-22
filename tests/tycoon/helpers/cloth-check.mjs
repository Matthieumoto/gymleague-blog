// Contrôles de la surface affichée d'un tissu (ui/cloth/surface.js), pour les tests : enfoncement dans les formes et triangles
// de couches différentes qui se coupent. Calculs exacts et lents : jamais dans le jeu.
const CELL = 0.03;            // m : côté des cases de la grille de recherche
const NEIGHBOURS = 3;         // deux triangles à moins de trois mailles affichées l'un de l'autre sont la même couche

// Enfoncement le plus fort d'un sommet affiché dans une des formes (m, négatif quand il est dedans).
export function deepest(surface, shapes, distanceTo) {
  const q = surface.position; let worst = Infinity;
  for (let a = 0; a < q.length; a += 3) for (const s of shapes) worst = Math.min(worst, distanceTo(s, q[a], q[a + 1], q[a + 2]));
  return worst;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function cuts(a, b, [A, B, C]) {
  const n = cross(sub(B, A), sub(C, A)); const da = dot(n, sub(a, A)); const db = dot(n, sub(b, A)); if (da * db >= 0) return false;
  const u = da / (da - db); const x = a.map((v, c) => v + (b[c] - v) * u);
  return [[A, B], [B, C], [C, A]].every(([p, q]) => dot(n, cross(sub(q, p), sub(x, p))) > 0);
}

// Part des triangles affichés coupés par une autre couche du tissu (0 à 1).
export function crossedShare({ position, index, fx }) {
  const point = (i) => [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]]; const count = index.length / 3;
  const tris = Array.from({ length: count }, (_, t) => { const ids = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]]; return { ids, p: ids.map(point), i: ids[0] % fx, j: Math.floor(ids[0] / fx) }; });
  const grid = new Map();
  tris.forEach(({ p }, t) => {
    const lo = [0, 1, 2].map((c) => Math.floor(Math.min(...p.map((v) => v[c])) / CELL)); const hi = [0, 1, 2].map((c) => Math.floor(Math.max(...p.map((v) => v[c])) / CELL));
    for (let x = lo[0]; x <= hi[0]; x += 1) for (let y = lo[1]; y <= hi[1]; y += 1) for (let z = lo[2]; z <= hi[2]; z += 1) { const k = `${x},${y},${z}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t); }
  });
  const hit = new Set();
  for (const list of grid.values()) for (let u = 0; u < list.length; u += 1) for (let v = u + 1; v < list.length; v += 1) {
    const a = tris[list[u]]; const b = tris[list[v]];
    if ((Math.abs(a.i - b.i) < NEIGHBOURS && Math.abs(a.j - b.j) < NEIGHBOURS) || (hit.has(list[u]) && hit.has(list[v]))) continue;
    if ([0, 1, 2].some((e) => cuts(a.p[e], a.p[(e + 1) % 3], b.p) || cuts(b.p[e], b.p[(e + 1) % 3], a.p))) { hit.add(list[u]); hit.add(list[v]); }
  }
  return hit.size / count;
}
