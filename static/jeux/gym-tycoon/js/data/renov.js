// Salle abandonnée (J3a) : liste fermée des zones à nettoyer, dans le repère du plan (x vers la droite, z s'éloigne de la façade, y vertical,
// mètres). La liste est recopiée côté serveur (GL_TYCOON_RENOV_ZONES, test de parité) : ne rien renommer.
// kind : 'sheet' (drap à retirer, box), 'web' (toile d'araignée, point et rayon r), 'glass' (vitre, dans le plan z = 0), 'floor' (sol).
// rect : ce que le joueur frotte et ce que le pourcentage compte ; areas : ce qui est montré sale, jusqu'aux murs, et qui se dissout quand
// la zone se termine. stand : où se tenir pour l'atteindre (flèches, robots, tests). sec : durée du nettoyage assisté.
const F = Object.freeze;
const WEB_R = 0.45; const WEB_SEC = 0.8; const SHEET_SEC = 1.6;
const at = (x, z) => F({ x, z });
const zone = (id, kind, tool, name, sec, stand, more) => F({ id, kind, tool, name, sec, stand, ...more });
const sheet = (id, name, box, stand) => zone(id, 'sheet', null, name, SHEET_SEC, stand, { box: F(box) });
const web = (id, name, point, stand) => zone(id, 'web', 'broom', name, WEB_SEC, stand, { point: F(point), r: WEB_R });
const glass = (id, name, sec, rect, areas, stand) => zone(id, 'glass', 'cloth', name, sec, stand, { rect: F(rect), areas: F(areas.map(F)) });
const floor = (id, name, sec, rect, areas, stand) => zone(id, 'floor', 'broom', name, sec, stand, { rect: F(rect), areas: F(areas.map(F)) });

export const ZONES = F([
  sheet('sheet_counter', 'le comptoir', { x0: 3.22, x1: 3.98, z0: 1.12, z1: 3.28, y0: 0, y1: 1.5 }, at(4.75, 2.2)),
  sheet('sheet_mirror', 'le miroir', { x0: 4.3, x1: 10.9, z0: 9.86, z1: 10, y0: 0.2, y1: 2.45 }, at(7.6, 8.85)),
  sheet('sheet_kiosk', 'la borne', { x0: 7.27, x1: 7.73, z0: 0.67, z1: 1.13, y0: 0, y1: 1.3 }, at(7.5, 1.9)),
  web('web_1', 'le coin du fond, à gauche', { x: 0.3, y: 3.5, z: 9.7 }, at(1.35, 8.65)),
  web('web_2', 'le coin du fond, à droite', { x: 11.7, y: 3.5, z: 9.7 }, at(10.65, 8.65)),
  web('web_3', 'le coin près de la réserve', { x: 0.3, y: 3.5, z: 4.6 }, at(1.35, 5.65)),
  web('web_4', 'le coin de la vitrine', { x: 11.7, y: 3.5, z: 0.3 }, at(10.65, 1.35)),
  web('web_5', 'le luminaire du milieu', { x: 4.62, y: 3.6, z: 5 }, at(4.6, 6.4)),
  web('web_6', 'le luminaire de droite', { x: 10.38, y: 3.6, z: 5 }, at(9.1, 5.6)),
  glass('glass_left', 'la vitrine de gauche', 9, { x0: 3.45, x1: 4.95, y0: 0.45, y1: 2.25 }, [{ x0: 2.2, x1: 5, y0: 0.1, y1: 3.8 }], at(4.3, 0.85)),
  glass('glass_right', 'la vitrine de droite', 14, { x0: 9.4, x1: 11.95, y0: 0.45, y1: 2.25 }, [{ x0: 7, x1: 8.65, y0: 0.1, y1: 3.8 }, { x0: 9.35, x1: 12, y0: 0.1, y1: 3.8 }], at(10.65, 0.85)),
  floor('floor_desk', 'le sol de l’accueil', 6, { x0: 3.95, x1: 5, z0: 0.3, z1: 4.3 }, [{ x0: 3.3, x1: 5, z0: 0, z1: 4.3 }], at(4.6, 2.3)),
  floor('floor_entry', 'le sol de l’entrée', 20, { x0: 5, x1: 11.7, z0: 0.3, z1: 4.3 }, [{ x0: 5, x1: 12, z0: 0, z1: 4.3 }], at(8.2, 2.6)),
  floor('floor_left', 'le sol, à gauche', 20, { x0: 0.3, x1: 6, z0: 4.6, z1: 9.7 }, [{ x0: 0, x1: 6, z0: 4.3, z1: 10 }], at(3.1, 7.1)),
  floor('floor_right', 'le sol, à droite', 20, { x0: 6, x1: 11.7, z0: 4.3, z1: 9.7 }, [{ x0: 6, x1: 12, z0: 4.3, z1: 10 }], at(8.9, 7)),
]);
export const ZONE_IDS = F(ZONES.map((z) => z.id));
export const ZONE_BY_ID = F(Object.fromEntries(ZONES.map((z) => [z.id, z])));

export const ZONE_DONE = 97;                                                // % à partir duquel une zone se termine seule
const BINARY = F(['sheet', 'web']);
export const isBinary = (zone) => BINARY.includes(zone.kind);               // drap et toile : 0 ou 100, rien entre les deux
export const REACH_OF = F({ broom: 3.3, cloth: 2 });                        // m de l'œil au point touché : au balai, 2,8 m devant soi, tête baissée de 30° ; un drap se prend à la main : 2 m
export const WEB_REACH = 2.5;                                               // m de l'œil au bord d'une toile : le balai levé la touche (fp/broom.js)
export const STROKE_R = F({ broom: 0.55, cloth: 0.22 });                    // m : rayon du trait
export const DIRT_CLEAN = 0.05;                                             // saleté d'une machine (it.dirt) jusqu'à laquelle il n'y a rien à faire : une machine neuve et des WC nettoyés sont à 0,05
export const isDirty = (item) => item.dirt > DIRT_CLEAN;
// Gestes d'une seule traite, rangés avec ceux du ménage : la commande du jeu (sim/interactions.js) part à la fin du maintien. sec : durée.
export const HELD_ACTIONS = F({ clean_wc: F({ tool: 'cloth', sec: 1.8 }), clean_sink: F({ tool: 'cloth', sec: 1.8 }), leak_clean: F({ tool: 'broom', sec: 2 }) });

export const RENOV_TEXT = F({
  unknown: 'Rien à nettoyer ici.', none: 'La salle est déjà propre.', clean: 'C’est déjà propre.',
  busy: 'Quelqu’un s’en sert. Attends qu’il ait fini.', reserved: 'Quelqu’un l’attend. Reviens juste après.',
  closed: 'La cabine est fermée.', first_water: 'Nettoie d’abord la cuvette et le lavabo.',
});

// Pour le rendu seulement : traces plus claires dans la poussière, là où étaient les machines (le loueur les a reprises la veille). Centre x et z,
// largeur w (sur x) et profondeur d (sur z).
export const MARKS = F([
  { x: 3.2, z: 6.6, w: 1.3, d: 1.3 }, { x: 8.9, z: 6.9, w: 0.9, d: 2.1 }, { x: 10.4, z: 6.9, w: 0.9, d: 2.1 }, { x: 8.6, z: 2.7, w: 0.6, d: 1.1 },
].map(F));
