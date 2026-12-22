// Fond d'écran de Fonte : la salle vue du trottoir, dessinée pour le jeu, tout en aplats clairs. L'enseigne, le bandeau et le
// soleil (un disque de fonte) prennent la couleur du club. Repère de dessin : 88 unités par mètre, sol à 860. Décor pur.
import { svg } from '../dom.js';
import { tint, inkOn } from './colors.js';

const M = 88; const X0 = 432; const GROUND = 860; const NAME_PX = 43; const NAME_FULL = 15;      // taille du nom, réduite au-delà de 15 signes
const x = (m) => X0 + m * M; const y = (m) => GROUND - m * M; const n = (v) => Number(v.toFixed(1));
const rect = (a, b, w, h, fill, rx = 0) => svg('rect', { x: n(a), y: n(b), width: n(w), height: n(h), fill, rx: rx || null });
const circle = (cx, cy, r, fill) => svg('circle', { cx, cy, r, fill });
const path = (d, a) => svg('path', { d, ...a });
const text = (v, a) => { const t = svg('text', { 'text-anchor': 'middle', 'font-weight': 700, ...a }); t.textContent = v; return t; };
const INK = '#1d1d1f'; const IRON = '#8d949f'; const SKY = '#eef0f3'; const PALE = '#fbf3ec';
// Halos du soleil : rayon, part de la couleur du club, fond du mélange (le ciel au loin, du blanc près du disque).
const HALOS = Object.freeze([[1010, 0.012, SKY], [830, 0.03, SKY], [670, 0.055, '#f7f6f5'], [520, 0.1, '#ffffff'], [385, 0.15, '#ffffff'], [270, 0.22, '#ffffff']]);

function building(ix, iy, w, floors, cols, { wall, shade, lit, seed }) {
  const step = w / cols; let k = seed; const out = [rect(ix, iy, w, GROUND - iy, wall), rect(ix - 8, iy - 12, w + 16, 16, shade)];
  for (let r = 0; r < floors; r += 1) for (let c = 0; c < cols; c += 1) {
    k = (k * 73 + 41) % 997;                                        // fenêtres allumées : toujours les mêmes
    out.push(rect(ix + step * c + step * 0.27, iy + 44 + r * 112, step * 0.46, 66, k % 9 < 3 ? lit : shade, 2), rect(ix + step * c + step * 0.22, iy + 112 + r * 112, step * 0.56, 6, shade));
  }
  return out;
}
// Machines vues de face depuis la rue, mêmes couleurs que les modèles du jeu.
const bench = (bx, b) => [rect(bx - 62, b - 96, 9, 96, '#2457c5'), rect(bx + 53, b - 96, 9, 96, '#2457c5'), rect(bx - 26, b - 48, 52, 14, '#23262b', 4), rect(bx - 8, b - 36, 16, 36, '#2457c5'), rect(bx - 34, b - 7, 68, 7, '#1b459f'),
  rect(bx - 104, b - 100, 208, 5, '#b9bec6'), ...[-98, 87].map((o) => rect(bx + o, b - 122, 11, 48, INK, 4)), ...[-85, 78].map((o) => rect(bx + o, b - 114, 7, 32, INK, 3))];
const rack = (bx, b) => [...[-54, 47].map((o) => rect(bx + o, b - 62, 7, 62, '#444b57')), ...[60, 32].map((h) => rect(bx - 56, b - h, 112, 7, '#59616f')),
  ...[0, 1, 2, 3, 4].flatMap((i) => [circle(bx - 40 + i * 20, b - 69, 9, INK), circle(bx - 40 + i * 20, b - 69, 3, '#59616f')])];
const treadmill = (bx, b) => [rect(bx - 40, b - 20, 80, 14, '#30343b', 3), rect(bx - 34, b - 25, 68, 6, '#17181b', 2), ...[-38, 31].map((o) => rect(bx + o, b - 118, 7, 100, '#30343b')), rect(bx - 42, b - 136, 84, 24, '#17181b', 5), rect(bx - 26, b - 129, 52, 9, '#30c46b', 3)];
const pulldown = (bx, b) => [rect(bx - 60, b - 8, 120, 8, '#1f2a44'), ...[-50, 41].map((o) => rect(bx + o, b - 170, 9, 164, '#1f2a44')), rect(bx - 60, b - 182, 120, 13, '#b3262d', 5), rect(bx - 24, b - 56, 48, 13, '#23262b', 4), rect(bx - 5, b - 44, 10, 40, '#1f2a44'),
  ...[-62, 62].flatMap((o) => [circle(bx + o, b - 104, 19, INK), circle(bx + o, b - 104, 6, '#b9bec6')])];
const lamp = (lx, l) => path(`M${lx} ${y(3.42)}h${l}l${l * 0.12} 12h${-l * 1.24}z`, { fill: '#fffdf8' });

