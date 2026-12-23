// Dessin de l'écran de la caisse : le nom de la salle, six touches et le ticket en cours. Grandes lettres : il se lit debout, à 60 cm.
// Aucune marque, aucun prix inventé : seul le montant de la dernière vente s'affiche. Coordonnées pour une planche de 1024 sur 640.
import { INK, euros, text } from './screen-ink.js';

const KEYS = Object.freeze([['Abonnement', 'carte'], ['Séance', 'haltere'], ['Boisson', 'verre'], ['Serviette', 'serviette'], ['Cadenas', 'cadenas'], ['Badge', 'badge']]);
const PANEL = '#14171c'; const TILE = '#1f242b'; const DEEP = '#0a2415';
const box = (g, x, y, w, h, r, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const line = (g, points) => { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };

// Pictogrammes au trait, dans un carré de 56 dont (x, y) est le coin.
const ICONS = {
  carte(g, x, y) { g.beginPath(); g.roundRect(x + 3, y + 10, 50, 36, 6); g.stroke(); line(g, [[x + 3, y + 22], [x + 53, y + 22]]); line(g, [[x + 12, y + 36], [x + 26, y + 36]]); },
  haltere(g, x, y) { line(g, [[x + 16, y + 28], [x + 40, y + 28]]); for (const [dx, h] of [[14, 32], [42, 32], [5, 18], [51, 18]]) line(g, [[x + dx, y + 28 - h / 2], [x + dx, y + 28 + h / 2]]); },
  verre(g, x, y) { line(g, [[x + 13, y + 8], [x + 18, y + 50], [x + 38, y + 50], [x + 43, y + 8], [x + 13, y + 8]]); line(g, [[x + 15, y + 24], [x + 41, y + 24]]); },
  serviette(g, x, y) { g.beginPath(); g.roundRect(x + 10, y + 6, 36, 44, 5); g.stroke(); line(g, [[x + 10, y + 36], [x + 46, y + 36]]); line(g, [[x + 10, y + 42], [x + 46, y + 42]]); },
  cadenas(g, x, y) { g.beginPath(); g.roundRect(x + 10, y + 25, 36, 26, 5); g.stroke(); g.beginPath(); g.arc(x + 28, y + 24, 12, Math.PI, 0); g.stroke(); line(g, [[x + 28, y + 35], [x + 28, y + 41]]); },
  badge(g, x, y) { g.beginPath(); g.roundRect(x + 13, y + 13, 30, 38, 5); g.stroke(); line(g, [[x + 22, y + 5], [x + 34, y + 5]]); g.beginPath(); g.arc(x + 28, y + 27, 5, 0, Math.PI * 2); g.stroke(); line(g, [[x + 20, y + 42], [x + 36, y + 42]]); },
};
// Coupe un nom de salle trop long, pour qu'il n'entre jamais dans la colonne du ticket.
function fitted(g, value, size, room) { g.font = `600 ${size}px sans-serif`; if (g.measureText(value).width <= room) return value; let s = value; while (s.length > 1 && g.measureText(`${s}…`).width > room) s = s.slice(0, -1); return `${s.trimEnd()}…`; }

export function drawTill(g, w, h, { total = 0, name = '' }) {
  g.save(); g.scale(w / 1024, h / 640); g.lineJoin = 'round'; g.lineCap = 'round';
  box(g, 28, 30, 14, 44, 7, INK.accent); text(g, fitted(g, name || 'Accueil', 42, 520), 58, 67, 42);
  KEYS.forEach(([label, icon], i) => {
    const x = 28 + (i % 2) * 290; const y = 104 + Math.floor(i / 2) * 172; const first = i === 0; const ink = first ? '#1d1006' : INK.text;
    box(g, x, y, 274, 156, 18, first ? INK.accent : TILE); g.strokeStyle = first ? ink : INK.accent; g.lineWidth = 4.5; ICONS[icon](g, x + 20, y + 20); text(g, label, x + 20, y + 130, 38, ink, 600);
  });
  // Ticket : la ligne vendue, le total, puis l'état du paiement.
  box(g, 622, 30, 374, 580, 18, PANEL); text(g, 'Ticket', 650, 86, 36, INK.soft, 500); g.strokeStyle = '#333a43'; g.lineWidth = 2; line(g, [[650, 110], [968, 110]]);
  if (total) { text(g, 'Abonnement', 650, 168, 36); text(g, '1 mois', 650, 212, 32, INK.soft, 500); } else text(g, 'Prêt', 650, 168, 36, INK.soft, 500);
  line(g, [[650, 360], [968, 360]]); text(g, 'Total', 650, 410, 36, INK.soft, 500); text(g, euros(total), 968, 484, 72, total ? INK.good : INK.text, 600, 'right');
  box(g, 646, 518, 326, 72, 14, total ? DEEP : INK.accent); text(g, total ? 'Payé' : 'Encaisser', total ? 834 : 809, 567, 38, total ? INK.good : '#1d1006', 600, 'center');
  if (total) { g.strokeStyle = INK.good; g.lineWidth = 7; line(g, [[738, 554], [750, 567], [772, 541]]); }
  g.restore();
}
