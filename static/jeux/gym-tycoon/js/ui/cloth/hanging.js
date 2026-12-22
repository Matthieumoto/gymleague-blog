// Drap pendu devant un mur (le grand miroir) : mis en plis debout, cloué par le haut, décloué un clou après l'autre quand on tire. Module pur.
// Repère local : le mur est en z = 0, la salle vers z positif, x au milieu du drap.
import { planeShape } from './shapes.js';

export const NAILS = 14;
export const POP = Object.freeze({ from: 0.3, to: 0.75 });      // part du geste où les clous lâchent, du plus proche de la main au plus loin
const FULL = 0.955;                   // le drap est un peu plus large que ce qu'il couvre : le surplus fait les plis
const FOLDS = Object.freeze({ off: 0.07, deep: 0.035, per: 8.5 });     // m du mur, creux des plis, plis par mètre (radians)
const WALL = Object.freeze({ d: 0.02, margin: 0.02, friction: 0.2 });
const BARE_Y = 0.95;                  // m : plus un point au-dessus, la glace est à nu

export const wallShape = () => planeShape({ nx: 0, ny: 0, nz: 1, ...WALL });

// cloth : createCloth ; top : hauteur des clous (m). Place le drap et le cloue. Renvoie { nails, hung, loosen(s, x), off(positions) }.
export function hang(cloth, { top, nails = NAILS }) {
  const half = cloth.width / 2;
  cloth.shape((u, v, p, a) => { p[a] = (u - half) * FULL; p[a + 1] = top - v; p[a + 2] = FOLDS.off + FOLDS.deep * Math.sin(u * FOLDS.per) + 0.012 * Math.sin(v * 4 + u * 3); });
  const list = Array.from({ length: nails }, (_, k) => { const i = Math.round((k * (cloth.nx - 1)) / (nails - 1)); return { i, x: (cloth.restU(i) - half) * FULL }; }); cloth.pin(list.map((n) => n.i)); let left = list;
  return {
    get nails() { return left.length; }, get hung() { return left.length === nails; },
    // s : avancement du geste ; x : abscisse de la main. Renvoie le nombre de clous qui viennent de lâcher.
    loosen(s, x) {
      const gone = Math.min(nails, Math.floor((Math.max(0, s - POP.from) / (POP.to - POP.from)) * nails + 1e-9)); const count = gone - (nails - left.length); if (count <= 0) return 0;
      const next = [...left].sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x)).slice(0, count); left = left.filter((n) => !next.includes(n)); cloth.free(next.map((n) => n.i)); return count;
    },
    off(p) { if (left.length) return false; for (let a = 1; a < p.length; a += 3) if (p[a] > BARE_Y) return false; return true; },
  };
}
