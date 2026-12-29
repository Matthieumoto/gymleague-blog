// Points d'action du tutoriel en 3D (m) : x vers la droite, z s'éloigne de la façade (z = 0), y vertical.
// Chaque point a un rayon de visée r et un point d'appui « stand » (où le joueur se tient pour l'atteindre) :
// la validation de pose garde ces points d'appui atteignables. Positions reprises par la vue de dessus (HOTSPOTS_2D).
// Aucune règle ici : les conditions de disponibilité restent dans sim/interactions.js.

const WALL_FACE = 0.03;   // un point posé sur un mur dépasse de 3 cm de sa face

export const HOTSPOTS = Object.freeze({
  curtain: Object.freeze({ x: 9, y: 1.3, z: WALL_FACE, r: 0.2, stand: Object.freeze({ x: 9, z: 0.65 }) }),          // commande du rideau, façade
  breaker: Object.freeze({ x: WALL_FACE, y: 1.5, z: 0.5, r: 0.2, stand: Object.freeze({ x: 0.625, z: 0.625 }) }),   // interrupteur général, mur gauche du bureau, face à sa porte
  hours: Object.freeze({ x: 6, y: 1.5, z: WALL_FACE, r: 0.25, stand: Object.freeze({ x: 6, z: 0.7 }) }),            // vitrine de la porte
  water: Object.freeze({ x: WALL_FACE, y: 0.9, z: 2.55, r: 0.2, stand: Object.freeze({ x: 0.625, z: 2.625 }) }),    // vanne, mur gauche de la réserve, face à sa porte
  trolley: Object.freeze({ x: 1.3, y: 0.6, z: 3.68, r: 0.35, stand: Object.freeze({ x: 1.375, z: 2.625 }) }),      // chariot du châssis, fond de la réserve
  ticket: Object.freeze({ x: WALL_FACE, y: 1.6, z: 1.15, r: 0.15, stand: Object.freeze({ x: 0.625, z: 0.625 }) }),  // mur gauche du bureau, à côté de la table
});

// Gestes qui se font au point d'un autre : le rideau se baisse à la commande qui l'a levé. Gardés hors de HOTSPOTS, qui liste les
// points réels du local (un trumeau de façade, un point d'appui chacun).
const SAME_POINT = Object.freeze({ curtain_down: 'curtain' });
// Point fixe d'une action, ou null (action posée sur la cabine WC, identifiant inconnu).
export const hotspotOf = (id) => { const k = Object.hasOwn(SAME_POINT, id) ? SAME_POINT[id] : id; return Object.hasOwn(HOTSPOTS, k) ? HOTSPOTS[k] : null; };

// Points posés sur la cabine WC, dans son repère : side vers sa droite, fwd vers sa face avant (rot 0 : +z), y vertical.
// La cabine fait 1,6 m de côté : fwd 0,85 place le point 5 cm devant sa face. stand : distance de l'appui, sur le même axe.
// Le lavabo est sur la vasque du modèle (assets/models/wc.glb), au fond de la partie ouverte ; tests/tycoon/visee-cabine le vérifie.
export const WC_HOTSPOTS = Object.freeze({
  clean_wc: Object.freeze({ side: -0.4, fwd: 0.85, y: 0.9, r: 0.2, stand: 1.5 }),
  clean_sink: Object.freeze({ side: 0.46, fwd: -0.55, y: 0.85, r: 0.3, stand: 1.25 }),
  leak_close: Object.freeze({ side: 0, fwd: 0.85, y: 1.2, r: 0.25, stand: 1.5 }),
  leak_clean: Object.freeze({ side: 0, fwd: 1.25, y: 0.05, r: 0.35, stand: 1.9 }),
  leak_open: Object.freeze({ side: 0, fwd: 0.85, y: 1.2, r: 0.25, stand: 1.5 }),
});
// Milieu de la cuvette, derrière la porte : là où passe le chiffon une fois la porte ouverte.
export const WC_BOWL = Object.freeze({ side: -0.345, fwd: -0.33, y: 0.44 });
// Ce qui cache un point de la cabine, dans le même repère : le compartiment fermé par la porte, et le mur du fond.
export const WC_SCREENS = Object.freeze([
  Object.freeze({ side0: -0.8, side1: 0.06, fwd0: -0.8, fwd1: 0.8, y0: 0, y1: 2.05 }), Object.freeze({ side0: -0.8, side1: 0.8, fwd0: -0.8, fwd1: -0.77, y0: 0, y1: 2.05 }),
]);

// Hauteur visée des machines posées (m) : la cible est leur emprise au sol sur cette hauteur.
export const ITEM_HEIGHT = Object.freeze({
  bench: 1.2, dumbbell_rack: 1.0, bike_upright: 1.3, kettlebell_rack: 0.9, carry_lane: 0.02, treadmill: 1.45,
  lockers: 1.9, pec_fly: 2.0, lat_pulldown: 2.2, leg_curl: 1.3, wc: 2.3, cable_station: 2.15, rower: 1.1, pullup_bar: 2.27, incline_bench: 1.41,
  water_fountain: 1.4, wait_bench: 0.5, bin: 0.75, wall_mirror: 1.95, shower: 2.1, plant: 1.3, vending: 1.85,
});
export const DEFAULT_ITEM_HEIGHT = 1.2;

// Silhouette visée d'un client : boîte de 0,5 m de côté sur 1,8 m.
export const PERSON = Object.freeze({ radius: 0.25, height: 1.8 });

// Vue de dessus : [x, z] des points fixes (les points de la cabine WC suivent la cabine posée).
export const HOTSPOTS_2D = Object.freeze(Object.fromEntries([...Object.keys(HOTSPOTS), ...Object.keys(SAME_POINT)].map((id) => { const p = hotspotOf(id); return [id, Object.freeze([p.x, p.z])]; })));
