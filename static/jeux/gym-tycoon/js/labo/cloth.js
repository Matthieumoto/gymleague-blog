// Drap posé sur un volume : petite simulation de tissu, faite une fois au chargement. Calcul pur et déterministe (aucun Three.js).
// Méthode : points reliés par des distances fixes (intégration de Verlet), repoussés hors des boîtes et du sol.

const GRAVITY = 9.81; const DT = 1 / 60; const DAMPING = 0.975; const PASSES = 10;
const SKIN = 0.014;                  // m : écart entre le tissu et ce qu'il couvre
const FLOOR = 0.013;                 // m : le tissu replié garde un peu d'épaisseur
const GRIP = 0.55;                   // frottement sur le volume et au sol
const BEND = 0.12;                   // raideur au pli : tissu souple

function noise(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// Paires de points à garder à distance : [i, j, longueur, raideur]. Trame et chaîne, diagonales, puis un point sur deux.
function springs(columns, rows, sx, sz) {
  const list = []; const at = (c, r) => r * (columns + 1) + c; const add = (c, r, dc, dr, k) => { if (c + dc >= 0 && c + dc <= columns && r + dr <= rows) list.push([at(c, r), at(c + dc, r + dr), Math.hypot(dc * sx, dr * sz), k]); };
  for (let r = 0; r <= rows; r += 1) for (let c = 0; c <= columns; c += 1) { add(c, r, 1, 0, 1); add(c, r, 0, 1, 1); add(c, r, 1, 1, 0.35); add(c, r, -1, 1, 0.35); add(c, r, 2, 0, BEND); add(c, r, 0, 2, BEND); }
  return list;
}

// Sort un point de la boîte par la face d'où il vient (sinon la plus proche) : le tissu ne traverse pas un volume étroit.
// Annule sa vitesse à travers cette face ; renvoie vrai s'il était dedans.
function pushOut(p, last, i, b) {
  const x = p[i]; const y = p[i + 1]; const z = p[i + 2]; const [x0, x1, y1, z0, z1] = [b.x0 - SKIN, b.x1 + SKIN, b.y1 + SKIN, b.z0 - SKIN, b.z1 + SKIN];
  if (x <= x0 || x >= x1 || y >= y1 || z <= z0 || z >= z1 || y < b.y0) return false;
  const came = [last[i] <= x0, last[i] >= x1, last[i + 1] >= y1, last[i + 2] <= z0, last[i + 2] >= z1]; const gaps = [x - x0, x1 - x, y1 - y, z - z0, z1 - z];
  const k = came[2] ? 2 : came.includes(true) ? came.indexOf(true) : gaps.indexOf(Math.min(...gaps)); const axis = [0, 0, 1, 2, 2][k];
  p[i + axis] = [x0, x1, y1, z0, z1][k]; last[i + axis] = p[i + axis];
  return true;
}

// Adoucit les petits plis pincés : chaque point se rapproche de la moyenne de ses voisins.
const SMOOTHING = 3; const SMOOTH = 0.45;
function relax(p, last, columns, rows, boxes) {
  const line = columns + 1;
  for (let n = 0; n < SMOOTHING; n += 1) {
    const from = Float64Array.from(p);
    for (let r = 1; r < rows; r += 1) for (let c = 1; c < columns; c += 1) {
      const i = (r * line + c) * 3; for (let a = 0; a < 3; a += 1) p[i + a] += ((from[i + a - 3] + from[i + a + 3] + from[i + a - line * 3] + from[i + a + line * 3]) / 4 - from[i + a]) * SMOOTH;
      last.set([p[i], p[i + 1], p[i + 2]], i); for (const b of boxes) pushOut(p, last, i, b);
    }
  }
}

// boxes : [{ x0, x1, y0, y1, z0, z1 }] en mètres, drap centré sur (0, 0). Renvoie { positions, uv, index } ; uv en mètres.
export function drape({ width, depth, columns = 60, rows = 56, boxes, steps = 260, seed = 7 }) {
  const n = (columns + 1) * (rows + 1); const p = new Float64Array(n * 3); const last = new Float64Array(n * 3); const uv = new Float32Array(n * 2);
  const rnd = noise(seed); const sx = width / columns; const sz = depth / rows; const top = Math.max(...boxes.map((b) => b.y1)) + SKIN + 0.01;
  for (let r = 0; r <= rows; r += 1) for (let c = 0; c <= columns; c += 1) {
    const k = r * (columns + 1) + c; p.set([c * sx - width / 2, top + rnd() * 0.012, r * sz - depth / 2], k * 3); uv.set([c * sx, r * sz], k * 2);
  }
  last.set(p); const links = springs(columns, rows, sx, sz);
  for (let s = 0; s < steps; s += 1) {
    for (let i = 0; i < p.length; i += 3) for (let a = 0; a < 3; a += 1) { const v = (p[i + a] - last[i + a]) * DAMPING; last[i + a] = p[i + a]; p[i + a] += v - (a === 1 ? GRAVITY * DT * DT : 0); }
    for (let pass = 0; pass < PASSES; pass += 1) {
      for (const [a, b, length, k] of links) {
        const i = a * 3; const j = b * 3; const dx = p[j] - p[i]; const dy = p[j + 1] - p[i + 1]; const dz = p[j + 2] - p[i + 2]; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
        const m = ((d - length) / d) * 0.5 * k; p[i] += dx * m; p[i + 1] += dy * m; p[i + 2] += dz * m; p[j] -= dx * m; p[j + 1] -= dy * m; p[j + 2] -= dz * m;
      }
      for (let i = 0; i < p.length; i += 3) {
        let held = false; for (const b of boxes) held = pushOut(p, last, i, b) || held;
        if (p[i + 1] < FLOOR) { p[i + 1] = FLOOR; held = true; }
        if (held) for (const a of [0, 2]) last[i + a] += (p[i + a] - last[i + a]) * GRIP;
      }
    }
  }
  relax(p, last, columns, rows, boxes);
  const index = [];
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < columns; c += 1) { const a = r * (columns + 1) + c; const b = a + columns + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  return { positions: Float32Array.from(p), uv, index };
}
