// Barre chargée : progression d'une mission. Un disque de chaque côté par étape, les premiers près du centre ; orange plein
// quand l'étape est finie, contour orange pour celle en cours. Vue seule, construite avec h(). Le PC peut la réutiliser.
import { h } from '../ui/dom.js';

const MANY = 6;                      // dès 6 étapes : disques plus fins
const MAX_RANK = 7;                  // les disques ne rapetissent plus au-delà

export const loadbarLabel = (done, total) => `${done} étape${done > 1 ? 's' : ''} sur ${total} terminée${done > 1 ? 's' : ''}`;

// set(done, total, { fresh }) : fresh = nombre de disques qui viennent d'être ajoutés (ils glissent sur la barre).
export function createLoadBar() {
  const el = h('div', { class: 'loadbar', role: 'img' });
  let key = '';
  function plate(i, side, done, fresh) {
    const n = h('i', { class: 'plate', dataset: { state: i < done ? 'done' : i === done ? 'now' : 'next', new: String(i < done && i >= done - fresh) } });
    n.style.setProperty?.('--rank', String(Math.min(i, MAX_RANK))); n.style.setProperty?.('--side', String(side));
    return n;
  }
  function set(done, total, { fresh = 0 } = {}) {
    const k = `${done}/${total}/${fresh}`;
    if (k === key) return;
    key = k;
    const ranks = Array.from({ length: total }, (_, i) => i);
    el.replaceChildren(h('i', { class: 'end' }), ...[...ranks].reverse().map((i) => plate(i, -1, done, fresh)), h('i', { class: 'collar' }), h('i', { class: 'rod' }),
      h('i', { class: 'collar' }), ...ranks.map((i) => plate(i, 1, done, fresh)), h('i', { class: 'end' }));
    el.dataset.many = String(total >= MANY);
    el.setAttribute('aria-label', loadbarLabel(done, total));
    el.hidden = total === 0;
  }
  set(0, 0);
  return { el, set };
}
