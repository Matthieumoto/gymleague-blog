// Ce que dit le ménage : invites des gestes, aides dites une fois, carte de la photo avant / après. Rien que du texte, relu par le garde-fou de
// respect (tests/tycoon/respect.test.mjs). Les refus de la règle sont à part (data/renov.js RENOV_TEXT).
const F = Object.freeze;

// Invite d'une zone, par genre. Le geste se tient : l'interface ajoute « (maintenir) ».
export const HOLD_TEXT = F({ sheet: 'Retirer le drap', web: 'Enlever la toile d’araignée', glass: 'Nettoyer la vitrine', floor: 'Balayer le sol' });
// Debout sur le premier sol à balayer, regard trop haut : la poussière est à ses pieds. On parle du sol, jamais de ses yeux (contrat J3b, H42).
export const AIM_FLOOR = 'Vise le sol pour balayer';
// Touche tenue, outil immobile, plus rien à nettoyer sous lui : dit une fois par genre.
export const HINT_TEXT = F({ floor: 'Tourne la tête ou avance pour balayer plus loin.', glass: 'Tourne la tête pour frotter plus loin.' });
export const WIPE_TEXT = F({
  verb: F({ broom: 'Balayer', cloth: 'Essuyer' }), clean: '{nom}, propre', busy: '{nom}, occupé : à essuyer après', reserved: '{nom}, réservé : à essuyer après',
  closer: 'Approche-toi : {piece}',
  zoneDone: '{nom} : c’est propre.', pieceDone: '{nom} : propre.', machineDone: 'Machine propre.',
  waiting: ' peut être essuyé',      // liste « En attente », après le nom de la machine : dit une seule fois
});
export const PHOTO_TEXT = F({
  title: 'Avant, après', lead: 'La salle est propre. Voici le chemin parcouru.', wait: 'Développement de la photo…',
  failed: 'La photo n’a pas pu être prise. Réessaie depuis le PC, dans Style.',
  save: 'Enregistrer l’image', share: 'Partager', close: 'Fermer',
  sent: 'Téléchargement lancé. Regarde dans tes téléchargements.',      // le navigateur ne dit pas s'il a abouti
  refused: 'Le partage n’a pas abouti.',
  again: 'Ta salle est équipée : la photo avant / après se refait au PC, dans Style.',
  before: 'Avant', after: 'Après', unnamed: 'Ma salle', alt: 'La salle {nom} avant et après le ménage.',
});
