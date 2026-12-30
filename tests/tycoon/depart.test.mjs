// Page fermée : la partie doit partir même quand elle dépasse ce que le navigateur accepte au départ (64 Ko). L'envoi de départ est serré (ui/shrink.js)
// et va à une adresse propre à Gym Tycoon ; les envois ordinaires et Bench Clicker ne changent pas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { S } from './helpers.mjs';
import { allege, partie } from './helpers/allegee.mjs';
import { createSync } from '../../static/jeu/js/sync.js';
import { createAccountApi } from '../../static/jeu/js/account-api.js';

const DEPART_MAX = 65536;      // limite des navigateurs, tous envois « keepalive » en vol compris
const relire = (octets) => inflateRawSync(octets).toString('utf8');
const reponse = (status, data) => ({ status, json: async () => data });
function reseau() {
  const vus = [];
  const fetchImpl = async (url, o) => {
    vus.push({ url, ...o }); const poids = o.body ? (typeof o.body === 'string' ? Buffer.byteLength(o.body) : o.body.byteLength) : 0;
    if (o.keepalive && poids > DEPART_MAX) throw new TypeError('Failed to fetch');
    return url.endsWith('session.php') ? reponse(200, { ok: true, authenticated: true, csrf: 'jeton', accountRef: 'a' }) : reponse(200, { ok: true, revision: 8, savedAt: 1 });
  };
  return { vus, fetchImpl };
}

test('serré puis relu par zlib : le même texte, accents, répétitions et textes minuscules compris', async () => {
  const { deflate } = await S('ui/shrink.js');
  let bruit = ''; let x = 7; for (let i = 0; i < 70000; i += 1) { x = (x * 48271) % 2147483647; bruit += String.fromCharCode(32 + (x % 900)); }
  // Fréquences de Fibonacci, mélangées : les codes dépasseraient les 15 bits permis, il faut les réduire.
  const lettres = []; for (let k = 0, a = 1, b = 1; k < 24; k += 1, [a, b] = [b, a + b]) lettres.push(...String.fromCharCode(40 + k).repeat(a)); let r = 9; for (let k = lettres.length - 1; k > 0; k -= 1) { r = (r * 48271) % 2147483647; const m = r % (k + 1); [lettres[k], lettres[m]] = [lettres[m], lettres[k]]; }
  for (const t of ['', 'a', 'ab', 'aaa', 'é'.repeat(5), 'abc'.repeat(40000), 'a'.repeat(258), 'a'.repeat(259), 'a'.repeat(100000), '😀 “soirée”', bruit, `${bruit}${bruit}`, lettres.join('')]) assert.equal(relire(deflate(new TextEncoder().encode(t))), t, `${t.length} caractères`);
});

test('grosse partie : le départ tient sous la limite du navigateur, avec de la marge', () => allege(async () => {
  const { deflate } = await S('ui/shrink.js'); const { g } = await partie(5, 90, 15); const texte = JSON.stringify({ state: g.serialize() });
  assert.ok(Buffer.byteLength(texte) > 2 * DEPART_MAX, 'une grosse partie'); const serre = deflate(new TextEncoder().encode(texte));
  assert.equal(relire(serre), texte); assert.ok(serre.length < 50000, `${serre.length} octets`);
}));

test('page fermée avec une grosse partie : un envoi de départ serré, accepté ; le contenu et les en-têtes suivent', async () => {
  const { leaveFetch } = await S('ui/leavefetch.js'); const { vus, fetchImpl } = reseau(); const api = createAccountApi({ fetchImpl: leaveFetch(fetchImpl), base: 'https://app.gymleague.fr' }); await api.session();
  const etat = JSON.stringify({ mots: Array.from({ length: 9000 }, (_, i) => `visite ${i}`) }); const etats = [];
  const sync = createSync({ api, game: 'gym_tycoon', accountRef: 'a', playSession: 's', revision: 7, serialize: () => etat, onStatus: (i) => etats.push(i.status) });
  sync.flushQuick(); await new Promise((r) => { setTimeout(r, 20); });
  const envoi = vus.at(-1); assert.equal(vus.length, 2); assert.equal(envoi.url, 'https://app.gymleague.fr/api/games/sync-tycoon.php'); assert.equal(envoi.keepalive, true); assert.ok(envoi.body.byteLength < 60000);
  assert.equal(envoi.headers['Content-Type'], 'application/octet-stream'); assert.equal(envoi.headers['X-GL-CSRF'], 'jeton'); assert.equal(envoi.credentials, 'include');
  const lu = JSON.parse(relire(envoi.body)); assert.deepEqual([lu.game, lu.expectedRevision, lu.playSession, lu.state], ['gym_tycoon', 7, 's', etat]); assert.deepEqual(etats, ['syncing', 'saved']);
});

test('le reste ne change pas : envoi ordinaire, petite partie au départ ; trop grosse même serrée, envoi sans priorité de départ', async () => {
  const { leaveFetch } = await S('ui/leavefetch.js'); const { vus, fetchImpl } = reseau(); const f = leaveFetch(fetchImpl); const url = 'https://app.gymleague.fr/api/games/sync.php';
  const gros = JSON.stringify({ s: 'répété '.repeat(20000) }); const cas = [{ body: gros, keepalive: false }, { body: '{"petit":1}', keepalive: true }, { method: 'GET', keepalive: false }];
  for (const o of cas) { await f(url, o); assert.equal(vus.at(-1).url, url); assert.equal(vus.at(-1).body, o.body); assert.equal(vus.at(-1).keepalive, o.keepalive); }
  let x = 7; const hasard = Array.from({ length: 200000 }, () => { x = (x * 48271) % 2147483647; return String.fromCharCode(35 + (x % 56)); }).join('');
  await f(url, { body: hasard, keepalive: true }); assert.deepEqual([vus.at(-1).url, vus.at(-1).keepalive, vus.at(-1).body], [url, false, hasard]);
});

test('le vrai jeu ouvre son compte avec cet envoi de départ', async () => {
  const { readFileSync } = await import('node:fs'); const code = readFileSync(new URL('../../static/jeux/gym-tycoon/js/ui/app.js', import.meta.url), 'utf8');
  assert.match(code, /enter\(createAccountApi\(\{ fetchImpl: leaveFetch\(\) \}\)\)/);
});
