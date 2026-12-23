// Pastilles des applications du PC et application demandée par l'étape en cours. Fonctions pures, lecture seule.
import { stepTarget } from '../../fp/guide.js';
import { closingView } from '../../fp/closing.js';
import { stepNow } from '../../fp/stepnow.js';
import { DEFS, OFFERS } from '../../data/catalog.js';
import { PARCEL_TEXT, fmt } from '../../data/texts.js';
import { whereOf } from '../movectl.js';

// Application à ouvrir maintenant ('catalog', 'stock'…), ou null si rien ne se fait au PC : la fin de soirée (clôturer, passer au jour
// suivant) quand elle passe devant, sinon l'étape en cours.
export function stepApp(state, plan) {
  const closing = pcClosing(state, plan)?.app; if (closing) return closing;
  return stepTarget(state, { plan })?.id === 'pc' ? stepNow(state)?.spec?.target?.app ?? null : null;
}
// Fin de soirée (fp/closing.js) à dire sur la carte du PC, ou null : une mission qui se fait ici passe avant le rideau, qui est en salle.
export function pcClosing(state, plan) {
  const target = stepTarget(state, { plan }); const closing = closingView(state, { key: stepNow(state)?.key, target });
  return target?.id === 'pc' && !closing?.app ? null : closing;
}
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
// Une demande d'essai sans visite n'a rien à ouvrir : seuls les avis d'une visite comptent.
export const unreadReviews = (state) => state.reviews.filter((r) => r.visitId && !r.read);
export const toPlace = (state) => [...state.inventory.map((i) => ({ uid: i.uid, def: i.def })), ...state.items.filter((i) => i.stored && i.serviceable).map((i) => ({ itemId: i.id, def: i.def, rot: 0 }))];
// Après l'achat, une ligne dit où est l'article : son carton dans la réserve, ou la livraison de demain.
export function boughtText(game, offerId) {
  const { delivers, delay } = OFFERS[offerId]; if (!delivers.length) return PARCEL_TEXT.kit; const names = [...new Set(delivers)].map((d) => DEFS[d].name).join(', ');
  if (delay) return fmt(PARCEL_TEXT.tomorrow, { nom: names });
  const mine = game.parcels().findLast((p) => delivers.includes(p.def)); return fmt(PARCEL_TEXT.bought, { nom: names, ou: mine ? whereOf(mine) : PARCEL_TEXT.pile });
}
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
