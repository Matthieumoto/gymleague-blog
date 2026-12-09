import test from 'node:test';
import assert from 'node:assert/strict';
import { platesForWeight } from '../../static/jeu/js/plates.js';

test('barre seule : aucun disque', () => {
  const r = platesForWeight(20);
  assert.deepEqual(r.values, []);
  assert.equal(r.exact, true);
});

test('25 kg : un disque de 2,5 par côté', () => {
  assert.deepEqual(platesForWeight(25).values, [2.5]);
});

test('62,5 kg : 20 + 1,25 par côté', () => {
  const r = platesForWeight(62.5);
  assert.deepEqual(r.values, [20, 1.25]);
  assert.equal(r.exact, true);
});

test('145 kg : 25, 25, 10, 2,5 par côté', () => {
  assert.deepEqual(platesForWeight(145).values, [25, 25, 10, 2.5]);
});

test('le total affiché égale toujours le poids de la barre (de 20 à 320 kg par 5 kg)', () => {
  for (let w = 20; w <= 320; w += 5) {
    const r = platesForWeight(w);
    const shown = 20 + 2 * r.values.reduce((a, b) => a + b, 0);
    assert.equal(shown, w, `poids ${w}`);
    assert.equal(r.exact, true);
  }
});

test('couleurs olympiques : 25 rouge, 20 bleu, 15 jaune, 10 vert, 5 blanc, 2,5 noir', () => {
  const colorOf = (perSideKg) => platesForWeight(20 + 2 * perSideKg).perSide[0].name;
  assert.equal(colorOf(25), 'rouge');
  assert.equal(colorOf(20), 'bleu');
  assert.equal(colorOf(15), 'jaune');
  assert.equal(colorOf(10), 'vert');
  assert.equal(colorOf(5), 'blanc');
  assert.equal(colorOf(2.5), 'noir');
});

test('les disques vont du plus lourd (collier) au plus léger', () => {
  const values = platesForWeight(320).values;
  assert.deepEqual([...values].sort((a, b) => b - a), values);
});
