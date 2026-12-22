// Pastilles des applications du PC et application demandée par l'étape en cours. Fonctions pures, lecture seule.
import { STEPS } from '../../data/steps.js';
import { stepTarget } from '../../fp/guide.js';

// Application à ouvrir pour l'étape en cours ('catalog', 'stock'…), ou null si elle ne se fait pas au PC en ce moment.
export function stepApp(state, plan) {
  if (stepTarget(state, { plan })?.id !== 'pc') return null;
  const quest = state.quests.active[0]; return STEPS[quest]?.[state.quests.step[quest]]?.target?.app ?? null;
}
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
// Une demande d'essai sans visite n'a rien à ouvrir : seuls les avis d'une visite comptent.
export const unreadReviews = (state) => state.reviews.filter((r) => r.visitId && !r.read);
export const toPlace = (state) => [...state.inventory.map((i) => ({ uid: i.uid, def: i.def })), ...state.items.filter((i) => i.stored && i.serviceable).map((i) => ({ itemId: i.id, def: i.def, rot: 0 }))];
export const canCloseCash = (state) => state.phase === 'closed' && !state.closedDays.includes(state.day);

// { application: { n, goal (orange : l'étape la demande), text (lu par les lecteurs d'écran) } }, sans les applications calmes.
export function badgesOf(game, app = null) {
  const s = game.state; const unread = unreadReviews(s).length; const machines = toPlace(s).length; const renew = game.pendingRenewals().length; const close = canCloseCash(s);
  const parts = { today: [renew + Number(close), [renew ? plural(renew, 'renouvellement à demander', 'renouvellements à demander') : null, close ? 'caisse à clôturer' : null]],
    stock: [machines, [machines ? plural(machines, 'machine à placer', 'machines à placer') : null]], reviews: [unread, [unread ? plural(unread, 'avis non lu', 'avis non lus') : null]] };
  const out = {};
  for (const id of new Set([...Object.keys(parts), app].filter(Boolean))) {
    const [n, texts] = parts[id] ?? [0, []]; const goal = id === app;
    if (n || goal) out[id] = { n: Math.max(1, n), goal, text: [...texts, goal ? 'objectif en cours' : null].filter(Boolean).join(', ') };
  }
  return out;
}
