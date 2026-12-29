// Cabines WC posées : laquelle répond aux gestes, et si les clients y trouvent de la place. Lectures pures.
import { CFG } from '../data/config.js';
import { ON_BREAK } from './breaks.js';

const placed = (state) => state.items.filter((i) => i.def === 'wc' && !i.stored);
// Cabine des gestes (cuvette, lavabo, fuite) : celle qui fuit ou qui est fermée, sinon la première posée.
export function mainCabin(state) { const all = placed(state); return all.find((i) => i.leak || i.closed) ?? all[0] ?? null; }

const INSIDE = Object.freeze(['to_locker', 'dressing', 'choose', 'wait_decision', 'to_station', 'queued', 'use', 'to_locker_back', ...ON_BREAK]);
// Ce qu'un client trouve en y passant : null (rien à redire, ou WC jamais remis en service), 'closed', 'leak' ou 'busy'. Une cabine ouverte et sèche suffit.
export function cabinTrouble(state) {
  const all = placed(state); if (!all.length) return state.scenario?.bought_wc_kit ? 'closed' : null;      // cabines rangées ou revendues : comme des WC fermés
  const good = all.filter((i) => !i.closed && !i.leak);
  if (!good.length) return all.some((i) => !i.closed) ? 'leak' : 'closed';
  const crowd = Object.values(state.visitors ?? {}).filter((v) => INSIDE.includes(v.state)).length;
  return crowd > good.length * CFG.wcServes ? 'busy' : null;
}
