// Fenêtre « Calendrier » : 28 cases, la case du jour se réclame d'un bouton. Les grosses cases sont dorées.
import { h } from './dom.js';
import { CELLS, CALENDAR_DAYS, calendarView } from './calendar.js';
import { rewardLabel } from './rewards.js';
import { OUTFITS } from './outfits.js';

const SHORT = Object.freeze({ lump: 'kg', frenzy: 'Frénésie', boost: 'Boost', spin: 'Roue' });
const cellLabel = (cell) => (cell.big ? '★ Gros lot' : SHORT[cell.rewards[0].kind] === 'Boost' ? `×${cell.rewards[0].mult}` : SHORT[cell.rewards[0].kind]);
export const calendarRewardText = (cell) => cell.rewards.map((r) => (r.kind === 'spin' ? 'un tour de roue' : rewardLabel(r))).join(' + ');

export function openCalendarDialog(dialogs, state, { nowMs, tzOffset, onClaim }) {
  const view = calendarView(state, nowMs, tzOffset);
  const grid = h('ol', { class: 'cal-grid' }, ...CELLS.map((cell) => {
    const done = cell.day <= view.days;
    const today = view.canClaim && cell.day === view.days + 1;
    return h('li', {
      class: `cal-cell${done ? ' is-done' : ''}${today ? ' is-today' : ''}${cell.big ? ' is-big' : ''}`,
      title: calendarRewardText(cell), 'aria-label': `Jour ${cell.day} : ${calendarRewardText(cell)}${done ? ', déjà pris' : today ? ', à réclamer' : ''}`,
    }, h('span', { class: 'cal-day num' }, String(cell.day)), h('span', { class: 'cal-reward' }, done ? '✓' : cellLabel(cell)));
  }));
  const next = OUTFITS.find((o) => o.unlock.kind === 'days' && o.unlock.at > view.total);
  const info = h('p', { class: 'muted cal-info' },
    `Série : ${view.streak} jour${view.streak > 1 ? 's' : ''} · Visites : ${view.total}`,
    next ? ` · Tenue « ${next.name} » dans ${next.unlock.at - view.total} jour${next.unlock.at - view.total > 1 ? 's' : ''}` : '');
  const claim = view.canClaim
    ? h('button', { type: 'button', class: 'chunky chunky-purple is-ready cal-claim', onclick: () => onClaim() }, `Réclamer le jour ${view.days + 1}`)
    : h('p', { class: 'cal-wait' }, view.days >= CALENDAR_DAYS ? 'Calendrier complet ! Un nouveau commence le mois prochain.' : 'Case du jour prise. La suivante s’ouvre demain.');
  return dialogs.open({
    title: 'Calendrier du mois',
    body: h('div', {}, h('p', { class: 'muted' }, 'Une case par jour de visite. Un nouveau calendrier chaque mois.'), grid, info, claim),
  });
}
