// Rénovation, logique pure : masque de saleté recréé d'un pourcentage, durée et seuil du geste qui retire un drap. Aucun DOM, aucun Three.js, aucun
// temps réel. Bruit fixe haché depuis une graine, jamais tiré de state.rng : le masque se recrée à l'identique (décision 3 du plan). Le trait
// de balai ou de chiffon est dans fp/dustmask.js, le maintien de la touche dans fp/hold.js, le seuil de fin d'une zone dans data/renov.js.
// Valeurs du masque : 0 = propre, 1 à 255 = saleté.

export const MASK_SIZE = 128;
export const DRAPE_HOLD_SEC = 1.6;          // durée d'appui sur E pour retirer un drap
export const DRAPE_COMMIT = 0.52;           // part de l'appui à partir de laquelle relâcher vaut retrait : avant, le drap retombe sur l'objet ; après, il en glisse
const DIRT_MIN = 60;                        // saleté minimale d'un texel sale (le plus clair reste visible)
const DIRT_MAX = 255;
const OCTAVES = Object.freeze([[4, 0.5], [9, 0.3], [21, 0.2]]);   // [cellules sur la largeur, poids]
const FRONT = 0.24;                         // masque repris depuis un bord : part du bruit dans la limite entre propre et sale, le reste vient de la distance
const DONE_EPS = 1e-9;

function checkSize(size) {
  if (!Number.isInteger(size) || size < 1 || size > 1024) throw new RangeError(`Taille de masque invalide : ${size}.`);
}
function checkSeed(seed) {
  if (!Number.isFinite(seed)) throw new RangeError(`Graine de masque invalide : ${seed}.`);
}

// Valeur pseudo-aléatoire fixe d'un nœud du réseau (hachage entier), dans [0, 1[.
function hash(seed, x, y) {
  let h = (Math.imul(seed | 0, 0x27d4eb2d) ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
// Bruit de valeur lissé à une échelle (cells nœuds sur la largeur), u et v dans [0, 1].
function valueNoise(seed, cells, u, v) {
  const x = u * cells; const y = v * cells;
  const x0 = Math.floor(x); const y0 = Math.floor(y);
  const fx = smooth(x - x0); const fy = smooth(y - y0);
  const a = hash(seed, x0, y0); const b = hash(seed, x0 + 1, y0);
  const c = hash(seed, x0, y0 + 1); const d = hash(seed, x0 + 1, y0 + 1);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
// Bruit fixe de chaque texel, dans [0, 1].
function noiseField(seed, size) {
  const out = new Float64Array(size * size);
  for (let j = 0; j < size; j += 1) for (let i = 0; i < size; i += 1) {
    const u = (i + 0.5) / size; const v = (j + 0.5) / size;
    let n = 0;
    for (const [k, [cells, w]] of OCTAVES.entries()) n += w * valueNoise(seed + k * 7919, cells, u, v);
    out[j * size + i] = n;
  }
  return out;
}
const dirtOf = (n) => Math.round(DIRT_MIN + Math.min(1, Math.max(0, n)) * (DIRT_MAX - DIRT_MIN));
const freezeMask = (seed, size, data) => Object.freeze({ seed, size, data });

// Rang de nettoyage de chaque texel : le bruit seul (taches éparses), ou la distance à un bord tiré de la graine, limite irrégulière.
function ranks(field, seed, size, edge) {
  if (!edge) return field;
  const a = hash(seed, 3, 17) * 2 * Math.PI; const [dx, dy] = [Math.cos(a), Math.sin(a)]; const wide = Math.abs(dx) + Math.abs(dy);
  return field.map((n, k) => FRONT * n + (1 - FRONT) * (0.5 + (((k % size) + 0.5) / size - 0.5) * (dx / wide) + ((Math.floor(k / size) + 0.5) / size - 0.5) * (dy / wide)));
}

// Masque à un pourcentage de propreté (partie rechargée) : les texels de plus petit rang sont propres, les autres gardent leur saleté
// d'origine. 0 % : masque neuf, toute la surface est sale, à des degrés variables. Même graine, même pourcentage : même masque. Pourcentage
// illisible : 0 ; borné à [0, 100]. edge : la partie propre est d'un seul tenant depuis un bord, comme un travail commencé.
export function maskAtPercent(seed, percent, size = MASK_SIZE, { edge = false } = {}) {
  checkSeed(seed); checkSize(size);
  const field = noiseField(seed, size); const data = Uint8Array.from(field, dirtOf);
  const p = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
  const count = Math.round((p / 100) * field.length); if (count === 0) return freezeMask(seed, size, data);
  const rank = ranks(field, seed, size, edge); const order = Array.from(field.keys()).sort((a, b) => rank[a] - rank[b] || a - b);
  for (let k = 0; k < count; k += 1) data[order[k]] = 0;
  return freezeMask(seed, size, data);
}

// Drap relâché avant la fin : passé commit, le geste est fait (la main finit seule) ; avant, il retombe.
export const commits = (progress, commit = DRAPE_COMMIT) => progress >= commit - DONE_EPS;
