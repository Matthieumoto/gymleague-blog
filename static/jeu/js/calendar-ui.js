// Fenêtre « Calendrier » : 28 cases mystère (lot flouté), la case du jour s'ouvre d'un bouton. Les grosses cases sont dorées.
import { h } from './dom.js';
import { CELLS, CALENDAR_DAYS, calendarView } from './calendar.js';
import { rewardLabel } from './rewards.js';
import { lumpAmount } from './economy.js';
import { formatKg } from './format.js';
import { OUTFITS } from './outfits.js';

export const calendarRewardText = (cell) => cell.rewards.map((r) => (r.kind === 'spin' ? 'un tour de roue' : rewardLabel(r))).join(' + ');

// Ce qu'il y a dans la case, en très court : c'est aussi ce qu'on devine derrière le flou.
function prizeText(state, cell) {
  const [first] = cell.rewards;
  if (first.kind === 'lump') return `+${formatKg(lumpAmount(state, first.seconds))}`;
  if (first.kind === 'boost') return `×${first.mult}`;
  return first.kind === 'frenzy' ? 'Frénésie' : 'Roue';
}
const ICONS = Object.freeze({ lump: '💰', boost: '⚡', frenzy: '🔥', spin: '🎡' });

function cellNode(state, view, cell, revealed) {
  const done = cell.day <= view.days;
  const today = view.canClaim && cell.day === view.days + 1;
  const tomorrow = !done && !today && cell.day === view.days + (view.canClaim ? 2 : 1);
  const hidden = !done;
  const cls = ['cal-cell', done && 'is-done', today && 'is-today', tomorrow && 'is-tomorrow', cell.big && 'is-big', cell.day === revealed && 'is-revealed']
    .filter(Boolean).join(' ');
  const label = done ? `Jour ${cell.day}, pris : ${calendarRewardText(cell)}`
    : `Jour ${cell.day} : ${cell.big ? 'gros lot mystère' : 'récompense mystère'}${today ? ', à réclamer' : ''}`;
  return h('li', { class: cls, 'aria-label': label },
    h('span', { class: 'cal-day num' }, tomorrow ? 'Demain' : String(cell.day)),
    h('span', { class: 'cal-icon', 'aria-hidden': 'true' }, cell.big ? '🎁' : ICONS[cell.rewards[0].kind]),
    h('span', { class: `cal-reward num${hidden ? ' is-blur' : ''}`, 'aria-hidden': 'true' }, prizeText(state, cell)),
    done ? h('span', { class: 'cal-check', 'aria-hidden': 'true' }, '✓') : null);
}

export function openCalendarDialog(dialogs, state, { nowMs, tzOffset, onClaim, revealed = 0 }) {
  const view = calendarView(state, nowMs, tzOffset);
  const grid = h('ol', { class: 'cal-grid' }, ...CELLS.map((cell) => cellNode(state, view, cell, revealed)));
  const big = CELLS.find((c) => c.big && c.day > view.days);
  const left = big ? big.day - view.days : 0;
  const teaser = big ? h('div', { class: 'cal-teaser' },
    h('p', {}, left === 1 ? 'Le gros lot, c’est la prochaine case !' : `Gros lot dans ${left} cases`),
    h('div', { class: 'cal-meter', 'aria-hidden': 'true' }, h('span', { style: `width: ${Math.round((1 - left / 7) * 100)}%` }))) : null;
  const next = OUTFITS.find((o) => o.unlock.kind === 'days' && o.unlock.at > view.total);
  const info = h('p', { class: 'muted cal-info' },
    `Série : ${view.streak} jour${view.streak > 1 ? 's' : ''} · Visites : ${view.total}`,
    next ? ` · Tenue « ${next.name} » dans ${next.unlock.at - view.total} jour${next.unlock.at - view.total > 1 ? 's' : ''}` : '');
  const claim = view.canClaim
    ? h('button', { type: 'button', class: 'chunky chunky-purple is-ready cal-claim', onclick: () => onClaim() }, `Ouvrir la case ${view.days + 1}`)
    : h('p', { class: 'cal-wait' }, view.days >= CALENDAR_DAYS ? 'Calendrier complet ! Un nouveau commence le mois prochain.' : 'Case ouverte. La suivante t’attend demain.');
  return dialogs.open({ title: 'Calendrier du mois', body: h('div', {}, teaser, grid, info, claim) });
}
