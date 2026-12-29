// Agrandir la salle : parcelles à acheter, murs et portes à poser. Règles dans sim/terrain.js. Contrat docs/jeux/etat-v2.md.
// Allumé une fois que le serveur connaît ces achats : un achat inconnu bloquerait toutes les sauvegardes suivantes. Éteint, une salle déjà agrandie le reste.
const F = Object.freeze;
export const TERRAIN = { on: true, walls: true };      // walls : poser des murs, allumé à part
export const TERRAIN_V = 1;
export const PARCELS = F(['parcel_1', 'parcel_2', 'parcel_3', 'parcel_4', 'parcel_5', 'parcel_6']);      // une offre par rang d'achat (data/catalog.js)
// La salle d'origine (base) garde ses coordonnées ; les parcelles, aussi grandes qu'elle (12 × 10 m), s'ajoutent à sa droite, puis derrière elles : 840 m² en
// tout. near : une voisine à posséder d'abord.
export const LOTS = F({
  d1: F({ id: 'd1', name: 'Le local d’à côté', x0: 12, x1: 24, z0: 0, z1: 10, near: F(['base']) }),
  d2: F({ id: 'd2', name: 'Le fond de la rue', x0: 24, x1: 36, z0: 0, z1: 10, near: F(['d1']) }),
  a1: F({ id: 'a1', name: 'L’arrière-cour', x0: 12, x1: 24, z0: 10, z1: 20, near: F(['d1']) }),
  a2: F({ id: 'a2', name: 'Le vieil entrepôt', x0: 24, x1: 36, z0: 10, z1: 20, near: F(['d2', 'a1']) }),
  b1: F({ id: 'b1', name: 'L’ancien atelier', x0: 12, x1: 24, z0: 20, z1: 30, near: F(['a1']) }),
  b2: F({ id: 'b2', name: 'Le grand hangar', x0: 24, x1: 36, z0: 20, z1: 30, near: F(['a2', 'b1']) }),
});
export const areaOf = (l) => (l.x1 - l.x0) * (l.z1 - l.z0);      // m²
// L'ancien mur de droite s'ouvre entre z0 et z1 : restent deux bouts de mur, et un linteau à partir de y0.
export const OPENING = F({ x: 12, z0: 1, z1: 8, y0: 3 });
export const WALL = F({ thick: 0.1, door: 2.1, max: 400, kinds: F(['wall', 'door']) });      // un segment fait 1 m ; type : son rang dans kinds

// Ce que l'agrandissement rapporte : des curieux en plus chaque soir (sim/curious.js), par parcelle, puis par genre de pièce aménagée.
// Une même pièce en double ne compte qu'une fois. shower : le vestiaire a sa douche.
export const DRAW = F({ lot: 2, room: 1, shower: 1, kinds: F(['changing', 'cardio', 'weights']) });
export const ROOM_MIN = 2;      // m : côté le plus court d'une pièce posée d'un geste (sim/enclose.js)
// Pièces fermées par le joueur (sim/rooms.js), nommées d'après leur contenu.
export const ROOM_NAMES = F({ changing: 'Vestiaire', cardio: 'Salle cardio', weights: 'Salle de musculation', toilets: 'Toilettes', room: 'Pièce', empty: 'Pièce vide' });
export const WALL_TEXT = F({
  hint_room: 'Appuie dans un coin, glisse jusqu’au coin opposé, relâche : quatre murs et une porte. C’est gratuit.', size: 'Pièce de {l} × {p} m : relâche pour la monter.', small: 'Une pièce fait au moins 2 m de côté.', shut: 'Avec cette forme, un coin de la salle n’aurait plus de sortie. Décale la pièce.', built: 'Pièce fermée. Sa porte se déplace avec « Porte ».',
  hint_wall: 'Clique ou glisse pour monter un mur. C’est gratuit.', hint_door: 'Clique pour une porte, même dans un mur.', hint_remove: 'Clique sur un mur ou une porte à enlever.', start: 'Construire une pièce', about: 'Des casiers avec un banc ou une douche, dans une pièce fermée, font un vrai vestiaire. Les clients s’en servent.',
  closed: 'Termine d’abord la mission du premier essai offert.', outside: 'Un mur se pose dans ta salle, entre deux mètres carrés à toi.', same: 'Il y en a déjà un ici.', none: 'Il n’y a rien à retirer ici.', max: 'Tu as posé tout ce que tu pouvais : retire un mur d’abord.',
  staff: 'C’est l’espace du personnel : aucun mur ici.', door: 'La sortie serait condamnée : laisse la porte dégagée.', queue: 'La file du comptoir passe ici.', old: 'L’ancien mur est encore là.',
  item: 'Déplace d’abord : {nom}.', person: 'Quelqu’un est sur le passage : termine, laisse-le passer, puis reviens.', player: 'Tu es juste à cet endroit : recule un peu.', cut: 'Ce mur couperait l’accès à : {nom}.', access: 'Ce mur couperait ton accès {nom}.',
  inside: 'Tu serais enfermé derrière.', sealed: 'Cette pièce n’aurait plus de sortie. Pose d’abord une porte.',
});
export const TERRAIN_TEXT = F({
  wait: 'Rien d’autre à acheter pour l’instant.',
  closed: 'Termine d’abord la mission du premier essai offert.', unknown: 'Cette parcelle n’existe pas.', owned: 'Elle est déjà à toi.', far: 'Achète d’abord une parcelle voisine.',
  bought: '{nom} est à toi : {m2} m² de plus. Le mur est tombé, va voir. Pour y faire des pièces : « Construire », dans Agrandir.', more: '{m2} m² de plus.', all: 'Tout est à toi. Six parcelles, plus aucun voisin.',
});
