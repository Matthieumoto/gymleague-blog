// Icônes du PC « Fonte », dessinées pour le jeu : chaque application est un disque de fonte vu de face, avec sa gorge claire.
// Construites en code avec svg() (jamais innerHTML). Aucune marque, aucune icône existante. Commandes au trait : fp/icons.js.
import { svg } from '../dom.js';

const path = (d, a = {}) => svg('path', { d, ...a });
const rect = (x, y, width, height, a = {}) => svg('rect', { x, y, width, height, ...a });
const circle = (cx, cy, r, a = {}) => svg('circle', { cx, cy, r, ...a });
const group = (a, ...kids) => svg('g', a, ...kids);
const WHITE = '#fff'; const INK = '#1d1d1f'; const GROOVE = 'rgb(255 255 255 / .34)';
export const STAR = 'M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 16.8l-5.3 2.9 1.1-6L3.4 9.5l6-.8z';

const root = (...kids) => svg('svg', { class: 'pc-disc', viewBox: '0 0 64 64', 'aria-hidden': 'true', focusable: 'false' }, ...kids);
const disc = (color, glyph, groove = GROOVE) => root(circle(32, 32, 32, { fill: color }), circle(32, 32, 28.2, { fill: 'none', stroke: groove, 'stroke-width': 1.6 }), ...glyph);

// Aujourd'hui : un cadran, avec le numéro du jour (« J2 » ; dans l'en-tête d'une fenêtre, tout petit : « 2 »).
function today(day, small) {
  const marks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2; const at = (r) => `${(32 + Math.cos(a) * r).toFixed(2)} ${(32 + Math.sin(a) * r).toFixed(2)}`;
    return path(`M${at(22.6)}L${at(25.8)}`, { stroke: i ? '#c3c6cc' : INK, 'stroke-width': 2.2, 'stroke-linecap': 'round' });
  });
  const label = svg('text', { x: 32, y: 39, 'text-anchor': 'middle', 'font-size': small ? (day > 99 ? 19 : 26) : day > 99 ? 15 : day > 9 ? 17.5 : 20.5, 'font-weight': 700, 'letter-spacing': '-.6', fill: INK }); label.textContent = small ? String(day) : `J${day}`;
  if (small) label.setAttribute('y', '41');
  return root(circle(32, 32, 31.5, { fill: WHITE, stroke: '#d2d2d7' }), ...marks, label);
}
// Couleur du disque de chaque application (aussi sur l'écran du PC, dans la salle : ui/pc/miniature.js).
export const APP_COLORS = Object.freeze({ today: '#ffffff', catalog: '#2457c5', stock: '#444b57', reviews: '#f0b32a', team: '#0f7c8c', repute: '#ff6a13', expand: '#b4532a', money: '#1f7a55', deco: '#c2407c', style: '#7657a3', settings: '#878d97' });
const GLYPHS = Object.freeze({
  catalog: () => disc(APP_COLORS.catalog, [path('M25.5 25v-3.5a6.5 6.5 0 0 1 13 0V25', { fill: 'none', stroke: WHITE, 'stroke-width': 3.2, 'stroke-linecap': 'round' }),
    path('M20.3 23.5h23.4a1.8 1.8 0 0 1 1.8 1.6l1.9 19.3a3.2 3.2 0 0 1-3.2 3.5H19.8a3.2 3.2 0 0 1-3.2-3.5l1.9-19.3a1.8 1.8 0 0 1 1.8-1.6z', { fill: WHITE }),
    group({ fill: INK }, rect(27, 34.2, 10, 3), rect(24, 30, 3.8, 11.4, { rx: 1.4 }), rect(36.2, 30, 3.8, 11.4, { rx: 1.4 }), rect(21.2, 32.4, 2.6, 6.6, { rx: 1.2 }), rect(40.2, 32.4, 2.6, 6.6, { rx: 1.2 }))]),
  stock: () => disc(APP_COLORS.stock, [path('M17 27.5h30V44a3 3 0 0 1-3 3H20a3 3 0 0 1-3-3z', { fill: '#e7b877' }), path('M22.3 18.5h19.4a2 2 0 0 1 1.7.9l5.1 8.1h-33l5.1-8.1a2 2 0 0 1 1.7-.9z', { fill: '#f6d9b0' }),
    path('M28.6 18.5h6.8l1.1 9v6.3a.8.8 0 0 1-1.3.6L32 32l-3.2 2.4a.8.8 0 0 1-1.3-.6v-6.3z', { fill: WHITE })]),
  reviews: () => disc(APP_COLORS.reviews, [path('M24 17.5h16a7.5 7.5 0 0 1 7.5 7.5v10a7.5 7.5 0 0 1-7.5 7.5h-6.6l-7.2 6a1.2 1.2 0 0 1-2-1v-5H24a7.5 7.5 0 0 1-7.5-7.5V25a7.5 7.5 0 0 1 7.5-7.5z', { fill: WHITE }),
    path(STAR, { transform: 'translate(20.6 18.4) scale(.95)', fill: INK })], 'rgb(255 255 255 / .5)'),
  team: () => disc(APP_COLORS.team, [group({ fill: WHITE, opacity: 0.62 }, circle(42, 26, 5.4), path('M36 45v-4.5a7.5 7.5 0 0 1 13.5-4.4c1 1.3 1.5 2.9 1.5 4.6V45z')), group({ fill: WHITE }, circle(27, 24, 7), path('M14.5 47v-4a12.5 12.5 0 0 1 25 0v4z'))]),
  repute: () => disc(APP_COLORS.repute, [path(STAR, { transform: 'translate(12.4 12) scale(1.63)', fill: WHITE }), path('M18.5 49.5h27', { stroke: INK, 'stroke-width': 3.4, 'stroke-linecap': 'round' })], 'rgb(255 255 255 / .45)'),
  expand: () => disc(APP_COLORS.expand, [path('M18 20h17v24H18z', { fill: WHITE }), path('M39 20h7v24h-7', { fill: 'none', stroke: WHITE, 'stroke-width': 2.8, 'stroke-dasharray': '4.4 3.4' }), path('M22.5 32h15M33 27l5 5-5 5', { fill: 'none', stroke: INK, 'stroke-width': 2.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })]),
  money: () => disc(APP_COLORS.money, [circle(38.5, 27.5, 11, { fill: 'none', stroke: WHITE, 'stroke-width': 2.8, opacity: 0.62 }), circle(28.5, 35.5, 13.8, { fill: WHITE, stroke: '#1f7a55', 'stroke-width': 2.6 }),
    path('M33.3 30.7a6.3 6.3 0 1 0 0 9.6M22 34h7.2M22 37.2h6.2', { fill: 'none', stroke: '#1f7a55', 'stroke-width': 2.5, 'stroke-linecap': 'round' })]),
  deco: () => disc(APP_COLORS.deco, [path('M19 27h26l-2.6 19.2a3 3 0 0 1-3 2.6H24.6a3 3 0 0 1-3-2.6z', { fill: WHITE }), path('M21.5 26a10.5 9.5 0 0 1 21 0', { fill: 'none', stroke: WHITE, 'stroke-width': 2.6 }), path('M19 27h26l-.8 6c-2 0-2 4.6-4.2 4.6s-2-3-4.2-3-2 6.8-4.4 6.8-2-6-4.2-6-2 2.4-4 2.4-1.6-3-3.4-3z', { fill: '#ffd23f' })]),
  style: () => disc(APP_COLORS.style, [rect(17.5, 18, 24, 10.5, { rx: 3.2, fill: WHITE }), path('M41.5 23.2h2.7a2.3 2.3 0 0 1 2.3 2.3v4.2a2.3 2.3 0 0 1-2.3 2.3H32.3a2.3 2.3 0 0 0-2.3 2.3v2', { fill: 'none', stroke: WHITE, 'stroke-width': 2.7, 'stroke-linecap': 'round' }),
    rect(27, 36, 6, 12.5, { rx: 2.6, fill: '#ff6a13' })]),
  settings: () => disc(APP_COLORS.settings, [group({ stroke: WHITE, 'stroke-width': 2.9, 'stroke-linecap': 'round' }, path('M18.5 23h27M18.5 32h27M18.5 41h27')),
    group({ fill: WHITE, stroke: '#878d97', 'stroke-width': 2.4 }, circle(38, 23, 4.9), circle(26, 32, 4.9), circle(35, 41, 4.9))]),
});
export const appIcon = (id, { day = 1, small = false } = {}) => (id === 'today' ? today(day, small) : GLYPHS[id]());

