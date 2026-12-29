// Couleurs d'un objet rangé puis reposé (sim/decor.js, followTints) : elles le suivent ; vendu ou repris, elles partent. Sans peinture, rien ne change.
import test from 'node:test'; import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs'; import { allege, refus, suite } from './helpers/allegee.mjs';
const [D, { Game }] = await Promise.all(['sim/decor.js', 'game.js'].map(S));
const ROUGE = '#d62828'; const BLEU = '#2457c5'; const club = async () => { const g = await clubEquipe({ seed: 5 }); g.devSkipTo(6); return g; };
const libre = (g) => g.state.items.find((i) => !i.stored && i.id !== 'i1' && g.moveBlock(i.id) === null);
const ranger = (g, it) => { const r = g.pickUp(it.id); assert.ok(r.ok, r.message); return g.state.inventory.at(-1).uid; };
const reposer = (g, uid, it) => { const r = g.place({ uid, x: it.x, z: it.z, rot: it.rot }); assert.ok(r.ok, r.message); return r.item.id; };

test('rangé puis reposé : la couleur suit, la ligne change d’identifiant, bloc remplacé', async () => {
  const g = await club(); const s = g.state; const it = libre(g); g.decor.tint(it.id, 0, ROUGE); g.decor.tint(it.id, 1, BLEU); const bloc = s.decor; const fige = JSON.stringify(bloc);
  const uid = ranger(g, it); assert.deepEqual(D.tintsOf(s, uid), [ROUGE, BLEU]); assert.notEqual(s.decor, bloc); assert.equal(JSON.stringify(bloc), fige);
  const id = reposer(g, uid, it); assert.notEqual(id, it.id); assert.deepEqual(s.decor.objets, [[id, ROUGE, BLEU]]);
});
test('en réserve : un autre choix de déco, « tous pareils » et un rechargement gardent sa couleur', async () => {
  const g = await club(); const it = libre(g); const autre = g.state.items.find((i) => i.def !== it.def); g.decor.tint(it.id, 1, BLEU); const uid = ranger(g, it);
  g.decor.zone('murs', ROUGE); g.decor.tint(autre.id, 0, ROUGE, { like: true }); assert.deepEqual(D.tintsOf(g.state, uid), [null, BLEU]);
  const h = Game.restore(g.serialize()); assert.deepEqual(h.state.decor, g.state.decor); assert.deepEqual(D.tintsOf(h.state, reposer(h, uid, it)), [null, BLEU]);
});
test('B ou Déplacer : même objet, même identifiant, même bloc ; le banc du départ aussi quand il est rangé', async () => {
  const g = await club(); const s = g.state; const it = libre(g); g.decor.tint(it.id, 0, ROUGE); const bloc = s.decor; assert.ok(g.place({ itemId: it.id, x: it.x, z: it.z, rot: it.rot }).ok); assert.equal(s.decor, bloc);
  const banc = s.items.find((i) => i.id === 'i1'); g.decor.tint('i1', 0, BLEU); if (!banc.stored) assert.ok(g.pickUp('i1').ok); assert.equal(banc.stored, true); g.decor.zone('sol', ROUGE); assert.deepEqual(D.tintsOf(s, 'i1'), [BLEU, null]);
});
test('revendu : la ligne part tout de suite, et le bloc avec s’il ne reste rien', async () => {
  const g = await club(); const it = libre(g); g.decor.tint(it.id, 0, ROUGE); const r = g.sell(it.id); assert.ok(r.ok, r.message); assert.equal('decor' in g.state, false);
});
test('sans peinture : ranger et reposer donnent la même partie, sans bloc ; un refus ne touche à rien', async () => {
  const g = await club(); const it = libre(g); const uid = ranger(g, it); reposer(g, uid, it); assert.equal('decor' in g.state, false);
  g.decor.zone('murs', BLEU); const bloc = g.state.decor; const b = libre(g); const u = ranger(g, b); assert.equal(g.state.decor, bloc, 'objet non peint : bloc intact'); assert.equal(g.place({ uid: u, x: -50, z: -50, rot: 0 }).ok, false); assert.equal(g.state.decor, bloc);
});
test('jamais plus de 200 lignes : la réserve cède la première, la salle garde tout', async () => {
  const { state: s } = await club(); const modele = s.items.find((i) => i.id !== 'i1'); s.items = [...s.items, ...Array.from({ length: 150 }, (_, i) => ({ ...modele, id: `i${9000 + i}` }))]; s.inventory = Array.from({ length: 80 }, (_, i) => ({ uid: `inv${8000 + i}`, def: modele.def, offer: null, demo: false }));
  s.decor = { v: 1, objets: s.inventory.map((i) => [i.uid, ROUGE, null]), salle: [], caches: [] }; assert.ok(D.tintItem(s, modele.id, 0, BLEU, { like: true }).ok);
  assert.equal(s.decor.objets.length, 200); assert.ok(D.soundDecor(s.decor)); for (const i of s.items.filter((x) => x.def === modele.def)) assert.equal(D.tintsOf(s, i.id)[0], BLEU); assert.deepEqual(D.tintsOf(s, 'inv8079'), [ROUGE, null]); assert.deepEqual(D.tintsOf(s, 'inv8000'), [null, null]);
});
test('serveur : partie avec un objet peint en réserve, puis reposé, acceptée', async () => allege(async () => {
  const g = await club(); const it = libre(g); const avant = g.serialize(); g.decor.tint(it.id, 0, ROUGE); const peint = g.serialize(); const uid = ranger(g, it); const range = g.serialize(); reposer(g, uid, it); assert.deepEqual(refus(suite([avant, peint, range, g.serialize()])), []);
}));
test('au chargement, un objet mal placé part en réserve avec sa couleur', async () => {
  const g = await club(); const it = libre(g); g.decor.tint(it.id, 0, ROUGE); const brut = JSON.parse(g.serialize()); const cible = (brut.state ?? brut).items.find((i) => i.id === it.id); cible.x = -50; cible.z = -50;
  const { state: s } = Game.restore(JSON.stringify(brut)); assert.equal(s.items.some((i) => i.id === it.id), false, 'il est bien rangé'); const [ligne] = s.decor.objets; assert.ok(s.inventory.some((i) => i.uid === ligne[0])); assert.deepEqual(ligne.slice(1), [ROUGE, null]);
});
