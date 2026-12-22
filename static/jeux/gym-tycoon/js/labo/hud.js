// Commandes et mesures affichées par-dessus la vue. DOM construit élément par élément.
import { QUALITIES } from '../ui/pbr-data.js';
import { clockText } from '../ui/screens-data.js';
import { HOURS } from '../ui/street-time.js';
import { COUNTS } from './cast.js';
import { VIEWS } from './views.js';

function el(tag, { text, cls, ...attributes } = {}, ...children) {
  const o = document.createElement(tag); if (text) o.textContent = text; if (cls) o.className = cls;
  for (const [k, v] of Object.entries(attributes)) o.setAttribute(k, v);
  o.append(...children);
  return o;
}
const button = (text, onClick, attributes = {}) => { const b = el('button', { type: 'button', text, ...attributes }); b.addEventListener('click', () => { onClick(); b.blur(); }); return b; };
// Bouton avec sa touche de clavier, écrite en petit devant le nom.
const keyed = (key, text, onClick) => { const b = button('', onClick, { 'aria-pressed': 'false' }); b.append(el('kbd', { text: key }), text); return b; };
const mark = (list, on) => list.forEach((b, i) => b.setAttribute('aria-pressed', String(i === on)));
const row = (name, ...children) => el('div', { cls: 'ligne', role: 'group', 'aria-label': name }, el('span', { text: name }), ...children);

export function createHud(root, { onView, onMachine, onCompare, onQuality, onMirror, onHour, onPeople }) {
  const off = { 'aria-pressed': 'false' }; const views = VIEWS.map((v, i) => keyed(String(i + 1), v.label, () => onView(i)));
  const levels = Object.values(QUALITIES); const quality = levels.map((q) => button(q.label, () => onQuality(q.id), off)); const counts = COUNTS.map((n) => button(String(n), () => onPeople(n), off));
  const before = button('Avant', () => onCompare(true)); const after = button('Après', () => onCompare(false)); const mirror = button('Reflet', () => onMirror(), { 'aria-pressed': 'true' });
  const clock = el('output', { cls: 'heure' }); const slider = el('input', { type: 'range', min: HOURS.min, max: HOURS.max, step: 0.05, 'aria-label': 'Heure de la rue' }); slider.addEventListener('input', () => onHour(Number(slider.value))); slider.addEventListener('change', () => slider.blur());
  const next = keyed('M', 'Machine suivante', () => onMachine(1)); const machine = el('p', { cls: 'machine', role: 'status' }); machine.hidden = true;
  const stats = el('p', { cls: 'mesures' }); const help = el('p', { cls: 'aide', text: 'Clique dans la salle pour visiter. ZQSD pour marcher, Maj pour courir, 1 à 8 pour les points de vue, M pour passer d’une machine à l’autre, B pour avant ou après, Échap pour libérer la souris.' });
  const message = el('p', { cls: 'message', role: 'status' }); message.hidden = true;
  root.append(el('div', { cls: 'compare', role: 'group', 'aria-label': 'Comparer' }, before, after), el('div', { cls: 'vues', role: 'group', 'aria-label': 'Points de vue' }, ...views, next),
    el('div', { cls: 'reglages' }, row('Heure', slider, clock), row('Clients', ...counts), row('Qualité', ...quality), row('Miroir', mirror)), machine, stats, help, message);
  return {
    setView(i) { mark(views, i); machine.hidden = true; next.setAttribute('aria-pressed', 'false'); }, setMachine(name) { mark(views, -1); machine.textContent = name; machine.hidden = false; next.setAttribute('aria-pressed', 'true'); },
    setCompare: (isBefore) => mark([before, after], isBefore ? 0 : 1), setMirror: (on) => mirror.setAttribute('aria-pressed', String(on)), setPeople: (n) => mark(counts, COUNTS.indexOf(n)),
    setHour(h) { slider.value = String(h); clock.textContent = clockText(h); }, setQuality: (id) => mark(quality, levels.findIndex((q) => q.id === id)), setStats: (text) => { stats.textContent = text; },
    say(text) { message.textContent = text; message.hidden = !text; },
  };
}
