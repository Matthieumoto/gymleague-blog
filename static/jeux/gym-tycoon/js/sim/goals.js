// Objectifs sans fin (après Q08) : trois à la fois, un par horizon, et le prochain achat. État dans quests.sansFin : { v, faits, tirage, actifs: [{ m, n, d, k, x }],
// fini }, m : mesure ; n : combien ; d : compteur au départ ; k : rang du texte ; x : machine. Aucun tirage dans state.rng, aucun évènement au journal : les
// clients vivent la même partie avec ou sans objectifs. Les mesures relisent des compteurs déjà sauvegardés, qui ne redescendent pas.
import { DEFS, OFFERS, isDemo } from '../data/catalog.js';
import { EXERCISES } from '../data/training.js';
import { GOALS, STEP, TITLES } from '../data/goals.js';
import { POINTS } from '../data/reputation.js';
import { CFG } from '../data/config.js';
import { fmt } from '../data/texts.js';
import { roomIsClean } from './cleaning.js';
import { demandOf } from './demand.js';
import { layoutKey, validatePlacement } from './geometry.js';
import { BASE, siteOf } from './terrain.js';
import { nextParcel, terrainOpen } from './parcels.js';
import { kept, TOP } from './reputation.js';
import { seqFromState } from './ids.js';
import { nextInt, pick, sideDice } from './rng.js';
import { availableOffers, tutorialBlock } from './state.js';

const F = Object.freeze;
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const EVENING = F({ least: 4, days: 3 });                      // clients d'un soir : moyenne des derniers soirs clos, jamais moins de 4
const REACH = F({ evenings: 3, least: 15000 });                // un achat n'est un objectif que s'il manque moins que cela (centimes)
const BAND = F({ from: 1, to: 5 });                            // « monte ton équipe » : de 2 à 6 exemplaires de la même machine
const SCAN = F({ step: 0.5, x0: 0.5, x1: 11.5, z0: 1, z1: 9.5 });
const SERVICES = F(['locker', 'wc']);                          // achetés quand les clients les réclament, pas pour le plaisir

// --- Place libre --------------------------------------------------------------------------------------------------------------
// Première place où cette machine tient dans la disposition en place, ou null. Gardée tant que rien ne bouge ; les gens présents ne comptent pas.
let spots = { key: null, map: new Map() };
export function firstSpot(state, def) {
  const key = siteOf(state).key + layoutKey(state.items); if (spots.key !== key) spots = { key, map: new Map() };
  if (!spots.map.has(def)) spots.map.set(def, scan({ items: state.items, visitors: {}, terrain: state.terrain }, def));
  return spots.map.get(def);
}
// La salle d'origine d'abord, puis chaque parcelle.
function scan(room, def) {
  const lots = siteOf(room).lots.map((l) => (l === BASE.lots[0] ? SCAN : { x0: l.x0 + SCAN.step, x1: l.x1 - SCAN.step, z0: l.z0 + SCAN.step, z1: l.z1 - SCAN.step }));
  for (const a of lots) for (let rot = 0; rot < 4; rot += 1) for (let x = a.x0; x <= a.x1; x += SCAN.step) for (let z = a.z0; z <= a.z1; z += SCAN.step) if (validatePlacement(room, def, x, z, rot).ok) return F({ x, z, rot });
  return null;
}

