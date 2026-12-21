// Rectangle occupé à l'écran par un miroir : calcul pur (aucun Three.js), pour ne dessiner que la partie visible du reflet.

const MARGIN = 0.01;   // part de l'écran ajoutée autour : lissage des bords
const clamp = (v) => Math.min(1, Math.max(0, v));

// points : coins en coordonnées de découpe { x, y, w }, dans l'ordre du contour. Renvoie { x0, y0, x1, y1 } entre 0 et 1
// (origine en bas à gauche), ou null si le miroir est hors champ. Un coin derrière la caméra est ramené sur le plan proche.
export function screenRect(points, near = 1e-3) {
  const kept = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]; if (a.w >= near) kept.push(a);
    if ((a.w >= near) !== (b.w >= near)) { const t = (near - a.w) / (b.w - a.w); kept.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: near }); }
  });
  if (!kept.length) return null;
  const xs = kept.map((p) => p.x / p.w / 2 + 0.5); const ys = kept.map((p) => p.y / p.w / 2 + 0.5);
  const r = { x0: Math.min(...xs) - MARGIN, x1: Math.max(...xs) + MARGIN, y0: Math.min(...ys) - MARGIN, y1: Math.max(...ys) + MARGIN };
  if (r.x1 <= 0 || r.x0 >= 1 || r.y1 <= 0 || r.y0 >= 1) return null;
  return Object.freeze({ x0: clamp(r.x0), x1: clamp(r.x1), y0: clamp(r.y0), y1: clamp(r.y1) });
}
