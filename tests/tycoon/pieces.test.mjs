// Pièces reconnues (sim/rooms.js) : elles naissent d'une porte fermée, prennent le nom de leur contenu et s'en vont avec un mur.
import test from 'node:test'; import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
const { roomsOf, kindOf } = await S('sim/rooms.js');
const murs = (porte = true) => [1, 2, 3, 4, 5, 6].map((z) => [1, 12, z, 0]).concat(porte ? [[1, 12, 7, 1]] : []); const salle = (m, ...defs) => ({ terrain: { v: 1, lots: ['d1'], murs: m }, items: defs.map((def, i) => ({ id: `i${i}`, def, x: 13.5 + i, z: 4.5, rot: 0, stored: false })) });
test('pièces : aucune sans mur, une avec une porte, plus rien si un mur s’ouvre', () => {
  assert.deepEqual(roomsOf({ items: [] }), []); assert.deepEqual(roomsOf(salle(murs(false))), []); const [r, ...reste] = roomsOf(salle(murs())); assert.equal(reste.length, 0); assert.equal(r.area, 120); assert.equal(r.kind, 'empty'); assert.ok(r.x > 17 && r.x < 19 && r.z > 4 && r.z < 6);
  assert.equal(roomsOf(salle(murs().slice(1))).length, 0);
});
test('noms : vestiaire, cardio, musculation, toilettes ; un carton en réserve ne compte pas', () => {
  const nom = (...d) => roomsOf(salle(murs(), ...d))[0].name; assert.equal(nom('lockers', 'wait_bench'), 'Vestiaire'); assert.equal(nom('treadmill', 'bike_upright', 'bench'), 'Salle cardio'); assert.equal(nom('bench', 'dumbbell_rack', 'plant'), 'Salle de musculation'); assert.equal(nom('wc'), 'Toilettes'); assert.equal(nom('plant'), 'Pièce'); assert.equal(kindOf(['treadmill']), 'room');
  const s = salle(murs(), 'lockers', 'wait_bench'); s.items[1].stored = true; assert.equal(roomsOf(s)[0].name, 'Pièce');
});
