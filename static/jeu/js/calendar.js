// Calendrier mensuel : une case par jour de visite, 28 cases, remis à zéro à chaque nouveau mois.
// 28 et non 31 : quelques jours ratés ne rendent jamais le mois impossible. Aucune perte, aucun compte à rebours. Pur.
import { applyReward } from './rewards.js';
import { dayNumber, SPIN_INTERVAL_S } from './wheel.js';

export const CALENDAR_DAYS = 28;
export const EMPTY_CALENDAR = Object.freeze({ month: -1, days: 0, total: 0, day: -1, streak: 0 });

const lump = (seconds) => Object.freeze({ kind: 'lump', seconds });
const boost = (seconds, mult) => Object.freeze({ kind: 'boost', seconds, mult });
const frenzy = (seconds) => Object.freeze({ kind: 'frenzy', seconds });
const spin = Object.freeze({ kind: 'spin' });

const BIG = Object.freeze({
  7: [lump(900), boost(120, 5)],
  14: [lump(1800), frenzy(30), spin],
  21: [lump(3600), boost(180, 7)],
  28: [lump(14400), boost(300, 10), spin],
});
const usual = (day) => [[lump(120 + day * 20)], [frenzy(20)], [lump(180 + day * 20)], [spin], [boost(60, 3)], [lump(300 + day * 30)]][(day - 1 - Math.floor((day - 1) / 7)) % 6];

export const CELLS = Object.freeze(Array.from({ length: CALENDAR_DAYS }, (_, i) => Object.freeze({
  day: i + 1, big: Boolean(BIG[i + 1]), rewards: Object.freeze(BIG[i + 1] ?? usual(i + 1)),
})));

export const monthNumber = (nowMs, tzOffsetMinutes = 0) => {
  const d = new Date(nowMs - tzOffsetMinutes * 60000);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
};

export function calendarView(state, nowMs, tzOffsetMinutes = 0) {
  const cal = state.calendar ?? EMPTY_CALENDAR;
  const day = dayNumber(nowMs, tzOffsetMinutes);
  const month = monthNumber(nowMs, tzOffsetMinutes);
  const days = cal.month === month ? cal.days : 0;
  const streak = day - cal.day <= 1 ? cal.streak : 0;
  return { day, month, days, streak, total: cal.total, canClaim: day > cal.day && days < CALENDAR_DAYS };
}

// Réclame la case du jour. Renvoie null si déjà prise aujourd'hui (ou horloge reculée).
export function claimCalendar(state, nowMs, tzOffsetMinutes = 0, rng = Math.random) {
  const view = calendarView(state, nowMs, tzOffsetMinutes);
  if (!view.canClaim) return null;
  const cell = CELLS[view.days];
  const streak = view.streak + 1;
  let next = Object.freeze({
    ...state,
    calendar: Object.freeze({ month: view.month, days: view.days + 1, total: view.total + 1, day: view.day, streak }),
  });
  let kg = 0;
  const effects = [];
  cell.rewards.forEach((reward) => {
    if (reward.kind === 'spin') { next = Object.freeze({ ...next, lastSpinAt: Math.max(0, next.playSeconds - SPIN_INTERVAL_S) }); return; }
    const result = applyReward(next, reward, rng);
    next = result.state;
    if (result.kg) kg += result.kg;
    if (result.effect) effects.push(result.effect);
  });
  return { state: next, cell, streak, kg, effects };
}
