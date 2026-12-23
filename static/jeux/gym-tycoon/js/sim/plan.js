// Plan du local (unité = 1 m) : seule source des coordonnées fixes, réexportée par sim/geometry.js (qui valide poses et chemins).
// Repère : x vers la droite, z s'éloigne de la façade (z = 0), origine au coin avant gauche, y vertical. Aucun DOM, aucun Three.js.
import { HOTSPOTS } from '../data/hotspots.js';

export const ROOM = Object.freeze({ w: 12, d: 10, h: 3.8 });
export const DOOR = Object.freeze({ x0: 5, x1: 7 });
export const OUTSIDE_SPAWN = Object.freeze({ x: 6, z: -4 });

// --- L'aile du personnel, à l'avant gauche (J1c) ------------------------------------------------
// Le comptoir est parallèle au mur gauche et regarde la salle (+x). Derrière lui, le passage du personnel, ouvert sur la salle
// par un portillon au bout du comptoir ; un muret le ferme côté façade. Sur le passage donnent le bureau (angle avant gauche :
// table, chaise, PC, interrupteur général) et, juste derrière, la réserve (étagères, chariot, vanne d'eau). Au fond, un mur plein
// ferme la réserve et un muret ferme le passage : du comptoir, on voit la salle par-dessus. L'aile s'arrête à
// WING_Z1 + WALL_T : au-delà, tout le mur gauche est à la salle. Les murs intérieurs sont des boîtes de WALL_T d'épaisseur.
export const WALL_T = 0.1;
const DOOR_TOP = 2.1;                                      // hauteur sous linteau
const WING_Z1 = 4.2;                                       // face intérieure du mur du fond de l'aile
const ROOM_X1 = 2.1; const PASSAGE_X0 = ROOM_X1 + WALL_T;  // face droite du bureau et de la réserve, puis celle du passage
const OFFICE_Z1 = 2.05; const RESERVE_Z0 = OFFICE_Z1 + WALL_T;
const COUNTER_X0 = 3.3; const COUNTER_X1 = 3.9; const COUNTER_Z0 = 1.2; const COUNTER_Z1 = 3.2;
const OFFICE_DOOR = Object.freeze({ z0: 0.1, z1: 1.1 }); const RESERVE_DOOR = Object.freeze({ z0: 2.25, z1: 3.25 });
const box = (id, x0, x1, z0, z1, extra = {}) => Object.freeze({ id, x0, x1, z0, z1, ...extra });
const wall = (id, x0, x1, z0, z1, y0 = 0, y1 = ROOM.h) => box(id, x0, x1, z0, z1, { y0, y1 });
const staffWall = (id, z0, z1, y0) => wall(id, ROOM_X1, PASSAGE_X0, z0, z1, y0);
const point = (o) => Object.freeze(o);

export const COUNTER = box('counter', COUNTER_X0, COUNTER_X1, COUNTER_Z0, COUNTER_Z1, { name: 'le comptoir', y0: 0, y1: 1.05 });
export const ROOMS = Object.freeze([
  box('passage', PASSAGE_X0, COUNTER_X0, 0, WING_Z1, { name: 'le passage derrière le comptoir', staffOnly: true }),
  box('office', 0, ROOM_X1, 0, OFFICE_Z1, { name: 'le bureau', staffOnly: true }),
  box('reserve', 0, ROOM_X1, RESERVE_Z0, WING_Z1, { name: 'la réserve', staffOnly: true }),
]);
const roomById = (id) => ROOMS.find((r) => r.id === id);
const finitePos = (p) => Boolean(p) && Number.isFinite(p.x) && Number.isFinite(p.z);
const holds = (b, p) => p.x >= b.x0 && p.x <= b.x1 && p.z >= b.z0 && p.z <= b.z1;
// Pièce du personnel qui contient le point (x, z) : 'passage' | 'office' | 'reserve', ou null (salle, portillon, dehors).
export const roomAt = (p) => (finitePos(p) ? ROOMS.find((r) => holds(r, p))?.id ?? null : null);

