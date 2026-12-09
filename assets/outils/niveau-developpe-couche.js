// Outil « niveau au développé couché » : câblage DOM. Le calcul est dans lib/niveau-developpe-couche-calc.js.
import { evaluer, NIVEAUX, formaterNombre } from './lib/niveau-developpe-couche-calc.js';
import { creer, creerJauge, initialiser, brancherModes } from './lib/dom.js';

const ID = 'niveau-developpe-couche';
const INDICE = 'Renseigne ton poids de corps et ta force pour voir ton niveau.';

const kg = (valeur, decimales = 1) => `${formaterNombre(valeur, decimales)} kg`;

function reperesJauge(sexe) {
  return NIVEAUX.map((niveau, i) => ({
    position: (i + 1) / (NIVEAUX.length + 1),
    etiquette: niveau.label,
    court: niveau.court,
    sousEtiquette: formaterNombre(niveau[sexe], 2, true),
  }));
}

function phraseProchain(resultat) {
  if (!resultat.prochain) {
    return 'Tu es au niveau le plus haut de l\'échelle de Strength Level.';
  }
  const { label, ratio, kg: cible, ecart } = resultat.prochain;
  return `Prochain palier : ${label} à ${formaterNombre(ratio, 2, true)} × ton poids, soit ${kg(cible, 0)} (+${kg(ecart)}).`;
}

function afficher(resultat) {
  const titre = resultat.niveau ? resultat.niveau.label : 'Sous le niveau Débutant';
  const origine = resultat.estime ? 'estimé avec la formule de Brzycki' : 'saisi';
  return creer(
    'div',
    { classe: 'outil-resultat' },
    creer('p', { classe: 'outil-etiquette', texte: 'Ton niveau' }),
    creer('p', { classe: 'outil-grand', texte: titre }),
    creer('p', {
      classe: 'outil-detail',
      texte: `Ratio : ${formaterNombre(resultat.ratio, 2, true)} × ton poids de corps. Maximum sur 1 répétition : ${kg(resultat.unRM)} (${origine}).`,
    }),
    creerJauge({ position: resultat.position, reperes: reperesJauge(resultat.sexe) }),
    creer('p', { classe: 'outil-prochain', texte: phraseProchain(resultat) }),
  );
}

const formulaire = document.querySelector(`[data-outil-racine="${ID}"] form`);
if (formulaire) brancherModes(formulaire, 'mode');
initialiser(ID, { evaluer, afficher, indice: INDICE });
