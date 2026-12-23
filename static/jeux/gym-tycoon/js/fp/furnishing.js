// Place des meubles fixes et des appareils réalistes, partie pure : tout vient du plan du local (Game.plan()) et de data/hotspots.js.
// Une pièce : { id, model (assets/models), x, z, y, rot, turn, scale }. rot : quarts de tour comme une machine posée (0 = avant vers +z,
// 1 vers −x, 2 vers la façade, 3 vers +x) ; turn : radians en plus, pour un objet posé un peu de travers.
import { HOTSPOTS } from '../data/hotspots.js';
import { bellSpot, tillSpot, phoneSpot, kioskSpot } from './layout.js';

const byId = (list, id) => list.find((e) => e.id === id);
const mid = (b) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
const FRONT = 2; const RIGHT = 3; const LEFT = 1; const BACK = 0;      // vers où regarde l'avant du modèle
const SCREEN_AT = 0.181;             // m : la dalle du PC est derrière le milieu de son pied
const SHELF = Object.freeze({ depth: 0.235, half: 0.66, levels: Object.freeze([0.145, 0.645, 1.145, 1.645]) });      // étagère de la réserve
const WHEEL = 0.6;                   // m : hauteur du volant sur le modèle de la vanne
const CLOCK = Object.freeze({ z: 6.5, y: 3.08, scale: 1.25 });         // horloge au-dessus du bandeau, mur gauche de la salle
const EXTINGUISHER = Object.freeze({ back: 0.112, y: 0.75 });
const place = (id, model, at, y, rot, more = {}) => Object.freeze({ id, model, x: at.x, z: at.z, y, rot, turn: 0, scale: 1, ...more });

// Vieux cartons : étage, décalage le long de l'étagère (m), rotation, taille. Une réserve vécue n'est jamais alignée. Les deux étages du milieu
// sont au stock du joueur (sim/storage.js).
const BOXES = Object.freeze([[0, -0.38, 0.05, 1.05], [0, 0.12, -0.03, 1.1], [0, 0.47, 1.62, 0.92], [3, -0.4, 0.09, 0.9], [3, 0.02, 1.52, 1], [3, 0.38, -0.05, 1.05]]);

// Accueil, bureau, réserve et salle, par groupe : si un fichier d'un groupe manque, tout le groupe garde ses formes simples.
export function furnishing(plan) {
  const { counter, pc } = plan; const desk = byId(plan.furniture, 'desk'); const chair = byId(plan.furniture, 'chair'); const shelves = byId(plan.furniture, 'shelves'); const office = byId(plan.rooms, 'office'); const passage = byId(plan.rooms, 'passage');
  const till = tillSpot(plan); const bell = bellSpot(plan); const phone = phoneSpot(plan); const kiosk = kioskSpot(plan); const top = counter.y1; const wallC = byId(plan.walls, 'staff_wall_c');
  const shelf = { x: SHELF.depth, z: Math.min(mid(shelves).z, shelves.z1 + 0.05 - SHELF.half - 0.005) };
  return Object.freeze({
    comptoir: Object.freeze([
      place('comptoir', 'counter', mid(counter), 0, RIGHT), place('caisse', 'till', { x: till.x + 0.03, z: till.z + 0.04 }, top, LEFT), place('terminal', 'terminal', { x: counter.x1 - 0.17, z: till.z - 0.78 }, top, RIGHT, { turn: 0.18 }),
      place('clochette', 'bell', bell, top, RIGHT), place('plante-comptoir', 'plant', { x: counter.x0 + 0.2, z: counter.z0 + 0.17 }, top, FRONT, { scale: 0.34 }),
    ]),
    bureau: Object.freeze([
      place('bureau', 'desk', mid(desk), 0, FRONT), place('fauteuil', 'office_chair', { x: mid(chair).x, z: mid(chair).z - 0.03 }, 0, BACK, { turn: 0.22 }), place('ordinateur', 'computer', { x: mid(pc).x, z: pc.z0 - SCREEN_AT }, desk.y1, FRONT),
      place('telephone', 'phone', phone, desk.y1, FRONT, { turn: -0.12 }), place('plante-bureau', 'plant', { x: office.x1 - 0.3, z: office.z1 - 0.32 }, 0, FRONT, { scale: 0.8 }),
    ]),
    reserve: Object.freeze([
      place('etagere', 'shelf', shelf, 0, RIGHT), ...BOXES.map(([level, along, turn, scale], i) => place(`carton-${i + 1}`, 'carton', { x: SHELF.depth + 0.01, z: shelf.z + along }, SHELF.levels[level], RIGHT, { turn, scale })),
    ]),
    commandes: Object.freeze([place('tableau', 'breaker', { x: 0, z: HOTSPOTS.breaker.z }, HOTSPOTS.breaker.y, RIGHT), place('vanne', 'valve', { x: 0, z: HOTSPOTS.water.z }, HOTSPOTS.water.y - WHEEL, RIGHT)]),
    borne: Object.freeze([place('borne', 'kiosk', { x: mid(byId(plan.furniture, 'kiosk')).x, z: kiosk.z }, 0, LEFT)]),
    murs: Object.freeze([place('horloge', 'clock', { x: 0, z: CLOCK.z }, CLOCK.y, RIGHT, { scale: CLOCK.scale }), place('extincteur', 'extinguisher', { x: passage.x0 + EXTINGUISHER.back, z: (wallC.z0 + wallC.z1) / 2 }, EXTINGUISHER.y, RIGHT)]),
  });
}
// Mur extérieur qui porte un objet : en vue plan, il disparaît avec ce mur quand celui-ci s'abaisse.
export const HUNG = Object.freeze({ wall_left: Object.freeze(['tableau', 'vanne']) });
// Trop haut pour les murs coupés de la vue plan : l'objet n'y est pas montré.
export const HIGH = Object.freeze(['horloge']);
