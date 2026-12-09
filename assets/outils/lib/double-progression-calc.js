// Double progression : pur, sans accès au DOM.
// La règle (garder la charge jusqu'au haut de la fourchette sur toutes les séries, puis ajouter un palier) est une
// convention de terrain, pas un résultat d'étude. Le seul repère sourcé est celui de l'ACSM (2009) : augmenter la
// charge de 2 à 10 % quand on réussit une à deux répétitions de plus que prévu (Med Sci Sports Exerc 41(3):687-708).

import { parseNombre, arrondirDixieme, formaterNombre, entreBornes, entierEntreBornes, dateIsoValide, TOLERANCE } from './commun.js';
import { nouvelId } from './journal.js';

export { parseNombre, formaterNombre };

export const LIMITES = {
  fourchette: { min: 1, max: 50 },
  reps: { min: 1, max: 50 },
  series: { min: 1, max: 8 },
  charge: { min: 0.5, max: 500 },
  pas: { min: 0.25, max: 50 },
};
/** Repère ACSM 2009 : hausse de charge de 2 à 10 %. */
export const REPERE_ACSM = { min: 2, max: 10 };
export const LONGUEUR_NOM_MAX = 40;
export const METRIQUES = {
  charge: { label: 'Charge', unite: 'kg' },
  reps: { label: 'Répétitions totales', unite: 'rép.' },
  volume: { label: 'Volume (charge × répétitions)', unite: 'kg' },
};

const erreur = (champ, message) => ({ champ, message });
const arrondi2 = (n) => Math.round(n * 100) / 100;

/** Série de répétitions saisies (valeurs vides ignorées) ; null si une valeur n'est pas un entier valide. */
function lireReps(valeurs, nombre) {
  const reps = [];
  for (let i = 0; i < nombre; i += 1) {
    const v = parseNombre(valeurs[i]);
    if (!entierEntreBornes(v, LIMITES.reps)) return null;
    reps.push(v);
  }
  return reps;
}

/** Hausse de charge en % : pas / charge. */
export function pourcentagePas(charge, pas) {
  return (pas / charge) * 100;
}

/** Le palier est-il dans le repère ACSM (2 à 10 %) ? */
export function palierDansRepere(charge, pas) {
  const p = pourcentagePas(charge, pas);
  return p >= REPERE_ACSM.min - TOLERANCE && p <= REPERE_ACSM.max + TOLERANCE;
}

/**
 * @param {{repMin: unknown, repMax: unknown, series: unknown, charge: unknown, pas: unknown, reps: unknown[]}} entree
 * @returns {{ok: false, erreurs: {champ: string, message: string}[]} | {ok: true, decision: 'augmenter'|'garder'|'alleger', ...}}
 */
