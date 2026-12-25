// Contenu de la boutique du PC, calculé sans DOM : ce que chaque offre apporte, sa place au sol, et si elle s'achète maintenant.
// Aucune règle ici : l'achat passe par Game.buy, qui juge seul. L'état affiché doit dire la même chose que lui, un test compare
// les deux offre par offre (tests/tycoon/bureau-boutique.test.mjs).
import { CFG } from '../../data/config.js';
import { DEFS, OFFERS } from '../../data/catalog.js';
import { LOT1 } from '../../data/lot1.js';
import { availableOffers, tutorialBlock } from '../../sim/state.js';

const NB = '\u00a0';
const NAMES = Object.freeze({ bench_kit: 'Kit du banc', lot_force: 'Lot Force', lot_cardio: 'Lot Cardio', lot_hybrid: 'Lot Hybride', wc_kit: 'Remise en service des WC', treadmill_new: 'Tapis neuf', lat_pulldown_buy: 'Tirage vertical', treadmill_demo: 'Démonstration fournisseur' });
// Apport d'une machine, d'après son champ provides. « cardio » double toujours course ou vélo : il ne s'affiche pas.
const GAINS = Object.freeze({ bench: 'banc', dumbbells: 'poste d’haltères', bike: 'poste de vélo', kettlebells: 'poste de kettlebells', carry: 'couloir de portage', run: 'poste de course',
  locker: 'casiers', chest: 'poste pectoraux', lat: 'poste de poulie', pull: 'poste de traction', rower: 'poste de rameur', legs: 'poste jambes', wc: 'cabine WC' });
const LOTS = Object.freeze(['lot_force', 'lot_cardio', 'lot_hybrid']);
const WANTED = Object.freeze({ 'Q02/kit': ['bench_kit'], 'Q03/lot': LOTS, 'Q03/lockers': ['lockers_mod'], 'Q03/wckit': ['wc_kit'] });
const RANK = Object.freeze({ buy: 1, short: 2, done: 3, off: 3 });
const meters = (v) => v.toFixed(2).replace('.', ',');

const inFamily = (...families) => (v) => families.includes(DEFS[v.def].family);
export const SHELVES = Object.freeze([
  { id: 'all', label: 'Tout', has: () => true }, { id: 'cardio', label: 'Cardio', has: inFamily('Cardio') }, { id: 'free', label: 'Charges libres', has: inFamily('Charges libres', 'Circuit 8') },
  { id: 'machines', label: 'Machines', has: inFamily('Machines guidées', 'Machines à disques') }, { id: 'services', label: 'Services', has: inFamily('Services') },
]);
const COMFORT_SHELF = Object.freeze({ id: 'comfort', label: 'Confort', has: inFamily('Confort') });
export const shelves = () => (LOT1.on ? [...SHELVES, COMFORT_SHELF] : SHELVES);

export const gainOf = (def) => Object.entries(DEFS[def].provides).filter(([k]) => GAINS[k]).map(([k, n]) => `+${n}${NB}${GAINS[k]}`).join(', ');
export const sizeText = (def) => `${meters(DEFS[def].w)} × ${meters(DEFS[def].d)}${NB}m`;
// Offres demandées par l'étape en cours. Rien en Q07 : le joueur doit lire les avis pour choisir.
export const wantedOffers = (objective) => (objective ? WANTED[`${objective.quest}/${objective.step}`] ?? [] : []);

