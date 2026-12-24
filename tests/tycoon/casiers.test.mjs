// Casiers, WC, vélo, kettlebells : on en rachète autant qu'on veut. Achat, places, message, serveur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03 } from './helpers.mjs';
import { juger } from './helpers/serveur.mjs';

const poser = (g, def, places) => { const inv = g.state.inventory.find((i) => i.def === def); for (const [x, z, rot] of places) { const r = g.place({ uid: inv.uid, x, z, rot }); if (r.ok) return r; } throw new Error(`aucune place pour ${def}`); };
const MURS = [[11.75, 7.6, 1], [11.75, 2.6, 1], [0.25, 6, 3], [0.25, 4, 3], [6, 9.75, 0], [6, 9.75, 2], [9, 9.75, 0], [9, 9.75, 2]];

test('casiers : le module se rachète sans limite, la carte dit combien on en a', async () => {
  const { offerView } = await S('ui/pc/shop.js'); const { OFFERS } = await S('data/catalog.js'); const g = await etatApresQ03(); const carte = () => offerView(g.state, OFFERS.lockers_mod);
  assert.equal(carte().state, 'buy'); assert.equal(carte().note, 'Tu as 1 module, 4 places.');
  assert.ok(g.buy('lockers_mod', 'c2').ok); assert.equal(carte().note, 'Tu as 2 modules, 8 places.'); assert.ok(g.buy('lockers_mod', 'c3').ok);
  assert.equal(g.buy('bench_kit', 'b2').ok, false); g.state.cashCents = 0; assert.equal(carte().state, 'short');
});

test('casiers : pendant la réouverture, l’argent des WC ne part pas en casiers', async () => {
  const { createState, buyOffer } = await S('sim/state.js'); const { offerView } = await S('ui/pc/shop.js'); const { OFFERS } = await S('data/catalog.js');
  const s = createState({ seed: 1812 }); s.quests.flags.tutorialShop = 'all'; assert.ok(buyOffer(s, 'lockers_mod').ok);
  const refus = buyOffer(s, 'lockers_mod'); assert.equal(refus.ok, false); assert.match(refus.message, /WC/); assert.equal(offerView(s, OFFERS.lockers_mod).state, 'off');
  assert.ok(buyOffer(s, 'wc_kit').ok); assert.ok(buyOffer(s, 'lockers_mod').ok);
});

test('casiers : deux modules posés, huit personnes en ont un en même temps, la neuvième non ; la partie se recharge', async () => {
  const { Game } = await S('game.js'); const { stepVisitor, spawnVisit, makePerson } = await S('sim/visits.js'); const g = await etatApresQ03(); assert.ok(g.buy('lockers_mod', 'c2').ok); poser(g, 'lockers', MURS);
  const recharge = Game.restore(g.serialize()); assert.equal(recharge.state.items.filter((i) => i.def === 'lockers' && !i.stored).length, 2);
  const s = recharge.state; const gens = Array.from({ length: 9 }, (_, i) => {
    const p = makePerson({ id: `essai${i}`, name: `Essai ${i}`, limitMin: 60, patienceMin: 9, acceptAlt: true, rotate: true, budgetCents: 5000, fidelity: 0.5, steps: [{ need: 'bench', min: 8 }] }); s.people[p.id] = p;
    const v = spawnVisit(s, p); v.state = 'to_locker'; v.x = 6; v.z = 2; return v;
  });
  for (const v of gens) stepVisitor(s, v, 0.1);
  assert.equal(gens.filter((v) => v.lockerId).length, 8); assert.deepEqual(gens.filter((v) => v.noLocker).length, 1); assert.equal(new Set(gens.map((v) => v.lockerId).filter(Boolean)).size, 2);
});

test('casiers : le serveur admet plusieurs modules', async () => {
  const g = await etatApresQ03(); const avant = g.serialize(); assert.ok(g.buy('lockers_mod', 'c2').ok); assert.ok(g.buy('lockers_mod', 'c3').ok); poser(g, 'lockers', MURS);
  assert.deepEqual(juger([{ sorte: 'base', etat: avant }, { sorte: 'envoi', etat: g.serialize() }]), [null, null]);
});

test('casiers : quand il n’en reste plus, le message propose l’achat, une fois par soirée', async () => {
  const { createLeaveNotes, NOTE_MS } = await S('ui/leavenotes.js'); const dits = []; const hud = { flashEl: { hidden: true }, flash: (t, o) => dits.push([t, o.ms]) };
  const state = { day: 3, people: {}, visits: {}, thoughts: [{ visitId: 'v1', cause: 'NO_LOCKER', text: 'Où, mon sac ?' }, { visitId: 'v2', cause: 'NO_LOCKER', text: 'Où, mon sac ?' }] }; const notes = createLeaveNotes({ game: { state, visitReason: () => null }, hud });
  notes.said('v1'); notes.said('v2'); notes.update(0); notes.update(10); assert.deepEqual(dits, [['Plus de casier libre. Un module de plus au catalogue : 4 places.', NOTE_MS]]);
  state.day = 4; notes.said('v2'); notes.update(20); assert.equal(dits.length, 2);
});

