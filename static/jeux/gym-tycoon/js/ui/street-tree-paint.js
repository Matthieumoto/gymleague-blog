// Planche des platanes, peinte au chargement : quatre rameaux aux feuilles à cinq lobes, l'écorce qui pèle en plaques, un quart de la grille du
// pied. Aucun fichier, aucune photo. Cases : street-tree-shape.js. Les réductions (mipmaps) sont faites ici : à chaque taille, autant de feuillage
// qu'en grand, sinon les couronnes se trouent et maigrissent au loin.
import * as THREE from 'three';
import { SHEET } from './street-tree-shape.js';
import { seeded } from './street-life.js';

export const CUTOFF = 0.42;          // opacité où une feuille s'arrête (street-shader.js)
const RAD = Math.PI / 180; const TAU = Math.PI * 2; const { min, max, sin, cos, round } = Math; const mix = (a, b, t) => a + (b - a) * t; const clamp = (v) => min(1, max(0, v));
// Demi-contour d'une feuille de platane : [angle depuis la pointe (degrés), longueur]. L'autre moitié est en miroir.
const LEAF = Object.freeze([[0, 1], [8, 0.8], [15, 0.8], [27, 0.55], [38, 0.76], [49, 0.93], [57, 0.74], [66, 0.72], [80, 0.47], [95, 0.6], [108, 0.68], [120, 0.48], [140, 0.36], [163, 0.26], [180, 0.14]]);
const VEINS = Object.freeze([[0, 0.92], [49, 0.84], [-49, 0.84], [108, 0.58], [-108, 0.58]]);
const SHADOW = Object.freeze([[1.14, 0.16], [1.04, 0.13], [0.95, 0.1]]);      // ombre portée en trois passes qui s'emboîtent : un flou de canvas coûte dix fois plus
const at = (deg, r) => [sin(deg * RAD) * r, -cos(deg * RAD) * r];
function half(side) { const p = new Path2D(); p.moveTo(...at(0, 1)); for (let i = 1; i < LEAF.length; i += 1) { const [a, r] = LEAF[i]; const [b, q] = LEAF[i - 1]; p.quadraticCurveTo(...at(side * (a + b) / 2, (r + q) * 0.485), ...at(side * a, r)); } p.closePath(); return p; }
const hsl = (h, s, l, a = 1) => `hsla(${h.toFixed(1)},${(s * 100).toFixed(1)}%,${(l * 100).toFixed(1)}%,${a})`;

// Une feuille : deux moitiés de clartés différentes (elle est pliée), nervures claires, bord roussi parfois. long : px ; squash : raccourci par la perspective.
function leaf(g, halves, { x, y, turn, long, squash, skew, light, hue, warm }) {
  const pose = () => { g.translate(x, y); g.rotate(turn); g.transform(squash, skew, 0, 1, 0, 0); g.scale(long, long); };
  // Ombre portée sur les feuilles du dessous seulement.
  for (const [grow, down] of SHADOW) { g.save(); g.globalCompositeOperation = 'source-atop'; g.translate(long * 0.04, long * down); pose(); g.scale(grow, grow); g.fillStyle = 'rgba(6,12,3,.27)'; for (const h of halves) g.fill(h); g.restore(); }
  g.save(); pose();
  halves.forEach((h, i) => { const l = light * (i ? 1.12 : 0.88); const c = g.createLinearGradient(0, 0.2, 0, -1); c.addColorStop(0, hsl(hue + 4, 0.3, l * 0.72)); c.addColorStop(0.45, hsl(hue, 0.32, l)); c.addColorStop(1, hsl(hue - 10 - 26 * warm, 0.34 + 0.16 * warm, l * mix(1.12, 1.3, warm))); g.fillStyle = c; g.fill(h); });
  g.lineCap = 'round'; for (const [a, r] of VEINS) { g.strokeStyle = hsl(hue - 14, 0.36, min(0.78, light * 1.7), 0.55); g.lineWidth = a === 0 ? 0.028 : 0.02; g.beginPath(); g.moveTo(0, 0.04); g.lineTo(...at(a, r)); g.stroke(); for (const k of [0.36, 0.6]) for (const s of [-1, 1]) { const [px, py] = at(a, r * k); const [qx, qy] = at(a + s * 34, r * 0.26); g.lineWidth = 0.01; g.beginPath(); g.moveTo(px, py); g.lineTo(px + qx, py + qy); g.stroke(); } }
  g.strokeStyle = hsl(hue - 10, 0.35, light * 0.8, 0.9); g.lineWidth = 0.035; g.beginPath(); g.moveTo(0, 0.05); g.quadraticCurveTo(0.03, 0.3, 0.01, 0.48); g.stroke(); g.restore();
}
// Un rameau, le pied en bas de la case : des feuilles sombres derrière, les claires devant, serrées au milieu, dentelées au bord.
function sprig(g, halves, x0, y0, side, random, dense) {
  g.save(); g.beginPath(); g.rect(x0, y0, side, side); g.clip(); const [cx, cy] = [x0 + side / 2, y0 + side * 0.5]; g.strokeStyle = 'rgb(58,47,31)'; g.lineCap = 'round';
  const stems = [-58, -30, -6, 22, 52].map((d) => d + (random() - 0.5) * 14); for (const d of stems) { const l = side * mix(0.5, 0.66, random()); const [ex, ey] = at(d, l); g.lineWidth = side * 0.011; g.beginPath(); g.moveTo(cx, y0 + side * 0.97); g.quadraticCurveTo(cx + ex * 0.2, y0 + side * 0.97 + ey * 0.55, cx + ex * 0.72, y0 + side * 0.92 + ey); g.stroke(); }
  for (const [count, reach, light, big] of [[dense * 1.1, 0.36, 0.17, 0.155], [dense, 0.35, 0.25, 0.15], [dense * 0.72, 0.31, 0.33, 0.14]]) for (let i = 0; i < count; i += 1) {
    const a = (i + random() * 0.9) / count * TAU; const r = Math.sqrt((i * 0.618 + random() * 0.4) % 1) * reach * side; const [x, y] = [cx + cos(a) * r * 1.08, cy + sin(a) * r * 1.02]; const out = Math.atan2(x - cx, cy + side * 0.28 - y); const long = side * big * mix(0.78, 1.16, random());
    leaf(g, halves, { x, y, turn: out + (random() - 0.5) * 1.5, long, squash: mix(0.5, 1, random() ** 0.6), skew: (random() - 0.5) * 0.35, light: light * mix(0.8, 1.22, random()), hue: mix(74, 96, random()), warm: random() ** 3 });
  }
  g.restore();
}

