// Paupières, partie pure : quand l'œil se ferme, la peau de la paupière supérieure s'étire sur sept fois sa hauteur. L'image n'y a que
// deux ou trois lignes de cils, qui deviendraient une tache sombre. Chaque point de la paupière reçoit donc un second repère d'image,
// pris dans la peau au-dessus du pli ; la matière y passe pendant le clignement et garde la ligne de cils au bord. Testé sous Node.
const MOVE = 0.002;                  // m : une paupière descend d'environ 9 mm ; en dessous, ce n'est pas une paupière
const START = 0.06;                  // part de la course à partir de laquelle un point compte
const FOLD = 0.4;                    // au-dessous, le point tient au pli
const TEXEL = 1 / 1024;
const ABOVE = 11;                    // texels : peau lisse entre le pli et le sourcil
const LASH = 6;                      // texels : du pli au bord de la paupière
const HEAD = 0.5;                    // la tête occupe la moitié gauche de l'image

// drop(i) : descente (m) du point i dans la forme « clin » ; u(i), v(i) : repère d'image, v vers le bas.
// above : hauteur au-dessus du pli où prendre la peau (texels) ; négatif sous une frange. Renvoie 4 valeurs par point : u et v de la peau à montrer, part de paupière (0 à 1), proximité du bord (0 pli, 1 cils).
export function lidsOf(count, drop, u, v, above = ABOVE) {
  const out = new Float32Array(count * 4); for (let i = 0; i < count; i += 1) { out[i * 4] = u(i); out[i * 4 + 1] = v(i); }
  for (const side of [0, 1]) {
    const eye = []; let most = 0; for (let i = 0; i < count; i += 1) { const x = u(i); if (x >= HEAD || (x > HEAD / 2 ? 1 : 0) !== side) continue; const d = drop(i); if (d > 0) eye.push({ i, d, u: x, v: v(i) }); most = Math.max(most, d); }
    if (most < MOVE) continue; const lid = eye.filter((p) => p.d / most >= START); const fold = lid.filter((p) => p.d / most < FOLD).sort((a, b) => a.u - b.u); if (!fold.length) continue;
    // Hauteur du pli à la colonne x : la plus haute entre les deux points de pli voisins, interpolée.
    const at = (x) => { let k = 0; while (k < fold.length - 1 && fold[k + 1].u < x) k += 1; const [a, b] = [fold[k], fold[Math.min(k + 1, fold.length - 1)]]; const t = b.u > a.u ? Math.min(1, Math.max(0, (x - a.u) / (b.u - a.u))) : 0; return a.v + (b.v - a.v) * t; };
    for (const p of lid) { const line = Math.min(at(p.u), p.v); out.set([p.u, line - above * TEXEL, p.d / most, Math.min(1, Math.max(0, (p.v - line) / (LASH * TEXEL)))], p.i * 4); }
  }
  return out;
}