export const WALLS = Object.freeze([
  staffWall('staff_wall_a', 0, OFFICE_DOOR.z0),
  staffWall('staff_wall_b', OFFICE_DOOR.z1, RESERVE_DOOR.z0),
  staffWall('staff_wall_c', RESERVE_DOOR.z1, WING_Z1),
  staffWall('office_door_top', OFFICE_DOOR.z0, OFFICE_DOOR.z1, DOOR_TOP),
  staffWall('reserve_door_top', RESERVE_DOOR.z0, RESERVE_DOOR.z1, DOOR_TOP),
  wall('office_back', 0, ROOM_X1, OFFICE_Z1, RESERVE_Z0),
  wall('wing_back', 0, PASSAGE_X0, WING_Z1, WING_Z1 + WALL_T),                                       // fond de la réserve, plein
  wall('wing_low', PASSAGE_X0, COUNTER_X1, WING_Z1, WING_Z1 + WALL_T, 0, COUNTER.y1),                // muret au fond du passage
  wall('front_low', COUNTER_X0, COUNTER_X0 + WALL_T, 0, COUNTER_Z0, 0, COUNTER.y1),   // muret entre la façade et le comptoir
]);
export const OPENINGS = Object.freeze([
  box('staff_gate', COUNTER_X0, COUNTER_X1, COUNTER_Z1, WING_Z1, { name: 'le portillon du personnel', room: 'passage', width: WING_Z1 - COUNTER_Z1, y1: COUNTER.y1 }),
  box('office_door', ROOM_X1, PASSAGE_X0, OFFICE_DOOR.z0, OFFICE_DOOR.z1, { name: 'la porte du bureau', room: 'office', width: OFFICE_DOOR.z1 - OFFICE_DOOR.z0, y1: DOOR_TOP }),
  box('reserve_door', ROOM_X1, PASSAGE_X0, RESERVE_DOOR.z0, RESERVE_DOOR.z1, { name: 'la porte grise de la réserve', room: 'reserve', width: RESERVE_DOOR.z1 - RESERVE_DOOR.z0, y1: DOOR_TOP }),
]);
const STAFF_GATE = OPENINGS.find((o) => o.id === 'staff_gate');
// Côté personnel du comptoir (D4) : le passage, ou le portillon qui y mène (il est dans l'alignement du comptoir).
// On sert depuis là ; devant le comptoir ou devant le portillon, on est côté salle.
export const behindCounterAt = (p) => roomAt(p) === 'passage' || (finitePos(p) && holds(STAFF_GATE, p));

// Borne de badge (J1c) : à droite de la porte, côté salle ; son écran regarde l'entrée (−x). L'abonné badge depuis BADGE_SPOT,
// dans la zone de la porte : aucune machine ne peut s'y poser.
export const KIOSK = box('kiosk', 7.35, 7.65, 0.75, 1.05, { name: 'la borne de badge', room: 'hall', y0: 0, y1: 1.25 });
export const BADGE_SPOT = point({ x: 6.85, z: 0.9 });
// Meubles fixes : solides pour le joueur, ils cachent ce qui est derrière eux. Le PC est posé sur la table, face à la chaise ;
// le chariot du châssis n'est solide qu'au ras du sol (son plateau) : il ne cache rien.
const TROLLEY = Object.freeze({ w: 0.64, d: 0.96 });
export const FURNITURE = Object.freeze([
  box('desk', 0.25, 1.55, 1.43, 2.03, { name: 'le bureau', room: 'office', y0: 0, y1: 0.75 }),
  box('chair', 0.675, 1.125, 0.95, 1.39, { name: 'la chaise', room: 'office', y0: 0, y1: 0.95 }),
  box('shelves', 0, 0.45, 2.95, 4.15, { name: 'les étagères', room: 'reserve', y0: 0, y1: 2.0 }),
  box('trolley', HOTSPOTS.trolley.x - TROLLEY.w / 2, HOTSPOTS.trolley.x + TROLLEY.w / 2, HOTSPOTS.trolley.z - TROLLEY.d / 2, HOTSPOTS.trolley.z + TROLLEY.d / 2, { name: 'le chariot', room: 'reserve', y0: 0, y1: 0.16 }),
  KIOSK,
]);
export const PC = box('pc', 0.625, 1.175, 1.91, 1.96, { name: 'le PC du bureau', y0: 0.8, y1: 1.15 });
// Le carnet de Louise, posé sur la table, à gauche du clavier.
export const NOTEBOOK = box('notebook', 0.31, 0.51, 1.5, 1.78, { name: 'le carnet', room: 'office', y0: 0.75, y1: 0.79 });
// Téléphone fixe posé sur la table, à droite du PC : il sonne là (son positionnel) et se décroche là (E ou T).
export const PHONE = box('phone', 1.22, 1.44, 1.58, 1.78, { name: 'le téléphone du bureau', room: 'office', y0: 0.75, y1: 0.84 });
// Clochette du comptoir, côté salle : tout le monde peut la faire sonner, d'un côté ou de l'autre. Elle est sous le drap du comptoir au début.
export const BELL = Object.freeze({ id: 'bell', x: COUNTER.x1 - 0.14, y: COUNTER.y1 + 0.035, z: COUNTER.z0 + 0.35, r: 0.065, sheet: 'sheet_counter' });
// Zones du personnel, murs compris : solides pour les clients, interdites à la pose, ouvertes au joueur.
export const STAFF_ZONES = Object.freeze([
  box('staff_gate', COUNTER_X0, COUNTER_X1, COUNTER_Z1, WING_Z1 + WALL_T, { name: 'le portillon du personnel', staffOnly: true }),
  box('passage', ROOM_X1, COUNTER_X0, 0, WING_Z1 + WALL_T, { name: roomById('passage').name, staffOnly: true }),
  box('office', 0, PASSAGE_X0, 0, RESERVE_Z0, { name: roomById('office').name, staffOnly: true }),
  box('reserve', 0, PASSAGE_X0, OFFICE_Z1, WING_Z1 + WALL_T, { name: roomById('reserve').name, staffOnly: true }),
  box('front_low', COUNTER_X0, COUNTER_X0 + WALL_T, 0, COUNTER_Z0, { name: 'le muret de l’accueil', staffOnly: true }),
]);
export const inStaffZone = (p) => finitePos(p) && STAFF_ZONES.some((z) => p.x > z.x0 && p.x < z.x1 && p.z > z.z0 && p.z < z.z1);
// Repères de la vue de dessus (comptoir, bureau avec le PC, réserve) : mêmes objets, aucune coordonnée recopiée.
export const FIXED = Object.freeze([COUNTER, roomById('office'), roomById('reserve')]);

