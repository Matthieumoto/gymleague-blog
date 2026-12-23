// Noms écrits par le joueur (sim/names.js, H28) : ce que le jeu accepte, le serveur doit l'accepter tel quel. La règle du serveur est rejouée
// ici par ses trois expressions (docs/jeux/J3B-HISTOIRE.md, H56) ; la parité avec le vrai PHP est dans parite-noms.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const N = () => S('sim/names.js');
const NAME_MAX = 28;
const SHAPE = /[^\S ]| {2}|^ | $|^[\u200d\ufe00-\ufe0f]|\u200d$|\p{M}{3}/u;
const VISIBLE = /[^\s\p{M}\u200d\ufe00-\ufe0f]/u;
const FAMILY = '👩\u200d👩\u200d👧';

async function serverAccepts(name) {
  const { NAME_FORBIDDEN } = await N(); const points = Array.from(name).map((c) => c.codePointAt(0));
  return points.length >= 1 && points.length <= NAME_MAX && name.normalize('NFC') === name && !points.some((c) => NAME_FORBIDDEN.some(([a, b]) => c >= a && c <= b)) && !SHAPE.test(name) && VISIBLE.test(name);
}

const GOOD = Object.freeze(['Samir', 'Zoé', 'x', 'Jean-Marc', 'D’Artagnan', 'Anne Laure', 'Nœud & <b>', '$&', '{toi}', '💪'.repeat(NAME_MAX), 'é'.repeat(NAME_MAX), FAMILY, '李小龙', 'محمد', 'שרה', 'Ольга', 'ก็', 'q\u0323\u0301']);
const BAD = Object.freeze([['', 'empty'], [' \u00a0\n', 'empty'], ['\u0301', 'empty'], ['\u200d', 'empty'], ['é'.repeat(NAME_MAX + 1), 'long'], ['💪'.repeat(NAME_MAX + 1), 'long'], ['Sam\u202eir', 'chars'], ['a\u200bb', 'chars'],
  ['\u2800', 'chars'], ['\u3164', 'chars'], ['a\u0007b', 'chars'], ['\ue000', 'chars'], ['\ud83d', 'chars'], ['x\u0301\u0301\u0301\u0301', 'chars']]);

test('noms : 18 bons passent tels quels', async () => {
  const { cleanName } = await N(); assert.equal(GOOD.length, 18);
  for (const name of GOOD) { assert.deepEqual({ ...cleanName(name) }, { ok: true, name }, name); assert.ok(await serverAccepts(name), name); }
});

test('noms : 14 mauvais sont refusés avec une raison lisible, jamais coupés en silence', async () => {
  const { cleanName } = await N(); assert.equal(BAD.length, 14);
  for (const [raw, code] of BAD) { const r = cleanName(raw); assert.deepEqual([r.ok, r.code, r.name], [false, code, undefined], JSON.stringify(raw)); assert.match(r.message, /^[\p{Lu}\d].*\.$/u); }
  assert.match(cleanName('é'.repeat(40)).message, /28/);
});

test('noms : ce qui se tape de travers se nettoie (espaces réunies, forme NFC, liants au bord)', async () => {
  const { cleanName, nameLength } = await N(); const clean = (t) => cleanName(t).name;
  assert.equal(clean('  Zoe\u0301\u00a0\u2009 B '), 'Zoé B'); assert.equal(clean('Les\nForges'), 'Les Forges'); assert.equal(clean('\ufe0f \u200dSam\u200d \u200d'), 'Sam', 'plusieurs couches au bord');
  assert.equal(clean(undefined), undefined); assert.equal(clean(12), '12');
  assert.deepEqual(['', ' Zoe\u0301 ', '💪💪', FAMILY].map(nameLength), [0, 3, 2, 5], 'le compteur compte des points de code');
});

test('noms : sur 20 000 textes au hasard, un nom accepté est admis par le serveur et ne bouge plus', async () => {
  const { cleanName, repairName } = await N(); let seed = 7; const r = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const bag = [' ', '\u00a0', '\u2009', '\u3000', '\u0301', '\u0323', '\u200d', '\ufe0f', '\u2800', '\u200b', '\u202e', '\n', '&', '<', '$', 'é', 'Z', '💪', '👩', '🏽', 'ا', 'ש', '漢', 'ก', 'ั', '\ue000', '\ud83d', '\u0085', '\u180e', '\ufeff'];
  const sign = () => (r() < 0.35 ? bag[Math.floor(r() * bag.length)] : r() < 0.7 ? String.fromCodePoint(97 + Math.floor(r() * 26)) : String.fromCodePoint(32 + Math.floor(r() * 0xffff)));
  let kept = 0;
  for (let i = 0; i < 20000; i += 1) {
    const raw = Array.from({ length: 1 + Math.floor(r() * 32) }, sign).join(''); const c = cleanName(raw);
    if (c.ok) { kept += 1; assert.ok(await serverAccepts(c.name), JSON.stringify(raw)); assert.equal(cleanName(c.name).name, c.name, JSON.stringify(raw)); } else assert.equal(await serverAccepts(raw), false, JSON.stringify(raw));
    assert.ok(await serverAccepts(repairName(raw, 'Les Forges')), `réparé : ${JSON.stringify(raw)}`);
  }
  assert.ok(kept > 3000, `${kept} noms gardés`);
});