// Bruit doux, sans couture en largeur : grille de valeurs de cote × cote cases.
function noise(random, w, h) {
  const v = Float32Array.from({ length: w * (h + 1) }, random); const s = (t) => t * t * (3 - 2 * t);
  return (x, y) => { const i = Math.floor(x); const j = Math.floor(y); const fx = s(x - i); const fy = s(y - j); const a = i % w; const b = (i + 1) % w; const r = j * w; const q = min(h, j + 1) * w; return (v[r + a] * (1 - fx) + v[r + b] * fx) * (1 - fy) + (v[q + a] * (1 - fx) + v[q + b] * fx) * fy; };
}
// Écorce : fond crème et vert-de-gris, plaques olive puis brunes qui n'ont pas encore pelé, au bord sombre ; petites rides en travers.
function bark(data, x0, y0, w, h, random) {
  const [wide, plates, fine, grain] = [noise(random, 5, 9), noise(random, 11, 19), noise(random, 34, 60), noise(random, 120, 240)]; const pale = [170, 163, 134]; const olive = [129, 126, 98]; const brown = [104, 92, 73]; const grey = [146, 142, 124];
  const ink = (c, o, k) => mix(c[o], grey[o], k);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const u = x / w; const v = y / h; const [p1, f1] = [plates(u * 11, v * 19), fine(u * 34, v * 60)]; const k = wide(u * 5, v * 9) * 0.38 + p1 * 0.42 + f1 * 0.2; const t = f1 * 0.5 + (1 - p1) * 0.5;
    const line = max(clamp(1 - Math.abs(k - 0.5) * 42), clamp(1 - Math.abs(k - 0.6) * 42)); const f = (0.86 + 0.24 * grain(u * 120, v * 240)) * (1 - 0.26 * line) * (1 - 0.22 * clamp((grain(u * 24, v * 236) - 0.72) * 3)); const o = ((y0 + y) * SHEET.w + x0 + x) * 4;
    const from = k > 0.6 ? brown : k > 0.5 ? olive : pale; const soft = k > 0.6 ? 0 : k > 0.5 ? clamp((t - 0.45) * 1.6) : clamp((t - 0.35) * 2.2); for (let i = 0; i < 3; i += 1) data[o + i] = min(255, ink(from, i, soft) * f); data[o + 3] = 255;
  }
}
// Un quart de grille de fonte, le tronc au coin en haut à gauche de la case retournée : cadre, trois couronnes, fentes rayonnantes.
function grate(g, x0, y0, side) {
  g.save(); g.beginPath(); g.rect(x0, y0, side, side); g.clip(); g.translate(x0, y0 + side); g.scale(side, -side); g.fillStyle = 'rgb(66,63,60)'; g.fillRect(0, 0, 1, 1); g.fillStyle = 'rgb(26,20,14)';
  for (const [r0, r1, n] of [[0.36, 0.52, 9], [0.575, 0.735, 13], [0.79, 0.95, 17]]) for (let i = 0; i < n; i += 1) { const a = (i + 0.5) / n * Math.PI / 2; const w = 0.23 * Math.PI / n / 2; g.beginPath(); g.arc(0, 0, r1, a - w, a + w); g.arc(0, 0, r0, a + w * 1.15, a - w * 1.15, true); g.fill(); }
  for (let i = 0; i < 6; i += 1) { const a = 0.56 + i * 0.094; g.beginPath(); g.arc(0, 0, 1.17, a, a + 0.05); g.arc(0, 0, 1.02, a + 0.05, a, true); g.fill(); }
  g.strokeStyle = 'rgb(104,100,95)'; g.lineWidth = 0.013; for (const r of [0.335, 0.55, 0.765, 0.975]) { g.beginPath(); g.arc(0, 0, r, 0, Math.PI / 2); g.stroke(); } g.strokeStyle = 'rgb(88,84,80)'; g.lineWidth = 0.05; g.strokeRect(-1, -1, 1.975, 1.975);
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0, 0, 0.31, 0, TAU); g.fill(); g.restore();
}

