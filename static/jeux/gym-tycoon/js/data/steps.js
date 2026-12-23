// Affichage du tutoriel, en données : pour chaque étape de Q01 à Q08, un titre court, une phrase de détail et sa cible.
// sim/quests.js garde ses textes et ses conditions : rien ici ne juge une étape. {lieu} vient de la pièce de la cible.
// Cible : { actions } (points d'action de data/hotspots.js, dans l'ordre des gestes), { zones } (zone à nettoyer la plus proche, data/renov.js :
// un genre, ou 'any'), { place } (pc, phone, counter), avec
// when facultatif ('waiting' : un client attend au comptoir, 'returned' : la personne est revenue, 'empty' : le rideau peut se
// baisser, game.curtain().ready), ou null (aucun lieu). unless : autres versions de l'étape, chacune avec sa condition (fp/stepnow.js) ;
// la première vraie remplace titre, détail et cible.
// Espaces insécables (\u00a0) entre un nombre et son unité. Au PC, app dit quelle application ouvrir (ui/pc/apps/) : pastille orange et bouton de la carte de mission.

const step = (title, detail, target = null, more = {}) => Object.freeze({ title, detail, target: target && Object.freeze(target), ...more });
const pc = (app, more = {}) => Object.freeze({ place: 'pc', app, ...more });
const FETCH = Object.freeze({ place: 'reserve', take: true });      // un carton, ou le banc du chariot, à prendre dans la réserve

