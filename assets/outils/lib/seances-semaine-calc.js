// Position par rapport aux repères de l'OMS (2020) et de l'ACSM (2009) : pur, sans accès au DOM.
// Combinaison modérée + soutenue : 1 minute soutenue compte pour 2 minutes modérées.

import {
  parseNombre, formaterNombre, entierEntreBornes, ecreter,
} from './commun.js';

export { parseNombre, formaterNombre };

export const REPERES = {
  moderee: { min: 150, max: 300 },
  soutenue: { min: 75, max: 150 },
  joursMin: 2,
  equivalence: 2,
};

export const NIVEAUX = [
  { id: 'novice', label: 'Novice', min: 2, max: 3 },
  { id: 'intermediaire', label: 'Intermédiaire', min: 3, max: 4 },
  { id: 'avance', label: 'Avancé', min: 4, max: 5 },
];

export const LIMITES = { minutes: { min: 0, max: 3000 }, jours: { min: 0, max: 7 } };
// La jauge va de 0 à cette valeur, en minutes modérées équivalentes.
export const ECHELLE_MAX = 450;

const erreur = (champ, message) => ({ champ, message });
const messageMinutes = (nom) => `Indique les minutes ${nom} par semaine, en nombre entier entre ${LIMITES.minutes.min} et ${LIMITES.minutes.max}.`;

export function minutesEquivalentes(moderee, soutenue) {
  return moderee + REPERES.equivalence * soutenue;
}

export function positionJauge(minutes) {
  return ecreter(minutes / ECHELLE_MAX, 0, 1);
}

function statutPlage(valeur, min, max) {
  if (valeur < min) return 'sous';
  return valeur > max ? 'au-dessus' : 'dans';
}

function lireChamps(e) {
  const erreurs = [];
  const niveau = NIVEAUX.find((n) => n.id === e.niveau);
  if (!niveau) erreurs.push(erreur('niveau', 'Choisis ton niveau : novice, intermédiaire ou avancé.'));
  const moderee = parseNombre(e.moderee);
  const soutenue = parseNombre(e.soutenue);
  const jours = parseNombre(e.jours);
  if (!entierEntreBornes(moderee, LIMITES.minutes)) erreurs.push(erreur('moderee', messageMinutes("d'endurance modérée")));
  if (!entierEntreBornes(soutenue, LIMITES.minutes)) erreurs.push(erreur('soutenue', messageMinutes("d'endurance soutenue")));
  if (!entierEntreBornes(jours, LIMITES.jours)) {
    erreurs.push(erreur('jours', `Indique un nombre entier de jours entre ${LIMITES.jours.min} et ${LIMITES.jours.max}.`));
  }

  return { erreurs, niveau, moderee, soutenue, jours };
}

/** Retourne { ok: true, endurance, renforcement, acsm } ou { ok: false, erreurs: [{ champ, message }] }. */
export function evaluer(entree) {
  const { erreurs, niveau, moderee, soutenue, jours } = lireChamps(entree ?? {});
  if (erreurs.length > 0) return { ok: false, erreurs };
  const equivalent = minutesEquivalentes(moderee, soutenue);
  const manque = Math.max(0, REPERES.moderee.min - equivalent);

  return {
    ok: true,
    endurance: {
      moderee,
      soutenue,
      equivalent,
      statut: statutPlage(equivalent, REPERES.moderee.min, REPERES.moderee.max),
      manque,
      manqueSoutenue: Math.ceil(manque / REPERES.equivalence),
      position: positionJauge(equivalent),
    },
    renforcement: {
      jours,
      ok: jours >= REPERES.joursMin,
      manque: Math.max(0, REPERES.joursMin - jours),
    },
    acsm: { min: niveau.min, max: niveau.max, label: niveau.label, statut: statutPlage(jours, niveau.min, niveau.max) },
  };
}
