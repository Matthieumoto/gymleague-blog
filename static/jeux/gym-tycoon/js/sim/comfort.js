// Objets de confort : ce que la salle offre en plus des machines. Lectures pures de state.items, aucun tirage. Chaque effet vaut dès que l'objet est posé.
import { DEFS } from '../data/catalog.js';

export const COMFORT = Object.freeze({
  water_fountain: Object.freeze({ patienceSec: 180, staySec: 360 }),      // boire un coup : on attend mieux, on reste un peu plus
  wait_bench: Object.freeze({ counter: 1.5 }),                             // assis, on patiente plus longtemps au comptoir
  bin: Object.freeze({ dirt: 0.15, most: 0.3 }),                           // chaque poubelle garde la salle plus propre, deux au plus comptent
  wall_mirror: Object.freeze({ service: 0.9 }),
  vending: Object.freeze({ cents: 40, stock: 30 }),                        // miroir du serveur : GL_TYCOON_VENDING_CENTS, GL_TYCOON_VENDING_STOCK
});
export const isComfort = (def) => Boolean(DEFS[def]?.comfort);
export const countOf = (state, def) => state.items.reduce((n, i) => n + (i.def === def && !i.stored ? 1 : 0), 0);
const has = (state, def) => state.items.some((i) => i.def === def && !i.stored);

export const extraPatience = (state) => (has(state, 'water_fountain') ? COMFORT.water_fountain.patienceSec : 0);
export const extraStay = (state) => (has(state, 'water_fountain') ? COMFORT.water_fountain.staySec : 0);
export const counterPatience = (state, base) => (has(state, 'wait_bench') ? base * COMFORT.wait_bench.counter : base);
export const dirtFactor = (state) => 1 - Math.min(COMFORT.bin.most, COMFORT.bin.dirt * countOf(state, 'bin'));
export const welcome = (state, base) => (has(state, 'wall_mirror') ? Math.max(base, COMFORT.wall_mirror.service) : base);
// Recette du soir (centimes) : un article par visite, dans la limite du stock de chaque distributeur, rempli tous les soirs.
export const vendingIncome = (state, visits) => COMFORT.vending.cents * Math.min(visits, COMFORT.vending.stock * countOf(state, 'vending'));
