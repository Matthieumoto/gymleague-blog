// Tapis prêté par le fournisseur : le garder se décide avant qu'il reparte (returnDemo, sim/state.js). Rien ne quitte la salle sans que le joueur l'ait lu.
import { OFFERS, isDemo } from '../data/catalog.js';
import { buyOffer } from './state.js';

export const KEEP_OFFER = 'treadmill_refurb';      // le même tapis, vendu d'occasion
const LISTS = Object.freeze(['items', 'inventory', 'orders']);
const demoOf = (state) => LISTS.flatMap((k) => state[k] ?? []).find(isDemo) ?? null;

// { cents, missing } : son prix et ce qu'il manque en caisse ; null sans tapis prêté.
export function demoDeal(state) {
  if (!demoOf(state)) return null;
  const cents = OFFERS[KEEP_OFFER].priceCents; return Object.freeze({ cents, missing: Math.max(0, cents - state.cashCents) });
}
// Le garder : un achat ordinaire du tapis reconditionné, qui prend la place du tapis prêté, au même endroit et dans le même sens. Le carton acheté ne
// passe pas par la réserve : la machine est déjà là.
export function keepDemo(state) {
  const kept = demoOf(state); if (!kept) return { ok: false, message: 'Aucun tapis prêté.' };
  const before = new Set(state.inventory.map((i) => i.uid)); const r = buyOffer(state, KEEP_OFFER); if (!r.ok) return r;
  state.inventory = state.inventory.filter((i) => before.has(i.uid));
  const own = (o) => (o === kept ? { ...o, offer: KEEP_OFFER, demo: false } : o);
  for (const k of LISTS) if (state[k]) state[k] = state[k].map(own);
  return { ok: true, message: 'Le tapis est à toi : il reste où il est.' };
}
