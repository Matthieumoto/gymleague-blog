// Rénovation, logique pure : drap à retirer (maintenir E) et masque de saleté nettoyé au chiffon. Aucun DOM, aucun Three.js,
// aucun temps réel. Le masque (128 × 128 par objet) est calculé ici, côté processeur ; le rendu l'envoie en texture à chaque trait.
// Bruit fixe haché depuis une graine, jamais tiré de state.rng : le masque se recrée à l'identique (décision 3 du plan).
// Valeurs du masque : 0 = propre, 1 à 255 = saleté. Coordonnées de trait en UV : u et v dans [0, 1].

export const MASK_SIZE = 128;
export const CLEAN_THRESHOLD = 99;          // % de texels propres à partir duquel l'objet est propre
export const DRAPE_HOLD_SEC = 1.6;          // durée d'appui sur E pour retirer un drap
export const DRAPE_COMMIT = 0.52;           // part de l'appui à partir de laquelle relâcher vaut retrait : avant, le drap retombe sur l'objet ; après, il en glisse
const DIRT_MIN = 60;                        // saleté minimale d'un texel sale (le plus clair reste visible)
const DIRT_MAX = 255;
const OCTAVES = Object.freeze([[4, 0.5], [9, 0.3], [21, 0.2]]);   // [cellules sur la largeur, poids]
const FULL_RATIO = 0.5;                      // moitié intérieure du rayon : nettoyée en un passage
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

// Masque neuf : toute la surface est sale, à des degrés variables. Même graine, même masque.
export function createDirtMask(seed, size = MASK_SIZE) {
  checkSeed(seed); checkSize(size);
  const field = noiseField(seed, size);
  return freezeMask(seed, size, Uint8Array.from(field, dirtOf));
}

// Masque recréé à un pourcentage de propreté (rechargement) : les texels au bruit le plus faible sont propres, les autres
// gardent leur saleté d'origine. Pourcentage illisible : 0 ; borné à [0, 100].
export function maskAtPercent(seed, percent, size = MASK_SIZE) {
  checkSeed(seed); checkSize(size);
  const field = noiseField(seed, size);
  const p = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0;
  const count = Math.round((p / 100) * field.length);
  const order = Array.from(field.keys()).sort((a, b) => field[a] - field[b] || a - b);
  const data = Uint8Array.from(field, dirtOf);
  for (let k = 0; k < count; k += 1) data[order[k]] = 0;
  return freezeMask(seed, size, data);
}

export function cleanPercent(mask) {
  let clean = 0;
  for (const x of mask.data) if (x === 0) clean += 1;
  return (clean / mask.data.length) * 100;
}
export const isClean = (mask) => cleanPercent(mask) >= CLEAN_THRESHOLD - DONE_EPS;

const validStroke = (u, v, radius) => [u, v, radius].every(Number.isFinite) && radius > 0;
// Trait de chiffon en (u, v), de rayon radius (en UV). Renvoie { mask, cleaned, changed } : un NOUVEAU masque, le nombre de
// texels devenus propres et celui des texels éclaircis. La moitié intérieure du rayon est nettoyée d'un coup, le bord s'éclaircit.
export function applyStroke(mask, u, v, radius, { strength = 1 } = {}) {
  const n = mask.size; const data = Uint8Array.from(mask.data);
  let cleaned = 0; let changed = 0;
  if (validStroke(u, v, radius) && strength > 0) {
    const i0 = Math.max(0, Math.floor((u - radius) * n)); const i1 = Math.min(n - 1, Math.ceil((u + radius) * n));
    const j0 = Math.max(0, Math.floor((v - radius) * n)); const j1 = Math.min(n - 1, Math.ceil((v + radius) * n));
    for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) {
      const k = j * n + i; const old = data[k];
      const d = Math.hypot((i + 0.5) / n - u, (j + 0.5) / n - v);
      if (old === 0 || d > radius) continue;
      const fall = d <= radius * FULL_RATIO ? 1 : (1 - d / radius) / (1 - FULL_RATIO);
      const next = Math.max(0, old - Math.ceil(DIRT_MAX * strength * fall));
      data[k] = next; changed += 1;
      if (next === 0) cleaned += 1;
    }
  }
  return { mask: freezeMask(mask.seed, n, data), cleaned, changed };
}

// --- Drap : { covered, progress } (progress de 0 à 1 pendant l'appui) ---------------------------------------------------
const drape = (covered, progress) => Object.freeze({ covered, progress });
export const createDrape = () => drape(true, 0);
export const removeDrape = () => drape(false, 1);
// Un pas d'appui de dt secondes. Retiré quand la progression atteint 1 ; un pas invalide ou un drap déjà retiré : inchangé.
export function holdStep(d, dt, holdSec = DRAPE_HOLD_SEC) {
  if (!d.covered || !Number.isFinite(dt) || dt <= 0 || !(holdSec > 0)) return d;
  const p = d.progress + dt / holdSec;
  return p >= 1 - DONE_EPS ? removeDrape() : drape(true, p);
}
// Appui relâché avant la fin : passé commit, le geste est fait (la main finit seule) ; avant, la progression repart de zéro.
export const commits = (progress, commit = DRAPE_COMMIT) => progress >= commit - DONE_EPS;
export function releaseHold(d, commit = DRAPE_COMMIT) {
  if (!d.covered || d.progress === 0) return d;
  return commits(d.progress, commit) ? removeDrape() : drape(true, 0);
}
