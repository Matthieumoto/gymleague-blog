// Lot 1, objets de confort (sim/comfort.js) : un effet mesurable chacun, et des écritures que le serveur accepte.
import test from 'node:test'; import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs'; import { copie, refus, suite } from './helpers/allegee.mjs';
const [{ LOT1 }, { COMFORT, extraPatience, extraStay, counterPatience, dirtFactor, welcome, vendingIncome }, { OFFERS, DEFS }, { patienceOf }, { firstSpot }, { availableOffers }] = await Promise.all(['data/lot1.js', 'sim/comfort.js', 'data/catalog.js', 'sim/stations.js', 'sim/goals.js', 'sim/state.js'].map(S));
const NEUFS = Object.values(OFFERS).filter((o) => o.lot1); const CONFORT = NEUFS.filter((o) => DEFS[o.delivers[0]].comfort);      // les machines du lot 1 : machines-lot1.test.mjs
const regle = async (on, f) => { const avant = LOT1.on; LOT1.on = on; try { return await f(); } finally { LOT1.on = avant; } }; const allume = (f) => regle(true, f);
const club = async (seed) => { const g = await clubEquipe({ seed }); g.state.flags.catalogOpen = true; return g; };
const poser = (g, offre, k = 0) => { assert.ok(g.buy(offre, `c${offre}${k}`).ok, offre); const inv = g.state.inventory.at(-1); const at = firstSpot(g.state, inv.def); assert.ok(at, `${inv.def} : une place`); assert.ok(g.place({ uid: inv.uid, ...at }).ok, inv.def); };
const salle = (...defs) => ({ items: defs.map((def, i) => ({ id: `i${i}`, def, stored: false })), people: { p: { patienceMin: 5 } } });

test('éteint : rien en boutique, rien ne s’achète', () => regle(false, async () => { const g = await club(3); assert.ok(NEUFS.length >= 6); assert.ok(!availableOffers(g.state).some((o) => o.lot1)); for (const o of NEUFS) assert.equal(g.buy(o.id, 'x').ok, false); }));
test('en ligne : allumé, les sept objets et les machines sont en boutique', async () => { assert.equal(LOT1.on, true); assert.equal(CONFORT.length, 7); const g = await club(3); assert.equal(availableOffers(g.state).filter((o) => o.lot1).length, NEUFS.length); });
test('chaque objet a son effet, et seulement posé', () => {
  const vide = salle(); const plein = salle('water_fountain', 'wait_bench', 'bin', 'wall_mirror', 'vending'); const v = { personId: 'p' };
  assert.deepEqual([extraPatience(vide), extraStay(vide), counterPatience(vide, 100), dirtFactor(vide), welcome(vide, 0.8), vendingIncome(vide, 10), patienceOf(vide, v)], [0, 0, 100, 1, 0.8, 0, 300]);
  assert.deepEqual([extraPatience(plein), extraStay(plein), counterPatience(plein, 100), dirtFactor(plein), welcome(plein, 0.8), vendingIncome(plein, 10), patienceOf(plein, v)], [180, 360, 150, 0.85, 0.9, 400, 480]);
  assert.equal(dirtFactor(salle('bin', 'bin', 'bin', 'bin')), 1 - COMFORT.bin.most); assert.equal(vendingIncome(salle('vending', 'vending'), 100), 60 * 40);
  const range = salle('water_fountain'); range.items[0].stored = true; assert.equal(extraPatience(range), 0);
});
test('trente jours avec tous les objets : la recette tombe, rien ne se salit, le vrai serveur accepte chaque envoi', () => allume(async () => {
  const g = await club(4); const etats = [g.serialize()]; g.state.cashCents; for (let j = g.state.day + 2; j <= 38; j += 4) { g.devSkipTo(j); const o = CONFORT.find((x) => !g.state.items.some((i) => i.def === x.delivers[0]) && g.state.cashCents > x.priceCents); if (o) poser(g, o.id, j); etats.push(g.serialize()); }
  const s = g.state; const recettes = s.ledger.filter((e) => e.type === 'vending'); assert.ok(recettes.length > 0, 'des ventes'); for (const e of recettes) assert.ok(e.cents > 0 && e.cents % 40 === 0 && e.id === `vending:bar:d${e.day}`, e.id);
  for (const i of s.items.filter((x) => DEFS[x.def].comfort)) assert.equal(i.dirt, 0); assert.deepEqual(refus(suite(etats)), []);
}));
test('le serveur refuse une recette inventée : trop grosse, sans distributeur, ou en double', () => allume(async () => {
  const g = await club(4); const base = g.serialize(); g.devSkipTo(g.state.day + 2); const ok = JSON.parse(g.serialize()); assert.deepEqual(refus([{ sorte: 'base', etat: base }, { sorte: 'envoi', etat: JSON.stringify(ok) }]), []);
  const jour = ok.closedDays.at(-1); const triche = (cents) => { const t = copie(ok); t.ledger.push({ id: `vending:bar:d${jour}`, type: 'vending', ref: 'bar', period: null, day: jour, t: 0, cents, note: '' }); t.cashCents += cents; return JSON.stringify(t); };
  for (const c of [40, 1200, 50000]) assert.equal(refus([{ sorte: 'base', etat: base }, { sorte: 'envoi', etat: triche(c) }]).length, 1, `${c}`);
}));
