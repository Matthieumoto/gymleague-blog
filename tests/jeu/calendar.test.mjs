import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, multiplier, repsPerSecond, clickGain } from '../../static/jeu/js/economy.js';
import { CELLS, CALENDAR_DAYS, calendarView, claimCalendar } from '../../static/jeu/js/calendar.js';
import { spinWheel, spinsAvailable } from '../../static/jeu/js/wheel.js';
import { PERKS, buyPerk, nextPerks } from '../../static/jeu/js/perks.js';
import { isOutfitUnlocked } from '../../static/jeu/js/outfits.js';
import { startRebirth } from '../../static/jeu/js/rebirth.js';
import { parse, serialize } from '../../static/jeu/js/save.js';

const at = (d, m = 0) => Date.UTC(2026, m, d, 12);

test('une case par jour ; jours ratés sans perte ; horloge reculée sans effet', () => {
  const a = claimCalendar(createInitialState(0), at(3), 0);
  assert.equal(a.cell.day, 1);
  assert.equal(claimCalendar(a.state, at(3) + 3600000, 0), null);
  assert.equal(claimCalendar(a.state, at(2), 0), null);
  const b = claimCalendar(a.state, at(9), 0);
  assert.equal(b.cell.day, 2);
  assert.equal(b.streak, 1);
  assert.equal(claimCalendar(b.state, at(10), 0).streak, 2);
});

test('28 cases, puis plus rien jusqu’au mois suivant ; le total des visites continue', () => {
  let s = createInitialState(0);
  for (let d = 1; d <= CALENDAR_DAYS; d += 1) s = claimCalendar(s, at(d), 0).state;
  assert.equal(CELLS.length, 28);
  assert.equal(claimCalendar(s, at(29), 0), null);
  assert.equal(calendarView(s, at(1, 1), 0).days, 0);
  const next = claimCalendar(s, at(1, 1), 0);
  assert.equal(next.cell.day, 1);
  assert.equal(next.state.calendar.total, 29);
  assert.ok(isOutfitUnlocked(next.state, 'galaxie'));
});

test('case « roue » : un tour de plus même quand la roue est déjà prête, et il survit au rechargement', () => {
  let s = createInitialState(0);
  for (let d = 1; d <= 4; d += 1) s = claimCalendar(s, at(d), 0).state;
  assert.equal(spinsAvailable(s), 2);
  const first = spinWheel(s, () => 0);
  assert.equal(spinsAvailable(first.state), 1);
  const second = spinWheel(first.state, () => 0);
  assert.equal(spinsAvailable(second.state), 0);
  assert.equal(spinWheel(second.state, () => 0), null);
  assert.equal(parse(serialize(s, 1), 2).state.bonusSpins, 1);
});

test('sauvegarde : calendrier, bonus et tenue du calendrier survivent au rechargement', () => {
  let s = createInitialState(0);
  for (let d = 1; d <= 3; d += 1) s = claimCalendar(s, at(d), 0).state;
  s = buyPerk({ ...s, kg: 1e6, outfit: 'flamme' }, 'all-1');
  const { state } = parse(serialize(s, 1), 2);
  assert.deepEqual(state.calendar, s.calendar);
  assert.deepEqual(state.perks, { 'all-1': true });
  assert.equal(state.outfit, 'flamme');
});

test('bonus à achat unique : poussée, coach et tout sont séparés ; remis à zéro au Rebirth', () => {
  const base = { ...createInitialState(0), kg: 1e20 };
  const click = buyPerk(base, 'click-1');
  assert.ok(Math.abs(clickGain(click) / clickGain(base) - 1.02) < 1e-9);
  assert.equal(repsPerSecond(click), repsPerSecond(base));
  assert.ok(repsPerSecond(buyPerk(base, 'auto-1')) > repsPerSecond(base));
  assert.ok(multiplier(buyPerk(base, 'all-1')) > multiplier(base));
  assert.equal(PERKS.length, 24);
  assert.equal(nextPerks(base).length, 3);
  const reborn = startRebirth({ ...click, totalKg: 1e13 });
  assert.deepEqual(reborn.perks, {});
});