// --- Compteurs ----------------------------------------------------------------------------------------------------------------
const posed = (state) => state.items.filter((i) => !i.stored);
const owned = (state, def) => [...state.items, ...state.inventory, ...state.orders].filter((i) => i.def === def && !isDemo(i)).length;
// Toutes les machines d'une offre tiennent ensemble : chacune prend sa place avant qu'on cherche celle de la suivante.
function fits(state, defs) {
  if (defs.length < 2) return defs.every((d) => firstSpot(state, d)); let { items } = state;
  return defs.every((def, i) => { const at = i ? scan({ items, visitors: {}, terrain: state.terrain }, def) : firstSpot(state, def); if (at) items = [...items, { id: `essai${i}`, def, stored: false, ...at }]; return Boolean(at); });
}
// Rang de la prochaine écriture de caisse, mois clos compris : il ne redescend jamais, même après une revente ou une clôture de mois.
const written = (state) => (state.books?.count ?? 0) + state.ledger.length;
const brings = (e, def) => (e.type === 'purchase' ? !isDemo(e) && Boolean(OFFERS[e.offer]?.delivers.includes(def)) : e.type === 'gift' && e.def === def);
const numberOf = (id) => Number(/^i(\d+)$/.exec(id)?.[1] ?? 0);
// Visites payées, relues seulement quand le registre a grandi (appelé à chaque pas).
const paid = new WeakMap();
function paidVisits(state) {
  const known = paid.get(state.ledger); if (known?.length === state.ledger.length) return known.n + closedVisits(state);
  const n = Math.round(state.ledger.reduce((a, e) => a - (e.type === 'consumables' ? e.cents : 0), 0) / CFG.visitCost); paid.set(state.ledger, { length: state.ledger.length, n }); return n + closedVisits(state);
}
const closedVisits = (state) => (state.books?.visits ?? [0, 0]).reduce((a, n) => a + n, 0);
const tonight = (state) => (state.closedDays.includes(state.day) ? 0 : state.dayStats[state.day]?.entered ?? 0);
const salle = (state, source, by) => Math.floor((state.longue?.salle[source] ?? 0) / by);
function usual(state) {
  const last = state.closedDays.slice(-EVENING.days).map((d) => state.dayStats[d]?.entered).filter(Number.isFinite);
  return Math.max(EVENING.least, last.length ? last.reduce((a, n) => a + n, 0) / last.length : 0);
}
function eveningGain(state) {
  const last = state.closedDays.slice(-EVENING.days).map((d) => state.report?.[d]).filter(Boolean); if (!last.length) return 0;
  return last.reduce((a, r) => a + r.collected + r.fixed + r.consumables + (r.salaries ?? 0), 0) / last.length;
}

// --- Mesures ------------------------------------------------------------------------------------------------------------------
// count : compteur ; can : faisable maintenant ; what : la machine visée ; flat : le compteur se lit tel quel, sans départ ; done : ce qui est fait depuis le départ, quand une différence ne suffit pas ; size : combien viser.
const trains = (state) => posed(state).some((i) => Object.hasOwn(EXERCISES, i.def));
const always = (state) => posed(state).length > 0;
export const MEASURES = F({
  clients: F({ count: (s) => paidVisits(s) + tonight(s), can: () => true }),
  finies: F({ count: (s) => salle(s, 'finies', POINTS.finies), can: trains }),
  propre: F({ count: (s) => salle(s, 'propre', POINTS.propre), can: (s) => always(s) && roomIsClean(s) }),
  ventes: F({ count: (s) => (s.seq ?? seqFromState(s)).contract - 1, can: always }),
  series: F({ count: (s) => s.body?.series ?? 0, can: trains }),
  chiffon: F({ count: (s) => (kept(s) ? 1 : 0), can: (s) => always(s) && roomIsClean(s), start: (s) => !kept(s), flat: true }),
  carton: F({ count: (s) => s.nextUid, done: (s, g) => posed(s).filter((i) => numberOf(i.id) >= g.d).length, can: (s) => s.inventory.some((i) => firstSpot(s, i.def)) }),
  reputation: F({ count: (s) => s.longue?.salle.frise ?? 0, can: (s) => Boolean(s.longue) && s.longue.salle.frise < TOP }),
  achat: F({ count: written, done: (s, g) => s.ledger.slice(Math.max(0, g.d - (s.books?.count ?? 0))).filter((e) => brings(e, g.x)).length, can: (s, x) => sold(s, x), what: (s) => { const b = nextBuy(s); return b.kind === 'buy' && b.missing <= Math.max(REACH.least, REACH.evenings * eveningGain(s)) ? b.def : null; } }),
  bande: F({ count: (s, x) => posed(s).filter((i) => i.def === x).length, can: (s, x) => sold(s, x), flat: true, what: bandOf, size: (s, x) => posed(s).filter((i) => i.def === x).length + 1 }),
});
const offerOf = (state, def) => shopOf(state).filter((o) => o.delivers[0] === def).sort((a, b) => a.priceCents - b.priceCents)[0] ?? null;
const sold = (state, def) => Boolean(offerOf(state, def));
function shopOf(state) { return availableOffers(state).filter((o) => !o.demo && o.delivers.length && !tutorialBlock(state, o)); }
function bandOf(state, dice) {
  const n = (def) => posed(state).filter((i) => i.def === def).length;
  const list = shopOf(state).map((o) => o.delivers[0]).filter((def, i, all) => all.indexOf(def) === i && Object.hasOwn(EXERCISES, def) && n(def) >= BAND.from && n(def) <= BAND.to && firstSpot(state, def) && offerOf(state, def).priceCents - state.cashCents <= Math.max(REACH.least, REACH.evenings * eveningGain(state)));
  return list.length ? pick(dice, list) : null;
}

