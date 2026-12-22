import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, POSE_SOIREE, menage } from './helpers.mjs';

const G = async () => (await S('game.js')).Game;

// Parcourt Q01 à Q06 comme un joueur, avec les mêmes commandes que l'interface.
async function jouerPremierSoir({ ventes = 4, ordre = 'normal' } = {}) {
  const Game = await G(); const g = Game.fresh({ seed: 1812, dev: true });
  const ok = (r, m) => assert.equal(r.ok, true, `${m} : ${r.message ?? ''}`);
  if (ordre === 'explorateur') ok(g.interact('trolley'), 'chariot avant l’appel');
  ok(g.interact('curtain'), 'rideau'); ok(g.interact('breaker'), 'courant');
  const call = g.ringing(); assert.ok(call, 'le téléphone sonne');
  assert.equal(g.callView(call).lines[0].startsWith(ordre === 'explorateur' ? 'Tu as déjà trouvé' : 'Tu vois'), true);
  ok(g.answerCall(call.id, 'equipped'), 'réponse'); menage(g);
  if (ordre !== 'explorateur') ok(g.interact('trolley'), 'chariot');
  ok(g.buy('bench_kit'), 'kit');
  ok(g.place({ itemId: 'i1', x: 3, z: 5, rot: 0 }), 'banc');
  ok(g.buy('lot_force'), 'lot'); ok(g.buy('lockers_mod'), 'casiers'); ok(g.buy('wc_kit'), 'wc');
  for (const [def, x, z, rot] of POSE_SOIREE) ok(g.place({ uid: g.state.inventory.find((i) => i.def === def).uid, x, z, rot }), `pose ${def}`);
  ok(g.interact('water'), 'eau'); ok(g.interact('clean_wc'), 'cuvette'); ok(g.interact('clean_sink'), 'lavabo');
  ok(g.paint('#ff6a13', 'Les Forges'), 'peinture'); ok(g.interact('hours'), 'horaires');
  return g;
}
const accueillir = (g, ventes) => {
  let vendus = 0;
  for (let i = 0; i < 40000 && g.state.phase !== 'closed'; i += 1) {
    g.advance(1 / 6); // une seconde de jeu par pas à vitesse normale
    for (const v of g.atCounter()) {
      const garde = vendus < ventes && v.state === 'counter_wait';
      const r = g.serve(v.id, garde ? { type: 'sell', payment: 'card' } : v.state === 'counter_wait' ? { type: 'trial' } : { type: 'dismiss' });
      if (garde && r.ok) vendus += 1;
    }
    const w = g.waitingDecision(); if (w) g.intervene(w.id, w.decisionInfo.canRotate ? 'rotate' : 'wait');
    if (g.state.flags && g.state.quests.flags.leakStarted && !g.state.quests.flags.leakFixed) { g.interact('leak_close'); g.interact('leak_clean'); g.interact('leak_open'); }
  }
  return vendus;
};

test('Q01 à Q03 : la caisse tombe à 235 € et la soirée ne démarre qu’une fois tout prêt', async () => {
  const g = await jouerPremierSoir();
  assert.equal(g.state.cashCents, 23500);
  assert.deepEqual(Object.keys(g.state.quests.done), ['Q01', 'Q02', 'Q03']);
  assert.equal(g.state.quests.active[0], 'Q04');
  assert.equal(g.state.t, 18 * 3600);
});

test('Q01 : un joueur qui a déjà sorti le banc voit l’étape reconnue et un autre dialogue', async () => {
  const g = await jouerPremierSoir({ ordre: 'explorateur' });
  assert.ok(g.state.quests.done.Q02);
});

// L'intro jouée et la donnée de test donnent le même club à 18 h : mêmes objets, même aléa, mêmes quêtes.
test('etatApresQ03 : même club que l’intro jouée (objets, caisse, aléa, quêtes, arrivées)', async () => {
  const joue = (await jouerPremierSoir()).state; const fab = (await etatApresQ03()).state;
  const objets = (s) => s.items.map(({ id, def, x, z, rot, stored, serviceable, dirt, status }) => ({ id, def, x, z, rot, stored, serviceable, dirt, status }));
  assert.deepEqual(objets(fab), objets(joue));
  for (const k of ['cashCents', 'rng', 't', 'phase', 'day', 'scenario', 'schedule', 'nextUid', 'layoutVersion']) assert.deepEqual(fab[k], joue[k], k);
  assert.deepEqual(fab.quests.done, joue.quests.done); assert.deepEqual(fab.quests.active, joue.quests.active); assert.deepEqual(fab.quests.step, joue.quests.step);
  assert.deepEqual(fab.ledger.map((e) => [e.id, e.cents]), joue.ledger.map((e) => [e.id, e.cents]));
});

