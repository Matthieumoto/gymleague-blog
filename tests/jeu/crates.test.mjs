import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, maxAffordable, upgradeCost, nextMilestone, milestoneFactor, getUpgrade, repGain } from '../../static/jeu/js/economy.js';
import { CRATES, PRIZES, crateCost, openCrate, rollPrize, canOpenCrate } from '../../static/jeu/js/crates.js';

const rich = (kg) => ({ ...createInitialState(0), kg, totalKg: kg });

test('caisse : refusée sans assez de kg, inconnue refusée', () => {
  assert.equal(openCrate(rich(0), 'bronze'), null);
  assert.equal(openCrate(rich(1e9), 'nope'), null);
  assert.equal(canOpenCrate(rich(0), 'bronze'), false);
});

test('caisse : perdre = lot 0 (jamais de kg négatifs), gagner = plus que le prix', () => {
  const s = rich(1e6);
  const cost = crateCost(s, CRATES[0]);
  const lose = openCrate(s, 'bronze', () => 0);
  assert.equal(lose.prize.rarity, 'lose');
  assert.equal(lose.kg, 0);
  assert.equal(lose.state.counters.crates, 1);
  assert.ok(Math.abs(lose.state.kg - (1e6 - cost)) < 1e-6);
  assert.ok(lose.state.kg >= 0);
  const win = openCrate(s, 'bronze', () => 0.6);
  assert.equal(win.prize.rarity, 'common');
  assert.ok(win.state.kg > 1e6);
  const legend = openCrate(s, 'bronze', () => 0.999);
  assert.equal(legend.prize.rarity, 'legendary');
  assert.ok(Math.abs(legend.kg - cost * 15) < 1e-6);
});

test('tirage : plus de la moitié perdent, l\'espérance reste proche du prix', () => {
  let seed = 7;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const counts = {};
  let total = 0;
  for (let i = 0; i < 20000; i += 1) { const p = rollPrize(rng); counts[p.rarity] = (counts[p.rarity] ?? 0) + 1; total += p.lump; }
  assert.ok(Math.abs(counts.lose / 20000 - 0.56) < 0.02);
  assert.ok(Math.abs(counts.legendary / 20000 - 0.02) < 0.01);
  assert.ok(total / 20000 > 0.9 && total / 20000 < 1.5);
  assert.equal(PRIZES.reduce((n, p) => n + p.weight, 0), 100);
});

test('MAX : plus grand lot payable, plafonné au niveau max', () => {
  const s = rich(0);
  assert.equal(maxAffordable(s, 'plates'), 0);
  const budget = upgradeCost('plates', 0) + upgradeCost('plates', 1) + 1;
  assert.equal(maxAffordable(rich(budget), 'plates'), 2);
  assert.equal(maxAffordable(rich(1e30), 'gear'), 5);
  assert.equal(maxAffordable(rich(1e30), 'inconnue'), 0);
});

test('paliers de niveau : prochain boost et facteur appliqué', () => {
  const coach = getUpgrade('coach');
  assert.deepEqual(nextMilestone(coach, 7), { at: 10, remaining: 3, factor: 1.15, from: 0 });
  assert.equal(nextMilestone(coach, 40), null);
  assert.equal(nextMilestone(getUpgrade('plates'), 3), null);
  assert.equal(milestoneFactor(coach, 25), 1.15 ** 2);
  const base = { ...createInitialState(0) };
  const lvl = (n) => ({ ...base, levels: { ...base.levels, pre: n } });
  assert.ok(repGain(lvl(10)) > repGain(lvl(9)) * 1.04 * 1.02);
});
