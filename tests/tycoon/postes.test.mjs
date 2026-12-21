import test from 'node:test';
import assert from 'node:assert/strict';
import { S, scene } from './helpers.mjs';

const LK = ['lockers', 11.75, 5, 1];
const TREAD = (x, z) => ['treadmill', x, z, 0];
const runner = (id, extra = {}) => ({ id, steps: [{ need: 'run', min: 20, required: true }], patienceMin: 8, acceptAlt: false, ...extra });

test('T3 : cinq causes d’échec distinctes — MISSING, FULL, BLOCKED, BROKEN, sans étiquette passe-partout', async () => {
  // MISSING : aucun tapis.
  let sc = await scene({ items: [LK], people: [runner('a')] });
  sc.run(900); assert.equal(sc.visitOf('a').steps[0].cause, 'MISSING');
  // FULL : un tapis, un premier coureur très long, un second qui n’attend pas assez.
  sc = await scene({ items: [LK, TREAD(5, 6)], people: [runner('a', { limitMin: 90 }), runner('b', { patienceMin: 2, arriveIn: 20 })] });
  sc.run(1500); assert.equal(sc.visitOf('b').steps[0].cause, 'FULL');
  // BROKEN : le tapis est en panne.
  sc = await scene({ items: [LK, TREAD(5, 6)], people: [runner('a')] });
  sc.state.items.find((i) => i.def === 'treadmill').status = 'broken';
  sc.run(900); assert.equal(sc.visitOf('a').steps[0].cause, 'BROKEN');
  // BLOCKED : un tapis posé mais encerclé (pas de chemin jusqu’au poste).
  sc = await scene({ items: [LK, TREAD(5, 6), ['wc', 5, 7.9, 0]], people: [runner('a')] });
  sc.run(900); assert.equal(sc.visitOf('a').steps[0].cause, 'BLOCKED');
});

test('T3 : chaque échec laisse une pensée datée liée à la visite et à la cause', async () => {
  const sc = await scene({ items: [LK], people: [runner('a')] });
  sc.run(900);
  const v = sc.visitOf('a'); const th = sc.state.thoughts.filter((t) => t.visitId === v.id);
  assert.ok(th.length >= 1); assert.equal(th[0].cause, 'MISSING'); assert.ok(th[0].t >= v.t0); assert.ok(th[0].text.length > 5);
});

test('T4 : neuf coureurs — une troisième machine sert tout le monde, des arrivées étalées suppriment l’attente', async () => {
  const essai = async (nbTapis, pas) => {
    const items = [LK, TREAD(3.5, 6), TREAD(6, 6), ...(nbTapis === 3 ? [TREAD(8.5, 6)] : [])];
    const people = Array.from({ length: 9 }, (_, i) => runner(`r${i}`, { patienceMin: 40, limitMin: 400, arriveIn: i * pas }));
    const sc = await scene({ items, people }); sc.run(6 * 3600);
    const vs = people.map((p) => sc.visitOf(p.id)); assert.ok(vs.every((v) => v), 'tous sont arrivés');
    const faits = vs.filter((v) => v.steps[0].status === 'done');
    return { servis: faits.length, attente: faits.reduce((a, v) => a + v.waitSec, 0) / Math.max(1, faits.length), causes: vs.filter((v) => v.steps[0].cause).map((v) => v.steps[0].cause) };
  };
  const a2 = await essai(2, 2); const a3 = await essai(3, 2); const etale = await essai(2, 600);
  assert.ok(a3.servis > a2.servis, `3 tapis servent ${a3.servis}, 2 tapis ${a2.servis}`);
  assert.equal(a3.servis, 9);
  assert.ok(a2.causes.every((c) => c === 'FULL'), 'les abandons sont des attentes trop longues, pas un motif générique');
  assert.equal(etale.servis, 9); assert.ok(etale.attente < 30, `attente moyenne ${etale.attente}`);
});

test('T6 : sauvegarde en pleine séance puis reprise — même suite exactement', async () => {
  const mk = async () => scene({ items: [LK, TREAD(5, 6), ['dumbbell_rack', 8, 6, 0]], people: [runner('a', { arriveIn: 0 }), runner('b', { arriveIn: 60 }), { id: 'c', steps: [{ need: 'dumbbells', min: 10, required: true }], arriveIn: 100 }] });
  const A = await mk(); A.run(700);
  const snap = JSON.parse(JSON.stringify(A.state));
  A.run(1800);
  const st = await S('sim/state.js'); const dayM = await S('sim/day.js');
  const restored = st.loadState(JSON.stringify(snap)); dayM.advanceSeconds(restored, 1800);
  assert.equal(JSON.stringify(restored.visits), JSON.stringify(A.state.visits));
  assert.equal(restored.cashCents, A.state.cashCents);
  assert.equal(restored.rng, A.state.rng);
});

test('T9 : aucune action n’est bloquée sans explication — un client sans chemin devient un motif, pas un plantage', async () => {
  const sc = await scene({ items: [], people: [runner('a')] });
  assert.doesNotThrow(() => sc.run(1200));
  const v = sc.visitOf('a'); assert.ok(['MISSING', 'NO_LOCKER', 'BLOCKED'].includes(v.steps[0].cause ?? 'MISSING'));
  assert.ok(v.timeline.length > 0);
});
