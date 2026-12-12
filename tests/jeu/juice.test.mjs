import test from 'node:test';
import assert from 'node:assert/strict';
import {
  comboHit, comboDecay, comboTier, rollRep, goldenDelay, goldenReward, GOLDEN_REWARDS, noBoosts, startBoost, boostFactor, frenzyActive, floatStyle,
} from '../../static/jeu/js/juice.js';
import { createFeedback, noteManual, planAuto } from '../../static/jeu/js/feedback.js';
import { applyReward, rewardLabel } from '../../static/jeu/js/rewards.js';
import {
  spinReady, spinRemaining, spinWheel, claimDaily, dayNumber, SPIN_INTERVAL_S, WHEEL, giftReward, GIFT_MAX_STREAK_DAYS,
} from '../../static/jeu/js/wheel.js';
import { createInitialState } from '../../static/jeu/js/economy.js';
import {
  CRIT_MULTIPLIER, GOLDEN_MIN_DELAY_S, GOLDEN_MAX_DELAY_S, AUTO_PUSH_MIN_MS, AUTO_HUSS_MIN_MS, AUTO_CHEER_MIN_MS,
} from '../../static/jeu/js/config.js';

test('combo : +0,1 par poussée, plafonné à 1, retombe de façon exponentielle', () => {
  let g = 0;
  for (let i = 0; i < 30; i += 1) g = comboHit(g);
  assert.equal(g, 1);
  assert.ok(comboDecay(1, 1) < 0.35 && comboDecay(1, 1) > 0.2);
  assert.equal(comboDecay(0.004, 0), 0);
  assert.equal(comboDecay(0.5, -3), 0.5);
});

test('paliers de combo ×1,5 à ×5', () => {
  assert.deepEqual(comboTier(0), { index: -1, mult: 1 });
  assert.deepEqual(comboTier(0.1), { index: 0, mult: 1.5 });
  assert.equal(comboTier(0.5).mult, 2.5);
  assert.equal(comboTier(1).mult, 5);
});

test('critique ×5 : tirage, frénésie garantie, produit avec le combo', () => {
  assert.equal(rollRep(0.05, 0, false, () => 0.99).crit, false);
  assert.equal(rollRep(0.05, 0, false, () => 0.01).crit, true);
  assert.equal(rollRep(0.05, 0, false, () => 0.01).mult, CRIT_MULTIPLIER);
  assert.equal(rollRep(0, 0, true, () => 0.99).crit, true);
  assert.equal(rollRep(0.05, 1, false, () => 0.99).mult, 5);
  assert.equal(rollRep(0.05, 1, false, () => 0.01).mult, 25);
  let crits = 0;
  let seed = 42;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 20000; i += 1) if (rollRep(0.05, 0, false, rng).crit) crits += 1;
  assert.ok(crits > 800 && crits < 1200, `${crits} critiques sur 20000`);
});

test('plaque dorée : toutes les 2 à 4 minutes, trois récompenses', () => {
  assert.equal(goldenDelay(() => 0), GOLDEN_MIN_DELAY_S);
  assert.equal(goldenDelay(() => 1), GOLDEN_MAX_DELAY_S);
  assert.equal(GOLDEN_MIN_DELAY_S, 120);
  assert.equal(GOLDEN_MAX_DELAY_S, 240);
  assert.equal(goldenReward(() => 0.1).kind, 'boost');
  assert.equal(goldenReward(() => 0.5).kind, 'lump');
  assert.equal(goldenReward(() => 0.95).kind, 'frenzy');
  assert.equal(GOLDEN_REWARDS.reduce((s, r) => s + r.weight, 0).toFixed(6), '1.000000');
  assert.equal(goldenReward(() => 5).kind, 'frenzy');
});

test('boosts temporaires ×7 / frénésie suivent le temps de jeu', () => {
  const b = startBoost(startBoost(noBoosts, { kind: 'boost', seconds: 30, mult: 7 }, 100), { kind: 'frenzy', seconds: 12 }, 100);
  assert.equal(boostFactor(b, 110), 7);
  assert.equal(boostFactor(b, 131), 1);
  assert.equal(frenzyActive(b, 105), true);
  assert.equal(frenzyActive(b, 113), false);
  assert.equal(startBoost(noBoosts, { kind: 'lump', seconds: 5 }, 0), noBoosts);
});

test('nombres flottants : taille bornée, couleur par palier', () => {
  assert.equal(floatStyle(1).tier, 0);
  assert.equal(floatStyle(3).tier, 2);
  assert.equal(floatStyle(20).tier, 3);
  assert.equal(floatStyle(5, true).tier, 4);
  assert.ok(floatStyle(1e12).size <= 46);
  assert.ok(floatStyle(NaN).size >= 22);
});

