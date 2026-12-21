// Non-régression des corrections de la simulation : revente, pannes, renouvellement à demander, WC fermés, rangement, essai.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, scene, firstEvening, etatApresQ03, clubEquipe } from './helpers.mjs';

const LK = ['lockers', 11.75, 5, 1];
const banc = (id, extra = {}) => ({ id, steps: [{ need: 'bench', min: 12, required: true }], ...extra });

// --- Contrat §4 : revente ---------------------------------------------------------
test('§4 revente : vendre le banc i1 retire ce banc, ne touche pas au stock, écrit def', async () => {
  const st = await S('sim/state.js');
  const state = st.createState(); state.quests.flags.tutorialShop = 'all';
  for (const o of ['bench_kit', 'lot_force', 'lockers_mod']) assert.ok(st.buyOffer(state, o).ok);
  assert.ok(st.placeItem(state, { itemId: 'i1', x: 3, z: 5, rot: 0 }).ok);
  const stock = JSON.stringify(state.inventory); const cash = state.cashCents;
  const r = st.sellItem(state, 'i1');
  assert.equal(r.ok, true);
  assert.equal(state.items.some((i) => i.id === 'i1'), false, 'le banc vendu n’est plus au club');
  assert.equal(JSON.stringify(state.inventory), stock, 'aucun objet sans rapport ne quitte le stock');
  assert.equal(state.cashCents, cash + 6000);
  const e = state.ledger.at(-1);
  assert.deepEqual([e.type, e.def, e.cents, e.id], ['resale', 'bench', 6000, 'resale:i1']);
  assert.equal(st.cashFromLedger(state), state.cashCents);
  assert.equal(st.sellItem(state, 'i1').ok, false, 'un objet ne se vend qu’une fois');
});

test('§4 revente : un objet posé se vend à sa valeur, avec def ; une démonstration fournisseur ne se revend pas', async () => {
  const st = await S('sim/state.js');
  const state = st.createState(); state.quests.flags.tutorialShop = 'all'; state.flags.catalogOpen = true; state.cashCents = 0;
  state.ledger = []; st.addEntry(state, { type: 'opening_float', cents: 10000, ref: 'fund' });
  assert.ok(st.buyOffer(state, 'treadmill_demo').ok);
  assert.ok(st.buyOffer(state, 'lot_force').ok);
  const tapis = st.placeItem(state, { uid: state.inventory.find((i) => i.def === 'treadmill').uid, x: 9.5, z: 8, rot: 0 });
  const rack = st.placeItem(state, { uid: state.inventory.find((i) => i.def === 'dumbbell_rack').uid, x: 8, z: 4, rot: 0 });
  assert.ok(tapis.ok && rack.ok);
  assert.equal(st.sellItem(state, tapis.item.id).ok, false);
  assert.ok(state.items.some((i) => i.id === tapis.item.id), 'le tapis de démonstration reste en place');
  const r = st.sellItem(state, rack.item.id);
  assert.deepEqual([r.ok, r.cents], [true, 3500]);
  assert.deepEqual([state.ledger.at(-1).def, state.ledger.at(-1).ref], ['dumbbell_rack', rack.item.id]);
  assert.equal(st.cashFromLedger(state), state.cashCents);
});

test('§4 : racheter le kit du banc sans châssis à remettre en service est refusé (aucun plantage, aucun débit)', async () => {
  const st = await S('sim/state.js');
  const state = st.createState(); state.quests.flags.tutorialShop = 'all';
  assert.ok(st.buyOffer(state, 'bench_kit').ok);
  assert.ok(st.placeItem(state, { itemId: 'i1', x: 3, z: 5, rot: 0 }).ok);
  assert.ok(st.sellItem(state, 'i1').ok);
  const cash = state.cashCents;
  const r = st.buyOffer(state, 'bench_kit');
  assert.equal(r.ok, false); assert.ok(r.message.length > 10);
  assert.equal(state.cashCents, cash);
});