export const STEPS = Object.freeze({
  Q01: Object.freeze({
    curtain: step('Regarde s’ils sont partis', 'Relève le rideau, à moitié. Pas plus.', { actions: ['curtain'] }),
    breaker: step('Cherche de la lumière', 'Au tableau électrique, {lieu}.', { actions: ['breaker'] }),
    call: step('Décroche le téléphone', 'Il sonne au bureau.', { place: 'phone' }),
    sheets: step('Retire les draps', 'Le comptoir, le miroir et la borne.', { zones: 'sheet' }),
    room: step('Rends la salle propre', 'Le sol, la vitrine et les toiles d’araignée.', { zones: 'any' }),
  }),
  Q02: Object.freeze({
    chassis: step('Sors le banc bleu', 'Derrière la porte grise. Prends le chariot.', { actions: ['trolley'] }),
    kit: step('Achète le kit du banc', 'La barre et les disques : 180\u00a0€, au catalogue du PC.', pc('catalog')),
    place: step('Place le banc dans la salle', 'Il est dans la réserve, sur le chariot. Va le prendre.', FETCH),
  }),
  Q03: Object.freeze({
    lot: step('Choisis ta spécialité', 'Force, Cardio ou Hybride. Un seul lot, 80\u00a0€.', pc('catalog')),
    lockers: step('Commande les casiers', '60\u00a0€, dans le catalogue.', pc('catalog')),
    wckit: step('Remets les WC en service', '45\u00a0€, dans le catalogue.', pc('catalog')),
    install: step('Installe ton matériel', 'Le livreur pose les cartons dans la réserve. Casiers au mur.', FETCH),
    water: step('Ouvre l’arrivée d’eau', 'La vanne est {lieu}.', { actions: ['water'] }),
    clean: step('Nettoie les WC', 'La cuvette, puis le lavabo.', { actions: ['clean_wc', 'clean_sink'] }),
    paint: step('Donne un nom à ta salle', '«\u00a0Les Forges\u00a0», ou le tien. Dans Style, au PC.', pc('style')),
    hours: step('Pose les horaires', 'Sur la vitrine de la porte.', { actions: ['hours'] }),
  }),
  Q04: Object.freeze({ nora: step('Reçois ta première cliente', 'Elle arrive à 18\u00a0h\u00a012. Attends-la au comptoir.', { place: 'counter' }) }),
  Q05: Object.freeze({
    serve: step('Reçois les trois suivants', 'Vendre, essai ou refus : à toi de décider.', { place: 'counter', when: 'waiting' }),
    leak: step('Arrête la fuite des WC', 'Ferme la cabine, nettoie, puis rouvre.', { actions: ['leak_close', 'leak_clean', 'leak_open'] }),
  }),
  Q06: Object.freeze({
    close: step('Baisse le rideau', 'Quand le dernier client est sorti.', { actions: ['curtain_down'], when: 'empty' }),
    pc: step('Clôture la caisse', 'Au PC. Marc veut savoir combien il reste.', pc('today')),
    ticket: step('Accroche le vieux ticket', 'Au fond du tiroir : «\u00a018\u00a0h\u00a012 · repartis avant badge\u00a0».', { actions: ['ticket'] }),
  }),
  Q07: Object.freeze({
    next: step('Passe au jour 2', 'Au PC, dans Aujourd’hui.', pc('today')),
    review: step('Ouvre le premier avis', 'Il dit ce qui manque dans ta salle.', pc('reviews'), { unless: Object.freeze([
      step('Fais essayer un client', 'Son avis arrive le lendemain matin, au PC.', null, { when: 'noReview' })]) }),
    buy: step('Équipe-toi pour la demande', 'Les avis t’aident à choisir.', pc('catalog')),
  }),
  Q08: Object.freeze({
    propose: step('Propose un nouvel essai gratuit', 'Dans Avis, à la personne concernée.', pc('reviews')),
    recover: step('Compare les deux visites', 'Quand la personne est revenue, dans Avis.', pc('reviews', { when: 'returned' }), { unless: Object.freeze([
      step('Propose un autre essai', 'Dans Avis. Cette fois à l’ouverture, avant la pointe.', pc('reviews'), { when: 'retryFailed' })]) }),
  }),
});
// Machine en main, quand l'étape demande une pose.
export const PLACING = 'Vise le sol de la salle, puis clique.';
// Ménage entamé : le détail de l'étape dit ce qui reste. Draps par leur nom, le reste compté par genre (un, plusieurs).
export const LEFT = Object.freeze({ lead: 'Reste : ', floor: ['sol', 'sols'], glass: ['vitre', 'vitres'], web: ['toile d’araignée', 'toiles d’araignée'] });
// Après la dernière mission écrite (Q08) : le jeu continue, et il le dit.
export const FREE_DAY = step('Journée libre', 'Histoire à suivre. D’ici là, agrandis ta salle et entraîne-toi.');
// Fin de soirée, chaque soir, avec ou sans mission (fp/closing.js) : le rideau, la caisse, le jour suivant.
export const CLOSING_TITLE = 'Fin de soirée';
export const CLOSING = Object.freeze({
  curtain: step('Baisse le rideau', 'Plus personne n’est attendu. Commande près de la porte.', { actions: ['curtain_down'] }),
  early: step('Reste ouvert jusqu’à {heure}', ''),      // salle vide, mais trop tôt : le détail vient de la simulation
  cash: step('Clôture la caisse', 'Au PC, dans Aujourd’hui.', pc('today')),
  next: step('Passe au jour suivant', 'Au PC, dans Aujourd’hui.', pc('today')),
});

// Nom court et icône (fp/icons.js) de chaque cible : étiquette de la balise au-dessus du lieu.
const beacon = (label, icon) => Object.freeze({ label, icon });
export const BEACONS = Object.freeze({
  curtain: beacon('Rideau', 'shutter'), curtain_down: beacon('Rideau', 'shutter'), breaker: beacon('Tableau électrique', 'bolt'), trolley: beacon('Chariot', 'trolley'),
  water: beacon('Vanne d’eau', 'drop'), hours: beacon('Vitrine', 'hours'), ticket: beacon('Mur du bureau', 'ticket'),
  clean_wc: beacon('Cuvette', 'spray'), clean_sink: beacon('Lavabo', 'spray'),
  leak_close: beacon('Cabine WC', 'drop'), leak_clean: beacon('Flaque', 'spray'), leak_open: beacon('Cabine WC', 'drop'),
  pc: beacon('PC du bureau', 'computer'), phone: beacon('Téléphone', 'phone'), counter: beacon('Comptoir', 'bell'),
  zone: beacon('Salle d’entraînement', 'box'), take: beacon('À placer', 'box'), reserve: beacon('Réserve', 'box'),
  sheet: beacon('Drap', 'cloth'), web: beacon('Toile d’araignée', 'spray'), glass: beacon('Vitre', 'cloth'), floor: beacon('Sol', 'spray'),      // par genre de zone
});
