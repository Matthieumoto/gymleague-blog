// Mots du corps du héros : la photo d'étape, proposée par le grand miroir, et le choix de tenue et de coupe au PC, dans Style. Une seule personne,
// du premier au dernier jour : on parle du chemin, jamais du point de départ. Aucun chiffre du corps.
const F = Object.freeze;

export const HERO_PHOTO_TEXT = F({
  prompt: 'Prendre ta photo d’étape', hint: 'Le grand miroir a quelque chose à te montrer.',
  lead: 'Avant, aujourd’hui : la même personne, des séances en plus. L’image reste chez toi.', wait: 'Développement de la photo…',
  failed: 'La photo n’a pas pu être prise. Le miroir te la reproposera.',
  save: 'Enregistrer l’image', share: 'Partager', close: 'Fermer', sent: 'Téléchargement lancé. Regarde dans tes téléchargements.', refused: 'Le partage n’a pas abouti.',
  before: 'Avant', after: 'Aujourd’hui', alt: 'Ton corps au premier jour, puis aujourd’hui.', file: 'mon-chemin',
});
export const HERO_STYLE_TEXT = F({
  title: 'Ta tenue', cut: 'Ta coupe', locked: 'S’ouvre avec l’entraînement', note: 'Va te voir dans le grand miroir.',
});
