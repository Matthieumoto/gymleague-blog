// Petits utilitaires pour construire du SVG sans librairie.
const NS = 'http://www.w3.org/2000/svg';
const THEMED = new Set(['fill', 'stroke']);

export function el(tag, attrs = {}, ...kids) {
  const node = document.createElementNS(NS, tag);
  setAttrs(node, attrs);
  kids.flat().forEach((k) => { if (k !== null && k !== undefined) node.append(k); });
  return node;
}

// Les valeurs `var(--x)` passent par `style` : les attributs de présentation ne les acceptent pas partout.
export function setAttrs(node, attrs) {
  Object.entries(attrs).forEach(([k, v]) => {
    if (typeof v === 'string' && THEMED.has(k) && v.startsWith('var(')) node.style.setProperty(k, v);
    else node.setAttribute(k, String(v));
  });
  return node;
}

export const g = (a, ...k) => el('g', a, ...k);
export const rect = (x, y, w, h, a = {}) => el('rect', { x, y, width: w, height: h, ...a });
export const circle = (cx, cy, r, a = {}) => el('circle', { cx, cy, r, ...a });
export const ellipse = (cx, cy, rx, ry, a = {}) => el('ellipse', { cx, cy, rx, ry, ...a });
export const line = (x1, y1, x2, y2, a = {}) => el('line', { x1, y1, x2, y2, ...a });
export const path = (d, a = {}) => el('path', { d, ...a });
export const poly = (pts, a = {}) => el('polygon', { points: pts.map((p) => `${p[0]},${p[1]}`).join(' '), ...a });
export const text = (x, y, str, a = {}) => {
  const t = el('text', { x, y, ...a });
  t.textContent = str;
  return t;
};

// Assombrit (f<1) ou éclaircit (f>1) une couleur #rrggbb.
export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  const r = ch((n >> 16) & 255);
  const gr = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (gr << 8) | b).toString(16).slice(1)}`;
}
