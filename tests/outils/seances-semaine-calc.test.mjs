import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REPERES, NIVEAUX, LIMITES, evaluer, minutesEquivalentes, positionJauge,
} from '../../assets/outils/lib/seances-semaine-calc.js';

const base = { niveau: 'novice', moderee: 0, soutenue: 0, jours: 0 };
const champs = (r) => r.erreurs.map((e) => e.champ).sort();

test('repères OMS (150 à 300 modérées, 75 à 150 soutenues, 2 jours) et équivalence 1 soutenue = 2 modérées', () => {
  assert.deepEqual([REPERES.moderee.min, REPERES.moderee.max], [150, 300]);
  assert.deepEqual([REPERES.soutenue.min, REPERES.soutenue.max], [75, 150]);
  assert.equal(REPERES.joursMin, 2);
  assert.equal(REPERES.equivalence, 2);
  assert.equal(minutesEquivalentes(100, 25), 150);
});

test('niveaux ACSM : 2 à 3, 3 à 4, 4 à 5 séances', () => {
  assert.deepEqual(
    NIVEAUX.map((n) => [n.id, n.label, n.min, n.max]),
    [['novice', 'Novice', 2, 3], ['intermediaire', 'Intermédiaire', 3, 4], ['avance', 'Avancé', 4, 5]],
  );
  assert.deepEqual([LIMITES.minutes.min, LIMITES.jours.max], [0, 7]);
});

test('endurance : sous, dans et au-dessus du repère, bornes incluses', () => {
  const statut = (moderee, soutenue = 0) => evaluer({ ...base, moderee, soutenue }).endurance.statut;
  assert.equal(statut(0), 'sous');
  assert.equal(statut(149), 'sous');
  assert.equal(statut(150), 'dans');
  assert.equal(statut(300), 'dans');
  assert.equal(statut(301), 'au-dessus');
  assert.equal(statut(0, 74), 'sous'); // 148
  assert.equal(statut(0, 75), 'dans'); // 150
  assert.equal(statut(0, 150), 'dans'); // 300
  assert.equal(statut(0, 151), 'au-dessus');
});

test('combinaison : 1 minute soutenue compte pour 2 minutes modérées', () => {
  const r = evaluer({ ...base, moderee: 90, soutenue: 30 });
  assert.equal(r.endurance.equivalent, 150);
  assert.equal(r.endurance.statut, 'dans');
});

test('minutes manquantes : en modérées, ou en soutenues (arrondi au supérieur)', () => {
  const r = evaluer({ ...base, moderee: 100, soutenue: 5 });
  assert.equal(r.endurance.equivalent, 110);
  assert.equal(r.endurance.manque, 40);
  assert.equal(r.endurance.manqueSoutenue, 20);
  const impair = evaluer({ ...base, moderee: 0, soutenue: 0 });
  assert.equal(impair.endurance.manque, 150);
  assert.equal(impair.endurance.manqueSoutenue, 75);
  assert.equal(evaluer({ ...base, moderee: 149 }).endurance.manqueSoutenue, 1);
  assert.equal(evaluer({ ...base, moderee: 200 }).endurance.manque, 0);
});

test('renforcement : 2 jours ou plus, jours manquants', () => {
  assert.equal(evaluer({ ...base, jours: 1 }).renforcement.ok, false);
  assert.equal(evaluer({ ...base, jours: 1 }).renforcement.manque, 1);
  assert.equal(evaluer({ ...base, jours: 0 }).renforcement.manque, 2);
  assert.equal(evaluer({ ...base, jours: 2 }).renforcement.ok, true);
  assert.equal(evaluer({ ...base, jours: 2 }).renforcement.manque, 0);
  assert.equal(evaluer({ ...base, jours: 7 }).renforcement.ok, true);
});

test('ACSM : séances comparées à la fourchette du niveau choisi', () => {
  const statut = (niveau, jours) => evaluer({ ...base, niveau, jours }).acsm;
  assert.deepEqual(statut('novice', 3), { min: 2, max: 3, label: 'Novice', statut: 'dans' });
  assert.equal(statut('novice', 1).statut, 'sous');
  assert.equal(statut('novice', 4).statut, 'au-dessus');
  assert.equal(statut('intermediaire', 3).statut, 'dans');
  assert.equal(statut('intermediaire', 2).statut, 'sous');
  assert.equal(statut('avance', 5).statut, 'dans');
  assert.equal(statut('avance', 3).statut, 'sous');
  assert.equal(statut('avance', 7).statut, 'au-dessus');
});

test('jauge : marques à 150 et 300, position bornée', () => {
  assert.equal(positionJauge(0), 0);
  assert.ok(Math.abs(positionJauge(150) - 150 / 450) < 1e-9);
  assert.ok(Math.abs(positionJauge(300) - 300 / 450) < 1e-9);
  assert.equal(positionJauge(450), 1);
  assert.equal(positionJauge(5000), 1);
  assert.equal(positionJauge(-3), 0);
  assert.equal(evaluer({ ...base, moderee: 225 }).endurance.position, 0.5);
});

test('validation : minutes, jours, niveau', () => {
  assert.deepEqual(champs(evaluer({ ...base, moderee: -1 })), ['moderee']);
  assert.deepEqual(champs(evaluer({ ...base, soutenue: 3001 })), ['soutenue']);
  assert.deepEqual(champs(evaluer({ ...base, moderee: 10.5 })), ['moderee']);
  assert.deepEqual(champs(evaluer({ ...base, moderee: 'abc' })), ['moderee']);
  assert.deepEqual(champs(evaluer({ ...base, moderee: '' })), ['moderee']);
  assert.deepEqual(champs(evaluer({ ...base, jours: 8 })), ['jours']);
  assert.deepEqual(champs(evaluer({ ...base, jours: 2.5 })), ['jours']);
  assert.deepEqual(champs(evaluer({ ...base, jours: -1 })), ['jours']);
  assert.deepEqual(champs(evaluer({ ...base, niveau: 'expert' })), ['niveau']);
  assert.deepEqual(champs(evaluer({ niveau: 'x', moderee: '', soutenue: NaN, jours: Infinity })), ['jours', 'moderee', 'niveau', 'soutenue']);
  assert.match(evaluer({ ...base, jours: 9 }).erreurs[0].message, /0 et 7/);
  assert.match(evaluer({ ...base, moderee: -4 }).erreurs[0].message, /minutes/);
  assert.equal(evaluer({ ...base, moderee: '120', soutenue: '15', jours: '3' }).ok, true);
  assert.equal(evaluer(undefined).ok, false);
});
