// Écrans de la déco et des stats : application Déco du PC (peindre, toutes, zones, enlever, tout remettre), fiche du héros et sa touche ; teintes du rendu.
import test from 'node:test'; import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs'; import { bureau } from './helpers/bureau.mjs'; import { installFakeDocument } from './helpers/fake-dom.mjs';
const club = async () => { const g = await clubEquipe({ seed: 5 }); g.devSkipTo(6); return g; };

test('PC : peindre une machine, une zone, enlever une décoration, tout remettre d’origine en deux clics', async () => {
  const g = await club(); await bureau(g, (t) => {
    const cle = (k) => t.win('deco').querySelector(`[data-key="${k}"]`); t.dockIcone('deco').click(); const [it] = g.state.items.filter((i) => !i.stored);
    assert.equal(cle('reset'), null); cle('pot:#2457c5').click(); assert.equal(g.state.decor, undefined, 'choisir un pot ne change rien'); cle(`tint:${it.id}`).click(); assert.deepEqual(g.decor.tints(it.id), ['#2457c5', null]);
    cle('part:1').click(); cle(`tint:${it.id}`).click(); assert.deepEqual(g.decor.tints(it.id), ['#2457c5', '#2457c5']); cle('pot:none').click(); cle(`tint:${it.id}`).click(); assert.deepEqual(g.decor.tints(it.id), ['#2457c5', null]);
    cle('seg:salle').click(); const libre = cle('pot:free'); libre.value = '#123456'; libre.fire('input'); cle('zone:murs').click(); assert.deepEqual(g.state.decor.salle, [['murs', '#123456']]);
    cle('seg:deco').click(); cle('hide:plante-bureau').click(); assert.deepEqual(g.state.decor.caches, ['plante-bureau']); cle('hide:plante-bureau').click(); assert.deepEqual(g.state.decor.caches, []);
    cle('reset').click(); assert.ok(g.state.decor, 'un clic ne suffit pas'); cle('reset').click(); assert.equal(g.state.decor, undefined);
  });
});
test('fiche du héros : forces, records, forme du jour ; cachée sous un écran, elle revient ; lecture seule', async () => {
  const env = installFakeDocument(); try {
    const { createStatsCard } = await S('ui/statscard.js'); const g = await club(); g.state.body = { v: 1, depuis: 1, force: 2350, endurance: 1200, mobilite: 900, jour: 6, reps: 8, series: 12, charges: { bench: 42.5, treadmill: 7.5 }, tenue: 'auto', coupe: 'origine' };
    const avant = g.serialize(); const c = createStatsCard({ game: g }); assert.equal(c.el.hidden, true); c.toggle(); assert.equal(c.el.hidden, false); const lu = c.el.textContent; for (const x of ['23,5', '12,0', '9,0', 'Développé couché', '42,5', 'Course', '7,5', '12 séries']) assert.ok(lu.includes(x), `${x} dans ${lu}`);
    c.frame(1000, false); assert.equal(c.el.hidden, true); assert.equal(c.open, true); c.frame(1100, true); assert.equal(c.el.hidden, false); c.toggle(); assert.equal(c.el.hidden, true); assert.equal(g.serialize(), avant);
  } finally { env.restore(); }
});
test('partie neuve : la fiche s’ouvre sans corps ni record', async () => {
  const env = installFakeDocument(); try { const { createStatsCard } = await S('ui/statscard.js'); const { Game } = await S('game.js'); const c = createStatsCard({ game: Game.fresh({ dev: true }) }); c.toggle(); assert.match(c.el.textContent, /Aucun pour l’instant/); } finally { env.restore(); }
});
test('touche : C par défaut, réglable ; qui l’avait déjà donnée garde la sienne', async () => {
  const k = await S('fp/keys.js'); assert.equal(k.DEFAULT_KEYS.stats, 'KeyC'); assert.equal(k.ACTION_LABELS.stats, 'Voir mes stats'); const { stats, ...avant } = k.DEFAULT_KEYS; assert.equal(k.sanitizeKeys(avant).stats, stats);
  const pris = k.sanitizeKeys({ ...avant, move: 'KeyC' }); assert.equal(pris.move, 'KeyC'); assert.notEqual(pris.stats, 'KeyC'); assert.equal(new Set(Object.values(pris)).size, k.ACTIONS.length);
});