test('retours automatiques du coach : cadence maximale, jamais empilés sur une poussée manuelle', () => {
  let fb = createFeedback();
  const first = planAuto(fb, 10000, 1);
  assert.deepEqual([first.push, first.huss, first.cheer], [true, true, true]);
  fb = first.fb;
  const soon = planAuto(fb, 10000 + 500, 1);
  assert.deepEqual([soon.push, soon.huss, soon.cheer], [false, false, false]);
  assert.equal(soon.fb, fb);
  const later = planAuto(fb, 10000 + AUTO_PUSH_MIN_MS, 1);
  assert.deepEqual([later.push, later.huss, later.cheer], [true, false, false]);
  const huss = planAuto(later.fb, 10000 + AUTO_HUSS_MIN_MS, 1);
  assert.equal(huss.huss, true);
  const cheer = planAuto(huss.fb, 10000 + AUTO_CHEER_MIN_MS + 100, 1);
  assert.equal(cheer.cheer, true);
  assert.equal(planAuto(fb, 1e9, 0).push, false, 'sans rep terminée, rien');
});

test('après une poussée manuelle, le coach se tait un instant', () => {
  const fb = noteManual(createFeedback(), 5000);
  const during = planAuto(fb, 5400, 3);
  assert.deepEqual([during.push, during.huss, during.cheer], [false, false, false]);
  assert.equal(planAuto(fb, 7000, 1).push, true);
});

test('sur 60 s de reps automatiques rapides : au plus 40 poussées visibles, 15 huss, 10 encouragements', () => {
  let fb = createFeedback();
  let push = 0; let huss = 0; let cheer = 0;
  for (let t = 5000; t < 65000; t += 50) {
    const r = planAuto(fb, t, 1);
    fb = r.fb;
    push += r.push ? 1 : 0; huss += r.huss ? 1 : 0; cheer += r.cheer ? 1 : 0;
  }
  assert.ok(push <= 41 && huss <= 15 && cheer <= 10, `${push}/${huss}/${cheer}`);
});

test('récompenses : cadeau de kg, effets temporaires, libellés', () => {
  const s = createInitialState(0);
  const lump = applyReward(s, { kind: 'lump', seconds: 60 });
  assert.ok(lump.kg > 0 && lump.state.kg === lump.kg);
  assert.deepEqual(applyReward(s, { kind: 'boost', seconds: 30, mult: 7 }).effect, { kind: 'boost', seconds: 30, mult: 7 });
  assert.equal(applyReward(s, { kind: 'bidon' }).state, s);
  assert.ok(rewardLabel({ kind: 'lump', seconds: 120 }).includes('2 min'));
  assert.ok(rewardLabel({ kind: 'boost', seconds: 30, mult: 7 }).includes('×7'));
  assert.ok(rewardLabel({ kind: 'frenzy', seconds: 12 }).includes('Frénésie'));
});

test('roue gratuite : premier tour offert, puis toutes les 30 min de temps de jeu, pas de minuterie truquée', () => {
  const first = createInitialState(0);
  assert.equal(spinReady(first), true);
  const s = { ...first, counters: { ...first.counters, spins: 1 } };
  assert.equal(spinReady(s), false);
  assert.equal(spinWheel(s), null);
  const ready = { ...s, playSeconds: SPIN_INTERVAL_S };
  assert.equal(spinReady(ready), true);
  const r = spinWheel(ready, () => 0.5);
  assert.ok(WHEEL.includes(r.segment));
  assert.equal(r.state.lastSpinAt, SPIN_INTERVAL_S);
  assert.equal(r.state.counters.spins, 2);
  assert.equal(spinReady(r.state), false);
  assert.equal(spinRemaining(r.state), SPIN_INTERVAL_S);
  assert.equal(spinRemaining({ ...ready, playSeconds: 1e9 }), 0);
});

test('cadeau du jour : série qui repart à 1 sans aucune punition', () => {
  const day = (d) => d * 86400000 + 3600000;
  let s = createInitialState(0);
  const a = claimDaily(s, day(20000), 0);
  assert.equal(a.streak, 1);
  assert.ok(a.kg > 0);
  s = a.state;
  assert.equal(claimDaily(s, day(20000) + 1000, 0), null, 'un seul cadeau par jour');
  const b = claimDaily(s, day(20001), 0);
  assert.equal(b.streak, 2);
  assert.ok(b.kg > a.kg);
  const reset = claimDaily(b.state, day(20010), 0);
  assert.equal(reset.streak, 1);
  assert.ok(reset.state.kg >= b.state.kg, 'rien n\'est retiré');
  assert.equal(claimDaily(s, day(19000), 0), null, 'horloge reculée : rien');
  assert.equal(giftReward(99).seconds, giftReward(GIFT_MAX_STREAK_DAYS).seconds);
  assert.equal(dayNumber(day(5), 0), 5);
  assert.equal(dayNumber(86400000 * 5 + 60000, 120), 4, 'fuseau en retard sur UTC');
});

test('les bonus se cumulent : même multiplicateur = durée ajoutée, différents = multiplicateurs additionnés', () => {
  const b3 = { kind: 'boost', seconds: 30, mult: 3 };
  const twice = startBoost(startBoost(noBoosts, b3, 0), b3, 0);
  assert.equal(boostFactor(twice, 59), 3);
  assert.equal(boostFactor(twice, 61), 1);
  const mixed = startBoost(twice, { kind: 'boost', seconds: 10, mult: 7 }, 0);
  assert.equal(boostFactor(mixed, 5), 10);
  assert.equal(boostFactor(mixed, 20), 3);
  const frenzy = { kind: 'frenzy', seconds: 10 };
  assert.equal(frenzyActive(startBoost(startBoost(noBoosts, frenzy, 0), frenzy, 0), 19), true);
});
