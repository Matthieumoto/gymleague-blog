// Commandes et mesures affichées par-dessus la vue. DOM construit élément par élément.
import { QUALITIES } from '../ui/pbr-data.js';
import { VIEWS } from './plan.js';

function el(tag, { text, cls, ...attributes } = {}, ...children) {
  const o = document.createElement(tag); if (text) o.textContent = text; if (cls) o.className = cls;
  for (const [k, v] of Object.entries(attributes)) o.setAttribute(k, v);
  o.append(...children);
  return o;
}
const button = (text, onClick, attributes = {}) => { const b = el('button', { type: 'button', text, ...attributes }); b.addEventListener('click', () => { onClick(); b.blur(); }); return b; };
const mark = (list, on) => list.forEach((b, i) => b.setAttribute('aria-pressed', String(i === on)));

export function createHud(root, { onView, onCompare, onQuality, onMirror }) {
  const views = VIEWS.map((v, i) => button(`${i + 1}  ${v.label}`, () => onView(i), { 'aria-pressed': 'false' }));
  const levels = Object.values(QUALITIES); const quality = levels.map((q) => button(q.label, () => onQuality(q.id), { 'aria-pressed': 'false' }));
  const before = button('Avant', () => onCompare(true)); const after = button('Après', () => onCompare(false)); const mirror = button('Miroir', () => onMirror(), { 'aria-pressed': 'true' });
  const stats = el('p', { cls: 'mesures' }); const help = el('p', { cls: 'aide', text: 'Clique dans la salle pour visiter. ZQSD pour marcher, Maj pour courir, 1 à 5 pour les points de vue, B pour avant ou après, Échap pour libérer la souris.' });
  const message = el('p', { cls: 'message', role: 'status' }); message.hidden = true;
  root.append(el('div', { cls: 'compare', role: 'group', 'aria-label': 'Comparer' }, before, after), el('div', { cls: 'vues', role: 'group', 'aria-label': 'Points de vue' }, ...views),
    el('div', { cls: 'reglages', role: 'group', 'aria-label': 'Qualité' }, el('span', { text: 'Qualité' }), ...quality, mirror), stats, help, message);
  return {
    setView: (i) => mark(views, i), setCompare: (isBefore) => mark([before, after], isBefore ? 0 : 1), setMirror: (on) => mirror.setAttribute('aria-pressed', String(on)),
    setQuality: (id) => mark(quality, levels.findIndex((q) => q.id === id)), setStats: (text) => { stats.textContent = text; },
    say(text) { message.textContent = text; message.hidden = !text; },
  };
}
