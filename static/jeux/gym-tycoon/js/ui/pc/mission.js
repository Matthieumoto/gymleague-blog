// Mission en cours, posée sur le bureau : la même carte que dans la salle (fp/objective-card.js, fêtes comprises), et un bouton qui
// ouvre l'application de l'étape. Sans bouton si l'étape ne se fait pas au PC.
import { h } from '../dom.js';
import { createObjectiveCard } from '../../fp/objective-card.js';

export function createMission({ timers, onOpen }) {
  const card = h('div', { class: 'pc-goal-card' }); const goal = createObjectiveCard({ el: card, timers }); let app = null;
  const open = h('button', { type: 'button', class: 'goal-btn pc-big', onclick: () => { if (app) onOpen(app.id); } });
  const el = h('section', { class: 'pc-goal', 'aria-label': 'Objectif' }, card, open); open.hidden = true;
  return {
    el, banner: goal.banner,
    // next : { id, title } de l'application demandée, ou null.
    update(objective, { plan, point, app: next }) {
      goal.update(objective, { plan, point });
      app = next; const label = next ? `Ouvrir ${next.title}` : ''; if (open.textContent !== label) open.textContent = label;
      if (open.hidden !== !next) open.hidden = !next;
    },
    cut: goal.cut,
    dispose: goal.dispose,
  };
}
