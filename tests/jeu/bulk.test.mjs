import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, upgradeCost, buy, canBuy, bulkQuote } from '../../static/jeu/js/economy.js';
import { effectText } from '../../static/jeu/js/upgrade-text.js';

const withKg = (s, kg) => ({ ...s, kg, stage: 9 });
const sumCost = (id, from, n) => Array.from({ length: n }, (_, i) => upgradeCost(id, from + i)).reduce((a, b) => a + b, 0);

test('acheter ×10 coûte la somme des 10 niveaux suivants', () => {
  const s = createInitialState(0);
  assert.deepEqual(bulkQuote(s, 'plates', 10), { count: 10, cost: sumCost('plates', 0, 10) });
});

test('acheter ×10 ajoute 10 niveaux et retire le coût exact', () => {
  const cost = sumCost('coach', 0, 10);
  const s = buy(withKg(createInitialState(0), cost), 'coach', 10);
  assert.equal(s.levels.coach, 10);
  assert.equal(s.kg, 0);
});

test('acheter ×100 refuse si on ne peut pas tout payer', () => {
  const s = withKg(createInitialState(0), sumCost('coach', 0, 100) - 1);
  assert.equal(canBuy(s, 'coach', 100), false);
  assert.equal(buy(s, 'coach', 100), s);
});

test('le lot est plafonné au niveau maximum', () => {
  const s = withKg(createInitialState(0), 1e12);
  assert.deepEqual(bulkQuote(s, 'gear', 100), { count: 5, cost: sumCost('gear', 0, 5) });
  assert.equal(buy(s, 'gear', 100).levels.gear, 5);
});

test('au niveau maximum, rien n est achetable', () => {
  const s = buy(withKg(createInitialState(0), 1e12), 'gear', 5);
  assert.deepEqual(bulkQuote(s, 'gear', 10), { count: 0, cost: 0 });
  assert.equal(canBuy(s, 'gear', 10), false);
});

test('une quantité invalide n achète rien', () => {
  const s = withKg(createInitialState(0), 1e12);
  [0, -5, NaN, Infinity, '10'].forEach((n) => assert.equal(buy(s, 'plates', n), s));
});

test('buy sans quantité reste un achat unitaire', () => {
  const s = buy(withKg(createInitialState(0), 1e6), 'plates');
  assert.equal(s.levels.plates, 1);
});

test('le texte d effet montre le niveau après le lot', () => {
  assert.equal(effectText('plates', 0, false, 10), 'Barre : 20 kg → 70 kg');
  assert.equal(effectText('plates', 0, false), 'Barre : 20 kg → 25 kg');
});

test('un lot est refusé si l\'amélioration n\'est pas encore débloquée', () => {
  const locked = { ...createInitialState(0), kg: 1e30 };
  assert.equal(canBuy(locked, 'muscles', 10), false);
  assert.equal(buy(locked, 'muscles', 10), locked);
});

test('le toast des lots : coût total affiché par le texte d\'effet de chaque type', () => {
  assert.equal(effectText('coach', 0, false, 10), '+0 rep/s → +5 rep/s');
  assert.equal(effectText('inconnu', 0, false), '');
  assert.ok(effectText('muscles', 0, false, 10).includes('physique'));
  assert.ok(effectText('overnight', 0, false).includes('Plafond'));
});
