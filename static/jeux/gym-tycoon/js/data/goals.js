// Objectifs sans fin, après la mission Q08 : les textes et les tailles. Les règles sont dans sim/goals.js. Rien ne presse : un objectif attend le temps
// qu'il faut, et le changer est gratuit. {n} : combien ; {nom} : une machine.
const F = Object.freeze;
export const SLOTS = F(['Maintenant', 'Ce soir', 'Grand projet']);
// Par case : identifiant de la mesure (sim/goals.js), part de la fréquentation d'un soir (share) ou nombre fixe (n), textes au choix.
const goal = (id, size, ...texts) => F({ id, ...size, texts: F(texts) });
export const GOALS = F([
  F([
    goal('chiffon', { n: 1 }, 'Passe le chiffon partout : plus une machine sale.', 'Fais briller chaque machine. Le banc a l’air ému d’avance.'),
    goal('carton', { n: 1 }, 'Déballe un carton de la réserve et pose la machine.'),
    goal('series', { n: 1 }, 'Fais une série sur la machine de ton choix.', 'Montre l’exemple : une série, l’air de rien.'),
    goal('clients', { n: 2 }, 'Fais entrer {n} clients.', 'Fais entrer {n} clients. Le sourire est compris dans l’abonnement.'),
    goal('finies', { n: 2 }, 'Aide {n} clients à finir leur séance.'),
    goal('ventes', { n: 1 }, 'Vends un abonnement. Un seul. Avec le sourire.'),
  ]),
  F([
    goal('clients', { share: 0.8 }, 'Accueille {n} clients.', 'Accueille {n} clients et fais semblant de te souvenir de tous les prénoms.'),
    goal('finies', { share: 0.5 }, 'Fais finir {n} séances complètes.', '{n} séances finies. Les courbatures sont offertes.'),
    goal('propre', { n: 1 }, 'Baisse le rideau sur une salle sans une trace.', 'Ferme une salle si propre que la poussière cherche un autre club.'),
    goal('ventes', { n: 1 }, 'Vends un abonnement.'),
    goal('series', { n: 3 }, 'Fais {n} séries. Personne n’a rien demandé, tout le monde regarde.', 'Fais {n} séries entre deux clients.'),
  ]),
  F([
    goal('achat', { n: 1 }, 'Offre-toi la suite : {nom}.', 'Mets de côté pour {nom}. La place l’attend déjà.'),
    goal('bande', { n: 1 }, 'Monte ton équipe : {n} exemplaires de {nom} dans la salle.', 'Une salle sérieuse a {n} exemplaires de {nom}. Pourquoi ? Parce que.'),
    goal('reputation', { n: 1 }, 'Gagne un niveau de réputation.'),
    goal('clients', { share: 4 }, 'Fais biper {n} badges. La borne prend des vacances après.', 'Reçois encore {n} clients.'),
    goal('finies', { share: 2.5 }, 'Fais finir {n} séances. Quelque part, un canapé pleure.'),
    goal('ventes', { n: 4 }, 'Vends {n} abonnements.'),
    goal('propre', { n: 3 }, 'Ferme {n} soirs sur une salle impeccable.'),
    goal('series', { n: 10 }, 'Fais {n} séries. Ton t-shirt demande un avocat.'),
  ]),
]);
// Un titre tous les STEP objectifs finis ; la liste reprend ensuite, avec un numéro.
export const STEP = 5;
export const TITLES = F(['Salle qui démarre', 'Bonne adresse', 'Repaire de motivés', 'Temple du chiffon', 'Terreur des canapés', 'Usine à courbatures', 'Fierté du trottoir', 'Capitale de la fonte',
  'Monument du quartier', 'Salle dont on parle au marché', 'Patrimoine de la sueur', 'Légende du rideau de fer']);
export const GOAL_TEXT = F({
  done: 'C’est fait !', title: 'Nouveau titre : {titre}', count: '{n} objectifs finis', countOne: '1 objectif fini', rank: 'Titre : {titre}. Le prochain dans {n}.', none: 'Premier titre dans {n}.', swap: 'Changer', swapped: 'Nouvel objectif.', head: 'À faire',
  buy: 'Prochain achat : {nom}, {prix}.', ready: 'Prochain achat : {nom}, {prix}. Tu peux te l’offrir.', short: 'Prochain achat : {nom}, {prix}. Il manque {manque}.', place: 'À poser : {nom}, dans ta réserve.',
  full: 'Salle pleine : range ou revends une machine pour en poser une autre.', wanted: 'Demandé par tes clients.', see: 'Voir', stock: 'Voir le stock',
});