// --- Où se tiennent les gens ---------------------------------------------------------------------
// File au comptoir : le premier client face au joueur, les suivants le long du comptoir vers la façade (à gauche de la porte),
// puis une seconde rangée. Jamais devant la porte (x 5 à 7, z < 1,4) ni devant le portillon.
export const COUNTER_QUEUE = point({ x: 4.45, z: 2.4 });
export const WAIT_SPOTS = Object.freeze([[5.2, 1.75], [5.2, 2.4], [5.2, 3.05]].map(([x, z]) => point({ x, z })));
export const QUEUE_SPOTS = Object.freeze([COUNTER_QUEUE, ...[1.75, 1.1, 0.45].map((z) => point({ x: COUNTER_QUEUE.x, z })), ...WAIT_SPOTS]);
export const QUEUE_OVERFLOW = Object.freeze({ x0: 5.95, z0: 1.75, step: 0.7, perRow: 8, rowStep: 0.65, zMax: ROOM.d - 0.5 });
// Le joueur apparaît dans la zone de la porte (jamais encombrée) et voit le comptoir et la salle (cap 0 = +z, négatif = gauche).
export const PLAYER_SPAWN = point({ x: 6.4, z: 0.6, yaw: -0.62 });
// Le bonnet revenu le lendemain, au bord du paillasson, à bout de bras depuis le seuil. reach : il se vise de l'endroit où le joueur se réveille.
export const CAP = point({ x: 6, y: 0.06, z: 0.35, r: 0.22, reach: 2.6 });
// Points d'appui que la validation de pose garde atteignables depuis le point d'apparition.
export const PLAYER_ACCESS = Object.freeze([
  point({ id: 'pc', name: 'au PC du bureau', x: 1.625, z: 1.125 }),
  point({ id: 'counter', name: 'au comptoir (côté personnel)', x: 2.875, z: 2.375 }),
  point({ id: 'breaker', name: 'à l’interrupteur général du bureau', ...HOTSPOTS.breaker.stand }),
  point({ id: 'water', name: 'à la vanne d’eau de la réserve', ...HOTSPOTS.water.stand }),
  point({ id: 'reserve', name: 'à la réserve', x: 1.625, z: 2.625 }),
  point({ id: 'curtain', name: 'à la commande du rideau', ...HOTSPOTS.curtain.stand }),
]);
// Là où le joueur sert : les clients au comptoir regardent ce point.
export const COUNTER_STAND = PLAYER_ACCESS.find((a) => a.id === 'counter');
