// Clôture mensuelle du registre (bloc books de la sauvegarde) : les écritures des mois passés deviennent un seul bilan, pour qu'une partie d'un an ou
// plus s'enregistre encore. Miroir de includes/games_tycoon_books.php : le serveur refait le même bilan sur ce qu'il détient et exige l'égalité.
// Règle 22 de docs/jeux/etat-v2.md §4. Le solde ne change jamais d'un centime.
import { CFG } from '../data/config.js';
import { OFFERS, DEMO_OFFER } from '../data/catalog.js';
import { answerByDay, dueDay } from './contracts.js';
import { stampReviews } from './demand.js';

export const MONTH = 30;
export const KEEP = 15;                 // jours gardés en clair après la fin d'un mois : un de plus que les rapports du soir (sim/purge.js)
// Sauvegarde allégée (clôture et fiches courtes, sim/cards.js). Éteinte tant que les règles du serveur qui connaissent `books` ne sont pas en ligne :
// l'ancien serveur refuserait la sauvegarde. Le jeu sait déjà relire une partie allégée : revenir à cette version ne perd rien.
export const BOOKS = { on: true };

export const BOOKS_V = 1;
export const emptyBooks = () => ({ v: BOOKS_V, through: 0, count: 0, cents: 0, byType: {}, owned: { bench: 1 }, gifts: {}, once: [], visits: [0, 0] });

// Bilan b plus ces écritures, jusqu'au jour through. since : jour où la réputation est entrée dans la partie, null si elle n'y est pas.
export function foldEntries(b, entries, through, since) {
  const out = JSON.parse(JSON.stringify(b)); const more = (map, key, n) => { map[key] = (map[key] ?? 0) + n; };
  for (const e of entries) {
    out.count += 1; out.cents += e.cents; more(out.byType, e.type, e.cents);
    if (e.type === 'purchase') { if (e.offer === DEMO_OFFER) out.once.push('demo'); else if (OFFERS[e.offer]?.terrain) out.once.push(`terrain:${e.offer}`); else for (const def of OFFERS[e.offer]?.delivers ?? []) more(out.owned, def, 1); }
    if (e.type === 'gift') { more(out.owned, e.def, 1); more(out.gifts, e.def, 1); out.once.push(e.id); }
    if (e.type === 'resale' && e.def) more(out.owned, e.def, -1);
  }
  const paid = (keep) => Math.floor(entries.reduce((a, e) => a - (e.type === 'consumables' && keep(e.day) ? e.cents : 0), 0) / CFG.visitCost);
  const from = since ?? Infinity; out.visits = [out.visits[0] + paid((d) => d < from), out.visits[1] + paid((d) => d >= from)];
  out.through = through; return out;
}

// Dernier jour qu'on peut clore : fin de mois, assez ancienne, et que le serveur possède déjà (kept : dernier jour qu'il a confirmé). 0 : rien à clore.
export function closableDay(state, kept = state.day) {
  const last = Math.floor(Math.min(state.day - KEEP, kept - 1) / MONTH) * MONTH;
  return last > (state.books?.through ?? 0) ? last : 0;
}

// Clôt les mois passés. Les contrats finis avant cette date partent, et leur ancien abonné peut se réabonner. Renvoie le jour de fin, ou 0.
export function closeMonths(state, kept = state.day) {
  const through = closableDay(state, kept); if (!through) return 0;
  const closed = state.ledger.filter((e) => e.day <= through); state.reviews = stampReviews(state, through);
  if (closed.some((e) => e.type === 'purchase' && e.day >= 2)) state.quests.flags.boughtLater = true;
  state.books = foldEntries(state.books ?? emptyBooks(), closed, through, state.longue?.salle.depuis ?? null);
  state.ledger = state.ledger.filter((e) => e.day > through);
  const over = (c) => c.status === 'ended' && dueDay(c) <= through && answerByDay(c) < kept;
  state.contracts = Object.fromEntries(Object.entries(state.contracts).filter(([, c]) => !over(c)));
  for (const p of Object.values(state.people)) if (p.contractId && !state.contracts[p.contractId]) p.contractId = null;
  return through;
}