test('§4 démonstration : posée, rangée puis reposée, elle reste une démonstration : jamais revendue, reprise à la clôture', async () => {
  const g = await etatApresQ03();
  assert.ok(g.buy('bench_2').ok, 'caisse sous 160 € : la démonstration devient possible');
  assert.ok(g.buy('treadmill_demo').ok);
  const pose = () => g.place({ uid: g.state.inventory.find((i) => i.def === 'treadmill').uid, x: 9.5, z: 8, rot: 0 });
  const tapis = () => g.state.items.find((i) => i.def === 'treadmill');
  assert.ok(pose().ok);
  assert.ok(g.pickUp(tapis().id).ok);
  assert.equal(g.state.inventory.find((i) => i.def === 'treadmill').demo, true, 'rangée : toujours une démonstration');
  assert.ok(pose().ok);
  assert.equal(tapis().demo, true, 'reposée : toujours une démonstration');
  const cash = g.state.cashCents;
  assert.equal(g.sell(tapis().id).ok, false, 'jamais revendue');
  assert.equal(g.state.cashCents, cash);
  assert.equal(g.devSkipTo(2).ok, true, 'clôture puis jour suivant');
  assert.equal([...g.state.items, ...g.state.inventory].some((i) => i.def === 'treadmill'), false, 'reprise à la clôture');
  assert.equal(g.state.ledger.some((e) => e.type === 'resale' && e.def === 'treadmill'), false);
  assert.ok(g.cashCheck());
});

// Ancienne sauvegarde : tapis de démonstration rangé avant le correctif, sans drapeau demo (seule son offre le désigne).
async function demoSansDrapeau() {
  const g = await etatApresQ03();
  assert.ok(g.buy('bench_2').ok); assert.ok(g.buy('treadmill_demo').ok);
  assert.ok(g.place({ uid: g.state.inventory.find((i) => i.def === 'treadmill').uid, x: 9.5, z: 8, rot: 0 }).ok);
  const tapis = g.state.items.find((i) => i.def === 'treadmill');
  delete tapis.demo;
  return { g, tapis };
}

test('§4 démonstration sans drapeau (ancienne sauvegarde) : jamais revendue, reprise à la clôture', async () => {
  const st = await S('sim/state.js');
  const { g, tapis } = await demoSansDrapeau();
  assert.equal(tapis.offer, 'treadmill_demo');
  const cash = g.state.cashCents;
  assert.equal(st.sellItem(g.state, tapis.id).ok, false, 'l’offre suffit à refuser la revente');
  assert.equal(g.state.cashCents, cash);
  assert.ok(st.pickUpItem(g.state, tapis.id).ok);
  assert.equal(g.state.inventory.find((i) => i.def === 'treadmill').demo, true, 'rangée : marquée démonstration');
  delete g.state.inventory.find((i) => i.def === 'treadmill').demo;
  g.devSkipTo(2);
  assert.equal(g.state.day, 2);
  assert.equal([...g.state.items, ...g.state.inventory, ...g.state.orders].some((i) => i.offer === 'treadmill_demo'), false, 'reprise par nextDay même sans drapeau');
  assert.ok(g.cashCheck());
});

test('§4 démonstration sans drapeau : normalisée au chargement (demo: true) le jour de l’achat, reprise au chargement si sa clôture est passée', async () => {
  const { Game } = await S('game.js');
  const { g } = await demoSansDrapeau();
  const s = JSON.parse(g.serialize());
  const r = Game.restore(JSON.stringify(s), { dev: true });
  const t = r.state.items.find((i) => i.def === 'treadmill');
  assert.equal(t.demo, true, 'offre treadmill_demo ⇒ demo: true');
  assert.equal(r.sell(t.id).ok, false);
  // Sauvegarde abîmée par l'ancien défaut : le tapis a survécu à la clôture (jour suivant, achat d'un jour passé).
  const vieux = JSON.parse(g.serialize());
  vieux.day = 2; vieux.closedDays = [1];
  const r2 = Game.restore(JSON.stringify(vieux), { dev: true });
  assert.equal([...r2.state.items, ...r2.state.inventory].some((i) => i.def === 'treadmill'), false, 'contrat §4 règle 15 : la démonstration n’existe que le jour de son achat');
  assert.ok(r2.state.items.some((i) => i.def === 'bench'), 'rien d’autre ne bouge');
});

