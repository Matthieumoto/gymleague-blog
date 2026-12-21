import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const C = () => S('fp/cues.js');

test('signaux : premier relevé sans clochette pour les clients déjà au comptoir, mais un appel en cours sonne', async () => {
  const { cueSnapshot, cuesBetween } = await C();
  const a = cueSnapshot({ counterIds: ['v2', 'v1'], ringingId: null });
  assert.deepEqual([...a.counter], ['v1', 'v2']);
  assert.ok(Object.isFrozen(a));
  assert.deepEqual(cuesBetween(null, a), []);
  assert.deepEqual(cuesBetween(null, cueSnapshot({ counterIds: [], ringingId: 'c1' })), [{ cue: 'ring', id: 'c1' }]);
});

test('signaux : une clochette par client qui arrive au comptoir, rien quand il repart', async () => {
  const { cueSnapshot, cuesBetween } = await C();
  const a = cueSnapshot({ counterIds: ['v1'] });
  const b = cueSnapshot({ counterIds: ['v1', 'v3', 'v4'] });
  assert.deepEqual(cuesBetween(a, b), [{ cue: 'bell', id: 'v3' }, { cue: 'bell', id: 'v4' }]);
  assert.deepEqual(cuesBetween(b, a), []);
  assert.deepEqual(cuesBetween(a, a), []);
});

test('signaux : la sonnerie commence avec l’appel et s’arrête quand on décroche ; un nouvel appel relance', async () => {
  const { cueSnapshot, cuesBetween } = await C();
  const idle = cueSnapshot({});
  const r1 = cueSnapshot({ ringingId: 'c1' });
  const r2 = cueSnapshot({ ringingId: 'c2' });
  assert.deepEqual(cuesBetween(idle, r1), [{ cue: 'ring', id: 'c1' }]);
  assert.deepEqual(cuesBetween(r1, r1), []);
  assert.deepEqual(cuesBetween(r1, idle), [{ cue: 'ringStop', id: 'c1' }]);
  assert.deepEqual(cuesBetween(r1, r2), [{ cue: 'ringStop', id: 'c1' }, { cue: 'ring', id: 'c2' }]);
});

test('signaux : tiroir-caisse à chaque encaissement de la simulation (évènements existants)', async () => {
  const { cueSnapshot, cuesBetween, TILL_EVENTS } = await C();
  assert.deepEqual([...TILL_EVENTS], ['PaymentCaptured', 'SubscriptionRenewed']);
  const s = cueSnapshot({});
  const events = [{ type: 'PaymentCaptured', id: 7 }, { type: 'ThoughtCreated', id: 8 }, { type: 'SubscriptionRenewed', id: 9 }];
  assert.deepEqual(cuesBetween(s, s, events), [{ cue: 'till', id: 7 }, { cue: 'till', id: 9 }]);
  assert.deepEqual(cuesBetween(s, s, null), []);
});

test('sonnerie : jouée tant qu’un appel sonne, suspendue quand le jeu est suspendu (pause, voile), reprise ensuite', async () => {
  const { ringAction } = await C();
  assert.equal(ringAction(false, { ringing: 'c1', quiet: false }), 'start');
  assert.equal(ringAction(true, { ringing: 'c1', quiet: false }), null, 'déjà en cours');
  assert.equal(ringAction(true, { ringing: 'c1', quiet: true }), 'stop', 'menu pause : la sonnerie se tait');
  assert.equal(ringAction(false, { ringing: 'c1', quiet: true }), null, 'toujours en pause : rien');
  assert.equal(ringAction(false, { ringing: 'c1', quiet: false }), 'start', 'reprise : l’appel sonne encore');
  assert.equal(ringAction(true, { ringing: null, quiet: false }), 'stop', 'on a décroché');
  assert.equal(ringAction(false, {}), null);
});
