// Clients (étape 8) : vraie file au comptoir, position du pas précédent et cap pour l'interpolation, vitesse de marche.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

// Trois prospects (sans abonnement) qui arrivent ensemble devant un club vide.
async function troisProspects({ fpWalk = false } = {}) {
  const st = await S('sim/state.js'); const vis = await S('sim/visits.js'); const { CFG } = await S('data/config.js');
  vis.resetPathCache();
  const state = st.createState({ seed: 4 });
  state.day = 2; state.phase = 'open'; state.t = CFG.open.dayStart; state.flags.fpWalk = fpWalk;
  const visits = ['a', 'b', 'c'].map((id) => {
    const p = vis.makePerson({ id, name: id.toUpperCase(), limitMin: 60, patienceMin: 8, acceptAlt: true, rotate: false, budgetCents: 4500, fidelity: 'moyen', steps: [{ need: 'bench', min: 12, required: true }] });
    state.people[id] = p;
    return vis.spawnVisit(state, p);
  });
  return { state, vis, visits, run: (n) => { for (let i = 0; i < n; i += 1) { state.t += 1; vis.stepAll(state, 1); } } };
}
const waiting = (state) => state.queue.map((id) => state.visitors[id]).filter((v) => v?.state === 'counter_wait');

test('file : chacun a sa place derrière le précédent, dans l’ordre de state.queue, places distinctes', async () => {
  const g = await S('sim/geometry.js');
  const { state, run } = await troisProspects();
  run(120);
  const q = waiting(state);
  assert.equal(q.length, 3, 'les trois attendent');
  q.forEach((v, i) => { const s = g.queueSpot(i); assert.ok(Math.hypot(v.x - s.x, v.z - s.z) < 0.05, `${v.id} à la place ${i} (${v.x}, ${v.z})`); });
});

test('file : servir le premier fait avancer les autres, sans changer qui est servi ensuite', async () => {
  const g = await S('sim/geometry.js'); const ctr = await S('sim/counter.js'); const vis = await S('sim/visits.js');
  const { state, run } = await troisProspects();
  run(120);
  const order = state.queue.slice();
  assert.equal(ctr.serve(state, order[0], { type: 'trial' }).ok, true);
  run(30);
  assert.deepEqual(vis.visitorsAtCounter(state).map((v) => v.id), order.slice(1), 'même ordre');
  waiting(state).forEach((v, i) => { const s = g.queueSpot(i); assert.ok(Math.hypot(v.x - s.x, v.z - s.z) < 0.05, `${v.id} avancé à la place ${i}`); });
});

test('file : un client seul se place exactement au comptoir, comme avant', async () => {
  const g = await S('sim/geometry.js'); const vis = await S('sim/visits.js'); const st = await S('sim/state.js'); const { CFG } = await S('data/config.js');
  vis.resetPathCache();
  const state = st.createState({ seed: 4 }); state.day = 2; state.phase = 'open'; state.t = CFG.open.dayStart;
  const p = vis.makePerson({ id: 'solo', name: 'Solo', limitMin: 60, patienceMin: 8, acceptAlt: true, rotate: false, budgetCents: 4500, fidelity: 'moyen', steps: [{ need: 'bench', min: 12 }] });
  state.people.solo = p; const v = vis.spawnVisit(state, p);
  for (let i = 0; i < 120; i += 1) vis.stepAll(state, 1);
  assert.equal(v.state, 'counter_wait');
  assert.deepEqual([v.x, v.z], [g.COUNTER_QUEUE.x, g.COUNTER_QUEUE.z]);
});

test('interpolation : position du pas précédent et cap dans le sens de la marche, hors sauvegarde', async () => {
  const { state, visits, run } = await troisProspects();
  run(3);
  const v = visits[0];
  assert.ok(Number.isFinite(v.px) && Number.isFinite(v.pz), 'position précédente');
  const dx = v.x - v.px; const dz = v.z - v.pz;
  assert.ok(Math.hypot(dx, dz) > 0, 'il marche');
  assert.ok(Math.abs(v.heading - Math.atan2(dx, dz)) < 1e-9, 'cap = direction de la marche');
  const json = JSON.parse(JSON.stringify(state.visitors[v.id]));
  for (const k of ['px', 'pz', 'heading']) assert.equal(k in json, false, `${k} hors sauvegarde`);
  const vis = await S('sim/visits.js');
  const m = vis.motionOf({ x: 1, z: 2 });
  assert.deepEqual(m, { x: 1, z: 2, px: 1, pz: 2, heading: 0 }, 'visiteur rechargé : pas de mouvement inventé');
});

test('vitesse de marche : ancienne valeur par défaut, 0,23 m par seconde de jeu avec l’option', async () => {
  const vis = await S('sim/visits.js'); const { CFG } = await S('data/config.js');
  assert.equal(CFG.walkSpeedFp, 0.23);
  assert.equal(vis.walkSpeed({ flags: {} }), CFG.fpWalk ? CFG.walkSpeedFp : CFG.walkSpeed);
  assert.equal(vis.walkSpeed({ flags: { fpWalk: true } }), 0.23);
  assert.equal(vis.walkSpeed({ flags: { fpWalk: false } }), CFG.walkSpeed);
  const { visits, run } = await troisProspects({ fpWalk: true });
  const v = visits[0]; const x0 = v.x; const z0 = v.z;
  run(10);
  assert.ok(Math.abs(Math.hypot(v.x - x0, v.z - z0) - 2.3) < 0.15, `≈ 2,3 m en 10 s (${Math.hypot(v.x - x0, v.z - z0)})`);
});