test('ancienne partie : enseigne, façade et prénom se réparent ensemble ; un nom sain ne change rien', async () => {
  const { repairNames } = await N(); const state = (o) => ({ day: 3, clubName: 'Les Forges', paint: { color: '#112233', name: '' }, hero: null, ...o });
  const old = state({ clubName: 'x'.repeat(40), paint: { color: '#112233', name: 'Zoe\u0301 \u00a0A' }, hero: { v: 1, name: '\u2800' } }); const copy = structuredClone(old); const fixed = repairNames(old);
  assert.deepEqual(fixed, { day: 3, clubName: 'x'.repeat(NAME_MAX), paint: { color: '#112233', name: 'Zoé A' }, hero: null }); assert.deepEqual(old, copy, 'l’état reçu n’est pas modifié');
  assert.deepEqual(repairNames(state({ clubName: '\u200b\u200b', paint: { color: '#112233', name: '\u2800' } })).paint.name, 'Les Forges', 'irréparable : le nom du quartier');
  assert.equal(repairNames(state({ hero: { v: 1, name: ' Samir\u200b ' } })).hero.name, 'Samir'); assert.equal(repairNames(state({ hero: 'Sam' })).hero, null); assert.equal(repairNames(state({ hero: { v: 2, name: 'Sam', x: 1 } })).hero.v, 1);
  assert.equal(Object.hasOwn(repairNames({ clubName: 'a\u200bb' }), 'paint'), false, 'façade absente : elle le reste');
  for (const sane of [state(), state({ hero: { v: 1, name: 'Zoé' } }), state({ paint: undefined }), state({ hero: undefined })]) assert.equal(repairNames(sane), sane, 'même objet : rien à renvoyer au serveur');
});

test('chargement : une partie au nom cassé est réparée avant tout envoi', async () => {
  const { Game } = await S('game.js'); const saved = JSON.parse(Game.fresh().serialize()); assert.equal(Game.restore(JSON.stringify(saved)).dirty, false);
  const g = Game.restore(JSON.stringify({ ...saved, clubName: 'Ma\u200bsalle', hero: { v: 1, name: '\u2800' } })); assert.deepEqual([g.state.clubName, g.state.hero, g.dirty], ['Masalle', null, true]);
});

test('Game.nameHero : écrit, change, refuse, enlève, sans évènement numéroté ; Game.paint suit la même règle', async () => {
  const { Game } = await S('game.js'); const g = Game.fresh(); const seq = g.state.eventSeq; const kinds = []; g.on((k) => kinds.push(k));
  assert.deepEqual(g.nameHero('  Zoe\u0301 '), { ok: true, message: '' }); assert.deepEqual(g.state.hero, { v: 1, name: 'Zoé' }); assert.equal(kinds.at(-1), 'cmd', 'part tout de suite');
  const no = g.nameHero('a\u202eb'); assert.equal(no.ok, false); assert.ok(no.message); assert.equal(g.state.hero.name, 'Zoé', 'un refus ne change rien');
  assert.equal(g.nameHero('$&').ok, true); assert.equal(g.state.hero.name, '$&'); assert.equal(g.nameHero('   ').ok, true); assert.equal(g.state.hero, null, 'champ vidé'); assert.equal(g.state.eventSeq, seq);
  assert.equal(g.paint('#ff6a13', '   ').message, 'Donne un nom à ta salle.'); assert.equal(g.paint('#ff6a13', 'é'.repeat(29)).ok, false, 'trop long : refusé, jamais coupé'); assert.equal(g.state.clubName, 'Les Forges');
  assert.equal(g.paint('#ff6a13', ' Chez  Zoe\u0301 ').ok, true); assert.deepEqual([g.state.clubName, g.state.paint.name], ['Chez Zoé', 'Chez Zoé']);
});
