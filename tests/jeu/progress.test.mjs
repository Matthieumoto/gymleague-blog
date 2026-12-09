import test from 'node:test';
import assert from 'node:assert/strict';
import { advance } from '../../static/jeu/js/progress.js';
import { createInitialState } from '../../static/jeu/js/economy.js';
import { CHAPTER_KG, recordThreshold } from '../../static/jeu/js/story.js';
import { RIVALS } from '../../static/jeu/js/rivals.js';

const at = (totalKg, extra = {}) => ({ ...createInitialState(0), totalKg, kg: totalKg, ...extra });
const rng = () => 0.4;

test('un chapitre franchi produit un événement avec son récit', () => {
  const { state, events } = advance(at(CHAPTER_KG[1]), rng);
  assert.equal(state.stage, 1);
  const chapter = events.filter((e) => e.type === 'chapter');
  assert.equal(chapter.length, 1);
  assert.equal(chapter[0].index, 1, 'le récit est celui du lieu atteint, annoncé une seule fois');
  assert.equal(chapter[0].chapter.name, 'Salle de quartier');
  assert.ok(chapter[0].chapter.text.length > 40);
});

test('sauter plusieurs chapitres d\'un coup (absence, cadeau) les annonce tous dans l\'ordre', () => {
  const { state, events } = advance(at(CHAPTER_KG[4]), rng);
  assert.equal(state.stage, 4);
  assert.deepEqual(events.filter((e) => e.type === 'chapter').map((e) => e.index), [1, 2, 3, 4]);
});

test('le lieu, les records et les rivaux ne reculent jamais', () => {
  const high = at(1e10, { stage: 5, records: 3, rivals: 12 });
  const { state, events } = advance(high, rng);
  assert.equal(state.stage, 5);
  assert.equal(state.records, 3);
  assert.equal(state.rivals, 12);
  assert.equal(events.filter((e) => ['chapter', 'record', 'rival'].includes(e.type)).length, 0);
});

test('au Panthéon : records du monde générés à l\'infini', () => {
  const kg = recordThreshold(7) * 1.01;
  const { state, events } = advance(at(kg, { stage: 9 }), rng);
  assert.equal(state.records, 7);
  assert.deepEqual(events.filter((e) => e.type === 'record').map((e) => e.n), [1, 2, 3, 4, 5, 6, 7]);
  assert.ok(events.find((e) => e.type === 'record').text.length > 10);
  assert.equal(advance(state, rng).events.filter((e) => e.type === 'record').length, 0);
});

test('pas de record avant le Panthéon', () => {
  assert.equal(advance(at(1e15, { stage: 7 }), rng).state.records, 0);
});

test('rivaux dépassés : événement « TU AS DÉPASSÉ »', () => {
  const { state, events } = advance(at(RIVALS[2].score), rng);
  assert.equal(state.rivals, 3);
  assert.deepEqual(events.filter((e) => e.type === 'rival').map((e) => e.rival.name), RIVALS.slice(0, 3).map((r) => r.name));
});

test('succès et quêtes : débloqués une fois, trois quêtes toujours actives', () => {
  const first = advance({ ...createInitialState(0), reps: 1 }, rng);
  assert.ok(first.events.some((e) => e.type === 'achievement' && e.id === 'rep-1'));
  assert.equal(first.state.quests.length, 3);
  const second = advance(first.state, rng);
  assert.equal(second.events.filter((e) => e.type === 'achievement').length, 0);
});