test('T1 par le jeu : quatre ventes donnent 386 €, et la quête Q06 suit la clôture', async () => {
  const g = await etatApresQ03(); const n = accueillir(g, 4);
  assert.equal(n, 4);
  assert.equal(g.state.quests.active[0], 'Q06');
  assert.equal(g.closeCash().ok, true);
  assert.equal(g.state.cashCents, 38600);
  assert.ok(g.state.calls.some((c) => c.callId === 'marc_close_4'));
  assert.equal(g.interact('ticket').ok, true);
  assert.ok(g.state.quests.done.Q06 && g.state.quests.done.Q05);
  assert.equal(g.cashCheck(), true);
});

test('T1 par le jeu : zéro vente donne 218 € et le message adapté du patron', async () => {
  const g = await etatApresQ03(); accueillir(g, 0); g.closeCash();
  assert.equal(g.state.cashCents, 21800);
  assert.ok(g.state.calls.some((c) => c.callId === 'marc_close_none'));
});

test('Q07 puis Q08 : avis du lendemain, achat d’un tapis, deuxième visite mesurée', async () => {
  const g = await etatApresQ03(); accueillir(g, 4); g.closeCash(); g.interact('ticket');
  assert.equal(g.nextDay().ok, true);
  assert.equal(g.state.day, 2);
  assert.ok(g.state.reviews.length >= 1, 'un avis généré par la veille');
  assert.ok(g.state.reviews.every((r) => r.forDay === 1), 'aucun avis avant la visite');
  const avis = g.state.reviews.find((r) => r.visitId);
  g.readReview(avis.id);
  assert.equal(g.buy('treadmill_refurb').ok, true);
  assert.ok(g.state.quests.done.Q07, 'Q07 validée après l’achat');
  assert.equal(g.state.quests.active[0], 'Q08');
});

// Scénario de test déterministe : atteindre la première échéance mensuelle (J31) sans jouer 30 jours.
test('devSkipTo(31) : la première échéance débite chaque abonné actif, le registre reste cohérent, refusé hors mode développement', async () => {
  const { Game } = await S('game.js');
  const prod = Game.fresh({ seed: 5 });
  assert.equal(prod.devSkipTo(31).ok, false);
  // Graine 1812 (celle du jeu) depuis J1c : avec la graine 5, les trajets du nouveau plan font partir les quatre abonnés du
  // premier jour avant J31, et il n'y a plus de deuxième période à débiter.
  const g = Game.fresh({ seed: 1812, dev: true });
  g.state.quests.flags.tutorialShop = 'all';
  for (const o of ['bench_kit', 'lot_force', 'lockers_mod', 'wc_kit']) assert.ok(g.buy(o, `r_${o}`).ok);
  const inv = (d) => g.state.inventory.find((i) => i.def === d).uid;
  g.interact('trolley');
  assert.ok(g.place({ itemId: 'i1', x: 3, z: 5, rot: 0 }).ok); assert.ok(g.place({ uid: inv('dumbbell_rack'), x: 8, z: 6, rot: 0 }).ok);
  assert.ok(g.place({ uid: inv('lockers'), x: 11.75, z: 5, rot: 1 }).ok); assert.ok(g.place({ uid: inv('wc'), x: 1.5, z: 8, rot: 0 }).ok);
  const r = g.devSkipTo(31);
  assert.equal(r.ok, true);
  assert.equal(g.state.day, 31);
  assert.ok(g.cashCheck(), 'la caisse égale la somme du registre');
  const subs = g.state.ledger.filter((e) => e.type === 'subscription');
  assert.ok(subs.length >= 1 && subs.every((e) => e.cents === 4200));
  assert.equal(new Set(g.state.ledger.map((e) => e.id)).size, g.state.ledger.length, 'aucune écriture en double');
  assert.ok(subs.some((e) => e.period >= 1) || g.state.activeMembers === 0, 'la période 2 est débitée à J31 pour les membres actifs');
});
