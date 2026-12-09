// Calcul des protéines par jour : pur, sans accès au DOM.
// Repères : ANSES (0,83 g/kg), ISSN 2017 (1,4 à 2,0 g/kg ; 0,25 g/kg ou 20 à 40 g par repas),
// Morton et coll. 2018 (1,6 g/kg). Arrondi au gramme, comme le tableau de l'article.

import {
  parseNombre, arrondir, formaterNombre, entreBornes, ecreter,
} from './commun.js';

export { parseNombre, arrondir, formaterNombre };

export const REPERES = {
  anses: 0.83,
  issnBas: 1.4,
  issnHaut: 2.0,
  morton: 1.6,
  issnParRepas: 0.25,
  repasMin: 20,
  repasMax: 40,
};

export const LIMITES = { poids: { min: 30, max: 250 } };
export const REPAS_POSSIBLES = [3, 4, 5];
// Échelle de la barre, en g/kg (identique au schéma de l'article).
export const ECHELLE_MAX = 2.2;

const erreur = (champ, message) => ({ champ, message });

function statutRepas(grammes) {
  if (grammes < REPERES.repasMin) return 'sous';
  return grammes > REPERES.repasMax ? 'au-dessus' : 'dans';
}

/** Positions (0 à 1) des repères sur la barre ; indépendantes du poids puisque l'échelle est en g/kg. */
export function positionBarre() {
  const place = (gParKg) => ecreter(gParKg / ECHELLE_MAX, 0, 1);
  return {
    anses: place(REPERES.anses),
    issnBas: place(REPERES.issnBas),
    morton: place(REPERES.morton),
    issnHaut: place(REPERES.issnHaut),
  };
}

/** Retourne { ok: true, … } ou { ok: false, erreurs: [{ champ, message }] }. */
export function calculer(entree) {
  const e = entree ?? {};
  const poids = parseNombre(e.poids);
  const repas = parseNombre(e.repas);
  const erreurs = [];
  if (!entreBornes(poids, LIMITES.poids)) {
    erreurs.push(erreur('poids', `Indique ton poids de corps entre ${LIMITES.poids.min} et ${LIMITES.poids.max} kg.`));
  }
  if (!REPAS_POSSIBLES.includes(repas)) erreurs.push(erreur('repas', 'Choisis 3, 4 ou 5 repas par jour.'));
  if (erreurs.length > 0) return { ok: false, erreurs };

  const morton = arrondir(poids * REPERES.morton);
  const parRepas = arrondir(morton / repas);

  return {
    ok: true,
    poids,
    repas,
    anses: arrondir(poids * REPERES.anses),
    issnBas: arrondir(poids * REPERES.issnBas),
    issnHaut: arrondir(poids * REPERES.issnHaut),
    morton,
    parRepas,
    guideRepas: {
      relatif: poids * REPERES.issnParRepas,
      min: REPERES.repasMin,
      max: REPERES.repasMax,
      statut: statutRepas(parRepas),
    },
  };
}
