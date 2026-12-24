// Sauvegarde allégée (docs/jeux/etat-v2.md §4 règle 22) : une partie d'un an s'enregistre, la caisse ne bouge pas d'un centime, et la vraie validation
// PHP refait le bilan des mois clos. Lancer avec GL_APP_DIR=<dépôt de l'app>.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs';
import { juger } from './helpers/serveur.mjs';
import { allege, copie, partie, refus, sansCloture, suite } from './helpers/allegee.mjs';

test('allégée ou non, la même partie : mêmes tirages, même caisse, mêmes personnes, même réputation', async () => {
  const lourde = (await sansCloture(() => partie(3, 120))).g; assert.equal(lourde.state.books, undefined); const { paidVisits } = await S('sim/reputation.js');
  await allege(async () => {
    const g = (await partie(3, 120)).g; assert.equal(g.state.books.through, 90);
    for (const k of ['day', 'rng', 'cashCents', 'seq', 'eventSeq', 'items', 'schedule', 'activeMembers', 'reviews', 'longue']) assert.deepEqual(g.state[k], lourde.state[k], k);
    assert.equal(paidVisits(g.state), paidVisits(lourde.state)); assert.deepEqual(Object.keys(g.state.people), Object.keys(lourde.state.people));
    const { Game } = await S('game.js'); const relue = Game.restore(g.serialize(), { dev: true }); assert.deepEqual(copie(relue.state), copie(g.state), 'relue à l’identique');
    g.devSkipTo(125); relue.devSkipTo(125); assert.equal(relue.serialize(), g.serialize(), 'et la suite est la même');
  });
});

test('vieille partie jamais close, accusé perdu, envois espacés : tout passe', () => sansCloture(async () => {
  const { g, etats } = await partie(1812, 200, 20); const { closeMonths, closableDay } = await S('sim/books.js'); const s = g.state;
  assert.equal(closableDay(s, 31), 30); assert.equal(closableDay(s, 30), 0, 'le serveur doit avoir dépassé la fin du mois');
  const avant = g.serialize(); const caisse = s.cashCents; assert.equal(closeMonths(s, s.day), 180); assert.equal(closeMonths(s, s.day), 0); assert.ok(g.cashCheck()); assert.equal(s.cashCents, caisse);
  assert.ok(Object.values(s.people).every((p) => !p.contractId || s.contracts[p.contractId])); const clos = g.serialize();
  g.devSkipTo(240); const { BOOKS } = await S('sim/books.js'); assert.equal(BOOKS.on, false); closeMonths(s, 200); assert.equal(s.books.through, 180, 'mois que le serveur n’a pas encore : gardé');
  const plusTard = g.serialize(); closeMonths(s, 240); assert.equal(s.books.through, 210); const encore = g.serialize();
  assert.deepEqual(refus([{ sorte: 'base', etat: etats.at(-1) }, ...[avant, clos, clos, plusTard, encore, encore].map((etat) => ({ sorte: 'envoi', etat }))]), []);
  g.devSkipTo(262); closeMonths(s, 240); assert.deepEqual(refus([{ sorte: 'base', etat: encore }, { sorte: 'envoi', etat: g.serialize() }]), [], 'mois joué et mois clos dans le même envoi');
}));

