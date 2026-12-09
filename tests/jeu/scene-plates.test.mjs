import test from 'node:test';
import assert from 'node:assert/strict';
import { plateTier, packPlates, SLEEVE, TIERS, mirrorX } from '../../static/jeu/js/scene-plate-tiers.js';

test('paliers : seuils de matière', () => {
  assert.equal(plateTier(20).id, 'bumper');
  assert.equal(plateTier(159).id, 'bumper');
  assert.equal(plateTier(160).id, 'competition');
  assert.equal(plateTier(300).id, 'chrome');
  assert.equal(plateTier(600).id, 'gold');
  assert.equal(plateTier(1200).id, 'obsidian');
  assert.equal(plateTier(1e9).id, 'obsidian');
});

test('paliers : valeurs invalides retombent sur bumper', () => {
  assert.equal(plateTier(NaN).id, 'bumper');
  assert.equal(plateTier(-50).id, 'bumper');
  assert.equal(plateTier(undefined).id, 'bumper');
});

test('paliers : table croissante et gelée', () => {
  for (let i = 1; i < TIERS.length; i += 1) assert.ok(TIERS[i].minKg > TIERS[i - 1].minKg);
  assert.ok(Object.isFrozen(TIERS));
});

test('rangement : barre seule sans disque', () => {
  const r = packPlates(20);
  assert.equal(r.plates.length, 0);
  assert.equal(r.overflow, false);
});

test('rangement : disques contigus, coaxiaux, dans le manchon', () => {
  for (const kg of [60, 100, 145, 200, 300]) {
    const r = packPlates(kg);
    let x = SLEEVE.start;
    for (const p of r.plates) {
      assert.ok(Math.abs(p.x0 - x) < 1e-9, `${kg} kg : disques contigus`);
      assert.ok(p.x1 > p.x0);
      assert.ok(Math.abs(p.xc - (p.x0 + p.x1) / 2) < 1e-9);
      x = p.x1;
    }
    assert.ok(r.endX <= SLEEVE.start + SLEEVE.capacity + 1e-9, `${kg} kg : tient sur le manchon`);
  }
});

test('rangement : 145 kg affiche exactement 145 kg', () => {
  const r = packPlates(145);
  assert.equal(r.shownKg, 145);
  assert.equal(r.overflow, false);
});

test('rangement : 300 kg = 4 disques par côté', () => {
  assert.equal(packPlates(300).plates.length, 4);
});

test('rangement : débordement remplit tout le manchon', () => {
  const r = packPlates(1000);
  assert.equal(r.overflow, true);
  assert.ok(Math.abs(r.endX - (SLEEVE.start + SLEEVE.capacity)) < 1e-9);
});

test('rangement : le palier suit la charge', () => {
  assert.equal(packPlates(400).tier.id, 'chrome');
  assert.equal(packPlates(1300).tier.id, 'obsidian');
});

test('miroir : symétrique autour de la barre', () => {
  assert.equal(mirrorX(0.7, 1), 0.7);
  assert.equal(mirrorX(0.7, -1), -0.7);
});