test('WC : une cabine de plus dès le deuxième jour, sans limite, et le serveur l’admet', async () => {
  const { offerView } = await S('ui/pc/shop.js'); const { OFFERS } = await S('data/catalog.js'); const g = await etatApresQ03(); const carte = () => offerView(g.state, OFFERS.wc_kit);
  assert.equal(carte().state, 'off'); assert.match(carte().reason, /demain/); assert.equal(g.buy('wc_kit', 'w2').ok, false, 'le premier soir, la fuite se joue avec une cabine');
  g.devSkipTo(3); const avant = g.serialize(); assert.equal(carte().name, 'Cabine WC et lavabo'); assert.equal(carte().note, 'Tu as 1 cabine : assez pour 10 clients à la fois.');
  assert.ok(g.buy('wc_kit', 'w2').ok); assert.ok(g.buy('wc_kit', 'w3').ok); const posee = poser(g, 'wc', [[5, 8.5, 0], [6, 8.5, 0], [8, 9, 2], [10, 9, 2], [5, 9, 2]]); assert.ok(posee.item.dirt < 0.1 && posee.item.water, 'neuve : propre, eau ouverte');
  assert.equal(carte().note, 'Tu as 3 cabines : assez pour 30 clients à la fois.'); assert.deepEqual(juger([{ sorte: 'base', etat: avant }, { sorte: 'envoi', etat: g.serialize() }]), [null, null]);
});

test('WC : une deuxième cabine ouverte suffit quand la première fuit, et fait passer la queue', async () => {
  const { cabinTrouble, mainCabin } = await S('sim/cabins.js'); const cabine = (id, x = {}) => ({ id, def: 'wc', stored: false, ...x }); const monde = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`v${i}`, { state: 'use' }]));
  assert.equal(cabinTrouble({ items: [], visitors: monde(30) }), null); assert.equal(cabinTrouble({ items: [cabine('a', { stored: true })], scenario: { bought_wc_kit: true } }), 'closed', 'tout ranger ne fait pas taire les clients'); assert.equal(cabinTrouble({ items: [cabine('a', { leak: true })] }), 'leak'); assert.equal(cabinTrouble({ items: [cabine('a', { closed: true, leak: true })] }), 'closed');
  assert.equal(cabinTrouble({ items: [cabine('a', { leak: true }), cabine('b')], visitors: monde(3) }), null); assert.equal(mainCabin({ items: [cabine('b'), cabine('a', { leak: true })] }).id, 'a', 'les gestes visent celle qui fuit');
  assert.equal(cabinTrouble({ items: [cabine('a')], visitors: monde(10) }), null); assert.equal(cabinTrouble({ items: [cabine('a')], visitors: monde(11) }), 'busy'); assert.equal(cabinTrouble({ items: [cabine('a'), cabine('b')], visitors: monde(11) }), null);
});

test('vélo et kettlebells : un seul lot à la réouverture, puis on en achète autant qu’on veut, et le serveur l’admet', async () => {
  const { Game } = await S('game.js'); const { offerView } = await S('ui/pc/shop.js'); const { OFFERS } = await S('data/catalog.js'); const g = await etatApresQ03(); const choisi = g.state.scenario.lot; const carte = (id) => offerView(g.state, OFFERS[id]);
  g.state.flags.catalogOpen = false; for (const id of ['lot_cardio', 'lot_hybrid']) { assert.equal(g.buy(id, `t${id}`).ok, false); assert.match(carte(id).reason, /réouverture/); }
  g.state.flags.catalogOpen = true; g.devSkipTo(3); const avant = g.serialize(); const caisse = g.state.cashCents;
  assert.equal(carte('lot_cardio').name, 'Vélo droit'); assert.ok(g.buy('lot_cardio', 'v1').ok); assert.ok(g.buy('lot_cardio', 'v2').ok); assert.equal(carte('lot_cardio').note, 'Tu as 2 vélos.');
  assert.equal(caisse - g.state.cashCents, 2 * OFFERS.lot_cardio.priceCents); assert.equal(g.state.scenario.lot, choisi, 'le lot des missions ne change pas'); assert.equal(g.buy('lot_force', 'f1').ok, false);
  assert.deepEqual(juger([{ sorte: 'base', etat: avant }, { sorte: 'envoi', etat: g.serialize() }]), [null, null]); assert.equal(Game.restore(g.serialize()).state.inventory.filter((i) => i.def === 'bike_upright').length, 2);
});