// Baie vitrée de a à b mètres : murs, sol et machines derrière la vitre, montants devant.
function bay(a, b, posts, inside, color) {
  const gx = x(a); const w = (b - a) * M; const h = 3.45 * M; const top = y(3.5); const floor = y(0.92); const id = `pc-bay-${Math.round(a * 10)}`;
  return [svg('clipPath', { id }, svg('rect', { x: gx, y: top, width: w, height: h })),
    svg('g', { 'clip-path': `url(#${id})` }, rect(gx, top, w, h, '#f6f1e8'), rect(gx, top, w, 40, '#d8d4cc'), rect(gx, y(2.28), w, 15, color), rect(gx, floor, w, GROUND - floor, '#46494f'), rect(gx, floor, w, 7, '#34363b'), ...inside),
    svg('g', { fill: 'none', stroke: INK, 'stroke-width': 9 }, svg('rect', { x: gx, y: top, width: w, height: h - 2 }), path(`M${gx} ${y(2.62)}h${w}${posts.map((m) => `M${x(m)} ${top}v${h}`).join('')}`, { 'stroke-width': 7 })), rect(gx - 4, GROUND - 16, w + 8, 16, INK)];
}

// name, color : le club. Renvoie le <svg> du fond, à remplacer quand l'un des deux change. Écran moins large que 16:9 : c'est la droite
// du dessin qui sort, les icônes restent sur le mur aveugle.
export function wallpaper({ name, color }) {
  const sun = tint(color, 0.46); const soft = tint(color, 0.24); const label = String(name ?? '').toLocaleUpperCase('fr');
  const office = [lamp(x(0.9), 110), lamp(x(2.7), 110), rect(x(0.5), y(1.3), 70, 50, INK, 4), rect(x(0.5) + 5, y(1.3) + 5, 60, 38, '#2f6fe0', 2), rect(x(0.2), y(0.86), 130, 9, '#efe6d8'), rect(x(2.05), y(1), 150, 88, '#c99a62'), rect(x(1.95), y(1.08), 168, 11, '#f5eee2'), rect(x(2.9), y(1.34), 46, 24, '#23262b', 3)];
  const hall = [lamp(x(8.2), 110), lamp(x(10.2), 110), rect(x(7.7), y(2.7), 175, 150, '#bcc0c5'), ...rack(x(8.4), y(0.55)), ...pulldown(x(9.78), y(0.34)), ...treadmill(x(11.15), y(0.3))];
  return svg('svg', { class: 'pc-wall', viewBox: '0 0 1920 1080', preserveAspectRatio: 'xMinYMax slice', 'aria-hidden': 'true', focusable: 'false' },
    rect(0, 0, 1920, 1080, SKY), HALOS.map(([r, share, base]) => circle(960, 352, r, tint(color, share, base))),
    circle(960, 352, 168, sun), svg('circle', { cx: 960, cy: 352, r: 146, fill: 'none', stroke: soft, 'stroke-width': 6 }), circle(960, 352, 50, soft), circle(960, 352, 38, sun), circle(960, 352, 19, '#fff'), text('25', { x: 960, y: 277, 'font-size': 52, 'letter-spacing': -1, fill: soft }),
    path('M0 640V470h90v-46h120v70h110v-104h96v64h120v-88h70v-40h64v128h110v60h330v-84h84v-52h96v96h130v-70h100v-60h84v118h130v-40h186V640z', { fill: '#dfe2e7' }),
    // Mur aveugle de l'immeuble voisin : une grande surface calme, les icônes du bureau s'y posent.
    rect(-40, 150, 442, GROUND - 150, '#e4e7ec'), rect(-48, 136, 458, 18, '#cdd2da'), rect(-40, 720, 442, 140, '#dadee4'), rect(-40, 716, 442, 5, SKY), path('M352 154v566', { stroke: '#d3d7de', 'stroke-width': 12 }), path('M344 300h16M344 470h16M344 640h16', { stroke: '#cdd2da', 'stroke-width': 5 }),
    building(1520, 180, 440, 6, 5, { wall: '#dde0e6', shade: '#c2c8d2', lit: '#ffe6c7', seed: 31 }),
    rect(x(-0.35), y(4.5), 12.7 * M, 4.5 * M, '#ffffff'), rect(x(-0.5), y(4.62), 13 * M, 15, '#dcdee3'),
    bay(0.15, 4.35, [1.55, 2.95], office, color), bay(4.7, 7.3, [6], [lamp(x(5.4), 110), ...bench(x(6), y(0.42))], color), bay(7.65, 11.85, [9.05, 10.45], hall, color),
    rect(x(3.2), y(4.34), 5.6 * M, 66, color, 8), text(label, { x: x(6), y: y(4.34) + 48, 'font-size': Math.min(NAME_PX, Math.round((NAME_PX * NAME_FULL) / Math.max(1, label.length))), 'letter-spacing': 1.5, fill: inkOn(color) }),
    rect(0, GROUND, 1920, 62, '#e6e7ea'), rect(0, GROUND + 62, 1920, 9, '#cfd2d8'), rect(0, GROUND + 71, 1920, 220, '#cdd1d8'),
    [[0.15, 4.35], [4.7, 7.3], [7.65, 11.85]].map(([a, b]) => path(`M${x(a)} ${GROUND}h${(b - a) * M}l${(b - 6) * 16} 62h${-((b - a) * M + (b - a) * 16)}z`, { fill: PALE })),
    [60, 420, 780, 1140, 1500, 1860].map((v) => rect(v, 992, 190, 9, '#f3f4f6', 4)),
    rect(1560, 520, 11, 352, IRON), path('M1565 524c0-34-20-46-60-46', { fill: 'none', stroke: IRON, 'stroke-width': 10 }), path('M1476 474h50l8 22h-66z', { fill: IRON }), path('M1470 496h62l-8 12h-46z', { fill: '#fff3df' }), rect(1552, 850, 27, 26, IRON, 5));
}
