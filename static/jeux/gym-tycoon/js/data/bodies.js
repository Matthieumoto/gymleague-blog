// Corps choisis à la main pour les personnes écrites à l'avance : les quatre visiteurs du premier soir (data/people.js) et Marc,
// l'ancien gérant, qu'on ne voit qu'au téléphone ; et le livreur (ui/courier.js). Tous les autres : tirés de leur identifiant (ui/people-look.js). Clé : identifiant de la
// personne ; valeur : dossier de assets/people/. Rien de tout cela n'est sauvegardé.
export const BODIES = Object.freeze({ nora: 'femme-afro', malik: 'homme-veste', lucie: 'femme-tshirt', sami: 'homme-survetement', marc: 'homme-mur', livreur: 'homme-survetement' });
// Leur tenue, choisie avec eux : teintes du haut et du bas (null : celle d'origine), nuance des cheveux [rouge, vert, bleu].
const outfit = (haut, bas, cheveux) => Object.freeze({ haut, bas, cheveux: cheveux && Object.freeze(cheveux) });
export const OUTFITS = Object.freeze({ nora: outfit(null, 0x44503f, [0.55, 0.5, 0.5]), malik: outfit(0x8f7fb0, 0x26282c, null), lucie: outfit(0xc8c8c4, null, null), sami: outfit(0x2f5d48, null, [2.1, 1.7, 1.3]), marc: outfit(null, 0x5a4b5e, null), livreur: outfit(0x1f3350, 0x2b2d31, null) });
