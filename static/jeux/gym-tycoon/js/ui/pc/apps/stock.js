// Stock et salle : ce qu'il reste à placer, ce qui arrive demain, ce qui est posé. On va chercher les cartons dans la réserve ; « Placer sans
// marcher » reste ici pour qui en a besoin. Lui et « Déplacer » ferment le PC et mettent la machine en main. Toutes les commandes passent par Game.
import { btn, heading, note, pic, row, rows, empty, createPics } from '../pieces.js';
import { DEFS, isDemo } from '../../../data/catalog.js';
import { isGift } from '../../../sim/state.js';
import { eurText } from '../../../fp/status.js';
import { sizeText } from '../shop.js';
import { toPlace } from '../notify.js';
import { whereOf } from '../../movectl.js';
import { DEMO_TEXT, PARCEL_TEXT } from '../../../data/texts.js';

export function createStock({ game, say, machine, place }) {
  const image = createPics(machine);
  const line = (key, def, sub, ...acts) => row({ lead: pic(image(key, def)), title: DEFS[def].name, sub }, ...acts);
  // Superposé depuis une règle plus ancienne : dit ici, le joueur déplace s'il veut.
  const about = (i) => { const other = game.stackedWith(i.id); return other ? `Empiète sur : ${other}` : isDemo(i) ? DEMO_TEXT.tag : isGift(i) ? 'Un cadeau du quartier' : null; };
  const placing = (x) => { const key = x.uid ?? x.itemId; return { key, act: () => btn(PARCEL_TEXT.here, () => place(x), { key: `place:${key}`, aria: `${PARCEL_TEXT.here} : ${DEFS[x.def].name}` }) }; };

  return {
    draw() {
      const s = game.state; const ready = toPlace(s); const broken = s.items.filter((i) => i.stored && !i.serviceable); const placed = s.items.filter((i) => !i.stored);
      // Même liste que les cartons de la réserve : chacun dit où il est posé.
      const spots = new Map(game.parcels().map((p) => [p.uid, whereOf(p)])); const sub = (x) => `${sizeText(x.def)}, ${game.road.has(x.uid) ? PARCEL_TEXT.coming : `${x.itemId ? 'sur le chariot' : `carton ${spots.get(x.uid) ?? 'au sol'}`} de la réserve`}`;
      const inStock = [...ready.map((x) => { const p = placing(x); return line(p.key, x.def, sub(x), p.act()); }),
        ...broken.map((i) => line(i.id, i.def, 'Dans la réserve. Kit de remise en service requis.'))];
      if (!inStock.length && !placed.length && !s.orders.length) return [empty('stock', 'Rien en stock, rien dans la salle.')];
      return [heading('En stock'), ...(ready.length ? [note(PARCEL_TEXT.far)] : []), inStock.length ? rows(inStock) : note('Rien à placer.'),
        ...(s.orders.length ? [heading('Livraison demain'), rows(s.orders.map((o) => line(o.uid, o.def, sizeText(o.def))))] : []),
        heading('Dans la salle'), placed.length ? rows(placed.map((i) => line(i.id, i.def, about(i), btn('Déplacer', () => place({ itemId: i.id, def: i.def, rot: i.rot }), { key: `move:${i.id}`, aria: `Déplacer ${DEFS[i.def].name}` }),
          btn('Ranger', () => say(game.pickUp(i.id), 'pickUp'), { key: `store:${i.id}`, aria: `Ranger ${DEFS[i.def].name}` }), isGift(i) || isDemo(i) ? null : btn(`Revendre ${eurText(DEFS[i.def].resale ?? 0)}`, () => say(game.sell(i.id), 'sell'), { key: `sell:${i.id}`, aria: `Revendre ${DEFS[i.def].name}, ${eurText(DEFS[i.def].resale ?? 0)}` })))) : note('La salle est vide.')];
    },
  };
}
