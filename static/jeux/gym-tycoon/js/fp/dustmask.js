// Masque de saleté d'une zone de sol ou de vitre (sim/renov.js), travaillé en mètres. Partie pure : ni Three.js, ni DOM, ni horloge.
// Une case du masque n'est pas carrée (une zone de 6,7 × 4 m tient dans 128 × 128) : un trait est donc un disque dans la salle, une ellipse
// dans le masque. Repère d'une zone : a = x ; b = z au sol, y sur la vitre. data[j × 128 + i], de 0 (propre) à 255.
import { MASK_SIZE, maskAtPercent } from '../sim/renov.js';

export const FULL_SHARE = 0.8;       // part du rayon nettoyée en un passage ; au-delà, un bord doux
export const STEP = 0.12;            // m entre deux points d'un trait rapide
export const MAX_POINTS = 48;        // points au plus par image : une visée qui saute ne fige rien
const MAX_DT = 0.1;                  // s : un gel d'image ne nettoie pas la salle d'un coup
const DIRTY = 255;

// Rectangle frotté d'une zone, dans son repère { a0, a1, b0, b1 }.
export const spanOf = ({ kind, rect }) => (kind === 'glass' ? { a0: rect.x0, a1: rect.x1, b0: rect.y0, b1: rect.y1 } : { a0: rect.x0, a1: rect.x1, b0: rect.z0, b1: rect.z1 });
// Graine du bruit, tirée de l'identifiant : la même tache revient au même endroit après un rechargement.
export const seedOf = (id) => [...String(id)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
const percentOf = (data) => { let clean = 0; for (let k = 0; k < data.length; k += 1) if (data[k] === 0) clean += 1; return (clean / data.length) * 100; };
const make = (id, data) => Object.freeze({ id, data, percent: percentOf(data) });

// Masque d'une zone à un pourcentage. Le dernier demandé est gardé, et celui d'une zone intacte : le tri de ses cases prend quelques
// millisecondes, qui ne doivent pas tomber sur la première image d'un geste. Un masque ne change jamais : un trait en rend un nouveau.
const known = new Map();
export function createZoneMask(zone, percent = 0) {
  const kept = known.get(zone.id) ?? {}; const slot = percent > 0 ? 'last' : 'fresh'; if (kept[slot]?.asked === percent) return kept[slot].mask;
  const mask = make(zone.id, maskAtPercent(seedOf(zone.id), percent, MASK_SIZE, { edge: true }).data); known.set(zone.id, { ...kept, [slot]: { asked: percent, mask } }); return mask;
}

// Ce qui reste de la saleté d'origine, case par case, de 0 (propre) à 255 (intacte) : la densité inégale du masque ne compte pas, seul le
// passage du balai se voit. Pour le rendu.
export function remains(mask, zone) {
  const from = createZoneMask(zone).data; return mask.data.map((v, k) => (v === from[k] ? DIRTY : Math.round((v / from[k]) * DIRTY)));
}

// Trait de balai ou de chiffon : points [{ a, b, r? }] en mètres (r remplace radius). Renvoie un nouveau masque, copié une seule fois ; le
// même si rien n'a changé.
export function strokeZone(mask, zone, points, radius) {
  const { a0, a1, b0, b1 } = spanOf(zone); const n = MASK_SIZE; const [da, db] = [(a1 - a0) / n, (b1 - b0) / n]; let data = null;
  for (const { a, b, r = radius } of points) {
    if (![a, b, r].every(Number.isFinite) || r <= 0) continue;
    const [i0, i1] = [Math.max(0, Math.floor((a - r - a0) / da)), Math.min(n - 1, Math.ceil((a + r - a0) / da))]; const [j0, j1] = [Math.max(0, Math.floor((b - r - b0) / db)), Math.min(n - 1, Math.ceil((b + r - b0) / db))];
    for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) {
      const k = j * n + i; const old = (data ?? mask.data)[k]; if (old === 0) continue;
      const d = Math.hypot(a0 + (i + 0.5) * da - a, b0 + (j + 0.5) * db - b) / r; if (d >= 1) continue;
      const left = d <= FULL_SHARE ? 0 : Math.round(DIRTY * (d - FULL_SHARE) / (1 - FULL_SHARE)); if (left >= old) continue;
      data ??= Uint8Array.from(mask.data); data[k] = left;
    }
  }
  return data ? make(mask.id, data) : mask;
}

// Points d'un trait entre la visée d'avant et celle-ci (sans la première, avec la dernière), réguliers.
export function strokePoints(from, to, step = STEP) {
  if (!from) return [to]; const [da, db] = [to.a - from.a, to.b - from.b]; const n = Math.min(MAX_POINTS, Math.max(1, Math.ceil(Math.hypot(da, db) / step - 1e-9)));
  return Array.from({ length: n }, (_, k) => ({ a: from.a + (da * (k + 1)) / n, b: from.b + (db * (k + 1)) / n }));
}

// Nettoyage assisté : la touche tenue, la zone se nettoie en vague ronde depuis le point visé, en zone.sec secondes quand elle est
// entièrement sale. at : { a, b } au premier appel, puis la valeur rendue. Renvoie { points, at } pour strokeZone.
export function assistStep(mask, zone, at, dt) {
  const start = at.far ? at : { a: at.a, b: at.b, k: 0, far: distances(mask, zone, at) };
  const k = start.k + (mask.data.length * Math.min(MAX_DT, Math.max(0, dt))) / zone.sec; const { far } = start; if (!far.length) return { points: [], at: { ...start, k } };
  const r = k >= far.length ? far[far.length - 1] + 1 : far[Math.floor(k)];
  return { points: [{ a: start.a, b: start.b, r: Math.max(0.05, r / FULL_SHARE) }], at: { ...start, k } };
}
// Distances, du plus près au plus loin, entre le point visé et chaque case encore sale : la vague avance d'autant de cases par seconde.
function distances(mask, zone, at) {
  const { a0, a1, b0, b1 } = spanOf(zone); const n = MASK_SIZE; const [da, db] = [(a1 - a0) / n, (b1 - b0) / n]; const list = [];
  for (let k = 0; k < mask.data.length; k += 1) if (mask.data[k]) list.push(Math.hypot(a0 + ((k % n) + 0.5) * da - at.a, b0 + (Math.floor(k / n) + 0.5) * db - at.b));
  return Float32Array.from(list).sort();
}
