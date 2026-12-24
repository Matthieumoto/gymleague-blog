// Personnages et animations : tables et calculs purs (aucun Three.js). Fichiers : assets/people/.
export const FAR = 6;                // m : au-delà, version légère

// Largeur maximale des images selon la qualité (0 : taille du fichier). La couleur tient la tête et le corps côte à côte.
export const MAP_WIDTH = Object.freeze({ haut: Object.freeze({ color: 0, normal: 0, orm: 0, hair: 0 }), moyen: Object.freeze({ color: 0, normal: 1024, orm: 0, hair: 512 }), bas: Object.freeze({ color: 1024, normal: 512, orm: 512, hair: 256 }) });

// sourire : air détendu propre à chaque visage (les coins des lèvres ne partent pas tous du même endroit).
const who = (sexe, age, tenue, sourire = 0.6, more = {}) => Object.freeze({ sexe, age, tenue, sourire, ...more });
// Chevelure en boule faite de bandes couchées sur le crâne : là où une bande affleure, elle prenait la lumière du plafond et dessinait un trait
// clair. retrait : décalage en profondeur (unités de la carte, près d'un centimètre à un mètre et demi) ; clarte : part de sa couleur.
const BOULE = Object.freeze({ retrait: 9000, clarte: 0.8 });
export const PEOPLE = Object.freeze({
  'femme-debardeur': who('f', 'jeune', 'débardeur et collant de sport'), 'femme-capuche': who('f', 'jeune', 'sweat à capuche et bermuda de sport', 0.9), 'femme-tshirt': who('f', 'jeune', 'tee-shirt et collant de sport', 0.8),
  'femme-afro': who('f', 'adulte', 'tunique et collant de sport', 1.3), 'femme-mure': who('f', 'mûr', 'tee-shirt et collant de sport'),
  'homme-debardeur': who('h', 'jeune', 'débardeur et short'), 'homme-survetement': who('h', 'jeune', 'veste de survêtement'), 'homme-capuche': who('h', 'jeune', 'sweat, capuche relevée'),
  'homme-veste': who('h', 'adulte', 'veste à capuche', 0.6, { meches: BOULE }), 'homme-mur': who('h', 'mûr', 'haut à manches longues et pantalon de sport'), heros: who('h', 'jeune', 'grand sweat'),
});
export const HERO = 'heros';
export const CLIENTS = Object.freeze(Object.keys(PEOPLE).filter((id) => id !== HERO));

// Chaque mouvement existe pour les deux squelettes : « marche.h », « marche.f ».
export const moveName = (name, sexe) => `${name}.${sexe}`;
// Mouvements debout, sans contact avec une machine : les bras d'une silhouette large peuvent s'écarter.
export const FREE = Object.freeze(['marche', 'attente', 'attente2', 'salut', 'curl', 'portage', 'portage-arret']);
// Mouvements calés sur un meuble ou une machine : la personne y reprend sa taille de référence, pour que mains et pieds tombent juste.
// Gestes livrés à part (animations-lot1.glb) : chargés seulement si une de leurs machines est achetée.
export const LATE_MOVES = Object.freeze(['poulie', 'rameur', 'traction', 'incline']);
export const FITTED = Object.freeze(['badge', 'comptoir', 'velo', 'developpe', 'pecs', 'tirage', 'legcurl', 'poulie', 'rameur', 'traction', 'incline']);