// --- (a) pannes ----------------------------------------------------------------------
test('(a) pannes désactivées par défaut : une machine usée à fond reste en service, aucune panne en 91 jours', async () => {
  const sc = await scene({ items: [LK, ['bench', 3, 5, 0]], people: [banc('a'), banc('b', { arriveIn: 1500 })] });
  const b = sc.state.items.find((i) => i.def === 'bench'); b.wear = 0.999;
  sc.run(2600); // b arrive à 1500 s ; avec la marche réaliste (0,23 m/s de jeu), sa séance finit vers 2314 s
  assert.equal(sc.visitOf('a').steps[0].status, 'done', 'une séance s’est terminée sur ce banc');
  assert.equal(b.wear, 1, 'l’usure a atteint le seuil de panne (CFG.breakAtWear)');
  assert.equal(b.status, 'ok');
  assert.equal(sc.state.eventsLog.some((e) => e.type === 'ItemBroken'), false);
  assert.equal(sc.visitOf('b').steps[0].status, 'done', 'le suivant s’entraîne normalement');
  const g = await clubEquipe();
  g.devSkipTo(91);
  assert.equal(g.state.eventsLog.some((e) => e.type === 'ItemBroken' || e.type === 'ItemRepaired'), false);
  assert.ok(g.state.items.every((i) => i.status === 'ok'));
});

test('(a) pannes désactivées : une machine restée en panne dans une sauvegarde est remise en service au chargement', async () => {
  const { Game } = await S('game.js');
  const g = await clubEquipe(); g.devSkipTo(2);
  const s = JSON.parse(g.serialize());
  Object.assign(s.items.find((i) => i.def === 'bench'), { status: 'broken', wear: 1 });
  const r = Game.restore(JSON.stringify(s), { dev: true });
  const b = r.state.items.find((i) => i.def === 'bench');
  assert.deepEqual([b.status, b.wear], ['ok', 0]);
  s.flags.breakdowns = true;
  const actives = Game.restore(JSON.stringify(s), { dev: true });
  assert.equal(actives.state.items.find((i) => i.def === 'bench').status, 'broken', 'règle activée : la panne reste');
});

test('(a) panne (règle activée) : une machine usée à fond tombe en panne à la fin de la séance ; le suivant voit BROKEN ; réparer la remet en service', async () => {
  const sc = await scene({ items: [LK, ['bench', 3, 5, 0]], people: [banc('a'), banc('b', { arriveIn: 1500 })] });
  sc.state.flags.breakdowns = true;
  const b = sc.state.items.find((i) => i.def === 'bench'); b.wear = 0.999;
  sc.run(1400);
  assert.equal(sc.visitOf('a').steps[0].status, 'done', 'la séance en cours se termine');
  assert.equal(b.status, 'broken');
  assert.ok(sc.state.eventsLog.some((e) => e.type === 'ItemBroken' && e.item === b.id));
  sc.run(900);
  assert.equal(sc.visitOf('b').steps[0].cause, 'BROKEN');
  const st = await S('sim/state.js');
  const r = st.repairItem(sc.state, b.id);
  assert.equal(r.ok, true); assert.equal(b.status, 'ok'); assert.equal(b.wear, 0);
  assert.equal(st.repairItem(sc.state, b.id).ok, false, 'rien à réparer');
});

test('(a) panne : aucune machine ne tombe en panne pendant la première soirée', async () => {
  const { state } = await firstEvening();
  assert.ok(state.items.every((i) => i.status === 'ok' && i.wear < 0.05), JSON.stringify(state.items.map((i) => [i.def, i.wear, i.status])));
  const g = await etatApresQ03();
  assert.equal(g.repair('i1').ok, false);
});

