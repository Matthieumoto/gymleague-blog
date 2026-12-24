// Casiers : un module sert quatre personnes, on en rachète autant qu'on veut. Achat, places, message, serveur.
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
  assert.equal(g.buy('wc_kit', 'w2').message, 'Déjà acheté.'); g.state.cashCents = 0; assert.equal(carte().state, 'short');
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
