// Bonus de production de la tenue portée, et file des messages de succès.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OUTFITS, outfitMult } from '../../static/jeu/js/outfits.js';
import { createInitialState, multiplier, kgPerSecond } from '../../static/jeu/js/economy.js';
import { CHAPTER_KG } from '../../static/jeu/js/story.js';

const base = (extra = {}) => ({ ...createInitialState(0), ...extra });
const late = (outfit) => base({
  outfit, stage: CHAPTER_KG.length - 1, totalKg: 1e19, rebirths: 5, calendar: { month: 0, days: 28, total: 28, day: 0, streak: 28 },
});

test('la tenue dorée donne ×100 et la tenue du calendrier entier ×1000', () => {
  assert.equal(outfitMult(late('dore')), 100);
  assert.equal(outfitMult(late('galaxie')), 1000);
  assert.equal(outfitMult(late('basique')), 1);
});

test('chaque tenue a un multiplicateur d’au moins 1, la plus forte est Galaxie', () => {
  OUTFITS.forEach((o) => assert.ok(o.mult >= 1, o.id));
  assert.equal(Math.max(...OUTFITS.map((o) => o.mult)), 1000);
});

test('une tenue verrouillée ou inconnue ne donne aucun bonus', () => {
  assert.equal(outfitMult(base({ outfit: 'galaxie' })), 1);
  assert.equal(outfitMult(base({ outfit: 'nope' })), 1);
});

test('le bonus de tenue multiplie la production', () => {
  assert.equal(multiplier(late('dore')), multiplier(late('basique')) * 100);
  assert.equal(kgPerSecond(late('galaxie')), kgPerSecond(late('basique')) * 1000);
});
