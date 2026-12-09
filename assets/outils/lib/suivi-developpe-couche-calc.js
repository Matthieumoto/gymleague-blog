// Suivi de progression au développé couché : pur, sans accès au DOM.
// 1RM estimé : Brzycki M., J. Phys. Educ. Recreat. Dance, 1993, 64(1), 88-90, valable de 1 à 10 répétitions
// (au-delà, l'estimation se dégrade : Reynolds et al., J Strength Cond Res 2006).

import { parseNombre, arrondirDixieme, formaterNombre, entreBornes, entierEntreBornes, dateIsoValide } from './commun.js';
import { nouvelId } from './journal.js';

export { parseNombre, formaterNombre };

export const LIMITES = {
  charge: { min: 1, max: 500 },
  reps: { min: 1, max: 30 },
  series: { min: 1, max: 10 },
  poids: { min: 30, max: 250 },
};
/** Au-delà de ce nombre de répétitions, le 1RM n'est pas estimé. */
export const REPS_MAX_ESTIMATION = 10;
export const METRIQUES = {
  e1rm: { label: '1RM estimé', unite: 'kg' },
  charge: { label: 'Charge de la série', unite: 'kg' },
  volume: { label: 'Volume (charge × répétitions × séries)', unite: 'kg' },
  ratio: { label: '1RM estimé ÷ poids de corps', unite: '×' },
};

const erreur = (champ, message) => ({ champ, message });

/** Brzycki : 1RM = charge × 36 ÷ (37 − répétitions), de 1 à 10 répétitions ; null au-delà. */
export function estimerUnRM(charge, reps) {
  if (!Number.isInteger(reps) || reps < 1 || reps > REPS_MAX_ESTIMATION) return null;
  return (charge * 36) / (37 - reps);
}

/**
 * Valide une saisie du formulaire. `aujourdhui` : date locale AAAA-MM-JJ (une date future est refusée).
 * @returns {{ok: false, erreurs: {champ: string, message: string}[]} | {ok: true, entree: object}}
 */
export function evaluerSaisie(saisie, aujourdhui) {
  const s = saisie ?? {};
  const erreurs = [];
  if (!dateIsoValide(s.date)) erreurs.push(erreur('date', 'Indique une date valide.'));
  else if (s.date > aujourdhui) erreurs.push(erreur('date', 'La date ne peut pas être dans le futur.'));
  const charge = parseNombre(s.charge);
  const reps = parseNombre(s.reps);
  const series = parseNombre(s.series);
  if (!entreBornes(charge, LIMITES.charge)) erreurs.push(erreur('charge', `Charge : entre ${LIMITES.charge.min} et ${LIMITES.charge.max} kg.`));
  if (!entierEntreBornes(reps, LIMITES.reps)) erreurs.push(erreur('reps', `Répétitions : un entier de ${LIMITES.reps.min} à ${LIMITES.reps.max}.`));
  if (!entierEntreBornes(series, LIMITES.series)) erreurs.push(erreur('series', `Séries : un entier de ${LIMITES.series.min} à ${LIMITES.series.max}.`));
  let poids = null;
  if (typeof s.poids === 'string' ? s.poids.trim() !== '' : s.poids !== undefined && s.poids !== null && s.poids !== '') {
    poids = parseNombre(s.poids);
    if (!entreBornes(poids, LIMITES.poids)) erreurs.push(erreur('poids', `Poids de corps : entre ${LIMITES.poids.min} et ${LIMITES.poids.max} kg (ou laisse vide).`));
  }
  if (erreurs.length > 0) return { ok: false, erreurs };
  return { ok: true, entree: { id: nouvelId(), date: s.date, charge, reps, series, poids } };
}

/** Relit une entrée stockée : propre, ou null si elle est invalide. */
export function normaliserEntree(brut, aujourdhui) {
  if (!brut || typeof brut !== 'object') return null;
  const r = evaluerSaisie({ date: brut.date, charge: brut.charge, reps: brut.reps, series: brut.series, poids: brut.poids ?? '' }, aujourdhui ?? '9999-12-31');
  if (!r.ok) return null;
  const id = typeof brut.id === 'string' && /^[a-z0-9]{6,24}$/.test(brut.id) ? brut.id : r.entree.id;
  return { ...r.entree, id };
}

/** Valeur d'une entrée pour une métrique ; null si elle n'existe pas (1RM au-delà de 10 répétitions, ratio sans poids). */
export function valeur(entree, nomMetrique) {
  const un = estimerUnRM(entree.charge, entree.reps);
  if (nomMetrique === 'charge') return entree.charge;
  if (nomMetrique === 'volume') return arrondirDixieme(entree.charge * entree.reps * entree.series);
  if (nomMetrique === 'e1rm') return un === null ? null : arrondirDixieme(un);
  if (nomMetrique === 'ratio') return un === null || entree.poids === null ? null : Math.round((un / entree.poids) * 100) / 100;
  return null;
}

/** Points d'une courbe : une valeur par date (la plus haute ; la somme pour le volume), triés par date. */
export function serie(entrees, nomMetrique) {
  const parDate = new Map();
  for (const e of entrees) {
    const v = valeur(e, nomMetrique);
    if (v === null) continue;
    const avant = parDate.get(e.date);
    if (nomMetrique === 'volume') parDate.set(e.date, arrondirDixieme((avant ?? 0) + v));
    else parDate.set(e.date, Math.max(avant ?? -Infinity, v));
  }
  return [...parDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, v]) => ({ date, valeur: v }));
}

/** Chiffres factuels du journal, sans interprétation. */
export function resume(entrees) {
  if (entrees.length === 0) return null;
  const dates = entrees.map((e) => e.date).sort();
  const estimes = serie(entrees, 'e1rm');
  const meilleur = estimes.reduce((m, p) => (m === null || p.valeur > m.valeur ? p : m), null);
  const dernier = estimes.length > 0 ? estimes[estimes.length - 1] : null;
  return {
    nombre: entrees.length,
    premiere: dates[0],
    derniere: dates[dates.length - 1],
    meilleur,
    dernier,
  };
}

/** Entrées triées de la plus récente à la plus ancienne. */
export function parDateDecroissante(entrees) {
  return [...entrees].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}
