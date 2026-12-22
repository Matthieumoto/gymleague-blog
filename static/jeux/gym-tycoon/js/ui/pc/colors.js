// Couleur du club dans le PC : teintes claires pour le fond d'écran, encre lisible posée dessus. Fonctions pures.
const CLUB = '#ff6a13'; const LIGHT = '#ffffff'; const INK = '#1d1d1f'; const BLACK = '#000000';
const AA = 4.5;
export const isHex = (c) => /^#[0-9a-f]{6}$/i.test(c ?? '');
const parts = (hex) => [1, 3, 5].map((i) => parseInt((isHex(hex) ? hex : CLUB).slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const luminance = (hex) => { const [r, g, b] = parts(hex).map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

export const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
// share : part de la couleur, le reste vient de base (blanc par défaut).
export const tint = (hex, share, base = LIGHT) => { const from = parts(base); return toHex(parts(hex).map((v, i) => from[i] + (v - from[i]) * share)); };
// Blanc ou encre selon la couleur du dessous ; noir pour les rares tons moyens où l'encre ne suffit pas.
export function inkOn(hex) {
  const best = contrast(LIGHT, hex) >= contrast(INK, hex) ? LIGHT : INK;
  return contrast(best, hex) >= AA ? best : BLACK;
}
