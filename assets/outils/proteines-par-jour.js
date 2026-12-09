// Outil « protéines par jour » : câblage DOM. Le calcul est dans lib/proteines-par-jour-calc.js.
import { calculer, positionBarre, REPERES } from './lib/proteines-par-jour-calc.js';
import { formaterNombre } from './lib/commun.js';
import { creer, creerJauge, initialiser } from './lib/dom.js';

const ID = 'proteines-par-jour';
const INDICE = 'Renseigne ton poids de corps pour voir tes repères en grammes.';

const ESPACE_INSECABLE = '\u00a0';
const grammes = (valeur) => `${formaterNombre(valeur, 1)}${ESPACE_INSECABLE}g`;
// 0,83 garde deux décimales ; 1,4 ; 1,6 ; 2,0 en gardent une.
const parKg = (valeur) => `${formaterNombre(valeur, Math.round(valeur * 100) % 10 === 0 ? 1 : 2, true)}${ESPACE_INSECABLE}g/kg`;

function tuile(etiquette, valeur, detail) {
  return creer(
    'div',
    { classe: 'outil-tuile' },
    creer('dt', { texte: etiquette }),
    creer('dd', { classe: 'outil-tuile-valeur', texte: valeur }),
    creer('dd', { classe: 'outil-tuile-detail', texte: detail }),
  );
}

function barre(resultat) {
  const p = positionBarre();
  const jauge = creerJauge({
    position: p.morton,
    etiquettePin: 'Morton',
    remplir: false,
    zone: { debut: p.issnBas, fin: p.issnHaut },
    reperes: [
      { position: p.anses, etiquette: 'ANSES', sousEtiquette: grammes(resultat.anses) },
      { position: p.issnBas, etiquette: 'ISSN bas', sousEtiquette: grammes(resultat.issnBas) },
      { position: p.issnHaut, etiquette: 'ISSN haut', sousEtiquette: grammes(resultat.issnHaut) },
    ],
  });
  return jauge;
}

const STATUTS = {
  dans: 'Cette dose est dans la fourchette de 20 à 40\u00a0g.',
  sous: 'Cette dose est sous la fourchette de 20 à 40\u00a0g : avec moins de repas, chaque dose monte.',
  'au-dessus': 'Cette dose est au-dessus de la fourchette de 20 à 40\u00a0g : avec plus de repas, chaque dose baisse.',
};

function afficher(resultat) {
  const { guideRepas } = resultat;
  return creer(
    'div',
    { classe: 'outil-resultat' },
    creer('p', { classe: 'outil-etiquette', texte: `Pour ${formaterNombre(resultat.poids, 1)} kg, grammes de protéines par jour` }),
    creer(
      'dl',
      { classe: 'outil-tuiles' },
      tuile('ANSES', grammes(resultat.anses), `${parKg(REPERES.anses)}, adulte en bonne santé`),
      tuile('ISSN', `${formaterNombre(resultat.issnBas, 0)} à ${grammes(resultat.issnHaut)}`, `${parKg(REPERES.issnBas)} à ${parKg(REPERES.issnHaut)}`),
      tuile('Morton', grammes(resultat.morton), `${parKg(REPERES.morton)}`),
    ),
    barre(resultat),
    creer('p', { classe: 'outil-etiquette', texte: 'Par repas' }),
    creer('p', {
      classe: 'outil-grand',
      texte: `${grammes(resultat.parRepas)} par repas`,
    }),
    creer('p', {
      classe: 'outil-detail',
      texte: `${grammes(resultat.morton)} (Morton) répartis en ${resultat.repas} repas. ${STATUTS[guideRepas.statut]}`,
    }),
    creer('p', {
      classe: 'outil-detail',
      texte: `Guide de l'ISSN par repas : ${parKg(REPERES.issnParRepas)}, soit ${grammes(guideRepas.relatif)} pour toi, ou une dose absolue de ${guideRepas.min} à ${guideRepas.max}${ESPACE_INSECABLE}g.`,
    }),
  );
}

initialiser(ID, { evaluer: calculer, afficher, indice: INDICE });
