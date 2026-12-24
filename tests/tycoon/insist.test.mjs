// Fichiers refusés par l'hébergeur (429) : le jeu redemande, et la caisse n'est plus jamais en formes simples pour un seul refus.
import test from 'node:test'; import assert from 'node:assert/strict'; import { S } from './helpers.mjs';
const { insist, fetchOk, WAITS } = await S('ui/insist.js'); const vite = { timers: { setTimeout: (f) => { queueMicrotask(f); } }, random: () => 0.5 };
const refus = (status) => Object.assign(new Error(`réponse ${status}`), { response: { status } });
test('deux refus, puis le fichier arrive', async () => { let n = 0; assert.equal(await insist(async () => { n += 1; if (n < 3) throw refus(429); return 'caisse'; }, vite), 'caisse'); assert.equal(n, 3); });
test('un fichier qui n’existe pas n’est demandé qu’une fois', async () => { let n = 0; await assert.rejects(insist(async () => { n += 1; throw refus(404); }, vite), /404/); assert.equal(n, 1); });
test('après tous les essais, la dernière erreur est dite', async () => { let n = 0; await assert.rejects(insist(async () => { n += 1; throw refus(503); }, vite), /503/); assert.equal(n, WAITS.length + 1); });
test('fetchOk insiste sur une mauvaise réponse', async (t) => { const vrai = globalThis.fetch; t.after(() => { globalThis.fetch = vrai; }); let n = 0; globalThis.fetch = async () => { n += 1; return { ok: n > 1, status: n > 1 ? 200 : 429 }; }; assert.equal((await fetchOk('x', vite)).status, 200); assert.equal(n, 2); });
test('l’attente grandit et reste sous une minute en tout', () => { assert.ok(WAITS.every((w, i) => !i || w > WAITS[i - 1])); assert.ok(WAITS.reduce((a, b) => a + b) < 60); });
