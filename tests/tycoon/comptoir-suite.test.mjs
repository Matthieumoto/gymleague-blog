// Comptoir, plusieurs clients à la suite : le panneau parle toujours de la personne qui est en face. Après un client servi, il s'efface, le
// temps court un instant, la file avance, puis il revient pour le suivant. Rien ne change dans la caisse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03 } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const IMAGE = 1 / 30;
const dom = (fn) => async () => { const env = installFakeDocument(); try { await fn(env); } finally { env.restore(); } };
const bouton = (root, texte) => root.querySelectorAll('button').find((b) => b.textContent.includes(texte));

// Premier soir : Nora, Malik et Lucie font la queue, personne n'a été servi.
async function file(env, n = 3) {
  const g = await etatApresQ03(); while (g.signals().filter((x) => x.kind === 'counter').length < n) g.advance(1 / 6);
  const { createSheets } = await S('ui/sheets.js'); const { COUNTER_QUEUE } = await S('sim/geometry.js'); const root = env.doc.createElement('div'); root.hidden = true; let fini = 0;
  const sheets = createSheets({ game: g, root, say: (r) => r, onDone: () => { fini += 1; } }); const nomDe = (v) => g.state.people[v.personId].name;
  return { g, root, sheets, fini: () => fini, panneau: () => (root.hidden ? null : root.querySelector('.talk-who').querySelector('strong').textContent),
    enFace: () => nomDe(Object.values(g.state.visitors).reduce((a, b) => (Math.hypot(b.x - COUNTER_QUEUE.x, b.z - COUNTER_QUEUE.z) < Math.hypot(a.x - COUNTER_QUEUE.x, a.z - COUNTER_QUEUE.z) ? b : a))),
    image: () => { g.advance(IMAGE); sheets.tick(IMAGE); } };
}

test('trois clients à la suite : à chaque instant, le panneau est celui de la personne en face', dom(async (env) => {
  const t = await file(env); const vus = []; const { NEXT_CLIENT } = await S('ui/sheets.js'); t.sheets.open('counter'); assert.equal(t.panneau(), 'Nora'); assert.equal(t.g.paused, true);
  for (let k = 0; k < 3; k += 1) {
    vus.push(t.panneau()); assert.equal(t.panneau(), t.enFace()); bouton(t.root, 'Encaisser').click(); if (k === 2) break;
    assert.deepEqual([t.root.hidden, t.root.children.length, t.sheets.kind, t.sheets.awaiting, t.g.paused], [true, 0, 'counter', true, false], 'panneau effacé, le temps court');
    let s = 0; while (t.root.hidden && s < 5) { t.image(); s += IMAGE; }
    assert.ok(s >= NEXT_CLIENT.min && s <= 2, `suivant après ${s.toFixed(2)} s`); assert.deepEqual([t.sheets.awaiting, t.g.paused], [false, true]);
  }
  assert.deepEqual(vus, ['Nora', 'Malik', 'Lucie']); assert.deepEqual([t.sheets.kind, t.root.hidden, t.fini()], [null, true, 1], 'plus personne : l’écran se ferme'); assert.equal(t.g.state.cashCents, 23500 + 3 * 4200);
}));

test('Échap pendant que la file avance : l’écran se ferme, rien ne se rouvre seul', dom(async (env) => {
  const t = await file(env); t.sheets.open('counter'); bouton(t.root, 'Encaisser').click(); assert.equal(t.sheets.closable, true); t.sheets.close();
  for (let i = 0; i < 120; i += 1) t.image(); assert.deepEqual([t.sheets.kind, t.sheets.awaiting, t.root.hidden, t.g.paused], [null, false, true, false]);
}));

test('suivant encore loin (il revient de son essai) : la main est rendue au joueur, pas de panneau pour quelqu’un d’absent', dom(async (env) => {
  const t = await file(env, 1); t.sheets.open('counter'); const loin = { ...t.g.atCounter()[0], id: 'v99', personId: 'sami', state: 'counter_return', counterWait: 0, x: 11, z: 5, path: null }; t.g.state.visitors.v99 = loin; t.g.state.visits.v99 = loin; t.g.state.queue.push('v99');
  bouton(t.root, 'Encaisser').click(); for (let i = 0; i < 90 && t.sheets.kind; i += 1) { t.image(); assert.equal(t.root.hidden, true); } assert.deepEqual([t.sheets.kind, t.fini(), t.g.paused], [null, 1, false]);
}));

test('E alors que le suivant fait ses derniers pas : le panneau l’attend, puis s’ouvre pour lui', dom(async (env) => {
  const t = await file(env); t.g.serve(t.g.atCounter()[0].id, { type: 'sell', payment: 'card' }); t.g.advance(1 / 6); assert.equal(t.g.atDesk(), null);
  t.sheets.open('counter', { coming: true }); assert.deepEqual([t.panneau(), t.sheets.awaiting, t.g.paused], [null, true, false]); let s = 0; while (t.root.hidden && s < 5) { t.image(); s += IMAGE; }
  assert.equal(t.panneau(), 'Malik'); assert.ok(s < 1, `${s.toFixed(2)} s`); assert.equal(t.g.paused, true);
}));

test('un client traverse la salle pour revenir signer : celui qui est déjà au comptoir passe', dom(async (env) => {
  const t = await file(env, 1); const s = t.g.state; const nora = t.g.atCounter()[0]; const loin = { ...nora, id: 'v99', personId: 'sami', state: 'counter_return', counterWait: 0, x: 11, z: 5, path: null }; s.visitors.v99 = loin; s.visits.v99 = loin; s.queue = ['v99', nora.id];
  while (Math.abs(nora.z - 1.75) > 0.05) t.g.advance(IMAGE); assert.equal(loin.counterWait, 0, 'encore en chemin'); assert.equal(t.g.atDesk(), nora); t.sheets.open('counter'); assert.equal(t.panneau(), 'Nora');
}));

test('atDesk : le premier arrivé, une fois en place ; personne tant qu’il marche ; une partie rechargée ne bloque pas', async () => {
  const g = await etatApresQ03(); assert.equal(g.atDesk(), null); while (!g.atCounter().length) g.advance(1 / 6); assert.equal(g.atDesk().personId, 'nora');
  const v = g.atDesk(); Object.assign(v, { x: 7, z: 3 }); assert.equal(g.atDesk(), null, 'elle marche vers le comptoir'); const { Game } = await S('game.js'); assert.equal(Game.restore(g.serialize(), { dev: true }).atDesk().personId, 'nora');
});
