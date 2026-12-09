import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REPERES, LIMITES, REPAS_POSSIBLES, calculer, arrondir, positionBarre,
} from '../../assets/outils/lib/proteines-par-jour-calc.js';

test('repères : ANSES 0,83, ISSN 1,4 à 2,0, Morton 1,6, ISSN par repas 0,25 et 20 à 40 g', () => {
  assert.equal(REPERES.anses, 0.83);
  assert.deepEqual([REPERES.issnBas, REPERES.issnHaut], [1.4, 2.0]);
  assert.equal(REPERES.morton, 1.6);
  assert.equal(REPERES.issnParRepas, 0.25);
  assert.deepEqual([REPERES.repasMin, REPERES.repasMax], [20, 40]);
  assert.deepEqual(REPAS_POSSIBLES, [3, 4, 5]);
  assert.deepEqual([LIMITES.poids.min, LIMITES.poids.max], [30, 250]);
});

test('arrondi au gramme, moitié vers le haut malgré les flottants', () => {
  assert.equal(arrondir(0.83 * 50), 42); // 41,5
  assert.equal(arrondir(58.099999999999994), 58);
  assert.equal(arrondir(0.5), 1);
  assert.equal(arrondir(2.4999), 2);
});

test('tableau de l\'article : 60, 70, 80 et 90 kg', () => {
  const attendu = {
    60: [50, 84, 96, 120],
    70: [58, 98, 112, 140],
    80: [66, 112, 128, 160],
    90: [75, 126, 144, 180],
  };
  for (const [poids, [anses, bas, morton, haut]] of Object.entries(attendu)) {
    const r = calculer({ poids: Number(poids), repas: 4 });
    assert.equal(r.ok, true);
    assert.deepEqual([r.anses, r.issnBas, r.morton, r.issnHaut], [anses, bas, morton, haut], `${poids} kg`);
  }
});

test('exemple de l\'article : 70 kg, 4 repas = 28 g par repas, repère 0,25 g/kg = 17,5 g', () => {
  const r = calculer({ poids: 70, repas: 4 });
  assert.equal(r.parRepas, 28);
  assert.equal(r.guideRepas.relatif, 17.5);
  assert.equal(r.guideRepas.statut, 'dans');
  assert.deepEqual([r.guideRepas.min, r.guideRepas.max], [20, 40]);
});

test('répartition : 3, 4, 5 repas, statut par rapport à 20 à 40 g', () => {
  assert.deepEqual([3, 4, 5].map((n) => calculer({ poids: 70, repas: n }).parRepas), [37, 28, 22]);
  assert.equal(calculer({ poids: 70, repas: 3 }).guideRepas.statut, 'dans');
  assert.equal(calculer({ poids: 30, repas: 5 }).guideRepas.statut, 'sous'); // 48 / 5 = 10
  assert.equal(calculer({ poids: 250, repas: 3 }).guideRepas.statut, 'au-dessus'); // 400 / 3 = 133
  assert.equal(calculer({ poids: 62.5, repas: 5 }).parRepas, 20); // 100 / 5 : borne basse incluse
  assert.equal(calculer({ poids: 62.5, repas: 5 }).guideRepas.statut, 'dans');
  assert.equal(calculer({ poids: 75, repas: 3 }).parRepas, 40); // 120 / 3 : borne haute incluse
  assert.equal(calculer({ poids: 75, repas: 3 }).guideRepas.statut, 'dans');
});

test('poids décimaux et virgule', () => {
  const r = calculer({ poids: '72,5', repas: '4' });
  assert.equal(r.ok, true);
  assert.equal(r.poids, 72.5);
  assert.equal(r.morton, 116);
  assert.equal(r.repas, 4);
});

test('validation : poids et repas', () => {
  for (const poids of [29, 251, 0, -1, '', 'x', NaN, Infinity, null, undefined]) {
    const r = calculer({ poids, repas: 4 });
    assert.equal(r.ok, false, `poids ${poids}`);
    assert.equal(r.erreurs[0].champ, 'poids');
    assert.match(r.erreurs[0].message, /30 et 250 kg/);
  }
  for (const repas of [2, 6, 0, 3.5, '', 'x', NaN, null, undefined]) {
    const r = calculer({ poids: 70, repas });
    assert.equal(r.ok, false, `repas ${repas}`);
    assert.equal(r.erreurs[0].champ, 'repas');
    assert.match(r.erreurs[0].message, /3, 4 ou 5/);
  }
  assert.equal(calculer({ poids: '', repas: 9 }).erreurs.length, 2);
  assert.equal(calculer(undefined).ok, false);
});

test('barre : échelle 0 à 2,2 g/kg, positions bornées et ordonnées', () => {
  const r = calculer({ poids: 70, repas: 4 });
  const p = positionBarre(r);
  assert.ok(p.anses < p.issnBas && p.issnBas < p.morton && p.morton < p.issnHaut);
  assert.ok(Math.abs(p.anses - 0.83 / 2.2) < 1e-9);
  assert.ok(Math.abs(p.issnHaut - 2.0 / 2.2) < 1e-9);
  assert.ok(p.issnHaut < 1);
  // les positions ne dépendent pas du poids : l'échelle est en g/kg
  const q = positionBarre(calculer({ poids: 150, repas: 4 }));
  assert.deepEqual(p, q);
});
