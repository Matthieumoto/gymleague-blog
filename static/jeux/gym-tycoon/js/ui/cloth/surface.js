// Surface affichée du tissu (module pur) : la maille simulée, trop grosse pour l'œil, est affinée par des courbes cubiques
// (entre Catmull-Rom, qui passe par les points, et B-spline, qui les adoucit) et reçoit ses normales. Bords : la courbe
// passe par les coins et suit l'ourlet sans facette. Tout est écrit dans des tableaux créés une fois.
const SOFT = 0.8;                  // 0 : passe par chaque point ; 1 : le plus lisse
const TAPS = 4;
const CAVITY = 3.4;               // creux affiché plein à partir d'un pli de quelques centimètres de rayon

function weights(t) {
  const t2 = t * t; const t3 = t2 * t;
  const cr = [-0.5 * t + t2 - 0.5 * t3, 1 - 2.5 * t2 + 1.5 * t3, 0.5 * t + 2 * t2 - 1.5 * t3, -0.5 * t2 + 0.5 * t3];
  const bs = [((1 - t) ** 3) / 6, (3 * t3 - 6 * t2 + 4) / 6, (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, t3 / 6];
  return cr.map((v, k) => v * (1 - SOFT) + bs[k] * SOFT);
}
// Pour chaque point fin d'un axe : premier point grossier voisin (rangée -1 rangée en 0) et ses quatre poids.
function axis(n, factor) {
  const f = (n - 1) * factor + 1; const first = new Int32Array(f); const w = new Float64Array(f * TAPS);
  for (let k = 0; k < f; k += 1) { const c = Math.min(n - 2, Math.floor(k / factor)); first[k] = c; w.set(weights(k / factor - c), k * TAPS); }
  return { f, first, w };
}

// step : un point affiché sur step (version légère, vue de loin).
function buildIndex(fx, fz, step = 1) {
  const out = new (fx * fz > 65535 ? Uint32Array : Uint16Array)(((fx - 1) / step) * ((fz - 1) / step) * 6); const down = fx * step;
  for (let j = 0, k = 0; j < fz - 1; j += step) for (let i = 0; i < fx - 1; i += step, k += 6) { const a = j * fx + i; out.set([a, a + down, a + step, a + step, a + down, a + down + step], k); }
  return out;
}
function buildUv(fx, fz) {
  const out = new Float32Array(fx * fz * 2);
  for (let j = 0, k = 0; j < fz; j += 1) for (let i = 0; i < fx; i += 1, k += 2) { out[k] = i / (fx - 1); out[k + 1] = 1 - j / (fz - 1); }
  return out;
}

export function createSurface(nx, nz, factor = 2) {
  if (!(nx > 1 && nz > 1 && Number.isInteger(factor) && factor >= 1)) throw new RangeError('Maille de surface invalide.');
  const X = axis(nx, factor); const Z = axis(nz, factor); const fx = X.f; const fz = Z.f; const count = fx * fz;
  const line = new Float64Array((nx + 2) * 3); const wide = new Float64Array(fx * (nz + 2) * 3); const W = fx * 3;
  const position = new Float32Array(count * 3); const normal = new Float32Array(count * 3); const cavity = new Float32Array(count);
  const reach = CAVITY * factor;

  // Rangées affinées selon x, rangées dans wide à partir de la ligne 1 (0 et nz + 1 : prolongement des bords).
  function alongX(p) {
    const end = (nx + 1) * 3; const { first, w } = X;
    for (let j = 0; j < nz; j += 1) {
      const base = j * nx * 3; const out = (j + 1) * W;
      for (let k = 0; k < nx * 3; k += 1) line[k + 3] = p[base + k];
      for (let c = 0; c < 3; c += 1) { line[c] = 2 * line[3 + c] - line[6 + c]; line[end + c] = 2 * line[end - 3 + c] - line[end - 6 + c]; }
      for (let i = 0; i < fx; i += 1) {
        const a = first[i] * 3; const t = i * TAPS; const w0 = w[t]; const w1 = w[t + 1]; const w2 = w[t + 2]; const w3 = w[t + 3]; const o = out + i * 3;
        wide[o] = line[a] * w0 + line[a + 3] * w1 + line[a + 6] * w2 + line[a + 9] * w3;
        wide[o + 1] = line[a + 1] * w0 + line[a + 4] * w1 + line[a + 7] * w2 + line[a + 10] * w3;
        wide[o + 2] = line[a + 2] * w0 + line[a + 5] * w1 + line[a + 8] * w2 + line[a + 11] * w3;
      }
    }
    const last = nz * W;
    for (let k = 0; k < W; k += 1) { wide[k] = 2 * wide[W + k] - wide[2 * W + k]; wide[last + W + k] = 2 * wide[last + k] - wide[last - W + k]; }
  }
  function alongZ() {
    const { first, w } = Z;
    for (let j = 0; j < fz; j += 1) {
      const a = first[j] * W; const t = j * TAPS; const w0 = w[t]; const w1 = w[t + 1]; const w2 = w[t + 2]; const w3 = w[t + 3]; const o = j * W;
      for (let k = 0; k < W; k += 1) position[o + k] = wide[a + k] * w0 + wide[a + W + k] * w1 + wide[a + 2 * W + k] * w2 + wide[a + 3 * W + k] * w3;
    }
  }
  function computeNormals() {
    for (let j = 0, a = 0; j < fz; j += 1) {
      const up = j > 0 ? -W : 0; const down = j < fz - 1 ? W : 0;
      for (let i = 0; i < fx; i += 1, a += 3) {
        const l = i > 0 ? a - 3 : a; const r = i < fx - 1 ? a + 3 : a; const u = a + up; const d = a + down;
        const ax = position[r] - position[l]; const ay = position[r + 1] - position[l + 1]; const az = position[r + 2] - position[l + 2];
        const bx = position[d] - position[u]; const by = position[d + 1] - position[u + 1]; const bz = position[d + 2] - position[u + 2];
        const x = by * az - bz * ay; const y = bz * ax - bx * az; const z = bx * ay - by * ax;
        const k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
        const n0 = x * k; const n1 = y * k; const n2 = z * k; normal[a] = n0; normal[a + 1] = n1; normal[a + 2] = n2;
        // Creux (positif) ou bosse (négatif) vus de l'endroit : écart entre les voisins et le point, le long de la normale.
        const span = Math.sqrt(ax * ax + ay * ay + az * az) + Math.sqrt(bx * bx + by * by + bz * bz) || 1;
        cavity[a / 3] = (((position[l] + position[r] + position[u] + position[d]) - 4 * position[a]) * n0 + ((position[l + 1] + position[r + 1] + position[u + 1] + position[d + 1]) - 4 * position[a + 1]) * n1
          + ((position[l + 2] + position[r + 2] + position[u + 2] + position[d + 2]) - 4 * position[a + 2]) * n2) * reach / span;
      }
    }
  }
  return {
    fx, fz, count, position, normal, cavity, uv: buildUv(fx, fz), index: buildIndex(fx, fz), coarse: buildIndex(fx, fz, factor),
    // p : positions simulées (nx × nz points). Écrit position, normal et cavity (creux des plis, pour les ombrer).
    update(p) { alongX(p); alongZ(); computeNormals(); },
  };
}
