// Classement : ce qui est envoyé, et rien sans pseudo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, scorePayload, loadPlayer, savePlayer, newPlayerId } from '../../static/jeu/js/dashboard-api.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const id = 'a'.repeat(32);

test('pseudo : 2 à 16 lettres ou chiffres, espaces rognés', () => {
  assert.equal(cleanName('  Matthieu '), 'Matthieu');
  assert.equal(cleanName('Zoé_92'), 'Zoé_92');
  ['a', '<b>', 'x'.repeat(17), '', '-ab'].forEach((n) => assert.equal(cleanName(n), null, n));
});

test('envoi : seulement les champs prévus, en nombres entiers bornés', () => {
  const state = { totalKg: 2e27, records: 1500, rebirths: 3, counters: { crates: 42 }, kg: 5, levels: {} };
  assert.deepEqual(scorePayload(state, { id, name: 'Matt' }), { id, name: 'Matt', totalKg: 2e27, records: 1500, crates: 42, rebirths: 3 });
  assert.equal(scorePayload({ totalKg: Infinity, records: 1e12, counters: {} }, { id, name: 'Matt' }).records, 1e9);
  assert.equal(scorePayload({ totalKg: Infinity, records: 0, counters: {} }, { id, name: 'Matt' }).totalKg, 0);
});

test('joueur : mémorisé à part de la partie, effaçable, contenu abîmé ignoré', () => {
  const storage = memory();
  assert.equal(loadPlayer(storage), null);
  savePlayer(storage, { id, name: 'Matt' });
  assert.deepEqual(loadPlayer(storage), { id, name: 'Matt' });
  savePlayer(storage, null);
  assert.equal(loadPlayer(storage), null);
  storage.setItem('gl-clicker-dash', '{oups');
  assert.equal(loadPlayer(storage), null);
});

test('identifiant : 32 caractères hexadécimaux, différent à chaque fois', () => {
  assert.match(newPlayerId(), /^[a-f0-9]{32}$/);
  assert.notEqual(newPlayerId(), newPlayerId());
});
