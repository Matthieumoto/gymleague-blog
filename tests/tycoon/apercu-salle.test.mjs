// Aperçu du mode local (?local=1&apercu=salle, sim/preview.js) : une partie neuve menée par ses vraies commandes jusqu'à la salle abandonnée,
// prête à nettoyer. Il remplace le banc d'essai « drap et chiffon », dont les gestes sont passés dans le jeu. ?apercu=drap reste valable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, menage } from './helpers.mjs';

const G = async () => (await S('game.js')).Game;
const etape = (g) => { const o = g.objective(); return `${o.quest}/${o.step}`; };

test('aperçu : seulement en mode développement ; « salle » et l’ancienne adresse « drap » mènent au même endroit ; un nom inconnu ne fait rien', async () => {
  const Game = await G(); const { PREVIEW_KINDS } = await S('sim/preview.js'); assert.deepEqual([...PREVIEW_KINDS], ['salle', 'drap']);
  assert.equal(etape(Game.fresh({ preview: 'salle' })), 'Q01/curtain', 'hors développement : jamais d’aperçu');
  for (const nom of ['autre', '', null, undefined, 'constructor', '__proto__']) assert.equal(etape(Game.fresh({ dev: true, preview: nom })), 'Q01/curtain', String(nom));
  const salle = Game.fresh({ dev: true, preview: 'salle' }); assert.equal(etape(salle), 'Q01/sheets');
  assert.equal(Game.fresh({ dev: true, preview: 'drap' }).serialize(), salle.serialize());
});

test('aperçu : la même partie que jouée à la main ; courant rétabli, téléphone muet, caisse entière, tout est sale', async () => {
  const Game = await G(); const g = Game.fresh({ dev: true, seed: 77, preview: 'salle' }); const main = Game.fresh({ dev: true, seed: 77 });
  main.interact('curtain'); main.interact('breaker'); main.answerCall(main.ringing().id, 'equipped'); assert.equal(g.serialize(), main.serialize());
  assert.deepEqual([g.state.quests.flags.power, g.ringing(), g.state.cashCents, g.cashCheck(), g.running], [true, null, 60000, true, false]);
  const r = g.renov(); assert.deepEqual([r.active, r.clean, r.left], [true, false, 15]); assert.ok(r.zones.every((z) => z.percent === 0)); assert.ok(!/preview|aper/i.test(g.serialize()));
});

test('aperçu : le ménage se joue jusqu’au bout, puis la mission suivante commence', async () => {
  const Game = await G(); const { ZONES } = await S('data/renov.js'); const g = Game.fresh({ dev: true, preview: 'salle' });
  for (const z of ZONES.filter((x) => x.kind === 'sheet')) assert.deepEqual(g.interactAt(z.id, z.stand), { ok: true, message: '', open: 'renov', id: z.id }, z.id);
  assert.equal(g.photoReady(), false); menage(g); assert.deepEqual([etape(g), g.photoReady()], ['Q02/chassis', true]);
});
