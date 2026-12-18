import test from 'node:test';
import assert from 'node:assert/strict';
import { rankFor, RANKS, rankThreshold } from '../../static/jeu/js/ranks.js';

test('les huit premiers rangs sont conservés, suivis des rangs de fin de partie', () => {
  assert.deepEqual(
    RANKS.slice(0, 8).map((r) => r.name),
    ['Untrained', 'Novice', 'Bronze', 'Argent', 'Or', 'Platine', 'Diamant', 'Légende'],
  );
  assert.equal(RANKS.length, 46);
  assert.equal(RANKS[15].name, 'Éternel');
  assert.equal(RANKS.at(-1).name, 'Gym League');
});

test('les seuils sont strictement croissants : ×8 au début, ×32 ensuite', () => {
  for (let i = 2; i < 8; i += 1) assert.equal(RANKS[i].threshold / RANKS[i - 1].threshold, 8);
  for (let i = 8; i <= 15; i += 1) assert.equal(RANKS[i].threshold / RANKS[i - 1].threshold, 32);
  for (let i = 16; i < RANKS.length; i += 1) assert.ok(Math.abs(RANKS[i].threshold / RANKS[i - 1].threshold - 10) < 1e-9);
  assert.equal(rankThreshold(0), 0);
});

test('rankFor change de rang exactement au seuil', () => {
  assert.equal(rankFor(0).name, 'Untrained');
  assert.equal(rankFor(249).name, 'Untrained');
  assert.equal(rankFor(250).name, 'Novice');
  assert.equal(rankFor(2000).name, 'Bronze');
  assert.equal(rankFor(1e12).name, 'Titan');
  assert.equal(rankFor(1e20).name, 'Éternel');
});

test('la progression vers le rang suivant est comprise entre 0 et 1', () => {
  const r = rankFor(1125);
  assert.equal(r.name, 'Novice');
  assert.ok(Math.abs(r.progress - 0.5) < 1e-9);
  assert.equal(rankFor(1e60).progress, 1);
  assert.equal(rankFor(1e60).next, null);
  assert.equal(rankFor(1e21).next.name, 'Céleste');
  assert.equal(rankFor(2e27).name, 'Nébuleuse');
});

test('valeurs invalides : rang le plus bas', () => {
  assert.equal(rankFor(NaN).name, 'Untrained');
  assert.equal(rankFor(-5).name, 'Untrained');
});
