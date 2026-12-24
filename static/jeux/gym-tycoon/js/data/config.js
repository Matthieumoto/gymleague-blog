// Paramètres d'équilibrage : un seul endroit. Les montants sont en centimes. Voir docs/jeux/gym-tycoon.md.
export const at = (h, m = 0) => h * 3600 + m * 60;

export const CFG = Object.freeze({
  startCash: 60000,
  fixedCostPerDay: 1500,          // 15 €/jour
  visitCost: 50,                  // 0,50 € par visite (passage du portique ou essai)
  formulas: Object.freeze({
    libre: Object.freeze({ id: 'libre', name: 'Libre', priceCents: 4200, rights: 'Cardio, force et hybride en accès libre selon disponibilité', serviceCentsPerDay: 140 }),
  }),
  periodDays: 30,                 // un mois de jeu = 30 jours ; J1 → J31 → J61
  graceDays: 2,
  // Heures d'ouverture : premier soir 17 h 30–19 h (horloge lancée à 18 h), puis 17 h 30–19 h 30. preopenCurtain, dayCurtain : le rideau
  // ne se baisse pas plus tôt, même salle vide. Avec speeds.calm, chaque soirée dure ainsi au moins 150 s réelles, la première comprise :
  // le serveur refuse plus d'une journée par 120 s (docs/jeux/etat-v2.md §4 règle 2). Refaire la mesure avant de changer l'un ou l'autre.
  // afterFirst : dès le jour 2, le rideau attend aussi 13 min après le premier client. Un soir où il vient tard, l'horloge a déjà avancé
  // jusqu'à lui (lull) : sans cela, la soirée passerait sous la durée que le serveur exige.
  open: Object.freeze({ preopenStart: at(17, 30), preopenEnd: at(19), preopenCurtain: at(18, 40), dayStart: at(17, 30), dayEnd: at(19, 30), dayCurtain: at(18, 30), afterFirst: 13 * 60 }),
  // Pointe de 18 h 12, dès le jour 2 : [nombre aléatoire u, heure d'arrivée], droites entre les points. La moitié du monde arrive entre
  // 17 h 58 et 18 h 23, le dernier avant 18 h 27. Points réglés sur la durée des soirées (13 à 16 min à ×1) : le dernier client arrive
  // assez tard quand il y a peu de monde, pas trop quand il y en a beaucoup. Mesure à refaire : tests/tycoon/mesure-soirees.mjs.
  arrivalCurve: Object.freeze([[0, at(17, 30)], [0.25, at(17, 58)], [0.75, at(18, 23)], [1, at(18, 27)]].map(Object.freeze)),
  walkSpeed: 1.4,                 // m/s (temps de jeu)
  walkSpeedFp: 0.23,              // m par seconde de jeu : 1,4 m/s réels à la vitesse ×1 (6 s de jeu par seconde réelle)
  fpWalk: true,                   // marche réaliste des clients (décision 4 du plan) : active par défaut, oracles de caisse inchangés ; state.flags.fpWalk = false rend l'ancienne vitesse
  badgeStop: true,                // les abonnés s'arrêtent à la borne de badge ; state.flags.badgeStop = false les laisse passer sans s'arrêter (soldes inchangés dans les deux cas)
  badgeStopSec: 6,                // arrêt devant la borne, en secondes de jeu : une seconde réelle à ×1
  player: Object.freeze({ radius: 0.3, eyeHeight: 1.65, height: 1.8, walkSpeed: 2.3, runSpeed: 4.2 }), // joueur en première personne, m et m/s réels
  // Secondes de jeu par seconde réelle. calm : salle vide seulement (voir open.dayCurtain) ; wait : touche « laisser passer le temps », tant que
  // personne n'a besoin du joueur (Game.canWait).
  speeds: Object.freeze({ normal: 6, fast: 12, calm: 18, wait: 18 }),
  // Premier soir, tout prêt : l'horloge avance d'elle-même jusqu'à lead s de jeu avant la première cliente (10 s réelles : devant la vitre, elle regarde
  // sa montre, puis elle entre), si l'attente en vaut la peine (least). calm : secondes réelles sans rien à faire avant de partir ; hold : s'il
  // reste une machine à poser ou une étape à faire, joueur immobile ; sec : durée du passage. floor : durée réelle minimale gardée à la journée.
  lull: Object.freeze({ lead: 60, least: 60, calm: 3, hold: 9, sec: 1.6, floor: 150 }),
  // Rien n'attend le joueur : le temps file tout seul, ou touche F tenue (sim/rush.js). rate : s de jeu par s réelle, huit fois l'allure normale ; up, down :
  // s réelles pour y monter, pour en revenir ; lead : s de jeu à l'allure normale avant ce qui arrive ; least : creux trop court pour en valoir la
  // peine ; ahead, stride : jusqu'où l'éclaireur regarde, et de combien il avance par image. lull.floor garde la durée minimale d'une journée ; bank : avance
  // de temps réel qu'on peut garder pour les suivantes, au plus. long : attente (s réelles, en filant) que l'heure passe d'un coup, écran assombri, si le joueur reste
  // immobile still s, se promène roam s sans rien viser, ou tient F press s ; before : s de jeu avant ce qui arrive (3 s réelles, il voit entrer le client) ;
  // keep : s de jeu par s réelle encore due, à garder pour la fin de la journée.
  rush: Object.freeze({ rate: 48, up: 1, down: 0.4, lead: 9, least: 36, ahead: 3600, stride: 30, bank: 1800, long: 5, before: 18, still: 3, roam: 8, press: 0.5, keep: 9 }),
  // Série du héros : secondes de jeu laissées pour finir sa répétition quand un client veut la machine (4 s réelles à ×1).
  training: Object.freeze({ yieldSec: 24 }),
  stepSec: 1,
  satisfaction: Object.freeze({ weightProgram: 45, weightWait: 20, weightClean: 15, weightService: 10, weightPrice: 10, promiseKept: 5, promiseBroken: -15, impossibleCap: 45, signThreshold: 60, memoryStart: 70, memoryKeep: 0.65 }),
  renewal: Object.freeze({ repeatedPenalty: 10, rivalPenalty: 8, rivalCheaper: 0.2, fixedBonus: 5, keepAt: 70, askAt: 50 }),
  reserveMinutes: 5,
  counterPatienceSec: 420,        // un client attend le joueur au comptoir au plus 7 min de jeu
  decisionTimeoutSec: 120,        // une décision posée au joueur attend 120 s de jeu (20 s réelles à ×1), puis le profil décide
  hesitationSec: 45,              // hésitation d'un client devant un poste pris quand aucune question n'est posée au joueur
  unhappyWaitSec: 180,            // au-delà de 3 min de jeu dans une file de poste, le client apparaît « mécontent » dans les signaux
  phoneReach: 2.5,                // m : la touche T décroche à moins de 2,5 m du téléphone (ou depuis le bureau)
  breakAtWear: 1,                 // usure (0 à 1, +2 % par heure d'usage) à laquelle une machine tombe en panne : environ 50 h d'usage
  breakdowns: false,              // pannes désactivées tant qu'aucune interface ne permet de réparer ; une partie peut les activer (state.flags.breakdowns)
  maxSignupsPerDay: 20,           // inscriptions (contrats signés) par jour au plus : contrat etat-v2 §4 règle 11, refusé au-delà par le serveur
  wcServes: 10,                   // clients dans la salle qu'une cabine WC suffit à servir
  wcBusyService: 0.7,             // service ressenti au plus quand il y a la queue aux WC
  wcClosedService: 0.6,           // service ressenti au plus quand la cabine WC est fermée (0,8 par défaut)
  grid: 0.25,
});

// Mention montrée au départ et dans le menu pause tant que le jeu est en bêta ouverte.
export const BETA = 'Bêta';
export const clockStr = (t) => `${String(Math.floor(t / 3600) % 24).padStart(2, '0')} h ${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}`;
export const eur = (c) => `${(c / 100).toFixed(2).replace('.', ',')} €`;