export function evaluer(entree) {
  const e = entree ?? {};
  const erreurs = [];
  const repMin = parseNombre(e.repMin);
  const repMax = parseNombre(e.repMax);
  const series = parseNombre(e.series);
  const charge = parseNombre(e.charge);
  const pas = parseNombre(e.pas);
  if (!entierEntreBornes(repMin, LIMITES.fourchette)) erreurs.push(erreur('repMin', `Bas de la fourchette : un entier de ${LIMITES.fourchette.min} à ${LIMITES.fourchette.max}.`));
  if (!entierEntreBornes(repMax, LIMITES.fourchette)) erreurs.push(erreur('repMax', `Haut de la fourchette : un entier de ${LIMITES.fourchette.min} à ${LIMITES.fourchette.max}.`));
  if (erreurs.length === 0 && repMax <= repMin) erreurs.push(erreur('repMax', 'Le haut de la fourchette doit dépasser le bas (par exemple 8 et 12).'));
  if (!entierEntreBornes(series, LIMITES.series)) erreurs.push(erreur('series', `Nombre de séries : un entier de ${LIMITES.series.min} à ${LIMITES.series.max}.`));
  if (!entreBornes(charge, LIMITES.charge)) erreurs.push(erreur('charge', `Charge : entre ${LIMITES.charge.min} et ${LIMITES.charge.max} kg.`));
  if (!entreBornes(pas, LIMITES.pas)) erreurs.push(erreur('pas', `Palier de charge : entre ${LIMITES.pas.min} et ${LIMITES.pas.max} kg.`));
  const reps = entierEntreBornes(series, LIMITES.series) ? lireReps(e.reps ?? [], series) : null;
  if (entierEntreBornes(series, LIMITES.series) && reps === null) erreurs.push(erreur('reps', `Répétitions de chaque série : des entiers de ${LIMITES.reps.min} à ${LIMITES.reps.max}.`));
  if (erreurs.length > 0) return { ok: false, erreurs };

  const faible = Math.min(...reps);
  const total = reps.reduce((a, b) => a + b, 0);
  const base = { ok: true, repMin, repMax, series, charge, pas, reps, faible, total, volume: arrondirDixieme(charge * total) };
  const pourcentage = arrondirDixieme(pourcentagePas(charge, pas));
  const repere = { pourcentage, dansRepere: palierDansRepere(charge, pas) };

  if (faible >= repMax) {
    return { ...base, decision: 'augmenter', chargeSuivante: arrondi2(charge + pas), objectifReps: repMin, repere };
  }
  if (faible < repMin) {
    const plus = Math.max(arrondi2(charge - pas), 0);
    return { ...base, decision: 'alleger', chargeSuivante: plus >= LIMITES.charge.min ? plus : charge, objectifReps: repMin, repere };
  }
  return { ...base, decision: 'garder', chargeSuivante: charge, objectifReps: Math.min(repMax, faible + 1), repere };
}

// ---------- Journal ----------

/** Entrée de journal : une séance d'un exercice (charge commune, répétitions série par série). */
export function normaliserEntree(brut, aujourdhui) {
  if (!brut || typeof brut !== 'object') return null;
  const nom = typeof brut.nom === 'string' ? brut.nom.replace(/[\p{Cc}\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, '').trim().replace(/\s+/g, ' ') : '';
  if (nom.length < 1 || nom.length > LONGUEUR_NOM_MAX) return null;
  if (!dateIsoValide(brut.date) || (aujourdhui && brut.date > aujourdhui)) return null;
  const charge = parseNombre(brut.charge);
  if (!entreBornes(charge, LIMITES.charge)) return null;
  if (!Array.isArray(brut.reps) || brut.reps.length < 1 || brut.reps.length > LIMITES.series.max) return null;
  const reps = brut.reps.map(parseNombre);
  if (!reps.every((r) => entierEntreBornes(r, LIMITES.reps))) return null;
  const repMin = parseNombre(brut.repMin);
  const repMax = parseNombre(brut.repMax);
  if (!entierEntreBornes(repMin, LIMITES.fourchette) || !entierEntreBornes(repMax, LIMITES.fourchette) || repMax <= repMin) return null;
  const id = typeof brut.id === 'string' && /^[a-z0-9]{6,24}$/.test(brut.id) ? brut.id : nouvelId();
  return { id, nom, date: brut.date, charge, reps, repMin, repMax };
}

export function metrique(entree, nomMetrique) {
  const total = entree.reps.reduce((a, b) => a + b, 0);
  if (nomMetrique === 'charge') return entree.charge;
  if (nomMetrique === 'reps') return total;
  return arrondirDixieme(entree.charge * total);
}

/** Exercices présents dans le journal, du plus récent au plus ancien. */
export function exercices(entrees) {
  const vus = new Map();
  for (const e of [...entrees].sort((a, b) => a.date.localeCompare(b.date))) vus.set(e.nom, e.date);
  return [...vus.entries()].sort((a, b) => b[1].localeCompare(a[1])).map(([nom]) => nom);
}

/** Points du graphique pour un exercice : une valeur par date (la plus haute si deux séances le même jour). */
export function serie(entrees, nom, nomMetrique) {
  const parDate = new Map();
  for (const e of entrees.filter((x) => x.nom === nom)) {
    const v = metrique(e, nomMetrique);
    parDate.set(e.date, Math.max(parDate.get(e.date) ?? -Infinity, v));
  }
  return [...parDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, valeur]) => ({ date, valeur }));
}
