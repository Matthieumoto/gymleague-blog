// Employés : métiers, salaires, niveaux et textes. Règles dans sim/staff.js. Contrat docs/jeux/etat-v2.md, règle 23.
// Allumé une fois que le serveur connaît les quatre embauches : un achat inconnu bloquerait toutes les sauvegardes suivantes. Éteint, on n'embauche
// plus ; une équipe déjà là continue de travailler et d'être payée.
export const STAFF = { on: true };
export const STAFF_V = 1;

const F = Object.freeze;
// offer : l'embauche au catalogue ; most : personnes au plus dans ce métier ; bonus : ce qu'on choisit à chaque niveau (un seul choix : il est pris d'office).
export const JOBS = F({
  cleaner: F({ id: 'cleaner', name: 'Agent d’entretien', offer: 'hire_cleaner', most: 3, does: 'Essuie les machines, les casiers et les WC dès que personne ne s’en sert.', bonus: F(['vite', 'soigneux']) }),
  cashier: F({ id: 'cashier', name: 'Caissier', offer: 'hire_cashier', most: 2, does: 'Accueille les clients au comptoir, fait essayer et inscrit ceux qui reviennent. Avec un vrai accueil, tout le monde est plus content.', bonus: F(['vite']) }),
  coach: F({ id: 'coach', name: 'Coach', offer: 'hire_coach', most: 3, does: 'Va voir ceux qui attendent une machine : ils patientent mieux. Fait aussi rattraper un exercice à ceux qui ont trouvé une machine prise.', bonus: F(['vite', 'patient']) }),
  technician: F({ id: 'technician', name: 'Technicien', offer: 'hire_technician', most: 2, does: 'Règle les machines entre deux clients. Sur une machine bien réglée, la séance finit plus vite et la place se libère.', bonus: F(['vite', 'precis']) }),
});
// Places dans l'équipe : quatre, plus une par parcelle achetée. Dix au plus (ce que les métiers permettent en tout), la borne du serveur (GL_TYCOON_STAFF_MAX).
export const PLACES = F({ base: 4, lot: 1, most: 10 });
export const JOB_IDS = F(Object.keys(JOBS));
export const BONUSES = F({
  vite: F({ id: 'vite', name: 'Plus rapide', note: 'Travaille 10 % plus vite.' }),
  soigneux: F({ id: 'soigneux', name: 'Plus soigneux', note: 'Nettoie dès les premières traces.', once: true }),
  patient: F({ id: 'patient', name: 'Plus à l’écoute', note: 'Fait oublier deux fois plus d’attente.', once: true }),
  precis: F({ id: 'precis', name: 'Plus précis', note: 'Ses réglages tiennent deux fois plus longtemps.', once: true }),
});
// Trois candidats, du moins cher au plus rapide : salaire d'un soir (centimes) et vitesse de travail.
export const CANDIDATES = F([F({ pay: 800, from: 85, to: 95 }), F({ pay: 1100, from: 100, to: 110 }), F({ pay: 1400, from: 115, to: 125 })]);
export const LEVEL_AT = F([5, 12, 25, 45]);      // soirs travaillés pour les niveaux 2 à 5
export const FASTER = 0.1;
// Tâches, en secondes de jeu. walk : aller jusqu'à la machine ; slow : une seconde de geste du joueur en vaut autant ; desk : servir un client.
export const WORK = F({ walk: 60, slow: 6, desk: 48, dirt: 0.1, dirtCareful: 0.05, called: 180 });      // called : au-delà, le client appelle aussi le joueur
// Loin de la salle d'origine, on marche plus : secondes de jeu par mètre au-delà.
export const FAR = 4.8;
// Coach : il va voir qui attend depuis from s et lui en fait oublier calm ; sec : le temps qu'il y passe, en plus d'y aller (walk : il est déjà dans la salle) ; service : ce que ressent celui qu'il aide.
export const COACH = F({ from: 60, calm: 240, walk: 20, sec: 20, service: 1 });
// Technicien : il règle une machine dès at d'usure ; good : usure sous laquelle elle est bien réglée ; faster : durée de la séance dessus ; sec : un réglage.
export const TUNE = F({ at: 0.004, good: 0.01, sec: 60, faster: 0.75 });
// Service ressenti (0 à 1) quand quelqu'un tient l'accueil : 0,8 sans personne (sim/visits.js).
export const GREETED = 0.95;
export const TRAITS = F(['Toujours à l’heure', 'Chante en travaillant', 'Connaît toutes les machines par leur prénom', 'Collectionne les bouchons de gourde', 'Raconte sa vie au distributeur', 'Range par couleur', 'Boit son café à la paille', 'Salue les plantes', 'Imite le bruit du rideau', 'A toujours un chiffon de rechange']);

export const STAFF_TEXT = F({
  closed: 'Termine d’abord la mission du premier essai offert.', taken: 'Cette personne travaille déjà ici.', jobFull: 'Ce métier est au complet.', full: 'L’équipe est au complet. Chaque parcelle achetée donne une place de plus.', max: 'L’équipe est au complet : dix personnes.', unknown: 'Personne de ce nom dans l’équipe.', noBonus: 'Aucun bonus à choisir pour l’instant.',
  hired: '{nom} rejoint l’équipe. Salaire : {salaire} par soir.', left: '{nom} quitte l’équipe.', level: '{nom} passe niveau {n}.', levelPick: '{nom} passe niveau {n}. Choisis son bonus au PC.',
  unpaid: 'La caisse ne suffit pas pour payer {nom} ce soir. Tu ne dois rien.', off: '{nom} prend sa soirée : la caisse est trop basse. Tu ne dois rien.', refused: '{nom} n’a pas pu inscrire {client} : reviens demain, lui a-t-on dit.',
});