test('le bilan ne se truque pas : argent, machines, visites, mois en cours, retour en arrière, paiement rejoué', () => sansCloture(async () => {
  const { g } = await partie(5, 100); const { closeMonths } = await S('sim/books.js'); const avant = g.serialize(); closeMonths(g.state); const juste = JSON.parse(g.serialize());
  const essai = (f, base = avant) => { const x = copie(juste); f(x); return juger([{ sorte: 'base', etat: base }, { sorte: 'envoi', etat: JSON.stringify(x) }])[1]; };
  assert.equal(essai(() => {}), null); const clos = JSON.stringify(juste);
  const truque = { 'argent': (x) => { x.books.cents += 100; x.cashCents += 100; }, 'machine': (x) => { x.books.owned.treadmill = (x.books.owned.treadmill ?? 0) + 1; }, 'visites': (x) => { x.books.visits[1] += 50; },
    'nombre': (x) => { x.books.count += 1; }, 'type': (x) => { x.books.byType.subscription += 1; }, 'cadeau': (x) => { x.books.once.push('gift:n4'); }, 'mois en cours': (x) => { x.books.through = 90; }, 'jour quelconque': (x) => { x.books.through = 45; }, 'champ en plus': (x) => { x.books.bonus = 1; } };
  for (const [nom, f] of Object.entries(truque)) { assert.match(String(essai(f)), /^4\d\d /, `${nom}, à la clôture`); assert.match(String(essai(f, clos)), /^4\d\d /, `${nom}, après la clôture`); }
  assert.match(String(essai((x) => { delete x.books; }, clos)), /^4\d\d /, 'bilan effacé');
  const c = juste.contracts; const id = Object.keys(c).find((k) => c[k].paidPeriods[0] <= juste.books.through); assert.ok(id);
  assert.match(String(essai((x) => { const prix = x.ledger.find((e) => e.type === 'subscription').cents; x.ledger.push({ ...x.ledger.find((e) => e.type === 'subscription'), id: `subscription:${id}:0`, ref: id, period: 0, day: x.day }); x.cashCents += prix; }, clos)), /^4\d\d /, 'mois déjà payé');
}));

test('fiches courtes : modèles figés égaux aux types d’aujourd’hui, vieilles fiches entières relues telles quelles', () => sansCloture(async () => {
  const { shortCards, fullCards } = await S('sim/cards.js'); const P = await S('data/people.js'); const make = Object.values(await S('sim/state.js')).find((f) => f?.name === 'makePerson') ?? P.makePerson;
  const g = (await partie(3, 40)).g; const people = g.state.people; assert.deepEqual(fullCards(copie(people)), copie(people)); assert.deepEqual(fullCards(copie(shortCards(g.state))), copie(people));
  assert.ok(JSON.stringify(shortCards(g.state)).length < 0.6 * JSON.stringify(people).length);
  if (make) for (const [k, a] of Object.entries(P.ARCHETYPES)) { const p = make({ ...a, id: 'p1', name: 'A', archetype: k }); assert.ok(Object.keys(shortCards({ people: { p1: p } }).p1).length <= 5, k); }
  const j = JSON.parse(g.serialize()); assert.equal(j.books, undefined); assert.ok(Object.values(j.people).every((p) => p.m === undefined), 'interrupteur éteint : sauvegarde d’avant');
}));

test('un membre qui hésite à la fin du mois, et deux semaines sans envoi : la clôture est admise', () => sansCloture(async () => {
  const { closeMonths } = await S('sim/books.js'); const { dueDay } = await S('sim/contracts.js'); const g = await clubEquipe({ seed: 1812 }); g.devSkipTo(57);
  const membres = Object.values(g.state.contracts).filter((c) => c.status === 'active' && dueDay(c) === 60); assert.ok(membres.length > 0);
  for (const c of membres) Object.assign(g.state.people[c.personId], { memory: 60, fidelity: 'moyen', motiveOpen: null, freq: 0 });
  const recus = {}; for (const d of [61, 62, 63]) { g.devSkipTo(d); recus[d] = g.serialize(); } g.devSkipTo(75); const tard = g.serialize();
  for (const [recu, base] of Object.entries(recus)) { const s = JSON.parse(tard); assert.equal(closeMonths(s, Number(recu)), 60); assert.deepEqual(juger([{ sorte: 'base', etat: base }, { sorte: 'envoi', etat: JSON.stringify(s) }]), [null, null], `dernier envoi reçu J${recu}`);
    assert.equal(membres.some((c) => s.contracts[c.id]), recu !== '63', 'gardé tant que le compte ne le sait pas fini'); }
}));

