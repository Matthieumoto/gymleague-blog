// Tapis prêté : annoncé, gardé ou rendu au choix du joueur ; et règle générale, aucune machine ne quitte la salle en silence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, clubEquipe, etatApresQ03 } from './helpers.mjs';
import { bureau } from './helpers/bureau.mjs';

const machines = (g) => [...g.state.items, ...g.state.inventory].map((i) => i.def).sort();
const tapis = (g) => g.state.items.find((i) => i.def === 'treadmill');
// Premier soir clôturé, un tapis prêté posé dans la salle ; caisse : centimes au moment de choisir.
async function soirDuPret(caisse = null) {
  const g = await etatApresQ03(); assert.ok(g.buy('bench_2').ok); assert.ok(g.buy('treadmill_demo').ok);
  assert.ok(g.place({ uid: g.state.inventory.find((i) => i.def === 'treadmill').uid, x: 9.5, z: 8, rot: 2 }).ok);
  g.state.phase = 'closed'; g.state.visitors = {}; g.state.queue = []; assert.ok(g.closeCash().ok); if (caisse !== null) g.state.cashCents = caisse; return g;
}

test('« Le garder » : 160 €, même place, même sens ; toujours là le lendemain, et après un rechargement', async () => {
  const { Game } = await S('game.js'); const g = await soirDuPret(30000); const avant = { ...tapis(g) }; const stock = g.state.inventory.length;
  assert.deepEqual({ ...g.demoDeal() }, { cents: 16000, missing: 0 }); assert.equal(g.keepDemo().ok, true); assert.equal(g.state.cashCents, 14000); assert.equal(g.state.inventory.length, stock, 'pas de second tapis en réserve');
  const ici = (x) => { const t = tapis(x); return [t.id, t.x, t.z, t.rot, t.demo, t.offer]; }; const voulu = [avant.id, avant.x, avant.z, avant.rot, false, 'treadmill_refurb']; assert.deepEqual(ici(g), voulu);
  assert.equal(g.demoDeal(), null); assert.equal(g.keepDemo().ok, false, 'une seule fois'); assert.equal(g.state.cashCents, 14000);
  const r = g.nextDay(); assert.equal(r.returned, 0); assert.deepEqual(ici(g), voulu); const h = Game.restore(g.serialize(), { dev: true }); assert.deepEqual(ici(h), voulu); assert.equal(h.relayout.returned, undefined); assert.equal(h.sell(avant.id).ok, true, 'il est à lui : il se revend');
});
test('pas assez en caisse : rien ne change, la somme qui manque est dite', async () => {
  const g = await soirDuPret(4500); assert.deepEqual({ ...g.demoDeal() }, { cents: 16000, missing: 11500 }); const r = g.keepDemo(); assert.deepEqual([r.ok, r.short, tapis(g).demo, g.state.cashCents], [false, 11500, true, 4500]);
});
test('PC, Aujourd’hui : le choix passe avant le jour suivant ; rendu, il repart et le matin le dit', async () => {
  const g = await soirDuPret(30000); let evenements = [];
  await bureau(g, (t) => {
    t.icone('today').click(); const texte = () => t.win('today').textContent; assert.match(texte(), /reprend son tapis demain\. Le garder : 160,00/); assert.equal(t.$('[data-key="next-day"]'), null, 'pas de lendemain sans avoir choisi');
    t.bouton('today', 'Le rendre').click(); assert.match(texte(), /repart demain matin/); g.events(); t.bouton('today', 'Passer au jour suivant').click(); evenements = g.events(); assert.equal(tapis(g), undefined);
  });
  assert.ok(evenements.some((e) => e.type === 'DemoReturned'));
  const { createLeaveNotes } = await S('ui/leavenotes.js'); const dits = []; const notes = createLeaveNotes({ game: g, hud: { flashEl: { hidden: true }, flash: (x) => dits.push(x) } }); notes.events(evenements);
  for (let k = 0; k < 20; k += 1) notes.update(k * 1000, { busy: true }); assert.deepEqual(dits, []); notes.update(21000, {}); notes.update(22000, {}); assert.deepEqual(dits, ['Le fournisseur a repris son tapis prêté.']);
});
test('PC : « Le garder » achète ; trop cher, seul « Le rendre » reste ; la salle et le stock disent qu’il est prêté', async () => {
  await bureau(await soirDuPret(30000), (t) => { t.icone('stock').click(); assert.match(t.win('stock').textContent, /Prêté, repris demain/); t.icone('today').click(); t.bouton('today', 'Le garder').click(); assert.equal(tapis(t.game).demo, false); assert.ok(t.bouton('today', 'Passer au jour suivant')); });
  await bureau(await soirDuPret(4500), (t) => { t.icone('today').click(); assert.match(t.win('today').textContent, /Il manque 115,00/); assert.equal(t.$('[data-key="demo-keep"]'), null); assert.ok(t.bouton('today', 'Le rendre')); });
  const { promptFor } = await S('fp/prompts.js'); assert.equal(promptFor({ kind: 'item', id: 'i', label: 'Tapis' }, { lent: true }).text, 'Tapis, prêté, repris demain');
});
test('vieille partie où un prêt a survécu : repris au chargement, et c’est dit', async () => {
  const { Game } = await S('game.js'); const { relayoutMessage } = await S('sim/relayout.js'); const g = await soirDuPret(30000); assert.ok(g.nextDay().ok); g.state.inventory.push({ uid: 'inv900', def: 'treadmill', offer: 'treadmill_demo', demo: true });
  const h = Game.restore(g.serialize(), { dev: true }); assert.equal(h.state.inventory.some((i) => i.uid === 'inv900'), false); assert.match(relayoutMessage(h.relayout), /repris son tapis prêté/);
});
test('tapis neuf : plus en boutique ; une commande déjà passée arrive', async () => {
  const { availableOffers } = await S('sim/state.js'); const g = await clubEquipe(); g.state.flags.catalogOpen = true; g.state.cashCents = 90000; assert.equal(availableOffers(g.state).some((o) => o.id === 'treadmill_new'), false); assert.ok(availableOffers(g.state).some((o) => o.id === 'treadmill_refurb'));
  g.state.orders.push({ uid: 'o900', def: 'treadmill', offer: 'treadmill_new', deliverDay: g.state.day + 1 }); g.devSkipTo(g.state.day + 1); assert.ok(g.state.inventory.some((i) => i.uid === 'o900' || i.offer === 'treadmill_new'));
});
test('trente jours, rechargés chaque matin : chaque machine en plus ou en moins a son achat, sa vente ou son message', async () => {
  const { Game } = await S('game.js'); const { OFFERS } = await S('data/catalog.js'); let g = await clubEquipe({ seed: 9 }); g.state.flags.catalogOpen = true; g.state.cashCents = Math.max(g.state.cashCents, 60000);
  for (let n = 0; n < 30; n += 1) {
    const avant = machines(g); const vus = g.state.ledger.length;
    if (n % 6 === 2 && g.state.cashCents >= 16000) assert.ok(g.buy('treadmill_refurb').ok); if (n % 6 === 5) { const t = g.state.items.find((i) => i.def === 'dumbbell_rack' && !i.stored); if (t) g.sell(t.id); }
    const jour = g.state.day; assert.equal(g.devSkipTo(jour + 1).ok, true, `jour ${jour}`); const h = Game.restore(g.serialize(), { dev: true });
    const attendu = [...avant]; for (const e of g.state.ledger.slice(vus)) { if (e.type === 'purchase') attendu.push(...OFFERS[e.offer].delivers); if (e.type === 'gift' && e.def) attendu.push(e.def); if (e.type === 'resale') attendu.splice(attendu.indexOf(e.def), 1); }
    assert.deepEqual(machines(h), attendu.sort(), `jour ${jour}`); assert.deepEqual([h.relayout.moved.length, h.relayout.returned], [0, undefined]); g = h;
  }
});
