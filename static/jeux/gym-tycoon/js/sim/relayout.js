// Plan du local changé (J1a) : au chargement d'une sauvegarde, les objets posés qu'un ancien plan acceptait et que le plan
// actuel refuse sont rangés dans le stock, comme le joueur le ferait (pickUpItem) : dans un mur ou une pièce du personnel,
// sur la porte, poste devenu injoignable, place de la file au comptoir coupée. Pur et déterministe ; aucun effet sur une
// disposition valide. Rien de nouveau dans la sauvegarde (aucune version de plan) : refait à chaque chargement, il suffit.
import { DEFS } from '../data/catalog.js';
import { planIssue, stationIssue, queueReach } from './geometry.js';
import { pickUpItem } from './state.js';

const MAX_ROUNDS = 64;   // garde-fou : un objet rangé par tour
export const NO_RELAYOUT = Object.freeze({ moved: Object.freeze([]), stuck: Object.freeze([]) });

const placedItems = (state) => state.items.filter((it) => !it.stored);
const without = (items, id) => items.filter((it) => it.id !== id);

// Objet dont le retrait rend atteinte la première place coupée de la file (le plus récent d'abord) ; null si la file est entière.
function queueBlocker(state) {
  const cut = queueReach(state.items).indexOf(false);
  if (cut < 0) return null;
  const item = placedItems(state).reverse().find((it) => queueReach(without(state.items, it.id))[cut]);
  return item ? { item, code: 'queue' } : null;
}
function nextAccessIssue(state) {
  const st = stationIssue(state.items);
  if (!st) return queueBlocker(state);
  const item = placedItems(state).find((it) => it.id === st.with);
  return item ? { item, code: st.code } : null;
}

// Range les objets mal placés. Renvoie { moved, stuck } : [{ id, def, name, code }] rangés, et ceux qu'on n'a pas pu ranger
// (quelqu'un s'en sert : ils le seront à un prochain chargement, ou par le joueur).
export function storeMisplaced(state) {
  const moved = []; const stuck = [];
  const store = (item, code) => {
    const entry = Object.freeze({ id: item.id, def: item.def, name: DEFS[item.def]?.name ?? item.def, code });
    const ok = pickUpItem(state, item.id).ok;
    (ok ? moved : stuck).push(entry);
    return ok;
  };
  for (const it of placedItems(state)) {
    const issue = planIssue(it.def, it.x, it.z, it.rot);
    if (issue) store(it, issue.code);
  }
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const issue = nextAccessIssue(state);
    if (!issue || stuck.some((s) => s.id === issue.item.id) || !store(issue.item, issue.code)) break;
  }
  return moved.length || stuck.length ? Object.freeze({ moved: Object.freeze(moved), stuck: Object.freeze(stuck) }) : NO_RELAYOUT;
}

// Texte affiché au joueur après le chargement ; '' s'il n'y a rien à dire.
export function relayoutMessage(r) {
  const names = (list) => (list ?? []).map((m) => m.name).join(', ');
  const parts = [];
  if (r?.moved?.length) parts.push(`Nouveau plan du local : ${names(r.moved)} rangé(s) dans le stock. Repose-les depuis le PC (Stock et salle).`);
  if (r?.stuck?.length) parts.push(`${names(r.stuck)} est mal placé : range-le dès qu’il est libre (PC, Stock et salle).`);
  return parts.join(' ');
}
