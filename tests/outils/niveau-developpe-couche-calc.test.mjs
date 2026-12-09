import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NIVEAUX, LIMITES, parseNombre, estimerUnRM, evaluer, positionJauge, formaterNombre,
} from '../../assets/outils/lib/niveau-developpe-couche-calc.js';

const erreurChamps = (r) => r.erreurs.map((e) => e.champ).sort();

test('parseNombre : virgule française, espaces, valeurs invalides', () => {
  assert.equal(parseNombre('72,5'), 72.5);
  assert.equal(parseNombre(' 80 '), 80);
  assert.equal(parseNombre('80.25'), 80.25);
  assert.equal(parseNombre(80), 80);
  for (const mauvais of ['', '   ', 'abc', '1e3', '-5', '+5', '1,2,3', 'Infinity', 'NaN', null, undefined, Infinity, NaN, '0x10', '7 5']) {
    assert.ok(Number.isNaN(parseNombre(mauvais)), `devrait être invalide : ${mauvais}`);
  }
});

test('Brzycki : 1RM = charge × 36 / (37 − répétitions)', () => {
  assert.equal(estimerUnRM(100, 1), 100);
  assert.equal(estimerUnRM(80, 5), 90);
  assert.equal(estimerUnRM(72, 10), 96);
  assert.ok(Math.abs(estimerUnRM(100, 8) - (100 * 36) / 29) < 1e-9);
  assert.ok(Math.abs(estimerUnRM(60, 3) - (60 * 36) / 34) < 1e-9);
});

test('niveaux : mêmes seuils que le premier tableau de l\'article', () => {
  assert.deepEqual(
    NIVEAUX.map((n) => [n.label, n.homme, n.femme]),
    [['Débutant', 0.5, 0.3], ['Novice', 1, 0.5], ['Intermédiaire', 1.25, 0.75], ['Avancé', 1.5, 1.1], ['Élite', 2, 1.45]],
  );
  assert.deepEqual([LIMITES.poids.min, LIMITES.poids.max], [30, 250]);
  assert.deepEqual([LIMITES.reps.min, LIMITES.reps.max], [1, 10]);
});

test('exemple de l\'article : homme 80 kg, 1RM 100 kg = intermédiaire, ratio 1,25', () => {
  const r = evaluer({ sexe: 'homme', poids: 80, mode: 'max', max: 100 });
  assert.equal(r.ok, true);
  assert.equal(r.ratio, 1.25);
  assert.equal(r.niveau.label, 'Intermédiaire');
  assert.equal(r.prochain.label, 'Avancé');
  assert.equal(r.prochain.ratio, 1.5);
  assert.equal(r.prochain.kg, 120);
  assert.equal(r.prochain.ecart, 20);
});

test('exemple de l\'article : femme 60 kg, 1RM 45 kg = intermédiaire (0,75)', () => {
  const r = evaluer({ sexe: 'femme', poids: 60, mode: 'max', max: 45 });
  assert.equal(r.niveau.label, 'Intermédiaire');
  assert.equal(r.prochain.kg, 66);
  assert.equal(r.prochain.ecart, 21);
});

test('chaque seuil est atteint exactement au ratio du tableau, pour les deux sexes', () => {
  for (const sexe of ['homme', 'femme']) {
    for (const [i, n] of NIVEAUX.entries()) {
      const poids = 80;
      const atteint = evaluer({ sexe, poids, mode: 'max', max: poids * n[sexe] });
      assert.equal(atteint.niveau.label, n.label, `${sexe} ${n.label} au seuil`);
      const juste = evaluer({ sexe, poids, mode: 'max', max: poids * n[sexe] - 0.5 });
      assert.equal(juste.niveau?.label ?? null, i === 0 ? null : NIVEAUX[i - 1].label, `${sexe} juste sous ${n.label}`);
    }
  }
});

test('sous le niveau débutant : pas de niveau, prochain = débutant', () => {
  const r = evaluer({ sexe: 'homme', poids: 80, mode: 'max', max: 20 });
  assert.equal(r.niveau, null);
  assert.equal(r.prochain.label, 'Débutant');
  assert.equal(r.prochain.kg, 40);
  assert.equal(r.prochain.ecart, 20);
});

test('élite : pas de palier suivant', () => {
  const r = evaluer({ sexe: 'femme', poids: 60, mode: 'max', max: 120 });
  assert.equal(r.niveau.label, 'Élite');
  assert.equal(r.prochain, null);
});

test('palier suivant : kg arrondi au kilo supérieur pour atteindre réellement le ratio', () => {
  const r = evaluer({ sexe: 'homme', poids: 73, mode: 'max', max: 80 });
  assert.equal(r.niveau.label, 'Novice'); // 80/73 = 1,096
  assert.equal(r.prochain.kg, 92); // 73 × 1,25 = 91,25
  assert.equal(r.prochain.ecart, 12);
});

