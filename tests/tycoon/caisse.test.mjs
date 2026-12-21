import test from 'node:test';
import assert from 'node:assert/strict';
import { S, firstEvening } from './helpers.mjs';

const roundtrip = (o) => JSON.parse(JSON.stringify(o));

test('T1 : quatre ventes, trois ventes, aucune vente — soldes de clôture 386 €, 344 €, 218 €', async () => {
  const cas = [[['nora', 'malik', 'lucie', 'sami'], 38600], [['nora', 'malik', 'lucie'], 34400], [[], 21800]];
  for (const [sellTo, attendu] of cas) {
    const { state, day } = await firstEvening({ sellTo });
    const r = day.closeDay(state);
    assert.equal(r.ok, true);
    assert.equal(state.cashCents, attendu, `ventes à ${sellTo.join(',') || 'personne'}`);
    assert.equal(r.report.purchases, -36500);
    assert.equal(r.report.fixed, -1500);
    assert.equal(r.report.consumables, -200, 'quatre visites à 0,50 €, vendues ou non');
  }
});

test('T1 : la caisse égale toujours la somme du registre, les identifiants sont uniques', async () => {
  const { state, day, st } = await firstEvening();
  day.closeDay(state);
  assert.equal(st.cashFromLedger(state), state.cashCents);
  assert.equal(new Set(state.ledger.map((e) => e.id)).size, state.ledger.length);
});

test('T1 : clôturer deux fois ne prélève rien de plus', async () => {
  const { state, day } = await firstEvening();
  const a = day.closeDay(state); const cash = state.cashCents; const n = state.ledger.length;
  const b = day.closeDay(state);
  assert.equal(a.ok, true); assert.equal(b.ok, false);
  assert.equal(state.cashCents, cash); assert.equal(state.ledger.length, n);
});

test('T1 : recharger juste avant et juste après la clôture donne la même caisse', async () => {
  const { state, day } = await firstEvening();
  const avant = roundtrip(state);
  const r1 = day.closeDay(avant);
  day.closeDay(state);
  assert.equal(avant.cashCents, state.cashCents);
  const apres = roundtrip(state);
  assert.equal(day.closeDay(apres).ok, false);
  assert.equal(apres.cashCents, state.cashCents);
  assert.equal(r1.report.closing, state.cashCents);
});

test('rejouer le même achat avec la même demande ne le paie pas deux fois', async () => {
  const st = await S('sim/state.js');
  const state = st.createState(); state.quests.flags.tutorialShop = 'all';
  const a = st.buyOffer(state, 'bench_kit', { requestId: 'abc' });
  const cash = state.cashCents;
  const b = st.buyOffer(state, 'bench_kit', { requestId: 'abc' });
  assert.equal(a.ok, true); assert.equal(b.duplicate, true);
  assert.equal(state.cashCents, cash);
});

test('une partie identique avec la même graine donne exactement le même résultat', async () => {
  const a = await firstEvening(); const b = await firstEvening();
  assert.equal(JSON.stringify(a.state.ledger), JSON.stringify(b.state.ledger));
  assert.equal(JSON.stringify(Object.values(a.state.visits).map((v) => v.score)), JSON.stringify(Object.values(b.state.visits).map((v) => v.score)));
});

// Décision 4 du plan (marche des clients à 0,23 m par seconde de jeu) : option fpWalk, désactivée par défaut (CFG.fpWalk).
// Les oracles de la première soirée doivent tenir aussi avec elle, pour que Matt puisse l'activer sans toucher à la caisse.
test('T1 avec la marche réaliste des clients (fpWalk) : mêmes soldes 386 €, 344 €, 218 €, caisse = registre', async () => {
  const cas = [[['nora', 'malik', 'lucie', 'sami'], 38600, 4], [['nora', 'malik', 'lucie'], 34400, 3], [[], 21800, 0]];
  for (const [sellTo, attendu, ventes] of cas) {
    const { state, day, st } = await firstEvening({ sellTo, flags: { fpWalk: true } });
    assert.equal(state.flags.fpWalk, true);
    const r = day.closeDay(state);
    assert.equal(r.ok, true);
    assert.equal(state.cashCents, attendu, `ventes à ${sellTo.join(',') || 'personne'}`);
    assert.equal(state.ledger.filter((e) => e.type === 'subscription').length, ventes, 'nombre de ventes');
    assert.equal(st.cashFromLedger(state), state.cashCents);
  }
});
