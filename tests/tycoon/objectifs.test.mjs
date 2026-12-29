// Objectifs sans fin (sim/goals.js) : après Q08, toujours trois objectifs faisables et un prochain achat, sans rien changer à la partie des clients.
import test from 'node:test'; import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs'; import { acheter, refus } from './helpers/allegee.mjs';
const [{ Game }, { nextBuy, updateGoals, titleOf, firstSpot, MEASURES }, { GOALS, SLOTS, STEP }] = await Promise.all(['game.js', 'sim/goals.js', 'data/goals.js'].map(S));
const finie = async (seed) => { const g = await clubEquipe({ seed }); g.state.flags.catalogOpen = true; g.state.quests.done.Q08 = g.state.day; g.state.quests.active = []; g.run(() => ({ ok: true })); return g; };
const verifier = (g, ou) => {
  const b = g.board(); assert.equal(b.goals.length, 3, ou); assert.equal(new Set(b.goals.map((x) => x.id)).size, 3, `${ou} : trois objectifs différents`);
  for (const [i, x] of g.state.quests.sansFin.actifs.entries()) { assert.ok(MEASURES[x.m].can(g.state, x.x), `${ou} : ${x.m} faisable`); assert.ok(b.goals[i].done < b.goals[i].total, `${ou} : ${x.m} pas déjà fini`); assert.ok(!/undefined|NaN|\{/.test(b.goals[i].text), b.goals[i].text); }
  assert.ok(['buy', 'place', 'full'].includes(b.next.kind), ou); return b;
};
test('avant la fin de Q08, rien n’apparaît', async () => { const g = await clubEquipe({ seed: 3 }); assert.equal(g.board(), null); assert.equal(g.state.quests.sansFin, undefined); });
for (const [nom, seed, achete] of [['qui achète', 4, true], ['fauché', 9, false]]) {
  test(`une année d’un joueur ${nom} : toujours trois objectifs et un prochain achat`, async () => {
    const g = await finie(seed); const i = { n: 0 }; let avant = -1; let bouge = 0;
    for (let j = g.state.day + 3; j <= 365; j += 9) { g.devSkipTo(j); if (achete && j < 90) await acheter(g, i); else if (!achete) g.state.cashCents = 0; g.run(() => ({ ok: true })); for (const x of g.board().goals) if (x.done === 0) g.swapGoal(x.slot); const b = verifier(g, `J${j}`); if (b.faits > avant) bouge += 1; avant = b.faits; }
    assert.ok(avant > 40, `${avant} objectifs finis`); assert.ok(bouge > 30, `${bouge} relevés avec du nouveau`);
  });
}
test('la partie des clients est la même avec ou sans objectifs', async (t) => {
  const { LOT1 } = await S('data/lot1.js'); LOT1.on = false; t.after(() => { LOT1.on = true; });      // les envies d'après Q08 (sim/wishes.js) changent les demandes, elles : envies.test.mjs
  const [a, b] = [await finie(6), await clubEquipe({ seed: 6 })]; b.state.flags.catalogOpen = true; for (const g of [a, b]) g.devSkipTo(20);
  assert.equal(a.state.rng, b.state.rng); assert.equal(a.state.cashCents, b.state.cashCents); assert.deepEqual(a.state.reviews, b.state.reviews);
});
test('recharger ne change ni les objectifs ni leur avancée', async () => { const g = await finie(7); g.devSkipTo(12); const r = Game.restore(g.serialize()); assert.deepEqual(r.board(), g.board()); });
test('changer un objectif : un autre arrive, gratuit, et les deux restants ne bougent pas', async () => {
  const g = await finie(8); for (let k = 0; k < 40; k += 1) { const slot = k % 3; const avant = g.board(); const caisse = g.state.cashCents; assert.ok(g.swapGoal(slot).ok); const b = verifier(g, `échange ${k}`); assert.notEqual(b.goals[slot].id, avant.goals[slot].id); assert.equal(g.state.cashCents, caisse); for (const s of [0, 1, 2].filter((x) => x !== slot)) assert.deepEqual(b.goals[s], avant.goals[s]); }
  assert.equal(g.swapGoal(7).ok, false);
});
test('un objectif d’achat se finit en achetant, et compte une fois', async () => {
  const g = await finie(5); g.state.cashCents = 500000; const { def, offer } = { ...nextBuy(g.state) }; assert.ok(offer); const s = g.state;
  s.quests.sansFin = { ...s.quests.sansFin, actifs: [s.quests.sansFin.actifs[0], s.quests.sansFin.actifs[1], { m: 'achat', n: 1, d: MEASURES.achat.count(s, def), k: 0, x: def }] }; const { faits } = s.quests.sansFin;
  assert.ok(g.buy(offer, 'but').ok); assert.equal(g.board().faits, faits + 1); assert.equal(g.board().next.kind, 'place'); updateGoals(s); assert.equal(g.board().faits, faits + 1);
});
const force = (s, slot, g) => { s.quests.sansFin = { ...s.quests.sansFin, actifs: s.quests.sansFin.actifs.map((a, i) => (i === slot ? g : a)) }; };
test('« déballe un carton » compte même si une machine vient d’être rangée', async () => {
  const g = await finie(5); const s = g.state; const n = s.items.find((i) => !i.stored && i.id !== 'i1' && !s.visitors[i.occ]); assert.ok(g.pickUp ? g.pickUp(n.id).ok : true); s.inventory = s.inventory.slice(-1); assert.equal(s.inventory.length, 1);
  force(s, 0, { m: 'carton', n: 1, d: MEASURES.carton.count(s), k: 0 }); const { faits } = s.quests.sansFin; const [c] = s.inventory; assert.ok(g.place({ uid: c.uid, ...firstSpot(s, c.def) }).ok); assert.equal(s.quests.sansFin.faits, faits + 1);
});
test('un objectif d’achat se finit en un achat, même après une revente du même modèle', async () => {
  const g = await finie(5); const s = g.state; s.cashCents = 500000; const x = s.items.find((i) => !i.stored && i.def === 'dumbbell_rack' && i.id !== 'i1') ?? s.items.find((i) => !i.stored && i.def === 'treadmill'); assert.ok(x);
  force(s, 2, { m: 'achat', n: 1, d: MEASURES.achat.count(s), k: 0, x: x.def }); const { faits } = s.quests.sansFin; s.items = s.items.filter((i) => i !== x); assert.ok(g.buy(x.def === 'treadmill' ? 'treadmill_refurb' : 'dumbbell_set', 'rachat').ok); assert.equal(s.quests.sansFin.faits, faits + 1);
});
test('tout rangé : les objectifs tiennent, sans tirage en boucle', async () => {
  const g = await finie(5); const s = g.state; s.items = s.items.map((i) => ({ ...i, stored: true })); updateGoals(s); const { tirage } = s.quests.sansFin; for (let k = 0; k < 20; k += 1) updateGoals(s); assert.equal(s.quests.sansFin.tirage, tirage); assert.equal(g.board().goals.length, 3);
});
test('le prochain achat tient toujours dans la salle ; salle pleine : une parcelle à acheter, ou rien si l’agrandissement est éteint', async (t) => {
  const { TERRAIN } = await S('data/terrain.js'); t.after(() => { TERRAIN.on = true; }); const g = await finie(4); g.state.cashCents = 9e6; let pas = 0;
  for (; pas < 120; pas += 1) { const n = nextBuy(g.state); if (['full', 'lot'].includes(n.kind)) break; if (n.kind === 'buy') assert.ok(g.buy(n.offer, `t${pas}`).ok, n.offer); else { const inv = g.state.inventory.find((x) => x.def === n.def); assert.ok(g.place({ uid: inv.uid, ...firstSpot(g.state, n.def) }).ok, n.def); } }
  assert.deepEqual([nextBuy(g.state).kind, nextBuy(g.state).offer], ['lot', 'parcel_1']); assert.match(g.board().next.name, /parcelle/); TERRAIN.on = false; g.state.ledger.push({ ...g.state.ledger.at(-1), id: 'subscription:essai', cents: 0 }); assert.equal(nextBuy(g.state).kind, 'full'); verifier(g, 'salle pleine');
});
test('le serveur en ligne accepte une partie avec objectifs', async () => { const g = await finie(4); const etats = [g.serialize()]; for (const j of [8, 12, 16]) { g.devSkipTo(j); etats.push(g.serialize()); } assert.deepEqual(refus(etats.map((etat, k) => ({ sorte: k ? 'envoi' : 'base', etat }))), []); });
test('textes : trois cases, un titre tous les cinq objectifs, sans fin', () => { assert.equal(GOALS.length, SLOTS.length); assert.equal(titleOf(STEP - 1), null); assert.ok(titleOf(STEP)); assert.match(titleOf(5000), / \d+$/); for (const g of GOALS.flat()) { assert.ok(MEASURES[g.id], g.id); for (const t of g.texts) assert.ok(!/—|gros|maigre|poids|kilos/i.test(t), t); } });
