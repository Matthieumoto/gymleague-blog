import test from 'node:test';
import assert from 'node:assert/strict';
import { createBreakReminder, BREAK_AFTER_MS } from '../../static/jeu/js/pause.js';
import { rebirthNeeds, canRebirth, trophiesFor } from '../../static/jeu/js/rebirth.js';
import { createInitialState } from '../../static/jeu/js/economy.js';

test('rappel « Pause ? » : après 2 h de jeu continu seulement, puis de nouveau 2 h plus tard', () => {
  const r = createBreakReminder();
  let fired = 0;
  for (let t = 0; t <= BREAK_AFTER_MS * 2.1; t += 60000) if (r.tick(t)) fired += 1;
  assert.equal(fired, 2);
});

test('rappel « Pause ? » : une absence de 5 min remet le compteur à zéro', () => {
  const r = createBreakReminder();
  for (let t = 0; t < BREAK_AFTER_MS - 60000; t += 60000) r.tick(t);
  assert.equal(r.tick(BREAK_AFTER_MS + 10 * 60000), false, 'pause de 10 min : compteur remis à zéro');
  assert.equal(r.tick(BREAK_AFTER_MS + 11 * 60000), false);
});

test('ce qu\'il manque avant le Rebirth : trophées visés et kg correspondants', () => {
  const fresh = createInitialState(0);
  const need = rebirthNeeds(fresh);
  assert.ok(need.trophies >= 1);
  assert.equal(trophiesFor(need.kg * (1 + 1e-9)), need.trophies);
  assert.equal(canRebirth({ ...fresh, totalKg: need.kg * (1 + 1e-9) }), true);
  const later = rebirthNeeds({ ...fresh, trophies: 100, totalKg: 1e30 });
  assert.ok(later.trophies >= 125);
  assert.equal(later.remaining, 0);
});
