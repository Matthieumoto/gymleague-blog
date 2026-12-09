// Contenu des exports du suivi au développé couché : CSV et document PDF. Pur : aucun accès au DOM.
import { formaterNombre, formaterDate } from './commun.js';
import { versCsv } from './export.js';
import { valeur, resume, serie, METRIQUES } from './suivi-developpe-couche-calc.js';

export const COLONNES_CSV = ['Date', 'Charge (kg)', 'Répétitions', 'Séries', 'Poids de corps (kg)', 'Volume (kg)', '1RM estimé Brzycki (kg)'];

const parDate = (entrees) => [...entrees].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

/** CSV : une ligne par entrée, de la plus ancienne à la plus récente. Nombres au format français. */
export function csvSuivi(entrees) {
  const lignes = parDate(entrees).map((e) => [e.date, e.charge, e.reps, e.series, e.poids, valeur(e, 'volume'), valeur(e, 'e1rm')]);
  return versCsv(COLONNES_CSV, lignes);
}

export function nomFichier(extension, aujourdhui) {
  return `suivi-developpe-couche-${aujourdhui}.${extension}`;
}

/** Document PDF (voir export.js) : résumé factuel, courbe de la métrique choisie, tableau complet. */
export function documentPdfSuivi(entrees, nomMetrique, aujourdhui, fabriquerCourbe) {
  const r = resume(entrees);
  const lignesResume = [`${r.nombre} entrée${r.nombre > 1 ? 's' : ''}, du ${formaterDate(r.premiere)} au ${formaterDate(r.derniere)}.`];
  if (r.meilleur) lignesResume.push(`Meilleur 1RM estimé : ${formaterNombre(r.meilleur.valeur, 1)} kg le ${formaterDate(r.meilleur.date)}.`);
  lignesResume.push('1RM estimé avec la formule de Brzycki (1993), de 1 à 10 répétitions : une estimation, pas une mesure.');
  const points = serie(entrees, nomMetrique);
  const meta = METRIQUES[nomMetrique];
  return {
    titre: 'Suivi du développé couché',
    lignesResume,
    courbe: points.length > 0 ? fabriquerCourbe(points, { unite: meta.unite, titre: meta.label, decimales: nomMetrique === 'ratio' ? 2 : 1 }) : null,
    colonnes: ['Date', 'Charge (kg)', 'Rép.', 'Séries', 'Poids (kg)', 'Volume (kg)', '1RM estimé (kg)'],
    lignes: parDate(entrees).map((e) => [
      formaterDate(e.date), formaterNombre(e.charge, 2), String(e.reps), String(e.series),
      e.poids === null ? '' : formaterNombre(e.poids, 1), formaterNombre(valeur(e, 'volume'), 1),
      valeur(e, 'e1rm') === null ? '' : formaterNombre(valeur(e, 'e1rm'), 1),
    ]),
    pied: `gymleague.fr - exporté le ${formaterDate(aujourdhui)} - données conservées sur ton appareil uniquement`,
  };
}