// Une réduction de moitié. La couleur d'un point vide ne compte pas : elle noircirait le bord des feuilles.
function shrink({ data, width, height }) {
  const [w, h] = [max(1, width >> 1), max(1, height >> 1)]; const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { let r = 0; let g = 0; let b = 0; let a = 0; for (let k = 0; k < 4; k += 1) { const i = (min(height - 1, y * 2 + (k >> 1)) * width + min(width - 1, x * 2 + (k & 1))) * 4; const o = data[i + 3] + 1; r += data[i] * o; g += data[i + 1] * o; b += data[i + 2] * o; a += o; } const i = (y * w + x) * 4; out[i] = r / a; out[i + 1] = g / a; out[i + 2] = b / a; out[i + 3] = max(0, a / 4 - 1); }
  return { data: out, width: w, height: h };
}
// Opacités des cases de feuilles, comptées une fois par taille ; part couverte pour un facteur d'opacité donné.
const wide = (m) => (m.width * SHEET.sprig * 2) / SHEET.w;
function census({ data, width, height, ...m }) { const count = new Uint32Array(256); let all = 0; const end = wide({ width, ...m }); for (let y = 0; y < height; y += 1) for (let x = 0; x < end; x += 1) { count[data[(y * width + x) * 4 + 3]] += 1; all += 1; } return { count, all }; }
const covered = ({ count, all }, gain) => { let n = 0; for (let a = 255; a >= 0 && a * gain > CUTOFF * 255; a -= 1) n += count[a]; return all ? n / all : 0; };
export const coverage = (m, gain = 1) => covered(census(m), gain);
export function pyramid(top) {
  const levels = [top]; const want = coverage(top); let m = top; while (m.width > 1 || m.height > 1) { m = shrink(m); levels.push(m); }
  return levels.map((l, k) => {
    if (!k || l.width < 8) return l; const c = census(l); let [lo, hi] = [0.5, 4]; for (let i = 0; i < 12; i += 1) { const g = (lo + hi) / 2; if (covered(c, g) < want) lo = g; else hi = g; }
    const data = new Uint8Array(l.data); const end = wide(l); for (let y = 0; y < l.height; y += 1) for (let x = 0; x < end; x += 1) { const i = (y * l.width + x) * 4 + 3; data[i] = min(255, data[i] * hi); } return { ...l, data };
  });
}

// La planche en texture. small : moitié de la taille (qualité basse). Rangée du bas vers le haut, comme une image retournée.
export function paintTrees({ small = false, anisotropy = 4 } = {}) {
  const c = document.createElement('canvas'); c.width = SHEET.w; c.height = SHEET.h; const g = c.getContext('2d', { willReadFrequently: true }); if (!g?.getImageData) return null; const random = seeded(41); const halves = [half(-1), half(1)]; const s = SHEET.sprig;
  [[0, 0, 15], [s, 0, 14], [0, s, 16], [s, s, 11]].forEach(([x, y, n]) => sprig(g, halves, x + 5, y + 5, s - 10, random, n)); grate(g, 2 * s, SHEET.bark[1], SHEET.grate);
  const { data } = g.getImageData(0, 0, SHEET.w, SHEET.h); bark(data, 2 * s, 0, ...SHEET.bark, random); const line = SHEET.w * 4; const flat = new Uint8Array(data.length);
  for (let y = 0; y < SHEET.h; y += 1) flat.set(data.subarray(y * line, (y + 1) * line), (SHEET.h - 1 - y) * line); for (let i = 0; i < flat.length; i += 4) if (flat[i + 3] < 8) { flat[i] = 62; flat[i + 1] = 84; flat[i + 2] = 34; }
  const levels = pyramid({ data: flat, width: SHEET.w, height: SHEET.h }).slice(small ? 1 : 0); const t = new THREE.DataTexture(levels[0].data, levels[0].width, levels[0].height); t.mipmaps = levels; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = anisotropy; t.needsUpdate = true; return t;
}
export const treeBytes = (small) => round((SHEET.w * SHEET.h * 4 * 4) / 3 / (small ? 4 : 1));
