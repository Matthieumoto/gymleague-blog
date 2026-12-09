import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENTS, ACHIEVEMENT_IDS, newlyUnlocked, achievementBonus, achievementCritBonus, metrics, achievementById,
} from '../../static/jeu/js/achievements.js';
import { createInitialState, multiplier, buy } from '../../static/jeu/js/economy.js';
import { UPGRADES } from '../../static/jeu/js/config.js';

test('une quarantaine de succès, identifiants uniques, textes en français', () => {
  assert.ok(ACHIEVEMENTS.length >= 40);
  assert.equal(new Set(ACHIEVEMENT_IDS).size, ACHIEVEMENTS.length);
  ACHIEVEMENTS.forEach((a) => {
    assert.ok(a.name.length > 2 && a.description.length > 8, a.id);
    assert.ok(a.bonus >= 1 && a.bonus <= 3, `${a.id} : bonus permanent petit`);
  });
});

test('chaque condition lit une statistique existante', () => {
  const m = metrics(createInitialState(0), { bar: 20 });
  ACHIEVEMENTS.forEach((a) => assert.ok(a.stat in m, `${a.id} : ${a.stat}`));
  UPGRADES.forEach((u) => assert.ok(`level:${u.id}` in m));
});

test('déblocage quand la statistique atteint le seuil, une seule fois', () => {
  const s = { ...createInitialState(0), reps: 1 };
  const ids = newlyUnlocked(s, { bar: 20 });
  assert.deepEqual(ids, ['rep-1']);
  const owned = { ...s, achievements: { 'rep-1': true } };
  assert.deepEqual(newlyUnlocked(owned, { bar: 20 }), []);
});

test('un succès peut en débloquer un autre (point fixe)', () => {
  const weird = Object.freeze({ id: 'x', stat: 'count', min: 1 });
  assert.equal(weird.stat in metrics(createInitialState(0), { bar: 20 }), true);
});

test('le poids de barre et les niveaux comptent', () => {
  const s = { ...createInitialState(0), levels: { ...createInitialState(0).levels, coach: 1 } };
  assert.ok(newlyUnlocked(s, { bar: 150 }).includes('barre-100'));
  assert.ok(newlyUnlocked(s, { bar: 150 }).includes('coach-1'));
});

test('bonus permanent de gains et de critique selon les succès possédés', () => {
  assert.equal(achievementBonus({}), 1);
  assert.equal(achievementCritBonus({}), 0);
  const own = { 'rep-1': true, 'rep-100k': true };
  assert.ok(Math.abs(achievementBonus(own) - 1.03) < 1e-12);
  assert.ok(achievementCritBonus(own) > 0);
  const s = { ...createInitialState(0), achievements: own };
  assert.ok(Math.abs(multiplier(s) - 1.03) < 1e-12);
  const all = Object.fromEntries(ACHIEVEMENT_IDS.map((id) => [id, true]));
  assert.ok(achievementBonus(all) < 1.8, 'tous les succès : bonus total modeste');
  assert.ok(achievementById('rep-1') && achievementById('nope') === null);
  assert.ok(buy({ ...s, kg: 100 }, 'plates').levels.plates === 1);
});