test('ouverture d’une partie : vieux format sans mois reçu, version inconnue refusée avant tout bail, partie lourde allégée tout de suite', () => sansCloture(async () => {
  const { enter } = await S('ui/account.js'); const { g } = await partie(5, 60, 20); const v2 = g.serialize();
  const ouvrir = async (state) => { const appels = []; const rep = (data) => ({ status: 200, data: { ok: true, ...data } }); const api = { session: async () => { appels.push('session'); return { authenticated: true, accountRef: 'a' }; }, load: async () => { appels.push('load'); return rep({ exists: true, state, revision: 3 }); }, start: async () => { appels.push('start'); return rep({ exists: true, state, revision: 3, playSession: 'p' }); } }; return { r: await enter(api), appels }; };
  assert.equal((await ouvrir(v2)).r.game.receivedDay, 60);
  const v1 = JSON.parse(v2); v1.v = 1; for (const k of ['seq', 'renov', 'body', 'hero', 'longue']) delete v1[k];
  assert.equal((await ouvrir(JSON.stringify(v1))).r.game.receivedDay, 0);
  for (const f of [(x) => { Object.values(x.people)[0].m = 2; }, (x) => { x.books = { v: 2 }; }]) { const x = JSON.parse(v2); f(x); const { r, appels } = await ouvrir(JSON.stringify(x)); assert.equal(r.screen, 'version'); assert.deepEqual(appels, ['session', 'load']); }
  await allege(async () => { const { r } = await ouvrir(v2); assert.equal(r.game.state.books.through, 30); assert.equal(r.game.dirty, true); assert.ok(r.game.cashCheck()); assert.deepEqual(refus([{ sorte: 'base', etat: v2 }, { sorte: 'envoi', etat: r.game.serialize() }]), []);
    const { r: r1 } = await ouvrir(JSON.stringify(v1)); assert.equal(r1.game.state.books, undefined); });
}));
test('clôture : l’étiquette d’un vieil avis ne change pas, la mission d’achat attend un vrai achat', async () => {
  const { closeMonths } = await S('sim/books.js'); const { reviewTag } = await S('sim/demand.js'); const { g } = await partie(5, 60, 20); const s = g.state;
  s.reviews.push({ id: 'r900', day: 10, personId: 'p1', cause: 'ALT', need: 'run', stars: 3, text: '', read: true }); const avant = s.reviews.map((r) => reviewTag(s, r)); closeMonths(s, 60); assert.deepEqual(s.reviews.map((r) => reviewTag(s, r)), avant); assert.equal(s.quests.flags.boughtLater, true);
  const h = await clubEquipe({ seed: 5 }); h.devSkipTo(50); closeMonths(h.state, 50); assert.ok(h.state.books); assert.notEqual(h.state.quests.flags.boughtLater, true);
});

test('réglages en ligne : les mois se ferment, les fiches restent entières, et le vrai serveur accepte cent jours avec objets de confort', async () => {
  const [{ BOOKS }, { CARDS }, { LOT1 }, { firstSpot }] = await Promise.all(['sim/books.js', 'sim/cards.js', 'data/lot1.js', 'sim/goals.js'].map(S)); assert.deepEqual([BOOKS.on, CARDS.on, LOT1.on], [true, false, true]);
  const g = await clubEquipe({ seed: 1812 }); g.state.flags.catalogOpen = true; const etats = [g.serialize()]; const envies = ['vending_buy', 'water_fountain_buy', 'bin_buy'];
  for (let j = 6; j <= 101; j += 5) { g.devSkipTo(j); const o = envies.length && g.buy(envies[0], `e${j}`).ok ? envies.shift() : null; if (o) { const inv = g.state.inventory.at(-1); assert.ok(g.place({ uid: inv.uid, ...firstSpot(g.state, inv.def) }).ok, o); } etats.push(g.serialize()); }
  assert.deepEqual(envies, []); assert.equal(g.state.books.through, 60); assert.ok(g.state.books.byType.vending > 0, 'recettes du distributeur au bilan'); assert.deepEqual(refus(suite(etats)), []);
});