// Logo de Fonte : un disque de musculation à trois poignées, vu de face.
export const logo = () => svg('svg', { class: 'pc-logo', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, circle(12, 12, 9.6, { fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2 }), circle(12, 12, 2.7, { fill: 'currentColor' }),
  group({ fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round' }, path('M9.2 7.25a5.5 5.5 0 0 1 5.6 0M17.48 11.9a5.5 5.5 0 0 1-2.8 4.88M9.32 16.8a5.5 5.5 0 0 1-2.8-4.88')));

// Emprise au sol, vue de dessus : 4 × 4 dalles d'un mètre, même échelle pour toutes. defs : [{ w, d, use }], côte à côte.
const TILE = 11; const GAP = 2;
export function floorPlan(defs) {
  const wide = defs.reduce((a, d) => a + d.w * TILE, 0) + GAP * (defs.length - 1); let x = 22 - wide / 2; const solo = defs.length === 1; const shapes = [];
  for (const d of defs) {
    const tall = Math.max(d.d, solo ? d.use.d : 0) * TILE; const y = 22 - tall / 2;
    const front = (d.frame ?? d.w) * TILE; if (solo) shapes.push(rect(22 - front / 2, y, front, d.use.d * TILE, { rx: 1.5, fill: INK, opacity: 0.13 }));      // place du client (sim/geometry.js useZone)
    shapes.push(rect(x, y, d.w * TILE, d.d * TILE, { rx: 1.5, fill: INK, opacity: 0.82 })); x += d.w * TILE + GAP;
  }
  return svg('svg', { class: 'pc-floor', viewBox: '0 0 44 44', 'aria-hidden': 'true', focusable: 'false' }, rect(0.5, 0.5, 43, 43, { rx: 7, fill: WHITE, stroke: '#d2d2d7' }),
    path('M11 1v42M22 1v42M33 1v42M1 11h42M1 22h42M1 33h42', { stroke: '#ececf0' }), ...shapes);
}
