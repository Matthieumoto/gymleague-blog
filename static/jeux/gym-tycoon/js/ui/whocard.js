// Fiche d'un client : son visage, ce qu'il fait, ses dernières pensées. Ouverte par un clic sur sa silhouette (vue plan) ou E
// en le visant (première personne). Lecture seule.
import { h, clear } from './dom.js';
import { icon } from '../fp/icons.js';
import { plainFace } from '../fp/face.js';

// Un libellé par état d'un visiteur (sim/visits.js) ; « gone » ferme la fiche.
export const STATE_LABEL = Object.freeze({ approach: 'arrive dans la salle', counter_wait: 'attend au comptoir', counter_return: 'revient au comptoir', to_locker: 'va aux casiers', dressing: 'se change', to_locker_back: 'repasse aux casiers', choose: 'choisit sa prochaine machine', to_station: 'va vers une machine', queued: 'attend une machine', use: 's’entraîne', wait_decision: 'attend ta décision', to_water: 'va boire', drinking: 'boit un coup', to_shower: 'va à la douche', showering: 'prend une douche', leaving: 's’en va' });
const THOUGHTS = 3;
const REFRESH_MS = 500;

// root : #who ; onClose() après « Fermer » ; onChange() à chaque ouverture ou fermeture.
export function createWhoCard({ game, root, face = plainFace, onClose = () => {}, onChange = () => {} }) {
  let id = null; let at = 0; let shown = '';
  const visitor = () => (id && game.state.visitors[id]) || null;
  function hide() { if (!id && root.hidden) return; id = null; shown = ''; root.hidden = true; onChange(); }
  function draw() {
    const v = visitor(); if (!v || v.state === 'gone') { hide(); return; }
    const p = game.state.people[v.personId]; const thoughts = (p.thoughts ?? []).slice(-THOUGHTS).reverse().map((t) => t.text);
    const key = `${id}|${v.state}|${thoughts.join('|')}`;
    if (key === shown) return;
    shown = key;
    clear(root).append(
      h('div', { class: 'who-head' }, face(v.personId, p.name), h('div', {}, h('strong', {}, p.name), h('p', {}, STATE_LABEL[v.state] ?? '…')),
        h('button', { type: 'button', class: 'talk-close', onclick: () => { hide(); onClose(); } }, icon('close'), h('span', { class: 'sr' }, 'Fermer'))),
      thoughts.length ? h('ul', { class: 'who-th' }, thoughts.map((t) => h('li', {}, `« ${t} »`))) : h('p', { class: 'who-none' }, 'Pas encore d’avis.'));
    root.hidden = false; onChange();
  }
  return {
    get open() { return Boolean(id); },
    show(visitId) { id = visitId || null; shown = ''; draw(); },
    hide,
    refresh(now) { if (id && now - at > REFRESH_MS) { at = now; draw(); } },
  };
}
