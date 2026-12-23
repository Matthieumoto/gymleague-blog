// Appels de Marc en jeu (contrat docs/jeux/J3B-HISTOIRE.md, H30 à H33) : l'inconnu au bout du fil, les mots du moment ({caisse}, {toi}), l'appel du
// soir décroché le lendemain. Et la règle des sauvegardes : à la donnée hero près, l'histoire ne change pas une partie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, menage } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const EUR = (t) => `${t}\u00a0€`;
const sonne = (g) => { g.interact('curtain'); g.interact('breaker'); return g.ringing(); };
// Premier soir servi par les vraies commandes : tout le monde signe, la fuite est réglée, puis la caisse est clôturée.
async function premierSoir({ hero = null, avant = () => {} } = {}) {
  const g = await etatApresQ03(); if (hero) g.nameHero(hero); avant(g);
  for (let i = 0; i < 40000 && g.state.phase !== 'closed'; i += 1) {
    g.advance(1 / 6); for (const v of g.atCounter()) g.serve(v.id, v.state === 'counter_wait' ? { type: 'sell', payment: 'card' } : { type: 'dismiss' });
    const w = g.waitingDecision(); if (w) g.intervene(w.id, w.decisionInfo.canRotate ? 'rotate' : 'wait');
    if (g.state.quests.flags.leakStarted && !g.state.quests.flags.leakFixed) for (const id of ['leak_close', 'leak_clean', 'leak_open']) g.interact(id);
  }
  assert.equal(g.closeCash().ok, true); g.interact('ticket'); return g;
}

test('premier appel : un inconnu, sans nom ni visage, jusqu’à sa dernière réplique', async () => {
  const { Game } = await S('game.js'); const { waitingLines, placeIndicators } = await S('fp/indicators.js'); const g = Game.fresh(); const c = sonne(g); const v = g.callView(c);
  assert.deepEqual([v.from, v.role, v.stranger, v.person, v.ask, v.lines.length], ['Quelqu’un', 'au téléphone', true, null, 'name', 3]); assert.match(v.lines[0], /^Allô \?/);
  const [s] = g.signals(); assert.deepEqual([s.kind, s.name], ['call', '']); const [line] = waitingLines(g.signals()).lines; assert.deepEqual([line.text, line.person], ['Le téléphone sonne au bureau', null]);
  const [mark] = placeIndicators(g.signals(), { x: 6, y: 1.65, z: 5, yaw: 0, pitch: 0, fov: 75 }, { width: 1280, height: 720 }); assert.deepEqual([mark.person, mark.name], [null, 'Téléphone']);
  const r = g.answerCall(c.id, 'equipped'); assert.equal(r.reply.length, 3); assert.match(r.reply.at(-1), /Je m’appelle Marc\. Et toi \?$/);
  const after = g.callView(c); assert.deepEqual([after.from, after.role, after.stranger, after.person], ['Marc', 'ancien gérant', false, 'marc']);
});

test('liste « En attente » : le téléphone pour l’inconnu, le visage de Marc ensuite', async (t) => {
  const env = installFakeDocument(); t.after(() => env.restore()); const { createWaitingView } = await S('fp/indicators.js'); const call = { kind: 'call', id: 'call1', callId: 'marc_intro', x: 1, z: 1 };
  const row = (name) => { const view = createWaitingView(); view.update([{ ...call, name }]); return view.el; };
  assert.equal(row('').querySelector('.face'), null); assert.match(row('').textContent, /Le téléphone sonne au bureau/); assert.equal(row('Marc').querySelector('.face').dataset.person, 'marc');
});

test('premier appel : même texte quel que soit l’ordre, même banc déjà sorti et salle déjà propre', async () => {
  const { Game } = await S('game.js'); const plain = Game.fresh(); const early = Game.fresh(); early.interact('trolley'); menage(early);
  assert.deepEqual(early.callView(sonne(early)).lines, plain.callView(sonne(plain)).lines);
});

test('appel du soir, décroché après un achat du jour 2 : la réplique dit toujours 386,00 €', async () => {
  const g = await premierSoir({ hero: 'Samir' }); assert.equal(g.state.cashCents, 38600); const c = g.ringing(); assert.equal(c.callId, 'marc_close_4');
  const label = () => g.callView(c).answers[0].label; const dit = `« ${EUR('386,00')}. Les quatre ont signé. »`; assert.equal(label(), dit);
  assert.equal(g.nextDay().ok, true); assert.equal(g.buy('treadmill_refurb').ok, true); assert.ok(g.state.cashCents < 38600); assert.equal(label(), dit);
  assert.deepEqual([g.signals().find((s) => s.id === c.id).name, g.callView(c).from, g.callView(c).ask], ['Marc', 'Marc', null]);
  assert.equal(g.answerCall(c.id, 'ok').reply[0], 'Quatre sur quatre, Samir. Moi, je me serais arrêté là.'); assert.deepEqual(g.answerCall(c.id, 'ok').reply, g.callView(c).answers[0].reply, 'rejoué : mêmes mots');
});

test('mots du moment : la caisse du moment sans clôture, un prénom placé tel quel', async () => {
  const { callText } = await S('sim/quests.js'); const state = { cashCents: 22600, hero: null }; const say = (o, call, t) => callText({ ...state, ...o }, call, t);
  assert.equal(say({}, { day: 1 }, '{caisse}'), EUR('226,00')); assert.equal(say({ report: { 1: { closing: 38600 } } }, { day: 1 }, '{caisse}'), EUR('386,00')); assert.equal(say({ report: { 1: { closing: 38600 } } }, null, '{caisse}'), EUR('226,00'));
  assert.equal(say({}, null, 'Voilà{toi}.'), 'Voilà.'); for (const name of ['$&', '<b>', '{caisse}', '{toi}']) assert.equal(say({ hero: { v: 1, name } }, null, 'Voilà{toi}.'), `Voilà, ${name}.`);
  assert.equal(say({ hero: { v: 1, name: 'Zoé' } }, null, '{caisse}{toi}{toi}'), `${EUR('226,00')}, Zoé, Zoé`);
});

test('sauvegarde : une même partie, avec et sans prénom, est identique à hero près', async () => {
  const { momentOf } = await S('fp/moment.js'); const { pagesOf } = await S('fp/notebook.js');
  const lire = (g) => { momentOf(g.state); pagesOf(g.state); g.pcAccess(); g.capShown(); g.pickUpCap(); };
  const sans = await premierSoir(); const avec = await premierSoir({ hero: 'Zoé', avant: lire }); lire(avec);
  for (const g of [sans, avec]) { g.answerCall(g.ringing().id, 'ok'); g.nextDay(); }
  assert.deepEqual([JSON.parse(sans.serialize()).hero, JSON.parse(avec.serialize()).hero], [null, { v: 1, name: 'Zoé' }]); assert.equal(avec.serialize().replace('{"v":1,"name":"Zoé"}', 'null'), sans.serialize());
  assert.equal(avec.cashCheck(), true);
});
