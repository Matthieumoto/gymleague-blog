// Points d'action du tutoriel en 3D (m) : x vers la droite, z s'éloigne de la façade (z = 0), y vertical.
// Chaque point a un rayon de visée r et un point d'appui « stand » (où le joueur se tient pour l'atteindre) :
// la validation de pose garde ces points d'appui atteignables. Positions reprises par la vue de dessus (HOTSPOTS_2D).
// Aucune règle ici : les conditions de disponibilité restent dans sim/interactions.js.

const WALL_FACE = 0.03;   // un point posé sur un mur dépasse de 3 cm de sa face

export const HOTSPOTS = Object.freeze({
  curtain: Object.freeze({ x: 9, y: 1.3, z: WALL_FACE, r: 0.2, stand: Object.freeze({ x: 9, z: 0.65 }) }),          // commande du rideau, façade
  breaker: Object.freeze({ x: 4.6, y: 1.6, z: WALL_FACE, r: 0.2, stand: Object.freeze({ x: 4.6, z: 0.65 }) }),      // disjoncteur, façade, près de l'accueil
  hours: Object.freeze({ x: 6, y: 1.5, z: WALL_FACE, r: 0.25, stand: Object.freeze({ x: 6, z: 0.7 }) }),            // vitrine de la porte
  water: Object.freeze({ x: 12 - WALL_FACE, y: 0.6, z: 1.0, r: 0.2, stand: Object.freeze({ x: 11.4, z: 1.0 }) }),  // vanne, mur de droite
  trolley: Object.freeze({ x: 1.1, y: 0.6, z: 4.9, r: 0.35, stand: Object.freeze({ x: 1.3, z: 5.9 }) }),          // chariot du châssis, réserve
  ticket: Object.freeze({ x: WALL_FACE, y: 1.6, z: 2.55, r: 0.15, stand: Object.freeze({ x: 0.6, z: 2.55 }) }),   // mur gauche du bureau
});

// Points posés sur la cabine WC, dans son repère : side vers sa droite, fwd vers sa face avant (rot 0 : +z), y vertical.
// La cabine fait 1,6 m de côté : fwd 0,85 place le point 5 cm devant sa face.
export const WC_HOTSPOTS = Object.freeze({
  clean_wc: Object.freeze({ side: -0.4, fwd: 0.85, y: 0.9, r: 0.2 }),
  clean_sink: Object.freeze({ side: 0.45, fwd: 0.85, y: 1.1, r: 0.2 }),
  leak_close: Object.freeze({ side: 0, fwd: 0.85, y: 1.2, r: 0.25 }),
  leak_clean: Object.freeze({ side: 0, fwd: 1.25, y: 0.05, r: 0.35 }),
  leak_open: Object.freeze({ side: 0, fwd: 0.85, y: 1.2, r: 0.25 }),
});

// Hauteur visée des machines posées (m) : la cible est leur emprise au sol sur cette hauteur.
export const ITEM_HEIGHT = Object.freeze({
  bench: 1.2, dumbbell_rack: 1.0, bike_upright: 1.3, kettlebell_rack: 0.9, carry_lane: 0.02, treadmill: 1.45,
  lockers: 1.9, pec_fly: 2.0, lat_pulldown: 2.2, leg_curl: 1.3, wc: 2.3,
});
export const DEFAULT_ITEM_HEIGHT = 1.2;

// Silhouette visée d'un client : boîte de 0,5 m de côté sur 1,8 m.
export const PERSON = Object.freeze({ radius: 0.25, height: 1.8 });

// Vue de dessus : [x, z] des points fixes (les points de la cabine WC suivent la cabine posée).
export const HOTSPOTS_2D = Object.freeze(Object.fromEntries(Object.entries(HOTSPOTS).map(([id, p]) => [id, Object.freeze([p.x, p.z])])));
