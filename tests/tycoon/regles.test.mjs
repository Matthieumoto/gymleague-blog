import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('T5 : mémoire de satisfaction et intention de renouvellement (exemples de la spécification)', async () => {
  const sat = await S('sim/satisfaction.js');
  let m = sat.nextMemory(70, 30); near(m, 56);
  m = sat.nextMemory(m, 30); near(m, 46.9);
  near(sat.renewalIntent(m, { motiveOpen: true }), 36.9);
  let k = sat.nextMemory(46.9, 95); near(k, 63.735);
  k = sat.nextMemory(k, 95); near(k, 74.67775);
  assert.equal(sat.renewalDecision(74.67775, 'moyen'), 'renew');
  assert.equal(sat.renewalDecision(36.9, 'fidele'), 'leave');
  assert.equal(sat.renewalDecision(60, 'fidele'), 'renew');
  assert.equal(sat.renewalDecision(60, 'moyen'), 'ask');
});

test('T5 : une patience de référence nulle est refusée, une attente plus longue baisse la note', async () => {
  const sat = await S('sim/satisfaction.js');
  const steps = [{ required: true, status: 'done' }];
  assert.throws(() => sat.visitScore({ steps, waitSec: 0, refSec: 0 }), RangeError);
  const court = sat.visitScore({ steps, waitSec: 30, refSec: 600 }).score;
  const long = sat.visitScore({ steps, waitSec: 500, refSec: 600 }).score;
  assert.ok(court > long);
  const manque = sat.visitScore({ steps: [{ required: true, status: 'missed' }], waitSec: 0, refSec: 600 });
  assert.ok(manque.score <= 45 && manque.capped);
});

async function clubAvecAbonne() {
  const st = await S('sim/state.js'); const c = await S('sim/contracts.js'); const vis = await S('sim/visits.js'); const day = await S('sim/day.js');
  const state = st.createState();
  const p = vis.makePerson({ id: 'x', name: 'Test', limitMin: 40, patienceMin: 8, refMin: 12, acceptAlt: true, rotate: false, budgetCents: 4500, fidelity: 'fidele', writes: false, steps: [{ need: 'bench', required: true }] });
  state.people.x = p;
  c.signContract(state, p);
  return { st, c, state, p, day };
}
const passerAuJour = (state, c, j) => { state.day = j; return c.processDue(state); };

test('T2 : un seul débit à J1, aucun avant J31, un seul à J31, puis J61 ; rejouer l’échéance ne débite pas deux fois', async () => {
  const { st, c, state } = await clubAvecAbonne();
  const sub = () => state.ledger.filter((e) => e.type === 'subscription');
  assert.equal(sub().length, 1);
  for (const j of [2, 12, 30]) { passerAuJour(state, c, j); assert.equal(sub().length, 1, `J${j}`); }
  passerAuJour(state, c, 31); assert.equal(sub().length, 2);
  passerAuJour(state, c, 31); passerAuJour(state, c, 31); assert.equal(sub().length, 2, 'même échéance rejouée');
  assert.equal(state.nextDueDay, 61);
  passerAuJour(state, c, 61); assert.equal(sub().length, 3);
  assert.equal(st.cashFromLedger(state), state.cashCents);
});

test('T2 : saut J12 → J42 → J72, une seule échéance par franchissement', async () => {
  const { c, state } = await clubAvecAbonne();
  const sub = () => state.ledger.filter((e) => e.type === 'subscription').length;
  passerAuJour(state, c, 12); assert.equal(sub(), 1);
  passerAuJour(state, c, 42); assert.equal(sub(), 2);
  passerAuJour(state, c, 72); assert.equal(sub(), 3);
});

test('T2 : une résiliation garde l’accès jusqu’à la fin de la période payée puis ne débite plus', async () => {
  const { c, state, p } = await clubAvecAbonne();
  assert.equal(c.requestCancellation(state, 'x').endsAfterDay, 30);
  state.day = 30; assert.equal(c.hasAccess(state, 'x'), true);
  passerAuJour(state, c, 31);
  assert.equal(state.contracts[p.contractId].status, 'ended');
  assert.equal(state.ledger.filter((e) => e.type === 'subscription').length, 1);
  passerAuJour(state, c, 61); assert.equal(state.ledger.filter((e) => e.type === 'subscription').length, 1);
  assert.equal(c.hasAccess(state, 'x'), false);
});

test('T2 : la première échéance annoncée au tableau est J31', async () => {
  const { state } = await clubAvecAbonne();
  assert.equal(state.nextDueDay, 31); assert.equal(state.activeMembers, 1);
});

test('T7 : refus de pose explicites (hors du local, superposition, porte, casiers, zone, accès)', async () => {
  const st = await S('sim/state.js'); const g = await S('sim/geometry.js');
  const state = st.createState();
  state.items.push({ id: 'i9', def: 'dumbbell_rack', stored: false, serviceable: true, x: 6, z: 6, rot: 0 });
  const refus = (def, x, z, rot) => g.validatePlacement(state, def, x, z, rot);
  assert.equal(refus('bench', 0.2, 5, 0).code, 'outside');
  assert.equal(refus('dumbbell_rack', 6.3, 6, 0).code, 'overlap');
  assert.equal(refus('bench', 6, 0.7, 0).code, 'door');
  assert.equal(refus('lockers', 8, 3, 0).code, 'wall');
  assert.equal(refus('bench', 6, 4.8, 0).code, 'zone_blocked', 'le support est à la place du client');
  assert.equal(refus('treadmill', 11.5, 5, 0).ok, true, 'contre le mur, rien n’est réservé sur le côté'); assert.equal(refus('treadmill', 10.75, 5, 3).code, 'zone_outside', 'l’avant contre le mur : pas de place pour courir');
  assert.equal(refus('bench', 6, 9.3, 0).ok, false);
  for (const r of [refus('bench', 0.2, 5, 0), refus('lockers', 8, 3, 0)]) assert.ok(r.message.length > 10);
  assert.equal(refus('bench', 9, 4, 0).ok, true);
});

test('T7 : une pose refusée ne change ni le stock ni la caisse ; annuler rend l’objet une seule fois', async () => {
  const st = await S('sim/state.js');
  const state = st.createState(); state.quests.flags.tutorialShop = 'all';
  st.buyOffer(state, 'wc_kit');
  const cash = state.cashCents; const inv = state.inventory.length;
  const r = st.placeItem(state, { uid: state.inventory[0].uid, x: 0.2, z: 0.2, rot: 0 });
  assert.equal(r.ok, false); assert.equal(state.inventory.length, inv); assert.equal(state.cashCents, cash);
  const ok = st.placeItem(state, { uid: state.inventory[0].uid, x: 8, z: 8, rot: 0 });
  assert.equal(ok.ok, true); assert.equal(state.inventory.length, 0);
  st.pickUpItem(state, ok.item.id); st.pickUpItem(state, ok.item.id);
  assert.equal(state.inventory.length, 1, 'l’objet revient une fois');
  assert.equal(state.cashCents, cash);
});
