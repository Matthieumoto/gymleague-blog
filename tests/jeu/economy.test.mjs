import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, upgradeCost, buy, canBuy, doRep, tick, barWeight, multiplier, isUnlocked, critChance,
  repGain, repsPerSecond, kgPerSecond, nextCost, muscleStage, gearFlags, grantKg, lumpAmount, buildStage,
} from '../../static/jeu/js/economy.js';
import { UPGRADES, BASE_IDLE_RPS } from '../../static/jeu/js/config.js';

const rich = (extra = {}) => ({ ...createInitialState(0), kg: 1e30, stage: 9, ...extra });

test('le coût suit base × croissance^niveau arrondi, pour chaque amélioration', () => {
  UPGRADES.forEach((u) => {
    assert.equal(upgradeCost(u.id, 0), Math.round(u.baseCost));
    assert.equal(upgradeCost(u.id, 7), Math.round(u.baseCost * u.growth ** 7));
  });
});

test('une amélioration inconnue lève une erreur', () => {
  assert.throws(() => upgradeCost('inconnu', 0), RangeError);
});

test('la barre seule pèse 20 kg et chaque niveau de disques ajoute 5 kg', () => {
  const s = createInitialState(0);
  assert.equal(barWeight(s), 20);
  assert.equal(barWeight(buy(rich(), 'plates')), 25);
  assert.equal(barWeight(buy(rich(), 'plates', 100)), 520);
});

test('une rep rapporte poids × multiplicateur', () => {
  const s = buy(buy(rich({ kg: 1e9 }), 'plates'), 'pre');
  assert.ok(Math.abs(multiplier(s) - 1.04) < 1e-12);
  assert.ok(Math.abs(repGain(s) - 26) < 1e-9);
  const after = doRep(s);
  assert.ok(Math.abs(after.kg - (s.kg + 26)) < 1e-9);
  assert.equal(after.reps, 1);
  assert.equal(after.manualReps, 1);
  assert.ok(Math.abs(after.totalKg - 26) < 1e-9);
});

test('doRep applique le multiplicateur de combo / critique et compte les critiques', () => {
  const s = createInitialState(0);
  const crit = doRep(s, { mult: 5, crit: true });
  assert.ok(Math.abs(crit.kg - 100) < 1e-9);
  assert.equal(crit.counters.crits, 1);
  assert.equal(doRep(s, { mult: 'x' }).kg, 20);
});

test('les muscles ajoutent 8 % par niveau (après le chapitre 2)', () => {
  const s = buy(rich(), 'muscles');
  assert.ok(Math.abs(multiplier(s) - 1.08) < 1e-12);
});

test('les améliorations se débloquent par chapitre', () => {
  const s = createInitialState(0);
  assert.equal(isUnlocked(s, 'plates'), true);
  assert.equal(isUnlocked(s, 'muscles'), false);
  assert.equal(canBuy({ ...s, kg: 1e30 }, 'muscles'), false);
  assert.equal(isUnlocked({ ...s, stage: 1 }, 'muscles'), true);
  UPGRADES.forEach((u) => assert.equal(isUnlocked({ ...s, stage: u.unlock }, u.id), true));
});

test('buy refuse sans assez de kg et renvoie le même état', () => {
  const s = createInitialState(0);
  assert.equal(canBuy(s, 'plates'), false);
  assert.equal(buy(s, 'plates'), s);
});

test('buy débite le coût et ne modifie pas l\'état d\'origine', () => {
  const s = { ...createInitialState(0), kg: 100 };
  const s2 = buy(s, 'plates');
  assert.equal(s.kg, 100);
  assert.equal(s.levels.plates, 0);
  assert.equal(s2.kg, 60);
  assert.equal(s2.levels.plates, 1);
  assert.equal(s2.counters.plates, 1);
  assert.equal(s2.counters.levels, 1);
  assert.notEqual(s2.levels, s.levels);
});

test('le niveau maximal bloque l\'achat', () => {
  let s = rich();
  for (let i = 0; i < 7; i += 1) s = buy(s, 'gear');
  assert.equal(s.levels.gear, 5);
  assert.equal(nextCost(s, 'gear'), null);
  assert.equal(canBuy(s, 'gear'), false);
});

test('production de base sans coach, puis le coach s\'ajoute', () => {
  const s = createInitialState(0);
  assert.equal(repsPerSecond(s), BASE_IDLE_RPS);
  const r = tick(s, 5);
  assert.equal(r.wholeReps, 1);
  assert.ok(Math.abs(r.state.kg - 20) < 1e-9);
  const withCoach = buy({ ...s, kg: 1e6 }, 'coach');
  assert.ok(Math.abs(repsPerSecond(withCoach) - 0.7) < 1e-12);
  assert.ok(Math.abs(kgPerSecond(withCoach) - 14) < 1e-9);
});

test('tick accumule les fractions de rep et les boosts multiplient les kg', () => {
  const s = createInitialState(0);
  const a = tick(s, 2);
  assert.equal(a.wholeReps, 0);
  assert.ok(Math.abs(a.state.repFrac - 0.4) < 1e-12);
  const boosted = tick(s, 5, 7);
  assert.ok(Math.abs(boosted.state.kg - 140) < 1e-9);
  assert.equal(tick(s, 0).state, s);
});

test('les stades de physique montent par paliers de 3 niveaux, jusqu\'à 9', () => {
  assert.equal(muscleStage(0), 0);
  assert.equal(muscleStage(2), 0);
  assert.equal(muscleStage(3), 1);
  assert.equal(muscleStage(26), 8);
  assert.equal(muscleStage(27), 9);
  assert.equal(muscleStage(999), 9);
  assert.equal(buildStage(buy(rich(), 'muscles', 27)), 9);
});

test('l\'équipement visible suit les niveaux de « gear »', () => {
  assert.deepEqual(gearFlags(createInitialState(0)), { shoes: false, chalk: false, wraps: false, belt: false, headband: false });
  const two = buy(rich(), 'gear', 2);
  assert.deepEqual(gearFlags(two), { shoes: true, chalk: true, wraps: false, belt: false, headband: false });
  assert.equal(gearFlags(buy(rich(), 'gear', 5)).headband, true);
});

test('la chance de critique : 5 % de base, équipement et succès, plafonnée', () => {
  assert.equal(critChance(createInitialState(0)), 0.05);
  assert.ok(Math.abs(critChance(buy(rich(), 'gear', 5)) - 0.1) < 1e-12);
  assert.ok(critChance({ ...createInitialState(0), achievements: { 'rep-1': true } }) > 0.05);
  const all = Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`x${i}`, true]));
  assert.ok(critChance({ ...createInitialState(0), achievements: all }) <= 0.25);
});

test('cadeau de kg : compté comme kg gagnés ; valeur de N secondes de production', () => {
  const s = grantKg(createInitialState(0), 500);
  assert.equal(s.kg, 500);
  assert.equal(s.totalKg, 500);
  assert.equal(grantKg(s, -3), s);
  assert.equal(grantKg(s, NaN), s);
  assert.ok(lumpAmount(createInitialState(0), 60) >= 60 * 3 * 20);
});
