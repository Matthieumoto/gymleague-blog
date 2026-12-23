// Barre de menus du PC : la salle et l'application active à gauche, l'étape en cours si une fenêtre la cache, puis le jour, l'heure, la
// caisse et la seule sortie, « Se lever ». Vue seule : textes donnés à chaque image, écrits seulement s'ils changent.
import { h } from '../dom.js';
import { icon } from '../../fp/icons.js';
import { createCashMeter } from '../../fp/status.js';
import { logo } from './icons.js';

const setText = (el, v) => { const t = String(v ?? ''); if (el.textContent !== t) el.textContent = t; };
const upper = (t) => t.charAt(0).toLocaleUpperCase('fr') + t.slice(1);
const setAttr = (el, name, v) => { if (el.getAttribute(name) !== v) el.setAttribute(name, v); };

export function createMenubar({ onStand, onStep, timers, still, onAmount }) {
  const club = h('strong', { class: 'pc-club' }); const app = h('span', { class: 'pc-active' }); const day = h('span', {}); const meter = createCashMeter({ timers, still, onAmount });
  const stepText = h('span', { class: 'pc-step-text' }); const stepCount = h('span', { class: 'pc-step-count' });
  const tick = h('span', { class: 'pc-step-tick', 'aria-hidden': 'true' }, icon('check')); tick.hidden = true;
  const step = h('button', { type: 'button', class: 'pc-step', onclick: () => onStep() }, h('i', { class: 'pc-dot', 'aria-hidden': 'true' }), tick, stepText, stepCount);
  const stand = h('button', { type: 'button', class: 'fp-monitor-stand', 'aria-label': 'Se lever, touche Échap', onclick: () => onStand() }, 'Se lever', h('kbd', {}, 'Échap'));
  const el = h('header', { class: 'pc-bar' }, logo(), club, app, step, h('div', { class: 'pc-bar-end' }, h('span', { class: 'pc-day' }, icon('pause'), h('span', { class: 'sr' }, 'Temps arrêté, '), day), h('i', { class: 'pc-bar-rule', 'aria-hidden': 'true' }),
    h('span', { class: 'pc-cash' }, h('span', { class: 'sr' }, 'Caisse\u00a0: '), meter.cash, meter.amount), stand));
  step.hidden = true; step.dataset.done = 'false';
  return {
    el, stand, step,
    // moment : « jour 1, 18 h 23 » (fp/moment.js), écrit avec une majuscule. step : { title, index, count, open (l'étape se fait au PC : un clic ouvre la bonne application), done (titre de l'étape qui vient
    // de finir, le temps de la cocher) } ou null.
    set({ club: name, app: title, moment, cashCents, now, step: s }) {
      setText(club, name); setText(app, title); setText(day, upper(moment)); meter.set(cashCents, now);
      step.hidden = !s; if (!s) return;
      const done = Boolean(s.done); if (step.dataset.done !== String(done)) { step.dataset.done = String(done); tick.hidden = !done; }
      setText(stepText, s.done || s.title); setText(stepCount, !done && s.count > 1 ? `${s.index} sur ${s.count}` : '');
      setAttr(step, 'aria-disabled', String(!s.open)); setAttr(step, 'aria-label', `Objectif : ${s.title}${s.open ? `, ouvrir ${s.open}` : ''}`);
    },
    reset: meter.reset, dispose: meter.dispose,
  };
}
