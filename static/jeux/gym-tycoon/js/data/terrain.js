// Agrandir la salle : parcelles à acheter, murs et portes à poser. Règles dans sim/terrain.js. Contrat docs/jeux/etat-v2.md.
// Allumé une fois que le serveur connaît ces achats : un achat inconnu bloquerait toutes les sauvegardes suivantes. Éteint, une salle déjà agrandie le reste.
const F = Object.freeze;
export const TERRAIN = { on: false, walls: false };      // walls : poser des murs, allumé à part
export const TERRAIN_V = 1;
export const PARCELS = F(['parcel_1', 'parcel_2', 'parcel_3', 'parcel_4']);      // une offre par rang d'achat (data/catalog.js)
// La salle d'origine (base) garde ses coordonnées ; les parcelles s'ajoutent à sa droite, puis derrière elles. near : une voisine à posséder d'abord.
export const LOTS = F({
  d1: F({ id: 'd1', name: 'Le local d’à côté', x0: 12, x1: 18, z0: 0, z1: 10, near: F(['base']) }),
  d2: F({ id: 'd2', name: 'Le fond de la rue', x0: 18, x1: 24, z0: 0, z1: 10, near: F(['d1']) }),
  a1: F({ id: 'a1', name: 'L’arrière-cour', x0: 12, x1: 18, z0: 10, z1: 20, near: F(['d1']) }),
  a2: F({ id: 'a2', name: 'Le vieil entrepôt', x0: 18, x1: 24, z0: 10, z1: 20, near: F(['d2', 'a1']) }),
});
// L'ancien mur de droite s'ouvre entre z0 et z1 : restent deux bouts de mur, et un linteau à partir de y0.
export const OPENING = F({ x: 12, z0: 1, z1: 8, y0: 3 });
export const WALL = F({ thick: 0.1, door: 2.1, max: 200, kinds: F(['wall', 'door']) });      // un segment fait 1 m ; type : son rang dans kinds

// Ce que l'agrandissement rapporte : des curieux en plus chaque soir (sim/curious.js), par parcelle, puis par genre de pièce aménagée.
// Une même pièce en double ne compte qu'une fois.
export const DRAW = F({ lot: 2, room: 1, kinds: F(['changing', 'cardio', 'weights']) });
// Pièces fermées par le joueur (sim/rooms.js), nommées d'après leur contenu.
export const ROOM_NAMES = F({ changing: 'Vestiaire', cardio: 'Salle cardio', weights: 'Salle de musculation', toilets: 'Toilettes', room: 'Pièce', empty: 'Pièce vide' });
export const WALL_TEXT = F({
  hint_wall: 'Clique ou glisse pour monter un mur. C’est gratuit.', hint_door: 'Clique pour une porte, même dans un mur.', hint_remove: 'Clique sur un mur ou une porte à enlever.', start: 'Poser des murs',
  closed: 'Termine d’abord la mission du premier essai offert.', outside: 'Un mur se pose dans ta salle, entre deux mètres carrés à toi.', same: 'Il y en a déjà un ici.', none: 'Il n’y a rien à retirer ici.', max: 'Tu as posé tout ce que tu pouvais : retire un mur d’abord.',
  staff: 'C’est l’espace du personnel : aucun mur ici.', door: 'La sortie serait condamnée : laisse la porte dégagée.', queue: 'La file du comptoir passe ici.', old: 'L’ancien mur est encore là.',
  item: 'Déplace d’abord : {nom}.', person: 'Quelqu’un est sur le passage : termine, laisse-le passer, puis reviens.', player: 'Tu es juste à cet endroit : recule un peu.', cut: 'Ce mur couperait l’accès à : {nom}.', access: 'Ce mur couperait ton accès {nom}.',
  inside: 'Tu serais enfermé derrière.', sealed: 'Cette pièce n’aurait plus de sortie. Pose d’abord une porte.',
});
export const TERRAIN_TEXT = F({
  wait: 'Rien d’autre à acheter pour l’instant.',
  closed: 'Termine d’abord la mission du premier essai offert.', unknown: 'Cette parcelle n’existe pas.', owned: 'Elle est déjà à toi.', far: 'Achète d’abord une parcelle voisine.',
  bought: '{nom} est à toi : 60 m² de plus. Le mur est tombé, va voir.', all: 'Tout est à toi. Quatre parcelles, plus aucun voisin.',
});
