// Appels de Marc, l’ancien gérant : quelques phrases courtes, sous-titrées, rejouables. Un appel ignoré devient un message lisible avec la même décision.
// {caisse} : la caisse à la clôture du jour de l’appel ; {toi} : « , Samir », ou rien tant que le prénom n’est pas écrit (sim/quests.js callText).
// stranger : qui l’écran annonce tant que l’appel n’a pas reçu de réponse. ask : 'name' : le champ du prénom sous la dernière réplique.
const MARC = Object.freeze({ from: 'Marc', role: 'ancien gérant' });
const STRANGER = Object.freeze({ from: 'Quelqu’un', role: 'au téléphone' });
const RENT = 'Bon. Le camion attendra. Ses six cents euros restent dans la caisse. Et le loyer est payé jusqu’à fin décembre, c’est mon préavis.';
const LAST = 'Tu peux rester cette nuit. Moi, la porte, je n’arrive plus à la passer. Je m’appelle Marc. Et toi ?';
const HOW_MUCH = ['J’en ai vu entrer quatre, de ma fenêtre.', 'Alors, il reste combien ?'];
export const CALLS = Object.freeze({
  marc_intro: {
    ...MARC, stranger: STRANGER, ask: 'name',
    lines: ['Allô ? Ne raccroche pas. J’habite en face, j’ai vu la lumière. C’est moi qui tenais la salle.', 'La rue est vide maintenant. Tu peux rentrer chez toi quand tu veux.',
      'Et ne range rien. Le loueur a repris ses machines hier. Demain matin, un camion vide le reste, pour six cents euros.'],
    answers: [
      { id: 'equipped', label: '« Ne le faites pas venir. »', set: { hintReserve: true },
        reply: ['Tu t’y connais, en salles ? … Moi non plus, au début.', RENT, LAST] },
      { id: 'prices', label: '« Et pour rouvrir, il faudrait combien ? »', set: { hintReserve: true, pricesAsked: true },
        reply: ['Moins que le camion. Les prix sont au catalogue, sur le PC. Tu t’y connais, en salles ? … Moi non plus, au début.', RENT, LAST] },
    ],
  },
  marc_close_4: { ...MARC, lines: HOW_MUCH,
    answers: [{ id: 'ok', label: '« {caisse}. Les quatre ont signé. »', set: {}, reply: ['Quatre sur quatre{toi}. Moi, je me serais arrêté là.', 'Et le banc, ils l’ont attendu combien de temps ?'] }] },
  marc_close_some: { ...MARC, lines: HOW_MUCH,
    answers: [{ id: 'ok', label: '« {caisse}. Ils n’ont pas tous signé. »', set: {}, reply: ['D’accord{toi}. Ce soir, tu vas avoir envie de baisser les prix.', 'Regarde plutôt ce qu’ils ont dit en partant.'] }] },
  marc_close_none: { ...MARC, lines: HOW_MUCH,
    answers: [{ id: 'ok', label: '« {caisse}. Personne n’a signé. »', set: {}, reply: ['J’ai eu des soirs comme ça{toi}. J’ai pris un crédit pour ne plus y penser.', 'Ne fais pas ça. Rappelle ceux qui sont partis. Et demain, rallume.'] }] },
  marc_axial: { ...MARC,
    lines: ['J’ai un prospectus dans ma boîte : Axial, la grande salle du centre, baisse son premier mois. L’an dernier, j’ai fait pareil.', 'Avant de toucher aux prix, regarde qui est reparti, et à quelle heure. S’il manque un tapis, une remise ne le fera pas apparaître.'],
    answers: [{ id: 'ok', label: '« Je regarde les avis. »', reply: [], set: {} }] },
});
