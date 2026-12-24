// Mission en cours, posée sur le bureau : la même carte que dans la salle (fp/goal-card.js, fêtes comprises), et un bouton qui
// ouvre l'application de l'étape. Sans bouton si l'étape ne se fait pas au PC.
import { h } from '../dom.js';
import { createGoalCard } from '../../fp/goal-card.js';

// onStep, onQuest : sons d'une étape et d'une mission finies.
export function createMission({ timers, onOpen, onStep, onQuest, board }) {
  const card = h('div', { class: 'pc-goal-card' }); const goal = createGoalCard({ el: card, timers, onStep, onQuest, onGoal: onQuest, board }); let app = null;
  const open = h('button', { type: 'button', class: 'goal-btn pc-big', onclick: () => { if (app) onOpen(app.id); } });
  const el = h('section', { class: 'pc-goal', 'aria-label': 'Objectif' }, card, open); open.hidden = true;
  el.dataset.out = 'false';
  return {
    el, banner: goal.banner,
    // Titre de l'étape qui vient de finir, le temps de sa fête (la barre de menus la coche : une fenêtre peut couvrir la carte).
    get done() { return goal.phase === 'step' ? goal.doneTitle : null; },
    // next : { id, title } de l'application demandée, ou null ; shown : le PC est ouvert (fermé, la fête a lieu dans la salle).
    // closing : fin de soirée (fp/closing.js), ou null ; spec : l'étape telle qu'elle se présente ce soir (fp/stepnow.js).
    update(objective, { plan, point, app: next, shown = true, closing = null, spec = null }) {
      goal.update(objective, { plan, point, skip: !shown, closing, spec });
      const out = String(goal.phase === 'quest'); if (el.dataset.out !== out) el.dataset.out = out;      // la carte entière laisse la place à la fête
      app = next; const label = next ? `Ouvrir ${next.title}` : ''; if (open.textContent !== label) open.textContent = label;
      if (open.hidden !== !next) open.hidden = !next;
    },
    dispose: goal.dispose,
  };
}
