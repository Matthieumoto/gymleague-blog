// Couleurs et déco (sim/decor.js) : règles, sauvegarde, bloc abîmé ; mêmes listes que le serveur, qui accepte la partie honnête et refuse chaque entorse.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path';
import { S, clubEquipe } from './helpers.mjs'; import { allege, copie, refus, suite } from './helpers/allegee.mjs';
const [D, { DECOR_V, HIDEABLE, POTS, ZONES }, { Game }, { readSaveVersion }] = await Promise.all(['sim/decor.js', 'data/decor.js', 'game.js', 'sim/migrate.js'].map(S));
const ROUGE = '#d62828'; const BLEU = '#2457c5'; const club = async () => { const g = await clubEquipe({ seed: 5 }); g.devSkipTo(6); return g; };

test('rien de changé : aucun bloc, la sauvegarde reste la même au caractère près', async () => {
  const g = await club(); const avant = g.serialize(); assert.equal(g.state.decor, undefined); const id = g.state.items[0].id;
  assert.ok(g.decor.tint(id, 0, ROUGE).ok); assert.ok(g.decor.tint(id, 0, null).ok); assert.equal('decor' in g.state, false, 'revenu d’origine, le bloc part'); assert.equal(g.serialize(), avant);
});
test('objet : structure et détails, un seul ou tous les mêmes', async () => {
  const g = await club(); const s = g.state; const memes = s.items.filter((i) => s.items.filter((x) => x.def === i.def).length > 1); const [a] = memes.length ? memes : s.items;
  g.decor.tint(a.id, 0, '#D62828'); g.decor.tint(a.id, 1, BLEU); assert.deepEqual(D.tintsOf(s, a.id), [ROUGE, BLEU], 'minuscules, comme le serveur');
  const bloc = s.decor; g.decor.tint(a.id, 1, ROUGE, { like: true }); assert.notEqual(s.decor, bloc, 'bloc remplacé, jamais modifié'); for (const i of s.items.filter((x) => x.def === a.def)) assert.equal(D.tintsOf(s, i.id)[1], ROUGE);
  assert.deepEqual(D.tintsOf(s, 'inconnu'), [null, null]);
});
test('refus : couleur, partie, objet, zone ou décoration inconnus ; rien ne change', async () => {
  const g = await club(); const { id } = g.state.items[0];
  for (const r of [g.decor.tint(id, 0, 'rouge'), g.decor.tint(id, 0, '#fff'), g.decor.tint(id, 2, ROUGE), g.decor.tint('zz', 0, ROUGE), g.decor.zone('plafond', ROUGE), g.decor.zone('murs', 'x'), g.decor.hide('banc', true), g.decor.tint(id, 0, undefined)]) { assert.equal(r.ok, false); assert.ok(r.message); }
  assert.equal(g.state.decor, undefined);
});
test('un objet parti sort du bloc', async () => {
  const g = await club(); const s = g.state; const [a, b] = s.items; g.decor.tint(a.id, 0, ROUGE); g.decor.tint(b.id, 0, ROUGE); s.items = s.items.filter((i) => i !== a); g.decor.zone('murs', BLEU); assert.deepEqual(s.decor.objets.map((r) => r[0]), [b.id]);
});
test('écran : zones, décorations reçues seulement, tout remettre d’origine', async () => {
  const g = await club(); const s = g.state; const vue = D.decorView(s, { given: ['fanions'], wall: false }); assert.deepEqual(vue.deco.map((d) => d.id), ['plante-comptoir', 'plante-bureau', 'fanions']); assert.equal(vue.changed, false);
  assert.ok(D.decorView(s, { wall: true }).deco.some((d) => d.id === 'prenoms')); g.decor.zone('murs', BLEU); g.decor.hide('fanions', true); assert.equal(D.zoneColor(s, 'murs'), BLEU); assert.equal(D.isHidden(s, 'fanions'), true);
  assert.equal(g.decor.view().zones[0].color, BLEU); g.decor.hide('fanions', false); assert.equal(D.isHidden(s, 'fanions'), false); g.decor.reset(); assert.equal(s.decor, undefined);
});
test('sauvegarde : relue à l’identique ; abîmée ou plus récente, refusée', async () => {
  const g = await club(); g.decor.tint(g.state.items[0].id, 1, ROUGE); g.decor.zone('sol', BLEU); const json = g.serialize(); assert.deepEqual(Game.restore(json).state.decor, g.state.decor);
  const s = JSON.parse(json); assert.throws(() => readSaveVersion({ ...s, decor: { ...s.decor, v: DECOR_V + 1 } }), { name: 'SaveVersionError' }); assert.throws(() => readSaveVersion({ ...s, decor: { ...s.decor, salle: [['murs', 'x']] } }), /déco invalide/);
});
test('parité : zones et décorations du serveur', () => {
  const php = readFileSync(join(process.env.GL_APP_DIR, 'includes', 'games_tycoon_decor.php'), 'utf8'); const liste = (nom) => [...php.match(new RegExp(`const ${nom} = \\[([^\\]]*)\\]`))[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(liste('GL_TYCOON_DECOR_ZONES'), ZONES.map((z) => z.id)); assert.deepEqual(liste('GL_TYCOON_DECOR_HIDEABLE'), HIDEABLE.map((d) => d.id)); for (const [c] of POTS) assert.match(c, /^#[0-9a-f]{6}$/);
});
test('serveur : partie honnête acceptée, chaque entorse refusée, comme le jeu', async () => allege(async () => {
  const g = await club(); const avant = g.serialize(); const id = g.state.items[0].id; g.decor.tint(id, 0, ROUGE); g.decor.zone('murs', BLEU); g.decor.hide('plante-bureau', true); const bon = JSON.parse(g.serialize()); assert.deepEqual(refus(suite([avant, JSON.stringify(bon)])), []);
  const faux = [{ v: 2 }, { v: '1' }, { objets: { a: 1 } }, { objets: [[id, null, null]] }, { objets: [[id, ROUGE]] }, { objets: [[id, 'red', null]] }, { objets: [[id, `${ROUGE}\n`, null]] }, { objets: [['<b>', ROUGE, null]] }, { objets: [[id, ROUGE, null], [id, BLEU, null]] }, { objets: Array.from({ length: 201 }, (_, i) => [`x${i}`, ROUGE, null]) },
    { salle: [['plafond', ROUGE]] }, { salle: [['murs', ROUGE], ['murs', BLEU]] }, { salle: [['murs', null]] }, { caches: ['banc'] }, { caches: ['fanions', 'fanions'] }, { plus: 1 }];
  for (const f of faux) { const decor = { ...bon.decor, ...f }; assert.equal(D.soundDecor(decor), false, JSON.stringify(f).slice(0, 60)); assert.equal(refus(suite([avant, JSON.stringify({ ...bon, decor })])).length, 1, JSON.stringify(f).slice(0, 60)); }
}));
