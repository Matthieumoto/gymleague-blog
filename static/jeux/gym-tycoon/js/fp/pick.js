// Clic et survol en vue plan, partie pure : un client est une capsule debout, une machine la boîte de son emprise. Un rayon lancé sur les
// corps articulés coûterait des milliers de triangles, et viserait leur pose de repos.
// Repère du jeu : x vers la droite, z s'éloigne de la façade, y vertical. o : origine du rayon ; d : direction (unitaire).
const EPS = 1e-12;

// Distance d'entrée du rayon dans une boîte { x0, x1, y0, y1, z0, z1 }, ou null.
export function rayBox(o, d, b) {
  let near = 0; let far = Infinity;
  for (const [p, v, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]]) {
    if (Math.abs(v) < EPS) { if (p < lo || p > hi) return null; continue; }
    const [a, c] = [(lo - p) / v, (hi - p) / v]; near = Math.max(near, Math.min(a, c)); far = Math.min(far, Math.max(a, c)); if (near > far) return null;
  }
  return near;
}
const raySphere = (o, d, c, r) => { const [x, y, z] = [o.x - c.x, o.y - c.y, o.z - c.z]; const b = x * d.x + y * d.y + z * d.z; const k = x * x + y * y + z * z - r * r; if (k <= 0) return 0; const q = b * b - k; if (q < 0) return null; const t = -b - Math.sqrt(q); return t >= 0 ? t : null; };

// Capsule verticale { x, z, r, y0, y1 } : y0 et y1 sont le bas et le haut, bouts arrondis compris.
export function rayCapsule(o, d, { x, z, r, y0, y1 }) {
  const hits = []; const [px, pz] = [o.x - x, o.z - z]; const a = d.x * d.x + d.z * d.z; const [lo, hi] = [y0 + r, y1 - r];
  if (a > EPS) { const b = px * d.x + pz * d.z; const c = px * px + pz * pz - r * r; const q = b * b - a * c; if (q >= 0) { const t = Math.max(0, (-b - Math.sqrt(q)) / a); const y = o.y + d.y * t; if ((-b + Math.sqrt(q)) / a >= 0 && y >= lo && y <= hi) hits.push(t); } }
  for (const y of [lo, hi]) { const t = raySphere(o, d, { x, y, z }, r); if (t !== null) hits.push(t); }
  return hits.length ? Math.min(...hits) : null;
}
// Première forme touchée : list = [{ id, hit }] où hit est une distance ou null. Renvoie son id, ou null.
export const nearestHit = (list) => list.reduce((best, h) => (h.hit !== null && (!best || h.hit < best.hit) ? h : best), null)?.id ?? null;
