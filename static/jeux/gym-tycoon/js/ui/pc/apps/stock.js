// Stock et salle : ce qu'il reste à placer, ce qui arrive demain, ce qui est posé. « Placer » et « Déplacer » ferment le PC et
// mettent la machine en main. Toutes les commandes passent par Game.
import { btn, heading, note, pic, row, rows, empty, createPics } from '../pieces.js';
import { DEFS } from '../../../data/catalog.js';
import { isGift } from '../../../sim/state.js';
import { eurText } from '../../../fp/status.js';
import { sizeText } from '../shop.js';
import { toPlace } from '../notify.js';
import { whereOf } from '../../movectl.js';

export function createStock({ game, say, machine, place, stepApp }) {
  const image = createPics(machine);
  const line = (key, def, sub, ...acts) => row({ lead: pic(image(key, def)), title: DEFS[def].name, sub }, ...acts);
  const placing = (x) => { const key = x.uid ?? x.itemId; return { key, act: (kind) => btn('Placer', () => place(x), { kind, key: `place:${key}`, aria: `Placer ${DEFS[x.def].name}` }) }; };

  return {
    draw() {
      const s = game.state; const ready = toPlace(s); const goal = stepApp() === 'stock'; const broken = s.items.filter((i) => i.stored && !i.serviceable); const placed = s.items.filter((i) => !i.stored);
      // Même liste que les cartons de la réserve : chacun dit où il est posé.
      const spots = new Map(game.parcels().map((p) => [p.uid, whereOf(p)])); const sub = (x) => `${sizeText(x.def)}, ${x.itemId ? 'sur le chariot' : `carton ${spots.get(x.uid) ?? 'au sol'}`} de la réserve`;
      const inStock = [...ready.map((x, i) => { const p = placing(x); return line(p.key, x.def, sub(x), p.act(goal && i === 0 ? 'goal-btn' : 'solid')); }),
        ...broken.map((i) => line(i.id, i.def, 'Dans la réserve. Kit de remise en service requis.'))];
      if (!inStock.length && !placed.length && !s.orders.length) return [empty('stock', 'Rien en stock, rien dans la salle.')];
      return [heading('En stock'), inStock.length ? rows(inStock) : note('Rien à placer.'),
        ...(s.orders.length ? [heading('Livraison demain'), rows(s.orders.map((o) => line(o.uid, o.def, sizeText(o.def))))] : []),
        heading('Dans la salle'), placed.length ? rows(placed.map((i) => line(i.id, i.def, isGift(i) ? 'Un cadeau du quartier' : null, btn('Déplacer', () => place({ itemId: i.id, def: i.def, rot: i.rot }), { key: `move:${i.id}`, aria: `Déplacer ${DEFS[i.def].name}` }),
          btn('Ranger', () => say(game.pickUp(i.id), 'pickUp'), { key: `store:${i.id}`, aria: `Ranger ${DEFS[i.def].name}` }), isGift(i) ? null : btn(`Revendre ${eurText(DEFS[i.def].resale ?? 0)}`, () => say(game.sell(i.id), 'sell'), { key: `sell:${i.id}`, aria: `Revendre ${DEFS[i.def].name}, ${eurText(DEFS[i.def].resale ?? 0)}` })))) : note('La salle est vide.')];
    },
  };
}
