// Une partie d'un an, machines achetées au fil des jours : chaque envoi est jugé par la vraie validation PHP. Lancer avec GL_APP_DIR=<dépôt de l'app>.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { MAX_ENVOI, MAX_ETAT, allege, partie, refus, suite } from './helpers/allegee.mjs';

test('365 jours : chaque envoi est admis par le serveur, la partie reste sous les limites et la caisse est juste', async (t) => {
  await allege(async () => {
    const { g, etats } = await partie(5, 365); assert.equal(g.state.day, 365); assert.ok(g.cashCheck()); assert.equal(g.state.books.through, 330);
    assert.deepEqual(refus(suite(etats)), []); const poids = Buffer.byteLength(etats.at(-1)); const envoi = Buffer.byteLength(JSON.stringify({ state: etats.at(-1) }));
    t.diagnostic(`J365 : ${Math.round(poids / 1024)} Ko, envoi ${Math.round(envoi / 1024)} Ko`); assert.ok(poids < 0.25 * MAX_ETAT && envoi < 0.25 * MAX_ENVOI);
    // En pleine soirée, les visites du jour pèsent en plus : le plus gros envoi, et le serveur les admet.
    const soir = []; let n = 0; const { devFastForward } = await S('game.js'); devFastForward(g.state, 366, { onSync: () => { n += 1; if (n % 600 === 0) soir.push(g.serialize()); } });
    const pic = Math.max(...soir.map((e) => Buffer.byteLength(JSON.stringify({ state: e })))); t.diagnostic(`soirée : ${Math.round(pic / 1024)} Ko au plus, ${soir.length} envois`); assert.ok(soir.length > 5 && pic < 0.35 * MAX_ENVOI);
    assert.deepEqual(refus(suite([etats.at(-1), ...soir])), []);
  });
});
