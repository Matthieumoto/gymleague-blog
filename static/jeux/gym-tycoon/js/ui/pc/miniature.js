// Le bureau « Fonte » en petit, dessiné sur l'écran du PC posé dans la salle : même ciel, même soleil à la couleur du club, même
// barre de menus, mêmes disques d'applications. En s'asseyant, le joueur voit s'ouvrir ce que l'écran montrait déjà. Dessin 2D pur :
// g est un contexte de canvas, look { name, color, on } ; sans courant, l'écran est éteint.
import { APP_COLORS } from './icons.js';
import { tint, inkOn } from './colors.js';
import { NAME_MAX } from '../../sim/names.js';

const INK = '#1d1d1f'; const ORANGE = '#ff6a13'; const FONT = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", "Segoe UI", sans-serif';
const TAU = Math.PI * 2; const SIGN = 18;                 // lettres de l'enseigne à pleine taille ; au-delà, elles rapetissent (28 au plus, sim/names.js)
const letters = (t, most) => Array.from(String(t ?? '')).slice(0, most); // par signes entiers : un emoji ne se coupe pas en deux
export const lookKey = ({ name, color, on }) => (on ? `${color}|${name}` : 'off');

export function drawDesktop(g, { name, color, on }, w, h) {
  const u = h / 100;                                      // le dessin est pensé sur 100 unités de haut
  const box = (x, y, bw, bh, fill, r = 0) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x * u, y * u, bw * u, bh * u, r * u); g.fill(); };
  const disc = (x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x * u, y * u, r * u, 0, TAU); g.fill(); };
  const text = (t, x, y, size, fill, align = 'left', weight = 600) => { g.fillStyle = fill; g.font = `${weight} ${size * u}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x * u, y * u); };
  const W = w / u;
  if (!on) { box(0, 0, W, 100, '#16181c'); return; }
  box(0, 0, W, 100, '#eef0f3');
  for (const [r, share] of [[46, 0.05], [34, 0.12], [24, 0.2]]) disc(W / 2, 36, r, tint(color, share));
  disc(W / 2, 36, 15, tint(color, 0.46)); disc(W / 2, 36, 4.6, tint(color, 0.24)); disc(W / 2, 36, 1.8, '#ffffff');
  // La salle vue du trottoir : façade, enseigne, vitrines, rue.
  box(0, 80, W, 20, '#e0e3e8'); box(W * 0.26, 47, W * 0.62, 35, '#ffffff'); for (const [x, bw] of [[0.29, 0.17], [0.49, 0.13], [0.65, 0.2]]) { box(W * x, 60, W * bw, 22, INK); box(W * x + 0.8, 60.8, W * bw - 1.6, 20.4, '#f6f1e8'); box(W * x + 0.8, 66, W * bw - 1.6, 1.6, color); }
  box(W * 0.41, 50, W * 0.32, 7.4, color, 1.2); const sign = letters(String(name ?? '').toLocaleUpperCase('fr'), NAME_MAX); text(sign.join(''), W * 0.57, 54, 4.4 * Math.min(1, SIGN / sign.length), inkOn(color), 'center', 700);
  // Barre de menus, icônes, carte de mission, Dock.
  box(0, 0, W, 6.4, '#fbfbfd'); disc(4.4, 3.2, 1.5, INK); text(letters(name, 24).join(''), 7.4, 3.4, 2.7, INK); box(W - 17, 1.1, 15, 4.2, INK, 2.1); text('Se lever', W - 9.5, 3.4, 2.4, '#ffffff', 'center');
  const apps = Object.values(APP_COLORS); apps.forEach((fill, i) => { const x = 9 + (i % 2) * 15; const y = 16 + Math.floor(i / 2) * 15.5; disc(x, y, 5, fill); disc(W / 2 + (i - (apps.length - 1) / 2) * 9, 93, 3.6, fill); });
  box(W - 46, 9.4, 43, 20, '#fdfdfe', 2.6); box(W - 43, 13, 18, 1.6, ORANGE, 0.8); box(W - 43, 16.6, 31, 2.8, INK, 1.4); box(W - 43, 22.4, 37, 4.2, ORANGE, 2.1);
}
