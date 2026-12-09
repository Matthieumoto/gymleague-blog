// Courbe SVG accessible. Les valeurs sont posées avec textContent et setAttribute : jamais de HTML construit à la main.
import { creer } from './dom.js';
import { projeter } from './graphique.js';
import { formaterNombre, formaterDate } from './commun.js';

const NS = 'http://www.w3.org/2000/svg';
const LARGEUR = 360;
const HAUTEUR = 240;
const MARGE = { haut: 14, bas: 28, gauche: 44, droite: 16 };

function noeud(nom, attrs = {}, texte) {
  const el = document.createElementNS(NS, nom);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (texte !== undefined) el.textContent = texte;
  return el;
}

/**
 * @param {{date: string, valeur: number}[]} points  Triés par date, au moins un point.
 * @param {{unite: string, titre: string, decimales?: number}} options
 * @returns {HTMLElement} <figure> avec le SVG et sa légende
 */
export function creerGraphique(points, { unite, titre, decimales = 1 }) {
  const proj = projeter(points, { largeur: LARGEUR, hauteur: HAUTEUR, marge: MARGE });
  const fmt = (v) => formaterNombre(v, decimales);
  const premier = points[0];
  const dernier = points[points.length - 1];
  const description = points.length === 1
    ? `${titre} : une seule valeur, ${fmt(premier.valeur)} ${unite} le ${formaterDate(premier.date)}.`
    : `${titre} : ${points.length} dates, de ${fmt(premier.valeur)} ${unite} le ${formaterDate(premier.date)} à ${fmt(dernier.valeur)} ${unite} le ${formaterDate(dernier.date)}.`;

  const svg = noeud('svg', { viewBox: `0 0 ${LARGEUR} ${HAUTEUR}`, class: 'outil-courbe', role: 'img', 'aria-label': description, focusable: 'false' });
  for (const g of proj.graduations) {
    svg.append(
      noeud('line', { x1: MARGE.gauche, x2: LARGEUR - MARGE.droite, y1: g.y, y2: g.y, class: 'outil-g-grille' }),
      noeud('text', { x: MARGE.gauche - 6, y: g.y + 4, class: 'outil-g-texte outil-g-fin', 'text-anchor': 'end' }, formaterNombre(g.valeur, g.valeur % 1 === 0 ? 0 : 1)),
    );
  }
  if (proj.points.length > 1) svg.append(noeud('path', { d: proj.chemin, class: 'outil-g-ligne' }));
  for (const p of proj.points) svg.append(noeud('circle', { cx: p.x, cy: p.y, r: 3.5, class: 'outil-g-point' }));
  const dernierProj = proj.points[proj.points.length - 1];
  const bord = dernierProj.x > LARGEUR - 60 ? 'end' : 'middle';
  svg.append(noeud('text', { x: dernierProj.x, y: dernierProj.y - 9, class: 'outil-g-texte outil-g-valeur', 'text-anchor': bord }, `${fmt(dernier.valeur)} ${unite}`));
  const y = HAUTEUR - 8;
  if (proj.points.length === 1) {
    svg.append(noeud('text', { x: dernierProj.x, y, class: 'outil-g-texte', 'text-anchor': 'middle' }, formaterDate(premier.date, true)));
  } else {
    svg.append(
      noeud('text', { x: proj.points[0].x, y, class: 'outil-g-texte', 'text-anchor': 'start' }, formaterDate(premier.date, true)),
      noeud('text', { x: dernierProj.x, y, class: 'outil-g-texte', 'text-anchor': 'end' }, formaterDate(dernier.date, true)),
    );
  }
  return creer('figure', { classe: 'outil-graphique' }, svg, creer('figcaption', { texte: `${titre} (${unite}). Les valeurs sont aussi dans le tableau ci-dessous.` }));
}

/** Données d'un graphique pour le PDF : mêmes calculs que le SVG, dans un cadre de 495 × 160 points. */
export function courbePdf(points, { unite, titre, decimales = 1 }) {
  const largeur = 495;
  const hauteur = 160;
  const proj = projeter(points, { largeur, hauteur, marge: { haut: 8, bas: 20, gauche: 40, droite: 14 } });
  return {
    points: proj.points,
    graduations: proj.graduations.map((g) => ({ texte: formaterNombre(g.valeur, g.valeur % 1 === 0 ? 0 : decimales), y: g.y })),
    etiquettesX: points.length === 1
      ? [{ texte: formaterDate(points[0].date, true), x: proj.points[0].x }]
      : [{ texte: formaterDate(points[0].date, true), x: proj.points[0].x }, { texte: formaterDate(points[points.length - 1].date, true), x: proj.points[proj.points.length - 1].x }],
    legende: `${titre} (${unite})`,
    largeur,
    hauteur,
    margeGauche: 40,
  };
}