// --- Prochain achat -----------------------------------------------------------------------------------------------------------
// Ce que les clients réclament d'abord, puis la machine dont la salle a le moins d'exemplaires. { kind: 'place' | 'buy' | 'lot' (salle pleine, parcelle à vendre) | 'full', def, name, offer, cents, missing, wanted }.
const nexts = new WeakMap();      // une réponse par partie : l'éclaireur (sim/rush.js) joue sur une copie
export function nextBuy(state) {
  const key = `${state.day}/${state.ledger.length}/${state.inventory.length}/${state.reviews.length}/${siteOf(state).key}${layoutKey(state.items)}`;
  if (nexts.get(state)?.key !== key) nexts.set(state, { key, value: choose(state) });
  const v = nexts.get(state).value; return v.cents ? F({ ...v, missing: Math.max(0, v.cents - state.cashCents) }) : v;
}
function choose(state) {
  const box = state.inventory.find((i) => firstSpot(state, i.def)); if (box) return F({ kind: 'place', def: box.def, name: DEFS[box.def].name });
  const shop = shopOf(state); const asked = demandOf(state).missing.map((m) => shop.find((o) => o.id === m.offer)).filter(Boolean);
  const rest = shop.filter((o) => !o.delivers.some((d) => SERVICES.some((t) => DEFS[d].provides[t]))).sort((a, b) => owned(state, a.delivers[0]) - owned(state, b.delivers[0]) || a.priceCents - b.priceCents);
  const offer = [...asked, ...rest].find((o) => fits(state, o.delivers)); if (!offer) { const lot = terrainOpen(state) ? nextParcel(state) : null; return lot ? F({ kind: 'lot', name: 'une parcelle pour agrandir', offer: lot.id, cents: lot.priceCents }) : F({ kind: 'full' }); }
  const def = offer.delivers[0]; return F({ kind: 'buy', def, name: offer.delivers.map((d, i) => (i ? lower(DEFS[d].name) : DEFS[d].name)).join(' et '), offer: offer.id, cents: offer.priceCents, wanted: asked.includes(offer) });
}

