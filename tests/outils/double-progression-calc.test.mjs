import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluer, pourcentagePas, palierDansRepere, normaliserEntree, serie, exercices, metrique, REPERE_ACSM,
} from '../../assets/outils/lib/double-progression-calc.js';

const base = { repMin: '8', repMax: '12', series: '3', charge: '60', pas: '2,5' };
const champs = (r) => r.erreurs.map((e) => e.champ).sort();

test('repère ACSM : 2 à 10 % de hausse de charge', () => {
  assert.deepEqual(REPERE_ACSM, { min: 2, max: 10 });
  assert.equal(palierDansRepere(60, 2.5), true); // 4,17 %
  assert.equal(palierDansRepere(100, 2), true); // 2 %, borne incluse
  assert.equal(palierDansRepere(50, 5), true); // 10 %, borne incluse
  assert.equal(palierDansRepere(10, 2), false); // 20 % : haltères
  assert.equal(palierDansRepere(200, 2.5), false); // 1,25 %
  assert.equal(Math.round(pourcentagePas(60, 2.5) * 10) / 10, 4.2);
});

test('toutes les séries au haut de la fourchette : on augmente et on repart du bas', () => {
  const r = evaluer({ ...base, reps: ['12', '12', '12'] });
  assert.equal(r.ok, true);
  assert.equal(r.decision, 'augmenter');
  assert.equal(r.chargeSuivante, 62.5);
  assert.equal(r.objectifReps, 8);
  assert.equal(r.repere.pourcentage, 4.2);
  assert.equal(r.repere.dansRepere, true);
});

test('une série au-dessus du haut ne compense pas une série plus faible', () => {
  const r = evaluer({ ...base, reps: ['12', '12', '11'] });
  assert.equal(r.decision, 'garder');
  assert.equal(r.faible, 11);
  assert.equal(r.objectifReps, 12);
  assert.equal(r.chargeSuivante, 60);
});

test('dans la fourchette : on garde la charge et on vise une répétition de plus sur la série la plus faible', () => {
  const r = evaluer({ ...base, reps: ['10', '9', '8'] });
  assert.equal(r.decision, 'garder');
  assert.equal(r.objectifReps, 9);
  assert.equal(r.total, 27);
  assert.equal(r.volume, 1620);
});

test('sous le bas de la fourchette : charge trop lourde pour la plage, on redescend d\'un palier', () => {
  const r = evaluer({ ...base, reps: ['8', '7', '6'] });
  assert.equal(r.decision, 'alleger');
  assert.equal(r.chargeSuivante, 57.5);
});

test('on ne propose jamais une charge nulle ou sous la limite', () => {
  const r = evaluer({ ...base, charge: '2', pas: '2', reps: ['3', '3', '3'], repMin: '5', repMax: '8' });
  assert.equal(r.decision, 'alleger');
  assert.equal(r.chargeSuivante, 2);
});

test('exemple haltères : un palier de 2 kg sur 10 kg dépasse le repère ACSM', () => {
  const r = evaluer({ repMin: '10', repMax: '15', series: '2', charge: '10', pas: '2', reps: ['15', '15'] });
  assert.equal(r.decision, 'augmenter');
  assert.equal(r.repere.pourcentage, 20);
  assert.equal(r.repere.dansRepere, false);
});

test('validation : champs invalides désignés un par un', () => {
  assert.deepEqual(champs(evaluer({ ...base, repMin: '12', repMax: '8', reps: ['1', '1', '1'] })), ['repMax']);
  assert.deepEqual(champs(evaluer({ ...base, series: '0', reps: [] })), ['series']);
  assert.deepEqual(champs(evaluer({ ...base, series: '9', reps: [] })), ['series']);
  assert.deepEqual(champs(evaluer({ ...base, charge: 'abc', reps: ['8', '8', '8'] })), ['charge']);
  assert.deepEqual(champs(evaluer({ ...base, pas: '0', reps: ['8', '8', '8'] })), ['pas']);
  assert.deepEqual(champs(evaluer({ ...base, reps: ['8', '', '8'] })), ['reps']);
  assert.deepEqual(champs(evaluer({ ...base, reps: ['8', '8.5', '8'] })), ['reps']);
  assert.deepEqual(champs(evaluer({ ...base, reps: ['8', '-1', '8'] })), ['reps']);
  assert.equal(evaluer(undefined).ok, false);
});

test('virgule ou point décimal acceptés pour la charge et le palier', () => {
  assert.equal(evaluer({ ...base, charge: '62,5', pas: '1.25', reps: ['10', '10', '10'] }).chargeSuivante, 62.5);
});

test('journal : entrée valide conservée, entrée invalide rejetée', () => {
  const ok = { date: '2026-12-01', nom: '  Développé  couché ', charge: '60', reps: ['8', '8', '7'], repMin: 8, repMax: 12 };
  const n = normaliserEntree(ok, '2026-12-09');
  assert.equal(n.nom, 'Développé couché');
  assert.deepEqual(n.reps, [8, 8, 7]);
  assert.match(n.id, /^[a-z0-9]{6,24}$/);
  for (const mauvais of [
    { ...ok, date: '2026-12-10' }, { ...ok, date: '2026-02-30' }, { ...ok, nom: '' }, { ...ok, nom: 'x'.repeat(41) },
    { ...ok, charge: '0' }, { ...ok, reps: [] }, { ...ok, reps: ['8', 'x'] }, { ...ok, repMin: 12, repMax: 8 }, null, 'texte', 42,
  ]) assert.equal(normaliserEntree(mauvais, '2026-12-09'), null);
});

test('journal : un nom contenant du HTML reste du texte (il n\'est jamais interprété)', () => {
  const n = normaliserEntree({ date: '2026-12-01', nom: '<img src=x onerror=alert(1)>', charge: 20, reps: [10], repMin: 8, repMax: 12 }, '2026-12-09');
  assert.equal(n.nom, '<img src=x onerror=alert(1)>');
});

test('séries du graphique : une valeur par date, la plus haute, triée', () => {
  const e = (date, charge, reps, nom = 'A') => ({ id: `id${date}${charge}`, nom, date, charge, reps, repMin: 8, repMax: 12 });
  const entrees = [e('2026-12-08', 60, [10, 10, 10]), e('2026-12-01', 57.5, [12, 12, 12]), e('2026-12-08', 62.5, [8, 8, 8]), e('2026-12-03', 20, [10], 'B')];
  assert.deepEqual(serie(entrees, 'A', 'charge'), [{ date: '2026-12-01', valeur: 57.5 }, { date: '2026-12-08', valeur: 62.5 }]);
  assert.deepEqual(serie(entrees, 'A', 'reps').map((p) => p.valeur), [36, 30]);
  assert.deepEqual(serie(entrees, 'A', 'volume').map((p) => p.valeur), [2070, 1800]);
  assert.equal(metrique(entrees[0], 'volume'), 1800);
  assert.deepEqual(exercices(entrees), ['A', 'B'].sort((a, b) => 0) && ['A', 'B']);
  assert.deepEqual(serie(entrees, 'Z', 'charge'), []);
});
