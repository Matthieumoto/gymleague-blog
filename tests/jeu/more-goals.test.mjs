// Succès de records jusqu'à l'inatteignable, quêtes en plus, ouverture de caisses en masse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS } from '../../static/jeu/js/achievements.js';
import { ensureQuests, questText, QUEST_SLOTS, QUEST_IDS } from '../../static/jeu/js/quests.js';
import { CRATE_AMOUNTS, CRATE_BATCH, CRATE_MAX } from '../../static/jeu/js/crates.js';
import { createInitialState } from '../../static/jeu/js/economy.js';
import { LAST_STAGE } from '../../static/jeu/js/config.js';

const base = (extra = {}) => ({ ...createInitialState(0), ...extra });

test('des succès de records vont jusqu’à 100 000', () => {
  const marks = ACHIEVEMENTS.filter((a) => a.stat === 'records').map((a) => a.min);
  [1500, 10000, 20000, 100000].forEach((n) => assert.ok(marks.includes(n), String(n)));
});

test('8 quêtes actives, avec un texte chacune', () => {
  assert.equal(QUEST_SLOTS, 8);
  const s = ensureQuests(base(), () => 0.5);
  assert.equal(s.quests.length, 8);
  s.quests.forEach((q) => assert.ok(questText(q).length > 0 && q.target > 0, q.id));
});

test('la quête de records n’apparaît qu’après le Panthéon', () => {
  assert.ok(QUEST_IDS.includes('records'));
  assert.ok(!ensureQuests(base(), () => 0.99).quests.some((q) => q.id === 'records'));
  assert.ok(ensureQuests(base({ stage: LAST_STAGE, records: 1500 }), () => 0.99).quests.some((q) => q.id === 'records'));
});

test('caisses : ×10, ×100 et MAX, par lots de 20', () => {
  assert.deepEqual([...CRATE_AMOUNTS], [10, 100]);
  assert.equal(CRATE_BATCH, 20);
  assert.ok(CRATE_MAX >= 1000);
});
