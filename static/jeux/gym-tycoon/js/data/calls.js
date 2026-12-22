// Appels du patron : deux à quatre phrases, sous-titrés, rejouables. Un appel ignoré devient un message lisible avec la même décision.
// `variants` : la première variante dont la condition nommée est vraie remplace le texte de base.
export const CALLS = Object.freeze({
  marc_intro: {
    from: 'Marc Delmas', role: 'directeur',
    lines: ['Tu vois les traces au sol ? C’est ce qu’il reste des machines. Le loueur est passé hier.', 'J’ai pu sauver le bail et six cents euros. Ce soir, rideau baissé, je veux savoir combien il nous reste.'],
    variants: [{ when: 'chassisOut', lines: ['Tu as déjà trouvé le banc derrière la porte grise ? Parfait, Jo l’avait mis de côté.', 'Le loueur est passé hier. J’ai sauvé le bail et six cents euros. Ce soir, rideau baissé, je veux savoir combien il nous reste.'] }],
    answers: [
      { id: 'equipped', label: '« Tu m’avais parlé d’une salle équipée. »', reply: ['Oui. J’aurais dû t’appeler hier soir.', 'Regarde derrière la porte grise, à côté du bureau. Jo a mis un banc de côté.'], set: { hintReserve: true } },
      { id: 'prices', label: '« Envoie-moi les prix. »', reply: ['Le catalogue est sur le PC. Le banc d’abord : il est dans la réserve.'], set: { hintReserve: true, pricesAsked: true } },
    ],
  },
  marc_close_4: { from: 'Marc Delmas', role: 'directeur', lines: ['Quatre sur quatre. Bien joué.', 'Maintenant regarde la ligne du dessous. Combien de temps ils ont attendu pour le banc ?'], answers: [{ id: 'ok', label: 'Je regarde le détail des attentes.', reply: [], set: {} }] },
  marc_close_some: { from: 'Marc Delmas', role: 'directeur', lines: ['J’avais prévu quatre signatures.', 'Avant que je réduise les prix, dis-moi ce qui les a fait repartir.'], answers: [{ id: 'ok', label: 'J’ouvre les pensées des visiteurs.', reply: [], set: {} }] },
  marc_close_none: { from: 'Marc Delmas', role: 'directeur', lines: ['On n’ouvre pas un crédit pour effacer une mauvaise soirée. On rappelle ceux qui sont partis.', 'Demain, je viens à l’accueil.'], answers: [{ id: 'ok', label: 'Compris, je regarde pourquoi ils sont partis.', reply: [], set: {} }] },
  marc_axial: {
    from: 'Marc Delmas', role: 'directeur',
    lines: ['Axial fait une remise sur son premier mois. Avant qu’on les suive, regarde qui est reparti et à quelle heure.', 'Si c’est le tapis qui manque, baisser le prix ne le fera pas apparaître.'],
    answers: [{ id: 'ok', label: 'Je regarde les avis et les parcours.', reply: [], set: {} }],
  },
});
