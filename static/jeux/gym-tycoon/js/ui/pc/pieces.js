// Pièces communes aux applications du PC, construites avec h(). key : repère qui permet de rendre le focus au même bouton après
// un nouveau dessin de la fenêtre.
import { h, svg } from '../dom.js';
import { icon } from '../../fp/icons.js';
import { appIcon, STAR } from './icons.js';

export const NB = '\u00a0';
const STARS = 5;

// kind : 'solid' (encre), 'goal-btn' (orange, un seul par fenêtre) ou 'quiet' ; big : pleine largeur, action du moment ;
// busy : le bouton vient de servir, il répond sans rien refaire. Le deuxième clic d'un double clic ne compte pas : après une
// commande la fenêtre se redessine, et un autre bouton peut se trouver sous la souris. Clavier : detail vaut 0.
const once = (fn) => (e) => { if (e?.detail > 1) return; fn(e); };
export function btn(label, onclick, { kind = 'quiet', key = null, aria = null, big = false, busy = false } = {}) {
  return h('button', { type: 'button', class: `${kind}${big ? ' pc-big' : ' sm'}`, 'data-key': key, 'aria-label': aria, 'aria-disabled': busy ? 'true' : null, onclick: busy || !onclick ? null : once(onclick) }, busy ? icon('check') : null, h('span', {}, label));
}
export const heading = (text) => h('h3', { class: 'pc-h' }, text);
export const note = (text) => h('p', { class: 'pc-note' }, text);
export const actions = (kids) => h('div', { class: 'pc-acts' }, kids);
export const pic = (thumb) => h('span', { class: 'pc-mini' }, thumb);
// Ligne de liste : image, titre et précision, actions à droite.
export const row = ({ lead = null, title, sub = null, attrs = {} }, ...acts) => h('li', { class: 'pc-row', ...attrs }, lead, h('div', { class: 'pc-row-text' }, h('strong', {}, title), sub ? h('small', {}, sub) : null), acts.some(Boolean) ? actions(acts) : null);
export const rows = (items, attrs = {}) => h('ul', { class: 'pc-rows', ...attrs }, items);
// Chiffres du jour : liste de définitions en tuiles. items : [[nom, valeur]].
export const tiles = (items, cls = '') => h('dl', { class: `pc-tiles${cls ? ` ${cls}` : ''}` }, items.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));
export const empty = (app, text) => h('div', { class: 'pc-empty' }, h('span', { class: 'pc-empty-icon' }, appIcon(app)), h('p', {}, text));
export const stars = (n) => h('span', { class: 'pc-stars', role: 'img', 'aria-label': `${n} étoile${n > 1 ? 's' : ''} sur ${STARS}` },
  Array.from({ length: STARS }, (_, i) => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false', class: i < n ? 'on' : null }, svg('path', { d: STAR }))));
// Choix en segments (rayons du catalogue) : un seul arrêt de tabulation, flèches gauche et droite.
export function segments({ label, items, selected, onSelect }) {
  const list = items.map(({ id, label: text }) => h('button', { type: 'button', role: 'tab', 'data-key': `seg:${id}`, 'aria-selected': String(id === selected), tabindex: id === selected ? '0' : '-1', onclick: () => onSelect(id) }, text));
  const el = h('div', { class: 'segs', role: 'tablist', 'aria-label': label }, list);
  el.addEventListener('keydown', (e) => {
    const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!dir) return;
    e.preventDefault(); const at = items.findIndex((x) => x.id === selected); onSelect(items[(at + dir + items.length) % items.length].id);
  });
  return el;
}
// Images des machines gardées d'un dessin à l'autre : la même image est reposée, jamais redemandée.
export function createPics(machine) {
  const kept = new Map();
  return (key, def) => { if (!kept.has(key)) kept.set(key, machine(def)); return kept.get(key); };
}
// Visages gardés de la même façon tant que la fenêtre est ouverte : of(clé, personne, nom), puis clear() à la fermeture.
export function createFaces(face) {
  const kept = new Map();
  return { of(key, person, name) { if (!kept.has(key)) kept.set(key, face(person, name)); return kept.get(key); }, clear: () => kept.clear() };
}
