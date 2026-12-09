// Calcul du niveau au développé couché : pur, sans accès au DOM.
// Seuils : Strength Level, Bench Press Standards (premier tableau de l'article).
// Estimation du 1RM : Brzycki M., J. Phys. Educ. Recreat. Dance, 1993, 64(1), 88-90.

import {
  parseNombre, arrondirDixieme, formaterNombre, entreBornes, entierEntreBornes, ecreter, TOLERANCE,
} from './commun.js';

export { parseNombre, formaterNombre };

export const NIVEAUX = [
  { id: 'debutant', label: 'Débutant', court: 'Déb.', homme: 0.5, femme: 0.3 },
  { id: 'novice', label: 'Novice', court: 'Nov.', homme: 1, femme: 0.5 },
  { id: 'intermediaire', label: 'Intermédiaire', court: 'Inter.', homme: 1.25, femme: 0.75 },
  { id: 'avance', label: 'Avancé', court: 'Avancé', homme: 1.5, femme: 1.1 },
  { id: 'elite', label: 'Élite', court: 'Élite', homme: 2, femme: 1.45 },
];

export const LIMITES = {
  poids: { min: 30, max: 250 },
  charge: { min: 1, max: 500 },
  reps: { min: 1, max: 10 },
};

const SEXES = ['homme', 'femme'];
const MODES = ['max', 'serie'];
// La dernière zone de la jauge (au-dessus d'élite) s'étend jusqu'à ce multiple du seuil élite.
const MARGE_ELITE = 1.25;
const ZONES = NIVEAUX.length + 1;

const erreur = (champ, message) => ({ champ, message });
const messageCharge = (nom) => `Indique ${nom} entre ${LIMITES.charge.min} et ${LIMITES.charge.max} kg.`;

/** Brzycki (1993) : 1RM = charge × 36 / (37 − répétitions). */
export function estimerUnRM(charge, reps) {
  return (charge * 36) / (37 - reps);
}

function lireChamps(entree) {
  const e = entree ?? {};
  const erreurs = [];
  if (!SEXES.includes(e.sexe)) erreurs.push(erreur('sexe', 'Choisis Homme ou Femme.'));
  if (!MODES.includes(e.mode)) erreurs.push(erreur('mode', 'Choisis comment renseigner ta force.'));
  const poids = parseNombre(e.poids);
  if (!entreBornes(poids, LIMITES.poids)) {
    erreurs.push(erreur('poids', `Indique ton poids de corps entre ${LIMITES.poids.min} et ${LIMITES.poids.max} kg.`));
  }
  if (e.mode === 'max') {
    const max = parseNombre(e.max);
    if (!entreBornes(max, LIMITES.charge)) erreurs.push(erreur('max', messageCharge('ton maximum')));
    return { erreurs, valeurs: { sexe: e.sexe, mode: e.mode, poids, max } };
  }
  if (e.mode === 'serie') {
    const charge = parseNombre(e.charge);
    const reps = parseNombre(e.reps);
    if (!entreBornes(charge, LIMITES.charge)) erreurs.push(erreur('charge', messageCharge('la charge de ta série')));
    if (!entierEntreBornes(reps, LIMITES.reps)) {
      erreurs.push(erreur('reps', `Indique un nombre entier de répétitions entre ${LIMITES.reps.min} et ${LIMITES.reps.max}.`));
    }
    return { erreurs, valeurs: { sexe: e.sexe, mode: e.mode, poids, charge, reps } };
  }
  return { erreurs, valeurs: {} };
}

/** Position (0 à 1) sur la jauge : zones de largeur égale, une par niveau plus une sous le débutant. */
export function positionJauge(ratio, sexe) {
  const seuils = NIVEAUX.map((n) => n[sexe]);
  const zone = seuils.filter((seuil) => ratio >= seuil - TOLERANCE).length;
  const bas = zone === 0 ? 0 : seuils[zone - 1];
  const haut = zone < seuils.length ? seuils[zone] : seuils[seuils.length - 1] * MARGE_ELITE;
  const fraction = ecreter((ratio - bas) / (haut - bas), 0, 1);
  return ecreter((zone + fraction) / ZONES, 0, 1);
}

function palierSuivant(indexNiveau, sexe, poids, unRM) {
  const suivant = NIVEAUX[indexNiveau + 1];
  if (!suivant) return null;
  const kg = Math.ceil(suivant[sexe] * poids - TOLERANCE);
  return {
    label: suivant.label,
    ratio: suivant[sexe],
    kg,
    ecart: Math.max(0.1, arrondirDixieme(kg - unRM)),
  };
}

/** Évalue le niveau. Retourne { ok: true, … } ou { ok: false, erreurs: [{ champ, message }] }. */
export function evaluer(entree) {
  const { erreurs, valeurs } = lireChamps(entree);
  if (erreurs.length > 0) return { ok: false, erreurs };
  const { sexe, mode, poids } = valeurs;
  const estime = mode === 'serie';
  const unRM = estime ? estimerUnRM(valeurs.charge, valeurs.reps) : valeurs.max;
  const ratio = unRM / poids;
  const indexNiveau = NIVEAUX.filter((n) => ratio >= n[sexe] - TOLERANCE).length - 1;

  return {
    ok: true,
    sexe,
    poids,
    unRM,
    estime,
    ratio,
    indexNiveau,
    niveau: indexNiveau >= 0 ? NIVEAUX[indexNiveau] : null,
    prochain: palierSuivant(indexNiveau, sexe, poids, unRM),
    position: positionJauge(ratio, sexe),
  };
}