// --- Tirage -------------------------------------------------------------------------------------------------------------------
const fresh = () => ({ v: 1, faits: 0, tirage: 0, actifs: [], fini: null });
const FALLBACK = F(['clients']);
// Un objectif pour cette case : faisable maintenant, différent de ceux des autres cases et de celui qu'il remplace. À défaut, accueillir des clients.
function draw(state, goals, slot, old) {
  const tirage = goals.tirage + 1; const dice = sideDice(state.seed, 'objectif', tirage); const others = goals.actifs.filter((g, i) => g && i !== slot).map((g) => g.m);
  const make = (spec) => {
    const m = MEASURES[spec.id]; const x = m.what ? m.what(state, dice) : null; if ((m.what && !x) || !m.can(state, x) || (m.start && !m.start(state))) return null;
    const n = m.size ? m.size(state, x) : spec.share ? Math.max(slot + 2, Math.round(usual(state) * spec.share)) : spec.n;
    return { m: spec.id, n, d: m.flat ? 0 : m.count(state, x), k: nextInt(dice, 0, spec.texts.length - 1), ...(x ? { x } : {}) };
  };
  const list = GOALS[slot].filter((s) => s.id !== old?.m && !others.includes(s.id)); let goal = null;
  while (!goal && list.length) goal = make(list.splice(nextInt(dice, 0, list.length - 1), 1)[0]);
  goal ??= make(GOALS[slot].find((s) => FALLBACK.includes(s.id))) ?? { m: 'clients', n: slot + 2, d: MEASURES.clients.count(state), k: 0 };
  return { ...goals, tirage, actifs: GOALS.map((_, i) => (i === slot ? goal : goals.actifs[i] ?? null)) };
}
const progress = (state, g) => Math.max(0, Math.min(g.n, MEASURES[g.m].done ? MEASURES[g.m].done(state, g) : MEASURES[g.m].count(state, g.x) - g.d));
const known = (slot, g) => Boolean(g && MEASURES[g.m] && specOf(slot, g));
const specOf = (slot, g) => GOALS[slot].find((s) => s.id === g.m);
const doable = (state, g) => MEASURES[g.m].can(state, g.x);

// Appelée par updateQuests après Q08 : un objectif atteint compte et laisse sa place ; un objectif devenu impossible (machine revendue) aussi, sans compter.
export function updateGoals(state) {
  let goals = state.quests.sansFin ?? fresh();
  for (let slot = 0; slot < GOALS.length; slot += 1) {
    const g = goals.actifs[slot];
    if (known(slot, g) && progress(state, g) >= g.n) goals = draw(state, { ...goals, faits: goals.faits + 1, fini: { ...g, c: slot } }, slot, g);
    else if (!known(slot, g) || !doable(state, g)) goals = draw(state, goals, slot, g);
  }
  if (goals !== state.quests.sansFin) state.quests.sansFin = goals;
}
export function swapGoal(state, slot) {
  const goals = state.quests.sansFin; if (!goals?.actifs[slot]) return { ok: false, message: 'Rien à changer ici.' };
  state.quests.sansFin = draw(state, goals, slot, goals.actifs[slot]); return { ok: true, message: '' };
}

// --- Lecture ------------------------------------------------------------------------------------------------------------------
const textOf = (slot, g) => { const { texts } = specOf(slot, g); return fmt(texts[g.k] ?? texts[0], { n: g.n, nom: g.x ? lower(DEFS[g.x].name) : '' }); };
export const titleOf = (faits) => { const i = Math.floor(faits / STEP) - 1; if (i < 0) return null; const turn = Math.floor(i / TITLES.length); return `${TITLES[i % TITLES.length]}${turn ? ` ${turn + 1}` : ''}`; };
// { goals: [{ slot, id, text, done, total, share }], next, faits, title, left, last }, ou null avant la fin de Q08.
export function boardOf(state) {
  const goals = state.quests.sansFin; if (!goals || !state.quests.done.Q08) return null;
  const list = goals.actifs.map((g, slot) => { const done = progress(state, g); return F({ slot, id: g.m, text: textOf(slot, g), done, total: g.n, share: done / g.n }); });
  return F({ goals: F(list), next: nextBuy(state), faits: goals.faits, title: titleOf(goals.faits), left: STEP - (goals.faits % STEP), last: goals.fini && known(goals.fini.c, goals.fini) ? textOf(goals.fini.c, goals.fini) : null });
}
