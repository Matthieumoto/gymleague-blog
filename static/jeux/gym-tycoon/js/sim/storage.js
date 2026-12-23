// La réserve : un carton par article en stock, posé sur les deux étages du milieu de l'étagère, puis en deux piles à droite du chariot. Jamais dans le
// passage, devant la porte ni devant la vanne : ces places sont fixes, prises dans le plan du local. L'inventaire de la partie suffit : la place d'un
// carton se déduit de l'ordre, et se garde en mémoire tant que la page est ouverte (rien de plus n'est sauvegardé). Fonctions pures.
import { DEFS } from '../data/catalog.js';
import { FURNITURE, ROOMS } from './plan.js';

export const CARTON = Object.freeze({ w: 0.4, d: 0.3, h: 0.295 });      // m : celui du modèle, à un cheveu près
export const PILE = 6;                               // cartons par pile
const byId = (list, id) => list.find((e) => e.id === id);
const SHELF = byId(FURNITURE, 'shelves'); const TROLLEY = byId(FURNITURE, 'trolley'); const ROOM = byId(ROOMS, 'reserve');
const LEVELS = Object.freeze([1.145, 0.645]);        // m : plateaux du milieu, celui à hauteur des yeux d'abord
const ALONG = Object.freeze([0, -0.42, 0.42]);       // m : trois cartons côte à côte
const RACK = Object.freeze({ x: 0.245, z: 3.535 });  // milieu des plateaux
const FLOOR = Object.freeze({ x: (TROLLEY.x1 + ROOM.x1) / 2, back: 3.83, front: 3.51 });      // entre le chariot et le mur, derrière la porte

// Une place : { id, x, y, z, rot (quarts de tour, comme une machine), pile (null sur l'étagère), box }. L'étiquette regarde la pièce.
const slot = (id, x, y, z, rot, pile = null) => {
  const [hx, hz] = rot % 2 ? [CARTON.d / 2, CARTON.w / 2] : [CARTON.w / 2, CARTON.d / 2];
  return Object.freeze({ id, x, y, z, rot, pile, box: Object.freeze({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y0: y, y1: y + CARTON.h }) });
};
const ON_SHELF = LEVELS.flatMap((y, i) => ALONG.map((a, k) => slot(`rack-${i}-${k}`, RACK.x, y, RACK.z + a, 3)));
const inPile = (pile, k) => slot(`${pile}-${k}`, FLOOR.x, k * CARTON.h, FLOOR[pile], 2, pile);
// Sol : trois cartons au fond, trois devant, puis chacun son tour. Une pile ne dépasse jamais PILE.
const ORDER = Object.freeze(['back', 'back', 'back', 'front', 'front', 'back', 'back', 'front', 'front', 'back', 'front', 'front']);
export const SLOTS = Object.freeze([...ON_SHELF, ...ORDER.map((pile, i) => inPile(pile, ORDER.slice(0, i).filter((p) => p === pile).length))]);

// Places de tous les cartons : chacun garde la sienne, un nouveau prend la première libre, et une pile se tasse quand on en retire un.
// prev : Map uid → place, d'avant. uids : articles en stock, dans l'ordre. Au-delà des places, le carton n'a pas de place à lui (null).
export function assignSlots(prev, uids) {
  const kept = new Map(uids.filter((u) => prev.get(u)).map((u) => [u, prev.get(u)]));
  for (const pile of ['back', 'front']) [...kept].filter(([, s]) => s.pile === pile).sort(([, a], [, b]) => a.y - b.y).forEach(([u], k) => kept.set(u, SLOTS.find((s) => s.id === `${pile}-${k}`)));
  const taken = new Set([...kept.values()].map((s) => s.id)); const next = new Map();
  for (const u of uids) { const s = kept.get(u) ?? SLOTS.find((x) => !taken.has(x.id)) ?? null; if (s) taken.add(s.id); next.set(u, s); }
  return next;
}
export const parcelId = (uid) => `parcel:${uid}`;
// Cartons à montrer et à viser : [{ id, uid, def, name, slot, more }]. more : articles sans place à eux, comptés sur le dernier carton.
export function parcelsOf(inventory, slots) {
  const known = inventory.filter((i) => Object.hasOwn(DEFS, i.def)); const shown = known.filter((i) => slots.get(i.uid)); const more = known.length - shown.length;
  return Object.freeze(shown.map((i, k) => Object.freeze({ id: parcelId(i.uid), uid: i.uid, def: i.def, name: DEFS[i.def].name, slot: slots.get(i.uid), more: k === shown.length - 1 ? more : 0 })));
}

// Articles achetés mais encore dans la camionnette (fp/delivery.js) : la partie les possède déjà, leur carton n'est pas encore dans la réserve. En
// mémoire seulement : une page rechargée les trouve posés. Sans écran pour les livrer (call absent), tout est là tout de suite.
export function createRoad() {
  let uids = new Set(); let turn = 0;
  return {
    // call(uids) : à appeler quand des articles partent en livraison.
    call: null,
    // Fait act() ; ce qui est nouveau en stock et vient d'un achat part en livraison. Renvoie le résultat d'act.
    ship(state, act) {
      const had = new Set(state.inventory.map((i) => i.uid)); const result = act(); const fresh = this.call ? state.inventory.filter((i) => i.offer && !had.has(i.uid)).map((i) => i.uid) : [];
      if (fresh.length) { uids = new Set([...uids, ...fresh]); turn += 1; this.call(fresh); } return result;
    },
    land(done) { uids = new Set([...uids].filter((u) => !done.includes(u))); turn += 1; },
    has: (uid) => uids.has(uid), get turn() { return turn; },
  };
}
