import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimerUnRM, evaluerSaisie, normaliserEntree, valeur, serie, resume, parDateDecroissante, REPS_MAX_ESTIMATION,
} from '../../assets/outils/lib/suivi-developpe-couche-calc.js';

const AUJ = '2026-12-09';
const saisie = { date: '2026-12-01', charge: '80', reps: '8', series: '3', poids: '78' };
const champs = (r) => r.erreurs.map((e) => e.champ).sort();

test('Brzycki : 80 kg × 8 répétitions donne environ 99,3 kg', () => {
  assert.equal(Math.round(estimerUnRM(80, 8) * 10) / 10, 99.3);
  assert.equal(estimerUnRM(100, 1), 100);
});

test('Brzycki : aucune estimation au-delà de 10 répétitions ni hors entier', () => {
  assert.equal(REPS_MAX_ESTIMATION, 10);
  assert.equal(estimerUnRM(60, 10) !== null, true);
  assert.equal(estimerUnRM(60, 11), null);
  assert.equal(estimerUnRM(60, 0), null);
  assert.equal(estimerUnRM(60, 8.5), null);
});

test('saisie valide : entrée numérique avec identifiant', () => {
  const r = evaluerSaisie(saisie, AUJ);
  assert.equal(r.ok, true);
  assert.deepEqual({ ...r.entree, id: 'x' }, { id: 'x', date: '2026-12-01', charge: 80, reps: 8, series: 3, poids: 78 });
  assert.match(r.entree.id, /^[a-z0-9]{6,24}$/);
});

test('poids de corps facultatif : vide accepté, hors limites refusé', () => {
  assert.equal(evaluerSaisie({ ...saisie, poids: '' }, AUJ).entree.poids, null);
  assert.equal(evaluerSaisie({ ...saisie, poids: undefined }, AUJ).entree.poids, null);
  assert.deepEqual(champs(evaluerSaisie({ ...saisie, poids: '10' }, AUJ)), ['poids']);
  assert.deepEqual(champs(evaluerSaisie({ ...saisie, poids: '251' }, AUJ)), ['poids']);
});

test('validation : date future, date impossible, nombres invalides', () => {
  assert.deepEqual(champs(evaluerSaisie({ ...saisie, date: '2026-12-10' }, AUJ)), ['date']);
  assert.deepEqual(champs(evaluerSaisie({ ...saisie, date: '2026-02-30' }, AUJ)), ['date']);
  assert.deepEqual(champs(evaluerSaisie({ ...saisie, date: '' }, AUJ)), ['date']);
  assert.deepEqual(champs(evaluerSaisie({ ...saisie, charge: '0' }, AUJ)), ['charge']);
  assert.deepEqual(champs(evaluerSaisie({ ...saisie, charge: '501' }, AUJ)), ['charge']);
  assert.deepEqual(champs(evaluerSaisie({ ...saisie, reps: '0' }, AUJ)), ['reps']);
  assert.deepEqual(champs(evaluerSaisie({ ...saisie, reps: '31' }, AUJ)), ['reps']);
  assert.deepEqual(champs(evaluerSaisie({ ...saisie, reps: '8,5' }, AUJ)), ['reps']);
  assert.deepEqual(champs(evaluerSaisie({ ...saisie, series: '11' }, AUJ)), ['series']);
  assert.deepEqual(champs(evaluerSaisie({}, AUJ)), ['charge', 'date', 'reps', 'series']);
  assert.equal(evaluerSaisie(null, AUJ).ok, false);
});

test('relecture du stockage : entrée propre conservée, entrée altérée rejetée', () => {
  const brut = { id: 'abc123xyz', date: '2026-12-01', charge: 80, reps: 8, series: 3, poids: null };
  assert.deepEqual(normaliserEntree(brut, AUJ), brut);
  for (const mauvais of [null, 'x', 1, { ...brut, charge: 'NaN' }, { ...brut, date: '2099-01-01' }, { ...brut, reps: -2 }, { ...brut, poids: 'abc' }]) {
    assert.equal(normaliserEntree(mauvais, AUJ), null);
  }
  assert.match(normaliserEntree({ ...brut, id: '<script>' }, AUJ).id, /^[a-z0-9]{6,24}$/);
});

test('valeur par métrique', () => {
  const e = { id: 'a1b2c3', date: '2026-12-01', charge: 80, reps: 8, series: 3, poids: 80 };
  assert.equal(valeur(e, 'charge'), 80);
  assert.equal(valeur(e, 'volume'), 1920);
  assert.equal(valeur(e, 'e1rm'), 99.3);
  assert.equal(valeur(e, 'ratio'), 1.24);
  assert.equal(valeur({ ...e, reps: 15 }, 'e1rm'), null);
  assert.equal(valeur({ ...e, poids: null }, 'ratio'), null);
  assert.equal(valeur(e, 'inconnue'), null);
});

test('série : une valeur par date (max, somme pour le volume), triée, valeurs absentes ignorées', () => {
  const e = (id, date, charge, reps, series = 3) => ({ id, date, charge, reps, series, poids: null });
  const entrees = [e('aaaaaa1', '2026-12-08', 82.5, 5), e('aaaaaa2', '2026-12-01', 80, 8), e('aaaaaa3', '2026-12-08', 80, 8), e('aaaaaa4', '2026-12-03', 60, 15)];
  assert.deepEqual(serie(entrees, 'charge'), [
    { date: '2026-12-01', valeur: 80 }, { date: '2026-12-03', valeur: 60 }, { date: '2026-12-08', valeur: 82.5 },
  ]);
  assert.deepEqual(serie(entrees, 'e1rm').map((p) => p.date), ['2026-12-01', '2026-12-08']);
  assert.equal(serie(entrees, 'volume').find((p) => p.date === '2026-12-08').valeur, 82.5 * 5 * 3 + 80 * 8 * 3);
  assert.deepEqual(serie([], 'e1rm'), []);
});

test('résumé : faits seulement (nombre, dates, meilleur et dernier 1RM estimé)', () => {
  assert.equal(resume([]), null);
  const e = (id, date, charge, reps) => ({ id, date, charge, reps, series: 3, poids: null });
  const r = resume([e('aaaaaa1', '2026-12-08', 85, 5), e('aaaaaa2', '2026-12-01', 80, 8), e('aaaaaa3', '2026-12-05', 60, 20)]);
  assert.equal(r.nombre, 3);
  assert.equal(r.premiere, '2026-12-01');
  assert.equal(r.derniere, '2026-12-08');
  assert.equal(r.meilleur.date, '2026-12-01');
  assert.equal(r.meilleur.valeur, 99.3);
  assert.equal(r.dernier.date, '2026-12-08');
});

test('tri du tableau : plus récent d\'abord', () => {
  const l = parDateDecroissante([{ id: 'a', date: '2026-12-01' }, { id: 'b', date: '2026-12-08' }]);
  assert.deepEqual(l.map((x) => x.id), ['b', 'a']);
});
