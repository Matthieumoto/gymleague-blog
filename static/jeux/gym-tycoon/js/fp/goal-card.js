// Carte d'objectif de la salle et du PC : la mission en cours (fp/objective-card.js), puis, une fois Q08 finie, les trois objectifs sans fin et le prochain
// achat. En fin de soirée, l'étape du soir passe devant et la liste reste dessous. Aucune règle : tout vient de Game.board() (sim/goals.js).
import { h } from '../ui/dom.js';
import { icon } from './icons.js';
import { createObjectiveCard } from './objective-card.js';
import { eurText } from './status.js';
import { GOAL_TEXT as T, SLOTS } from '../data/goals.js';
import { fmt } from '../data/texts.js';

export const READ_EVERY = 20;           // images entre deux lectures du tableau
export const CHEER_MS = 4200;           // « C'est fait ! » reste affiché
const NOOP = () => {};
const inner = (s) => s.charAt(0).toLowerCase() + s.slice(1);

// Prochain achat en une phrase. next : sim/goals.js nextBuy.
export function buyText(next) {
  if (next.kind === 'full') return T.full;
  const nom = inner(next.name); if (next.kind === 'place') return fmt(T.place, { nom });
  return fmt(next.missing ? T.short : T.ready, { nom, prix: eurText(next.cents), manque: eurText(next.missing) });
}
export const countText = (g) => (g.total > 1 ? `${g.done}/${g.total}` : '');

function line(g) {
  const bar = h('i', { class: 'goal-line-bar', 'aria-hidden': 'true' }); bar.style.setProperty?.('--part', String(g.share));
  return h('li', { class: 'goal-line' }, h('span', { class: 'goal-line-when' }, SLOTS[g.slot]), h('span', { class: 'goal-line-text' }, g.text), countText(g) ? h('span', { class: 'goal-line-count' }, countText(g)) : null, g.total > 1 ? bar : null);
}

// board : () => Game.board(). onGoal : un objectif vient d'être atteint (son).
export function createGoalCard({ el, board = () => null, onGoal = NOOP, timers = globalThis, ...opts }) {
  const base = createObjectiveCard({ el, timers, ...opts }); const cheer = h('p', { class: 'goal-cheer', role: 'status' }); const list = h('ul', { class: 'goal-lines' }); const buy = h('p', { class: 'goal-buy' });
  const more = h('div', { class: 'goal-more' }, cheer, list, buy); more.hidden = true; cheer.hidden = true; el.append(more);
  let wait = 0; let painted = ''; let faits = null; let timer = null;
  function celebrate(b) {
    const up = b.faits % 5 === 0 && b.title; cheer.replaceChildren(icon('check'), h('span', {}, up ? fmt(T.title, { titre: b.title }) : `${T.done} ${b.last ?? ''}`)); cheer.hidden = false; onGoal(b);
    timers.clearTimeout(timer); timer = timers.setTimeout(() => { cheer.hidden = true; timer = null; }, CHEER_MS);
  }
  function read(quiet) {
    const b = board(); if (more.hidden !== !b) more.hidden = !b; if (!b) return;
    if (faits !== null && b.faits > faits && !quiet) celebrate(b); faits = b.faits;
    const key = JSON.stringify([b.goals, b.next]); if (key === painted) return; painted = key;
    list.replaceChildren(...b.goals.map(line)); buy.textContent = buyText(b.next);
  }
  return {
    ...base, get phase() { return base.phase; }, get doneTitle() { return base.doneTitle; },
    update(objective, o = {}) {
      base.update(objective, o); const free = !objective && !more.hidden && !o.closing; if (el.dataset.free !== String(free)) el.dataset.free = String(free);
      if (o.hold) { if (o.skip) faits = board()?.faits ?? faits; return; } if (wait > 0) { wait -= 1; return; } wait = READ_EVERY; if (objective) { if (!more.hidden) more.hidden = true; } else read(o.skip);
    },
    dispose() { timers.clearTimeout(timer); base.dispose(); },
  };
}
