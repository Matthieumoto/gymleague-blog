// Déco de la salle : ce que le joueur peut colorer ou cacher. Pas de prix ni d'effet : c'est sa salle. Mêmes listes et bornes que le serveur
// (includes/games_tycoon_decor.php), comparées par tests/tycoon/decor.test.mjs.
const F = Object.freeze;
export const DECOR_V = 1;
// Deux teintes par objet : la structure (0), puis l'assise et les détails (1).
export const PARTS = F([F({ id: 0, name: 'Structure' }), F({ id: 1, name: 'Détails' })]);
export const ZONES = F([
  F({ id: 'murs', name: 'Murs' }), F({ id: 'sol', name: 'Sol de la salle' }), F({ id: 'accueil', name: 'Parquet de l’accueil' }), F({ id: 'comptoir', name: 'Comptoir' }), F({ id: 'bureau', name: 'Bureau' }),
]);
// Décorations que l'on peut cacher et remettre. gift : apportée par la réputation, listée seulement une fois reçue.
export const HIDEABLE = F([
  F({ id: 'plante-comptoir', name: 'Plante du comptoir' }), F({ id: 'plante-bureau', name: 'Plante du bureau' }),
  F({ id: 'lampe-comptoir', name: 'Lampe du comptoir', gift: true }), F({ id: 'lampe-fond', name: 'Applique du fond', gift: true }), F({ id: 'lampe-vitrine', name: 'Lampe de la vitrine', gift: true }),
  F({ id: 'plante-entree', name: 'Plante de l’entrée', gift: true }), F({ id: 'plante-fond', name: 'Plante du fond', gift: true }), F({ id: 'cadre-salle', name: 'Photo encadrée', gift: true }),
  F({ id: 'fanions', name: 'Fanions', gift: true }), F({ id: 'tapis-entree', name: 'Tapis de l’entrée', gift: true }), F({ id: 'prenoms', name: 'Prénoms au mur', gift: true }),
]);
// Pots de peinture proposés ; une couleur libre s'ajoute dans l'écran.
export const POTS = F([
  F(['#ff6a13', 'Orange']), F(['#d62828', 'Rouge']), F(['#e85d9e', 'Rose']), F(['#7b3fb5', 'Violet']), F(['#2457c5', 'Bleu']), F(['#22a6c9', 'Turquoise']),
  F(['#1f7a55', 'Vert']), F(['#8bc34a', 'Vert clair']), F(['#f0b32a', 'Jaune']), F(['#8a5a36', 'Brun']), F(['#f4f1ea', 'Blanc']), F(['#8d939b', 'Gris']), F(['#1d1d1f', 'Noir']),
]);
export const DECOR_TEXT = F({ color: 'Couleur invalide.', unknown: 'Cet objet n’est plus là.' });
export const DECOR_UI = F({
  title: 'Déco', objects: 'Machines et objets', room: 'Murs et sols', deco: 'Décorations', color: 'Couleur', free: 'Autre couleur', origin: 'D’origine', part: 'Partie à peindre', paint: 'Peindre', all: 'Tous pareils',
  empty: 'Rien n’est encore posé dans la salle.', club: 'Le bandeau et l’enseigne prennent la couleur du club, dans Style.', hidden: 'Hors de la salle', show: 'Remettre', hide: 'Enlever',
  stock: 'Les machines et les objets achetés se rangent ou se revendent dans Stock et salle.', reset: 'Tout recommencer', resetAll: 'Tout remettre d’origine', sure: 'Oui, tout remettre d’origine',
});
