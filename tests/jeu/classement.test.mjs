// Classement : ce qui est envoyé, et la ligne du joueur connecté, toujours affichée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, scorePayload, legacyPlayerId } from '../../static/jeu/js/classement-api.js';
import { initDashboard } from '../../static/jeu/js/classement-ui.js';
import { FakeNode, installFakeDom } from './helpers/fake-dom.mjs';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const id = 'a'.repeat(32);

test('pseudo : 2 à 16 lettres ou chiffres, espaces rognés', () => {
  assert.equal(cleanName('  Matthieu '), 'Matthieu');
  assert.equal(cleanName('Zoé_92'), 'Zoé_92');
  ['a', '<b>', 'x'.repeat(17), '', '-ab'].forEach((n) => assert.equal(cleanName(n), null, n));
});

test('envoi : seulement les champs prévus, en nombres entiers bornés', () => {
  const state = { totalKg: 2e27, records: 1500, rebirths: 3, counters: { crates: 42 }, kg: 5, levels: {} };
  assert.deepEqual(scorePayload(state, { id, proof: 'p' }), { id, proof: 'p', totalKg: 2e27, records: 1500, crates: 42, rebirths: 3 });
  assert.equal(scorePayload(state, { id, name: 'Matt' }).name, 'Matt');
  assert.equal(scorePayload({ totalKg: Infinity, records: 1e12, counters: {} }, { id }).records, 1e9);
  assert.equal(scorePayload({ totalKg: Infinity, records: 0, counters: {} }, { id }).totalKg, 0);
});

const board = (top, me) => ({ players: 12, totalKg: 1, crates: 1, records: 1, top, ...(me ? { me } : {}) });
const top10 = Array.from({ length: 10 }, (_, i) => ({ name: `Joueur${i}`, totalKg: 1e6 - i }));

async function mount(answers, { member = { id: 'b'.repeat(32), proof: 'p' }, storage = memory() } = {}) {
  installFakeDom([]);
  const root = new FakeNode('section');
  root.hidden = true;
  const calls = [];
  let tick = null;
  const call = async (body) => { calls.push(body); return answers(body, calls.length); };
  await initDashboard({ root, getState: () => ({ totalKg: 500, records: 1, counters: {} }), member, storage, call, every: (fn) => { tick = fn; } });
  const settle = () => new Promise((r) => { setTimeout(r, 5); });
  return { root, calls, storage, mine: () => root.querySelectorAll('.is-me'), again: async () => { tick(); await settle(); }, settle };
}

test('connexion : le joueur est inscrit et affiché tout de suite, sans rien saisir', async () => {
  const me = { rank: 1, name: 'Athlète 4821', totalKg: 500 };
  const { root, calls, mine } = await mount(() => ({ status: 200, data: board([me], me) }));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, undefined);
  assert.equal(calls[0].proof, 'p');
  assert.equal(root.hidden, false);
  assert.equal(mine().length, 1);
  assert.match(mine()[0].textContent, /Athlète 4821 \(toi\)/);
});

test('hors des dix premiers : sa ligne est ajoutée avec sa vraie place', async () => {
  const { root, mine } = await mount(() => ({ status: 200, data: board(top10, { rank: 37, name: 'Zoé', totalKg: 500 }) }));
  assert.equal(root.querySelectorAll('li').length, 11);
  assert.equal(mine()[0].getAttribute('data-place'), '37');
});

test('envoi refusé : le joueur se voit quand même, puis est inscrit à l’essai suivant', async () => {
  let open = false;
  const { root, mine, again } = await mount((body) => {
    if (!body) return { status: 200, data: board(top10) };
    return open ? { status: 200, data: board(top10, { rank: 11, name: 'Zoé', totalKg: 500 }) } : { status: 503, data: { error: 'refused' } };
  });
  assert.equal(mine().length, 1);
  assert.match(mine()[0].textContent, /Ta partie/);
  assert.match(root.querySelector('.dash-message').textContent, /nouvel essai/);
  open = true;
  await again();
  assert.match(mine()[0].textContent, /Zoé/);
  assert.equal(root.querySelector('.dash-message').textContent, '');
});

test('ancien pseudo du navigateur : repris une fois sur le compte, puis oublié ; gardé si l’envoi échoue', async () => {
  const me = { rank: 1, name: 'Matt', totalKg: 500 };
  const legacy = () => { const s = memory(); s.setItem('gl-clicker-dash', JSON.stringify({ id, name: 'Matt' })); return s; };
  const done = await mount(() => ({ status: 200, data: board([me], me) }), { storage: legacy() });
  assert.equal(done.calls[0].replaces, id);
  assert.equal(legacyPlayerId(done.storage), null);
  const failed = await mount(() => ({ status: 0, data: null }), { storage: legacy() });
  assert.equal(legacyPlayerId(failed.storage), id);
  const broken = memory();
  broken.setItem('gl-clicker-dash', '{oups');
  assert.equal(legacyPlayerId(broken), null);
});

test('changer de pseudo : envoyé, et un pseudo pris est signalé sans perdre sa ligne', async () => {
  const me = { rank: 1, name: 'Athlète 4821', totalKg: 500 };
  const { root, calls, mine, settle } = await mount((body) => (body?.name ? { status: 409, data: { error: 'refused' } } : { status: 200, data: board([me], me) }));
  root.querySelector('input').value = 'Zoé';
  root.querySelector('button').dispatch('click');
  await settle();
  assert.equal(calls.at(-1).name, 'Zoé');
  assert.match(root.querySelector('.dash-message').textContent, /déjà pris/);
  assert.equal(mine().length, 1);
});

test('identité absente : il se voit, on lui dit de recharger, aucun envoi', async () => {
  const { calls, mine, root } = await mount(() => ({ status: 200, data: board(top10) }), { member: null });
  assert.deepEqual(calls, [undefined]);
  assert.equal(mine().length, 1);
  assert.match(root.querySelector('.dash-message').textContent, /Recharge la page/);
});

test('score retiré à sa demande : dit clairement, sans sa ligne, et plus aucun envoi', async () => {
  const { calls, mine, root, again } = await mount((body) => (body ? { status: 410, data: { error: 'refused' } } : { status: 200, data: board(top10) }));
  assert.equal(mine().length, 0);
  assert.match(root.querySelector('.dash-message').textContent, /à ta demande/);
  await again();
  assert.equal(calls.filter(Boolean).length, 1);
});
