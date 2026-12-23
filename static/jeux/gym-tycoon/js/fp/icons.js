// Icônes dessinées pour le jeu, construites en code (svg() : createElementNS, jamais innerHTML). Grille de 24, bouts ronds.
// Au trait pour les commandes, pleines pour les petites tailles (pastilles, balises). Aucune marque, aucune icône existante.
// HUD et PC partagent ce fichier : icon('phone'), icon('close', { cls: 'grand' }).
import { svg } from '../ui/dom.js';

const p = (d, o = {}) => ['path', { d, ...o }];
const c = (cx, cy, r, o = {}) => ['circle', { cx, cy, r, ...o }];
const r = (x, y, width, height, rx, o = {}) => ['rect', { x, y, width, height, rx, ...o }];
const line = (...shapes) => Object.freeze({ stroke: 1.8, shapes });
const bold = (stroke, ...shapes) => Object.freeze({ stroke, shapes });
const solid = (...shapes) => Object.freeze({ stroke: 0, shapes });
const MOUSE = [r(6.5, 3.3, 11, 17.4, 5.5), p('M6.7 10.5h10.6M12 3.5v7')];

export const ICONS = Object.freeze({
  // Au trait
  rotate: line(p('M4.5 8.5H18M14.5 4.8 18.2 8.5l-3.7 3.7'), p('M19.5 15.5H6M9.5 11.8 5.8 15.5l3.7 3.7')),
  wait: line(c(12, 12, 8.2), p('M12 7.3V12l3.2 2')),
  defer: line(r(4, 5.5, 16, 14.5, 3.5), p('M4.3 10h15.4M8.5 3.5v3.8M15.5 3.5v3.8M9 15h5.8M12.6 12.8 14.8 15l-2.2 2.2')),
  check: bold(2.4, p('m5.5 12.6 4.3 4.3 8.9-9.4')),
  minus: bold(2, p('M7 12h10')),
  plus: bold(2, p('M12 7v10M7 12h10')),
  expand: bold(2, p('M13.8 6.2h4v4M10.2 17.8h-4v-4M17.6 6.4l-4.3 4.3M6.4 17.6l4.3-4.3')),
  close: bold(2, p('m7.5 7.5 9 9M16.5 7.5l-9 9')),
  point: bold(3, p('M14.5 6.5 9 12l5.5 5.5')),
  pause: bold(2.6, p('M9 6.5v11M15 6.5v11')),
  fast: solid(p('M4.2 6.6c0-.9 1-1.4 1.7-.9l6 4.9V6.6c0-.9 1-1.4 1.7-.9l6.4 5.3c.6.5.6 1.5 0 2l-6.4 5.3c-.7.5-1.7 0-1.7-.9v-4l-6 4.9c-.7.5-1.7 0-1.7-.9z', { fill: 'currentColor' })),
  mouse: line(MOUSE[0], p('M12 7v3.2')),
  book: line(r(5.2, 3.8, 13.6, 16.4, 2), p('M8.7 4v16'), p('M14.6 4v6.6', { stroke: 'var(--orange)', 'stroke-width': 3, 'stroke-linecap': 'butt' })),
  'click-left': line(p('M12 3.5H11.5A4.8 4.8 0 0 0 6.7 8.3V10.5H12z', { fill: 'currentColor', stroke: 'none' }), ...MOUSE),
  'click-right': line(p('M12 3.5H12.5A4.8 4.8 0 0 1 17.3 8.3V10.5H12z', { fill: 'currentColor', stroke: 'none' }), ...MOUSE),
  sound: line(p('M4.5 10v4h3.2l4.3 3.8V6.2L7.7 10z'), p('M15.5 9.3a4 4 0 0 1 0 5.4M18 6.8a7.5 7.5 0 0 1 0 10.4')),
  'turn-left': line(p('M5.3 13.5a7 7 0 1 0 2-6.1L5 9.7M5 4.8v4.9h4.9')),
  'turn-right': line(p('M18.7 13.5a7 7 0 1 1-2-6.1L19 9.7M19 4.8v4.9h-4.9')),
  grid: line(p('M9.3 5v14M14.7 5v14M5 9.3h14M5 14.7h14')),
  exit: line(p('M13.5 5H8a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h5.5M11 12h9M16.5 8.5 20 12l-3.5 3.5')),
  // Pleines
  hand: solid(r(5.6, 6, 2.7, 9, 1.35), r(8.9, 3.4, 2.7, 10, 1.35), r(12.2, 2.8, 2.7, 10, 1.35), r(15.5, 4.8, 2.7, 9, 1.35),
    p('M5.6 12.2h12.6v3.6a5.9 5.9 0 0 1-5.9 5.9h-.8c-2 0-3.6-.9-4.7-2.6L3 14.9c-.5-.8-.3-1.7.4-2.2.7-.4 1.5-.2 2.1.4z')),
  bell: solid(p('M3.6 16.2a8.4 8.4 0 0 1 16.8 0z'), r(2.4, 17.5, 19.2, 2.9, 1.45), r(10.5, 4, 3, 4.4, 1.5), r(8.8, 3, 6.4, 2.4, 1.2)),
  phone: solid(p('M7.1 2.9c1-.5 2.2-.2 2.7.8l1.5 2.8c.5.9.3 1.9-.4 2.6L9.7 10.3a12.3 12.3 0 0 0 4 4l1.2-1.2c.7-.7 1.7-.9 2.6-.4l2.8 1.5c1 .5 1.3 1.7.8 2.7l-.5 1c-.9 1.7-2.7 2.6-4.5 2.2C9.9 18.8 5.2 14.1 3.9 7.9c-.4-1.8.5-3.6 2.2-4.5z')),
  unhappy: solid(p('M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19M8.5 8.3a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2m7 0a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2M7.6 17.4c.8-2 2.5-3.2 4.4-3.2s3.6 1.2 4.4 3.2c.3.9-.9 1.5-1.5.7a3.6 3.6 0 0 0-5.8 0c-.6.8-1.8.2-1.5-.7', { 'fill-rule': 'evenodd' })),
  bolt: solid(p('M13.9 1.9 4.7 13.2c-.4.5 0 1.2.6 1.2h5.1l-1.1 7.1c-.1.8.8 1.2 1.3.6l8.8-11.7c.4-.5 0-1.2-.6-1.2h-4.7l1.1-6.7c.1-.8-.8-1.2-1.3-.6')),
  cross: solid(p('M6.3 4 12 9.7 17.7 4 20 6.3 14.3 12l5.7 5.7-2.3 2.3L12 14.3 6.3 20 4 17.7 9.7 12 4 6.3z')),
  info: solid(r(10.4, 10, 3.2, 10, 1.6), c(12, 5.8, 2.1)),
  box: solid(p('M4.2 8.3h15.6v10.2a2 2 0 0 1-2 2H6.2a2 2 0 0 1-2-2z'), p('M3.3 3.5h17.4c.7 0 1.3.6 1.3 1.3v1.4c0 .7-.6 1.3-1.3 1.3H3.3C2.6 7.5 2 6.9 2 6.2V4.8c0-.7.6-1.3 1.3-1.3')),
  trolley: solid(p('M2.5 3.5a1.5 1.5 0 0 1 1.5-1.5h1.3c.8 0 1.4.5 1.6 1.3L9.3 15h11.2a1.5 1.5 0 0 1 0 3H8.2c-.7 0-1.3-.5-1.5-1.2L4.2 5H4a1.5 1.5 0 0 1-1.5-1.5'), r(10, 4, 10, 9, 1.5), c(9.5, 20.5, 2), c(18.5, 20.5, 2)),
  cloth: solid(p('M4 5.2c2.4-1.6 4.8.8 7.2-.4 2.2-1.1 4.6-1.3 6.9.2.9.6 1.1 1.4.9 2.3-.5 2.6.5 4.8.2 7.4-.1 1.1-.9 1.9-1.9 2.1-1.8.4-3.2-.8-5.1-.2-2.4.8-4.7 2.3-7.3 1.1-1-.5-1.4-1.3-1.3-2.3.2-2.7-.9-5-.4-7.9.1-.9.2-1.8.8-2.3'), p('m19.4 15.6 1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z')),
  spray: solid(p('M9.2 2.6h5.9c2 0 3.7 1.3 4.2 3.2l.5 2h-3.5l-1-1.6h-.8v2.4H9.2z'), p('M8.2 10.2h7.3l1.7 2.6c.4.6.6 1.3.6 2v4.4a2.6 2.6 0 0 1-2.6 2.6H8.5a2.6 2.6 0 0 1-2.6-2.6v-4.4c0-.7.2-1.4.6-2z'), c(5.6, 3.4, 1.15), c(5.6, 7.2, 1.15), c(2.2, 5.3, 1.15)),
  broom: solid(p('M20.6 2.3c.6.5.7 1.3.2 1.9l-7.6 9-2-1.7 7.5-9c.5-.6 1.3-.7 1.9-.2'), p('m9.6 10.6 5.2 4.3c.5.5.6 1.2.3 1.8l-.8 1.3-7-5.9 1.2-1c.3-.3.8-.7 1.1-.5'), p('m6.2 13.1 6.9 5.8c-.7 1.5-2 2.8-3.4 3.1-2.7.6-5.4-.2-7.5-1.9-.6-.5-.5-1.3.1-1.6 1.9-1 3.2-2.8 3.9-5.4')),
  shutter: solid(r(3, 3, 18, 4.2, 1.4), r(4.6, 8.4, 14.8, 2.6, 0.8), r(4.6, 12.1, 14.8, 2.6, 0.8), p('M10.8 15.8h2.4v2h2.3c.6 0 .9.7.5 1.1l-3.3 3a1 1 0 0 1-1.4 0l-3.3-3c-.4-.4-.1-1.1.5-1.1h2.3z')),
  drop: solid(p('M12 2.3c.4 0 .8.2 1 .5 2.6 3.5 5.9 7.5 5.9 11.7a6.9 6.9 0 0 1-13.8 0c0-4.2 3.3-8.2 5.9-11.7.2-.3.6-.5 1-.5')),
  hours: solid(p('M6 2.5h9.5a2 2 0 0 1 2 2v5.2a6.4 6.4 0 0 0-6.7 10.3H6a2 2 0 0 1-2-2V4.5a2 2 0 0 1 2-2M7.2 6v1.8h7V6zm0 3.9v1.8h4.3V9.9z', { 'fill-rule': 'evenodd' }), p('M16 11.3a5 5 0 1 0 0 10 5 5 0 0 0 0-10m-.8 2.3h1.6v2.5l1.7 1.1-.9 1.3-2.4-1.6z', { 'fill-rule': 'evenodd' })),
  ticket: solid(p('M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v2.7a2.4 2.4 0 0 0 0 4.6V17a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 17v-2.7a2.4 2.4 0 0 0 0-4.6V7A1.5 1.5 0 0 1 4 5.5M8 9v1.9h8V9zm0 4.1V15h5v-1.9z', { 'fill-rule': 'evenodd' })),
  computer: solid(p('M4.5 3.5h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2m.3 2.3v8.4h14.4V5.8z', { 'fill-rule': 'evenodd' }), r(9.5, 17, 5, 2.2, 0.4), r(7, 19, 10, 2, 1)),
});

const attrsOf = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? Number(v.toFixed(3)) : v]));
// Élément <svg> décoratif (aria-hidden) à la couleur du texte ; nom inconnu : null (rien ne s'affiche, rien ne casse).
export function icon(name, { cls = '' } = {}) {
  if (!Object.hasOwn(ICONS, name ?? '')) return null;
  const { stroke, shapes } = ICONS[name];
  const paint = stroke ? { fill: 'none', stroke: 'currentColor', 'stroke-width': stroke, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } : { fill: 'currentColor' };
  return svg('svg', { class: `ic${cls ? ` ${cls}` : ''}`, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false', ...paint }, shapes.map(([tag, a]) => svg(tag, attrsOf(a))));
}
