// Noyau numérique du tissu : liens de distance, longueur maximale depuis la main, contacts du tissu avec lui-même.
// Fonctions pures sur des tableaux typés fournis par l'appelant (aucune allocation) : elles tournent des dizaines de milliers
// de fois par image. p : positions (x, y, z à la suite), q : positions au début du sous-pas, w : poids (0 = tenu).
const TINY = 1e-12;

// Relâche une grille de liens entre a et a + off (indices de points). pull : part corrigée quand le lien est trop long,
// push : quand il est trop court (le tissu plisse au lieu de résister, donc push est faible). start, si, ni, sj, nj décrivent
// la grille parcourue ; des pas négatifs la parcourent à l'envers (un sous-pas sur deux, pour rester symétrique).
export function solveLinks(p, w, start, si, ni, sj, nj, off, rest, pull, push) {
  const rest2 = rest * rest; const o3 = off * 3;
  for (let j = 0, row = start; j < nj; j += 1, row += sj) {
    for (let i = 0, a = row; i < ni; i += 1, a += si) {
      const A = a * 3; const B = A + o3;
      const dx = p[B] - p[A]; const dy = p[B + 1] - p[A + 1]; const dz = p[B + 2] - p[A + 2];
      const l2 = dx * dx + dy * dy + dz * dz;
      const k = l2 > rest2 ? pull : push;
      if (k === 0 || l2 < TINY) continue;
      const wa = w[a]; const wb = w[a + off]; const sum = wa + wb;
      if (sum === 0) continue;
      const l = Math.sqrt(l2); const f = (k * (l - rest)) / (l * sum);
      const fa = f * wa; const fb = f * wb;
      p[A] += dx * fa; p[A + 1] += dy * fa; p[A + 2] += dz * fa;
      p[B] -= dx * fb; p[B + 1] -= dy * fb; p[B + 2] -= dz * fb;
    }
  }
}

// Aucun point plus loin de la main (hx, hy, hz) que sa longueur de tissu (× reel quand la main en ramasse) :
// la tension traverse le drap sans l'étirer.
export function solveLeash(p, w, leash, n, hx, hy, hz, reel = 1) {
  for (let i = 0, a = 0; i < n; i += 1, a += 3) {
    const dx = p[a] - hx; const dy = p[a + 1] - hy; const dz = p[a + 2] - hz;
    const d2 = dx * dx + dy * dy + dz * dz; const L = leash[i] * reel;
    if (d2 <= L * L || w[i] === 0) continue;
    const k = L / Math.sqrt(d2);
    p[a] = hx + dx * k; p[a + 1] = hy + dy * k; p[a + 2] = hz + dz * k;
  }
}

// Deux couches de tissu restent à dist l'une de l'autre et se freinent (grip : part du glissement relatif perdue).
export function solvePairs(p, q, w, pairs, count, dist, grip) {
  const d2max = dist * dist;
  for (let k = 0; k < count; k += 2) {
    const i = pairs[k]; const j = pairs[k + 1]; const A = i * 3; const B = j * 3;
    const dx = p[B] - p[A]; const dy = p[B + 1] - p[A + 1]; const dz = p[B + 2] - p[A + 2];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= d2max || d2 < TINY) continue;
    const wa = w[i]; const wb = w[j]; const sum = wa + wb; if (sum === 0) continue;
    const d = Math.sqrt(d2); const f = (0.5 * (dist - d)) / (d * sum);
    const vx = (p[B] - q[B] - p[A] + q[A]) * grip; const vy = (p[B + 1] - q[B + 1] - p[A + 1] + q[A + 1]) * grip; const vz = (p[B + 2] - q[B + 2] - p[A + 2] + q[A + 2]) * grip;
    p[A] -= (dx * f - vx) * wa; p[A + 1] -= (dy * f - vy) * wa; p[A + 2] -= (dz * f - vz) * wa;
    p[B] += (dx * f - vx) * wb; p[B + 1] += (dy * f - vy) * wb; p[B + 2] += (dz * f - vz) * wb;
  }
}

// Grille hachée des points : trouve les couples proches (moins de reach). Les cases voisines selon z se suivent dans la table,
// et chaque couple de cases n'est regardé que d'un côté : cinq plages à lire par point. Tableaux de travail créés une fois.
const ROWS = Object.freeze([[0, 0], [1, -1], [1, 0], [1, 1], [0, 1]]);
const ROW_X = 92837111; const ROW_Y = 689287499;
export function createPairFinder(n, maxPairs) {
  const size = 2 ** Math.ceil(Math.log2(2 * n)); const mask = size - 1;
  const start = new Int32Array(size + 1); const items = new Int32Array(n); const cells = new Int32Array(n * 3); const keys = new Int32Array(n);
  const pairs = new Int32Array(maxPairs * 2); const cap = pairs.length; let out = 0; let r2 = 0;
  // Points des entrées e0 à e1 (exclue) assez proches du point i ; after : ne garder que les indices plus grands.
  function scan(p, i, e0, e1, after) {
    const a = i * 3; const x = p[a]; const y = p[a + 1]; const z = p[a + 2];
    for (let e = e0; e < e1; e += 1) {
      const j = items[e]; if (after && j <= i) continue;
      const b = j * 3; const dx = p[b] - x; const dy = p[b + 1] - y; const dz = p[b + 2] - z;
      if (dx * dx + dy * dy + dz * dz < r2 && j !== i && out < cap) { pairs[out] = i; pairs[out + 1] = j; out += 2; }
    }
  }
  function sort(p, inv) {
    start.fill(0);
    for (let i = 0, a = 0; i < n; i += 1, a += 3) {
      const x = Math.floor(p[a] * inv); const y = Math.floor(p[a + 1] * inv); const z = Math.floor(p[a + 2] * inv);
      cells[a] = x; cells[a + 1] = y; cells[a + 2] = z;
      const k = (Math.imul(x, ROW_X) + Math.imul(y, ROW_Y) + z) & mask; keys[i] = k; start[k] += 1;
    }
    for (let k = 0, sum = 0; k <= size; k += 1) { sum += start[k]; start[k] = sum; }
    for (let i = n - 1; i >= 0; i -= 1) { const k = keys[i]; start[k] -= 1; items[start[k]] = i; }
  }
  return {
    pairs,
    // Renvoie le nombre d'entiers écrits dans pairs (deux par couple).
    find(p, reach) {
      out = 0; r2 = reach * reach; sort(p, 1 / reach);
      for (let i = 0, a = 0; i < n; i += 1, a += 3) for (let r = 0; r < ROWS.length; r += 1) {
        const k = (Math.imul(cells[a] + ROWS[r][0], ROW_X) + Math.imul(cells[a + 1] + ROWS[r][1], ROW_Y) + cells[a + 2] - 1) & mask;
        if (k + 2 <= mask) scan(p, i, start[k], start[k + 3], r === 0);
        else for (let c = 0; c < 3; c += 1) { const m = (k + c) & mask; scan(p, i, start[m], start[m + 1], r === 0); }   // fin de table
      }
      return out;
    },
  };
}