// --- (b) renouvellement « à demander » --------------------------------------------
async function abonneHesitant() {
  const st = await S('sim/state.js'); const c = await S('sim/contracts.js'); const vis = await S('sim/visits.js');
  const state = st.createState();
  const p = vis.makePerson({ id: 'x', name: 'Test', limitMin: 40, patienceMin: 8, refMin: 12, acceptAlt: true, rotate: false, budgetCents: 4500, fidelity: 'moyen', writes: false, steps: [{ need: 'bench', required: true }] });
  state.people.x = p; c.signContract(state, p);
  p.memory = 60;    // intention 60 : entre askAt (50) et keepAt (70), fidélité moyenne → « à demander »
  return { st, c, state, p, contrat: state.contracts[p.contractId] };
}
const departs = (state) => state.eventsLog.filter((e) => e.type === 'SubscriptionCancelled').length;

test('(b) renouvellement « à demander » : ni départ ni débit à l’échéance, l’accès s’arrête, départ seulement sans réponse après le délai', async () => {
  const { state, c, contrat, p } = await abonneHesitant();
  state.day = 31;
  const out = c.processDue(state);
  assert.deepEqual(out.map((o) => o.result), ['ask']);
  assert.equal(contrat.status, 'ask'); assert.notEqual(p.status, 'former');
  assert.equal(departs(state), 0, 'pas compté comme un départ');
  assert.equal(state.ledger.filter((e) => e.type === 'subscription').length, 1, 'aucun débit sans accord');
  assert.equal(c.hasAccess(state, 'x'), false);
  state.day = 33; c.processDue(state);
  assert.equal(contrat.status, 'ask', 'toujours en attente pendant le délai de grâce');
  state.day = 34; const fin = c.processDue(state);
  assert.equal(contrat.status, 'ended'); assert.equal(departs(state), 1);
  assert.deepEqual(fin.map((o) => [o.result, o.reason]), [['left', 'no_answer']]);
});

test('(b) renouvellement « à demander » : la façade liste les membres qui hésitent, avec le dernier jour pour répondre', async () => {
  const { Game } = await S('game.js');
  const { state, c, contrat } = await abonneHesitant();
  const g = new Game(state);
  assert.deepEqual(g.pendingRenewals(), []);
  state.day = 31; c.processDue(state);
  assert.deepEqual(g.pendingRenewals(), [{ contractId: contrat.id, personId: 'x', name: 'Test', lastDay: 33 }]);
  const r = g.answerRenewal(contrat.id, 'renew');
  assert.equal(r.ok, true);
  assert.deepEqual(g.pendingRenewals(), []);
  assert.ok(g.cashCheck());
});

test('(b) renouvellement « à demander » : le joueur obtient le renouvellement (un débit, accès rendu) ou accepte le départ', async () => {
  let { state, c, contrat, st } = await abonneHesitant();
  state.day = 31; c.processDue(state); state.day = 32;
  const r = c.resolveRenewal(state, contrat.id, 'renew');
  assert.equal(r.ok, true);
  assert.equal(contrat.status, 'active');
  assert.deepEqual(state.ledger.filter((e) => e.type === 'subscription').map((e) => [e.period, e.cents]), [[0, 4200], [1, 4200]]);
  assert.equal(c.hasAccess(state, 'x'), true); assert.equal(state.nextDueDay, 61);
  assert.equal(c.resolveRenewal(state, contrat.id, 'renew').ok, false, 'rejouer ne débite pas deux fois');
  assert.equal(st.cashFromLedger(state), state.cashCents);
  ({ state, c, contrat } = await abonneHesitant());
  state.day = 31; c.processDue(state);
  assert.equal(c.resolveRenewal(state, contrat.id, 'release').ok, true);
  assert.equal(contrat.status, 'ended'); assert.equal(departs(state), 1);
  assert.equal(c.resolveRenewal(state, contrat.id, 'autre').ok, false);
});

