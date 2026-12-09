import test from 'node:test';
import assert from 'node:assert/strict';
import { formatKg, formatDuration, formatInt, formatFloat, formatMult, formatRate } from '../../static/jeu/js/format.js';

test('formatKg abrège avec virgule décimale française', () => {
  assert.equal(formatKg(0), '0');
  assert.equal(formatKg(999), '999');
  assert.equal(formatKg(1500), '1,50 k');
  assert.equal(formatKg(2.5e6), '2,50 M');
  assert.equal(formatKg(NaN), '0');
});

test('formatDuration', () => {
  assert.equal(formatDuration(45), '45 s');
  assert.equal(formatDuration(3600), '1 h');
  assert.equal(formatDuration(4320), '1 h 12 min');
  assert.equal(formatInt(12.9), '12');
});

const plain = (s) => s.replace(/\s/g, ' ');

test('échelle courte française : k, M, Md, Bn, Bd, Tn, Td', () => {
  const cases = [[1e3, '1,00 k'], [1.5e6, '1,50 M'], [1e9, '1,00 Md'], [1.5e12, '1,50 Bn'], [1e15, '1,00 Bd'], [3e18, '3,00 Tn'], [1e21, '1,00 Td'], [123456, '123 k']];
  cases.forEach(([value, text]) => assert.equal(plain(formatKg(value)), text, String(value)));
});

test('au-delà de 1e24 : notation scientifique avec virgule', () => {
  assert.equal(formatKg(1e24), '1,00e24');
  assert.equal(formatKg(1.234e30), '1,23e30');
  assert.equal(formatKg(9.999e26), '1,00e27');
});

test('arrondis en bord d\'unité : jamais « 1000 k »', () => {
  assert.equal(plain(formatKg(999999)), '1,00 M');
  assert.equal(plain(formatKg(999.96e9)), '1,00 Bn');
});

test('valeurs invalides ou négatives : zéro', () => {
  [NaN, -5, Infinity, undefined, null].forEach((v) => assert.equal(formatKg(v), '0'));
  assert.equal(formatInt(NaN), '0');
});

test('formatFloat, formatMult, formatRate', () => {
  assert.equal(plain(formatFloat(1234)), '1 234');
  assert.equal(formatFloat(1234.9).includes('234'), true);
  assert.equal(formatMult(1.5), '×1,5');
  assert.equal(formatMult(1), '×1');
  assert.equal(formatRate(0.2), '0,2');
});

test('formatTrophies accorde le pluriel (0 et 1 au singulier)', async () => {
  const { formatTrophies } = await import('../../static/jeu/js/format.js');
  assert.equal(formatTrophies(0), '0 trophée');
  assert.equal(formatTrophies(1), '1 trophée');
  assert.equal(formatTrophies(2), '2 trophées');
  assert.equal(formatTrophies(12000), '12,0 k trophées');
});
