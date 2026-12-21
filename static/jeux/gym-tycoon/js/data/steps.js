// Affichage du tutoriel, en données : pour chaque étape de Q01 à Q08, un titre court, une phrase de détail et sa cible.
// sim/quests.js garde ses textes et ses conditions : rien ici ne juge une étape. {lieu} vient de la pièce de la cible.
// Cible : { actions } (points d'action de data/hotspots.js, dans l'ordre des gestes), { place } (pc, phone, counter), avec
// when facultatif ('waiting' : un client attend au comptoir, 'returned' : la personne est revenue), ou null (aucun lieu).

const step = (title, detail, target = null) => Object.freeze({ title, detail, target: target && Object.freeze(target) });
const PC = Object.freeze({ place: 'pc' });

export const STEPS = Object.freeze({
  Q01: Object.freeze({
    curtain: step('Lève le rideau', 'À moitié, pour l’instant.', { actions: ['curtain'] }),
    breaker: step('Rétablis le courant', 'Au tableau électrique, {lieu}.', { actions: ['breaker'] }),
    call: step('Décroche le téléphone', 'Il sonne au bureau.', { place: 'phone' }),
  }),
  Q02: Object.freeze({
    chassis: step('Sors le châssis du banc', 'Avec le chariot, {lieu}.', { actions: ['trolley'] }),
    kit: step('Achète le kit du banc', '180 €, dans le catalogue du PC.', PC),
    place: step('Place le banc dans la salle', 'Depuis Stock et salle, au PC.', PC),
  }),
  Q03: Object.freeze({
    lot: step('Choisis ta spécialité', 'Force, Cardio ou Hybride. Un seul lot, 80 €.', PC),
    lockers: step('Commande les casiers', '60 €, dans le catalogue.', PC),
    wckit: step('Remets les WC en service', '45 €, dans le catalogue.', PC),
    install: step('Installe ton matériel', 'Le lot, les casiers contre un mur, les WC.', PC),
    water: step('Ouvre l’arrivée d’eau', 'La vanne est {lieu}.', { actions: ['water'] }),
    clean: step('Nettoie les WC', 'La cuvette, puis le lavabo.', { actions: ['clean_wc', 'clean_sink'] }),
    paint: step('Donne un nom à ta salle', 'Et une couleur, au PC.', PC),
    hours: step('Pose les horaires', 'Sur la vitrine de la porte.', { actions: ['hours'] }),
  }),
  Q04: Object.freeze({ nora: step('Reçois Nora au comptoir', 'Elle arrive à 18 h 12.', { place: 'counter' }) }),
  Q05: Object.freeze({
    serve: step('Reçois Malik, Lucie et Sami', 'Vendre, essai ou refus : à toi de décider.', { place: 'counter', when: 'waiting' }),
    leak: step('Arrête la fuite des WC', 'Ferme la cabine, nettoie, puis rouvre.', { actions: ['leak_close', 'leak_clean', 'leak_open'] }),
  }),
  Q06: Object.freeze({
    close: step('Laisse sortir les clients', 'Les entrées ferment à 19 h.'),
    pc: step('Clôture la caisse', 'Au PC, dans Aujourd’hui.', PC),
    ticket: step('Accroche le vieux ticket', '« 18 h 12 · repartis avant badge »', { actions: ['ticket'] }),
  }),
  Q07: Object.freeze({
    next: step('Passe au jour 2', 'Au PC, dans Aujourd’hui.', PC),
    review: step('Ouvre le premier avis', 'Il dit ce qui manque dans ta salle.', PC),
    buy: step('Équipe-toi pour la demande', 'Les avis t’aident à choisir.', PC),
  }),
  Q08: Object.freeze({
    propose: step('Propose un nouvel essai gratuit', 'Dans Avis, à la personne concernée.', PC),
    recover: step('Compare les deux visites', 'Quand la personne est revenue, dans Avis.', { place: 'pc', when: 'returned' }),
  }),
});
export const FREE_DAY = step('Journée libre', 'Accueille, équipe, fidélise.');

// Nom court et icône (fp/icons.js) de chaque cible : étiquette de la balise au-dessus du lieu.
const beacon = (label, icon) => Object.freeze({ label, icon });
export const BEACONS = Object.freeze({
  curtain: beacon('Rideau', 'shutter'), breaker: beacon('Tableau électrique', 'bolt'), trolley: beacon('Chariot', 'trolley'),
  water: beacon('Vanne d’eau', 'drop'), hours: beacon('Vitrine', 'hours'), ticket: beacon('Mur du bureau', 'ticket'),
  clean_wc: beacon('Cuvette', 'cloth'), clean_sink: beacon('Lavabo', 'cloth'),
  leak_close: beacon('Cabine WC', 'drop'), leak_clean: beacon('Flaque', 'cloth'), leak_open: beacon('Cabine WC', 'drop'),
  pc: beacon('PC du bureau', 'computer'), phone: beacon('Téléphone', 'phone'), counter: beacon('Comptoir', 'bell'),
  zone: beacon('Salle d’entraînement', 'box'),
});