// --- (c) WC fermés ---------------------------------------------------------------
const membre = (id) => ({ id, steps: [{ need: 'dumbbells', min: 10, required: true }] });
async function passageAuxWc(etat) {
  const sc = await scene({ items: [LK, ['dumbbell_rack', 8, 6, 0], ['wc', 1.5, 8, 0]], people: [membre('a')] });
  Object.assign(sc.state.items.find((i) => i.def === 'wc'), etat);
  sc.run(400);
  const v = sc.visitOf('a');
  return { v, pensees: sc.state.thoughts.filter((t) => t.visitId === v.id).map((t) => t.cause), evts: v.timeline.map((e) => e.ev) };
}

test('(c) WC : une cabine fermée n’est pas utilisée, le visiteur le remarque ; ouverte et propre, rien ne change', async () => {
  const ferme = await passageAuxWc({ closed: true });
  assert.ok(ferme.evts.includes('wc_closed'));
  assert.ok(ferme.pensees.includes('WC_CLOSED'));
  assert.ok(ferme.v.service < 0.8);
  const ouvert = await passageAuxWc({ closed: false });
  assert.equal(ouvert.evts.includes('wc_closed'), false);
  assert.equal(ouvert.v.service, 0.8);
  assert.deepEqual(ouvert.pensees.filter((c) => c.startsWith('WC')), []);
});

test('(c) WC : une fuite laissée ouverte salit le passage ; nettoyer la fuite la fait disparaître', async () => {
  const fuite = await passageAuxWc({ closed: false, leak: true, dirt: 1 });
  assert.ok(fuite.evts.includes('wc_leak'));
  assert.ok(fuite.pensees.includes('WC_LEAK'));
  assert.ok(fuite.v.cleanSamples.includes(0));
  const it = await S('sim/interactions.js');
  const g = await etatApresQ03();
  g.state.t = 18 * 3600 + 26 * 60; it.scriptedEvents(g.state);
  const wc = g.state.items.find((i) => i.def === 'wc');
  assert.equal(wc.leak, true);
  for (const id of ['leak_close', 'leak_clean', 'leak_open']) assert.ok(g.interact(id).ok, id);
  assert.equal(wc.leak, false); assert.equal(wc.closed, false);
});

// --- (d) ranger une machine occupée -------------------------------------------------
test('(d) pickUpItem refuse de ranger une machine pendant qu’on s’en sert (état « use »)', async () => {
  const sc = await scene({ items: [LK, ['bench', 3, 5, 0]], people: [banc('a')] });
  for (let i = 0; i < 600 && sc.visitOf('a')?.state !== 'use'; i += 1) sc.run(1);
  const v = sc.visitOf('a');
  assert.equal(v.state, 'use');
  const st = await S('sim/state.js');
  const r = st.pickUpItem(sc.state, v.stationId);
  assert.equal(r.ok, false); assert.match(r.message, /sert/);
  assert.ok(sc.state.items.some((i) => i.id === v.stationId && !i.stored));
  assert.equal(st.sellItem(sc.state, v.stationId).ok, false, 'ni la revendre');
});

// --- (e) essai proposé à un client qui revient ----------------------------------------
test('(e) comptoir : « Proposer un essai » n’est pas proposé à un client qui revient (counter_return)', async () => {
  const st = await S('sim/state.js'); const vis = await S('sim/visits.js'); const ctr = await S('sim/counter.js'); const { SCRIPTED } = await S('data/people.js');
  const state = st.createState();
  const p = vis.makePerson(SCRIPTED[0]); state.people[p.id] = p;
  const v = vis.spawnVisit(state, p);
  v.state = 'counter_wait'; state.queue.push(v.id);
  assert.equal(ctr.counterInfo(state, v.id).trialPossible, true);
  v.state = 'counter_return';
  const info = ctr.counterInfo(state, v.id);
  assert.equal(info.returning, true);
  assert.equal(info.trialPossible, false);
  assert.equal(ctr.serve(state, v.id, { type: 'trial' }).ok, false);
});
