import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAPTERS, CHAPTER_KG, chapterFor, recordThreshold, recordsFor, recordBeat, recordTitle, nextGoal, RECORD_FIRST_KG,
} from '../../static/jeu/js/story.js';
import { GYM_STAGES, LAST_STAGE } from '../../static/jeu/js/config.js';

test('10 chapitres = 10 lieux, seuils strictement croissants, un récit de 2 à 3 phrases', () => {
  assert.equal(CHAPTERS.length, 10);
  assert.equal(GYM_STAGES.length, 10);
  for (let i = 1; i < CHAPTER_KG.length; i += 1) assert.ok(CHAPTER_KG[i] > CHAPTER_KG[i - 1]);
  CHAPTERS.forEach((c, i) => {
    assert.equal(c.name, GYM_STAGES[i]);
    const sentences = c.text.split(/[.!?…]+(?:\s|$)/).filter((s) => s.trim().length > 3);
    assert.ok(sentences.length >= 2 && sentences.length <= 3, `${c.name} : ${sentences.length} phrases`);
  });
});

test('le chapitre se déduit des kg à vie et ne dépend que d\'eux', () => {
  assert.equal(chapterFor(0), 0);
  assert.equal(chapterFor(CHAPTER_KG[1] - 1), 0);
  assert.equal(chapterFor(CHAPTER_KG[1]), 1);
  assert.equal(chapterFor(CHAPTER_KG[9]), 9);
  assert.equal(chapterFor(1e300), 9);
  [NaN, -1, undefined].forEach((v) => assert.equal(chapterFor(v), 0));
});

test('records du monde : seuils croissants, comptage cohérent, infini', () => {
  assert.equal(recordsFor(RECORD_FIRST_KG * 0.999999), 0);
  assert.equal(recordsFor(RECORD_FIRST_KG), 1);
  for (let n = 1; n < 200; n += 1) {
    assert.ok(recordThreshold(n + 1) > recordThreshold(n));
    assert.equal(recordsFor(recordThreshold(n)), n);
    assert.equal(recordsFor(recordThreshold(n + 1) - recordThreshold(n + 1) * 1e-9), n);
  }
  assert.ok(recordsFor(1e60) > 1000);
});

test('les phrases générées sont déterministes et varient', () => {
  assert.equal(recordBeat(7), recordBeat(7));
  assert.equal(new Set(Array.from({ length: 30 }, (_, i) => recordBeat(i + 1))).size > 20, true);
  assert.equal(recordTitle(3), 'Record du monde n° 3');
  assert.ok(recordBeat(NaN).length > 10);
});

test('prochain objectif : chapitre, puis records', () => {
  const early = nextGoal(100);
  assert.equal(early.kind, 'chapter');
  assert.equal(early.kg, CHAPTER_KG[1]);
  assert.ok(early.progress >= 0 && early.progress <= 1);
  const late = nextGoal(CHAPTER_KG[LAST_STAGE] * 1.0001);
  assert.equal(late.kind, 'record');
  assert.equal(late.label, recordTitle(1));
});