test('mode série : charge × reps passe par Brzycki', () => {
  const r = evaluer({ sexe: 'homme', poids: 80, mode: 'serie', charge: 80, reps: 5 });
  assert.equal(r.ok, true);
  assert.equal(r.unRM, 90);
  assert.equal(r.estime, true);
  assert.equal(r.ratio, 1.125);
  assert.equal(r.niveau.label, 'Novice');
  assert.equal(evaluer({ sexe: 'homme', poids: 80, mode: 'max', max: 90 }).estime, false);
});

test('validation : poids hors plage, absent, non numérique', () => {
  for (const poids of [29.9, 250.1, 0, -3, '', 'abc', NaN, Infinity]) {
    const r = evaluer({ sexe: 'homme', poids, mode: 'max', max: 100 });
    assert.equal(r.ok, false, `poids ${poids}`);
    assert.deepEqual(erreurChamps(r), ['poids']);
    assert.match(r.erreurs[0].message, /30 et 250 kg/);
  }
  assert.equal(evaluer({ sexe: 'homme', poids: 30, mode: 'max', max: 100 }).ok, true);
  assert.equal(evaluer({ sexe: 'homme', poids: 250, mode: 'max', max: 100 }).ok, true);
});

test('validation : 1RM, charge, répétitions, sexe, mode', () => {
  assert.deepEqual(erreurChamps(evaluer({ sexe: 'homme', poids: 80, mode: 'max', max: 0 })), ['max']);
  assert.deepEqual(erreurChamps(evaluer({ sexe: 'homme', poids: 80, mode: 'max', max: 501 })), ['max']);
  assert.deepEqual(erreurChamps(evaluer({ sexe: 'homme', poids: 80, mode: 'max', max: '' })), ['max']);
  const serie = { sexe: 'femme', poids: 60, mode: 'serie' };
  assert.deepEqual(erreurChamps(evaluer({ ...serie, charge: 40, reps: 0 })), ['reps']);
  assert.deepEqual(erreurChamps(evaluer({ ...serie, charge: 40, reps: 11 })), ['reps']);
  assert.deepEqual(erreurChamps(evaluer({ ...serie, charge: 40, reps: 3.5 })), ['reps']);
  assert.deepEqual(erreurChamps(evaluer({ ...serie, charge: 0, reps: 5 })), ['charge']);
  assert.deepEqual(erreurChamps(evaluer({ ...serie, charge: 40, reps: 37 })), ['reps']);
  assert.deepEqual(erreurChamps(evaluer({ sexe: 'autre', poids: 60, mode: 'max', max: 50 })), ['sexe']);
  assert.deepEqual(erreurChamps(evaluer({ sexe: 'homme', poids: 60, mode: 'inconnu', max: 50 })), ['mode']);
  assert.deepEqual(erreurChamps(evaluer({ sexe: 'homme', poids: '', mode: 'max', max: '' })), ['max', 'poids']);
  for (const r of [evaluer({}), evaluer(undefined), evaluer(null)]) assert.equal(r.ok, false);
});

test('jauge : position croissante, aux repères des niveaux, bornée', () => {
  assert.equal(positionJauge(0, 'homme'), 0);
  const reperes = NIVEAUX.map((n) => positionJauge(n.homme, 'homme'));
  for (let i = 1; i < reperes.length; i += 1) assert.ok(reperes[i] > reperes[i - 1]);
  assert.ok(Math.abs(reperes[0] - 1 / 6) < 1e-9);
  assert.ok(Math.abs(reperes[4] - 5 / 6) < 1e-9);
  assert.ok(Math.abs(positionJauge(0.75, 'homme') - 0.25) < 1e-9); // à mi-chemin entre débutant et novice
  assert.equal(positionJauge(10, 'femme'), 1);
  assert.equal(positionJauge(-1, 'femme'), 0);
  let precedent = -1;
  for (let ratio = 0; ratio <= 3; ratio += 0.05) {
    const p = positionJauge(ratio, 'femme');
    assert.ok(p >= precedent && p >= 0 && p <= 1);
    precedent = p;
  }
});

test('formaterNombre : virgule française, décimales utiles seulement', () => {
  assert.equal(formaterNombre(1.25), '1,25');
  assert.equal(formaterNombre(90), '90');
  assert.equal(formaterNombre(70.3125, 1), '70,3');
  assert.equal(formaterNombre(0.5, 2, true), '0,50');
  assert.equal(formaterNombre(1, 2, true), '1,00');
});