const mine = (state, offer) => (offer.id === 'bench_kit' ? !state.items.some((i) => i.def === 'bench' && !i.serviceable) : tutorialBlock(state, offer) === 'Déjà acheté.');
function blocked(state, offer) {
  const later = tutorialBlock(state, offer); if (later) return later.replace(/\.$/, '');
  if (!offer.demo) return null;
  if (state.scenario.demoUsed) return 'Une seule fois par partie';
  return state.cashCents >= OFFERS.treadmill_refurb.priceCents ? `Sous ${OFFERS.treadmill_refurb.priceCents / 100}${NB}€ en caisse` : null;
}
// { state: 'buy' | 'short' | 'done' | 'off', missing (centimes), share (part déjà en caisse), reason }
function availability(state, offer) {
  if (mine(state, offer)) return { state: 'done', reason: 'Déjà acheté' };
  const reason = blocked(state, offer); if (reason) return { state: 'off', reason };
  const missing = offer.priceCents - state.cashCents;
  return missing > 0 ? { state: 'short', missing, share: Math.max(0, state.cashCents) / offer.priceCents } : { state: 'buy' };
}
function tagOf(state, offer, defs, choice) {
  if (offer.delay) return 'Livré demain';
  if (offer.demo) return 'Un jour';
  if (choice) return 'Au choix';
  const n = state.inventory.filter((i) => defs.includes(i.def)).length;
  return n ? `${n} en stock` : null;
}

// Casiers, WC, vélo, kettlebells : combien on en possède (posés, en réserve ou en route), et pour combien de clients à la fois.
const ownedOf = (state, offer) => [...state.items, ...state.inventory, ...state.orders].filter((i) => i.def === offer.delivers[0]).length;
const OWNED = Object.freeze({
  lockers_mod: (n) => `Tu as ${n} module${n > 1 ? 's' : ''}, ${n * DEFS.lockers.capacity} places.`,
  wc_kit: (n) => `Tu as ${n} cabine${n > 1 ? 's' : ''} : assez pour ${n * CFG.wcServes} clients à la fois.`,
  lot_cardio: (n) => `Tu as ${n} vélo${n > 1 ? 's' : ''}.`, lot_hybrid: (n) => `Tu as ${n} rack${n > 1 ? 's' : ''} de kettlebells.`,
});
const LATER = Object.freeze({ lot_cardio: 'Vélo droit', lot_hybrid: 'Kettlebells et couloir de portage' });      // passé la réouverture, ce ne sont plus des lots à choisir
function ownedNote(state, offer) { const n = offer.repeat ? ownedOf(state, offer) : 0; return n ? OWNED[offer.id](n) : ''; }
const nameOf = (state, offer) => (offer.id === 'wc_kit' && ownedOf(state, offer) ? DEFS.wc.name : state.scenario.lot && LATER[offer.id] ? LATER[offer.id] : NAMES[offer.id] ?? offer.name);

// Une offre telle que la carte la montre.
export function offerView(state, offer, { objective = null } = {}) {
  const defs = offer.delivers.length ? offer.delivers : ['bench']; const wanted = wantedOffers(objective); const main = DEFS[defs[0]];
  const name = nameOf(state, offer); const gain = defs.map(gainOf).join(', '); const isWanted = wanted.includes(offer.id);
  return Object.freeze({
    id: offer.id, name, gain, note: offer.note ?? ownedNote(state, offer), def: main.id, defs, priceCents: offer.priceCents, size: defs.map(sizeText).join(' + '),
    tag: tagOf(state, offer, defs, isWanted && wanted.length > 1), wanted: isWanted, missing: 0, share: 1, reason: '', ...availability(state, offer),
    spoken: `${name}, ${offer.priceCents ? `${offer.priceCents / 100} euros` : 'gratuit'}, ${gain || offer.note}, ${defs.map((d) => `${meters(DEFS[d].w)} sur ${meters(DEFS[d].d)} mètres`).join(' et ')}`,
  });
}
// Offres du moment. order : identifiants dans l'ordre déjà affiché ; une carte ne bouge pas, une nouvelle offre arrive à la fin.
export function shelf(state, { objective = null, order = null } = {}) {
  const views = availableOffers(state).map((o) => offerView(state, o, { objective })); const place = (v) => (v.wanted && RANK[v.state] < 3 ? 0 : RANK[v.state]);
  const known = (v) => { const i = order ? order.indexOf(v.id) : -1; return i < 0 ? Infinity : i; };
  return views.map((v, i) => [v, i]).sort(([a, i], [b, j]) => (known(a) === known(b) ? 0 : known(a) - known(b)) || place(a) - place(b) || i - j).map(([v]) => v);
}
