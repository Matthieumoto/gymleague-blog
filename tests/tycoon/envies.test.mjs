// Envies des clients (sim/wishes.js) : après les missions, une part d'entre eux vient aussi pour une machine du lot 1. Choix stable, sans aucun tirage.
import test from 'node:test'; import assert from 'node:assert/strict'; import { S, clubEquipe } from './helpers.mjs';
const [{ stepsFor }, { ARCHETYPES, ARCH_ORDER, WISHES }, { LOT1 }, { DEFS, OFFERS }, { shortCards, fullCards }, { hashOf }] = await Promise.all(['sim/wishes.js', 'data/people.js', 'data/lot1.js', 'data/catalog.js', 'sim/cards.js', 'sim/rng.js'].map(S));
const apres = (seed = 7) => ({ seed, quests: { done: { Q08: true } } }); const ids = Array.from({ length: 4000 }, (_, i) => `p${i}`);
const veut = (etat, type, need) => ids.filter((id) => stepsFor(etat, id, type).some((s) => s.need === need)).length / ids.length;

test('avant la fin de Q08, ou lot 1 éteint : chaque profil garde ses étapes exactes', (t) => {
  t.after(() => { LOT1.on = true; });
  for (const k of ARCH_ORDER) for (const id of ids.slice(0, 200)) { assert.equal(stepsFor({ seed: 7, quests: { done: {} } }, id, k), ARCHETYPES[k].steps); assert.equal(stepsFor({ seed: 7 }, id, k), ARCHETYPES[k].steps); }
  LOT1.on = false; for (const k of ARCH_ORDER) assert.equal(stepsFor(apres(), 'p1', k), ARCHETYPES[k].steps);
});
test('après Q08 : les parts demandées, le même choix à chaque fois, d’une graine à l’autre un autre monde', () => {
  for (const [type, { percent, step }] of Object.entries(WISHES)) for (const seed of [7, 4242]) { const part = veut(apres(seed), type, step.need); assert.ok(Math.abs(part - percent / 100) < 0.04, `${type} ${part}`); }
  for (const k of ['runner_strict', 'bike', 'upper']) assert.equal(stepsFor(apres(), 'p3', k), ARCHETYPES[k].steps, k);
  assert.deepEqual(ids.map((id) => stepsFor(apres(), id, 'hybrid')), ids.map((id) => stepsFor(apres(), id, 'hybrid'))); assert.notDeepEqual(ids.map((id) => stepsFor(apres(1), id, 'hybrid').length + hashOf(1, id)), ids.map((id) => stepsFor(apres(2), id, 'hybrid').length + hashOf(2, id)));
});
test('une envie n’est jamais obligatoire, s’achète, se dépanne, et ne retire jamais l’étape obligatoire du profil', () => {
  const vendus = new Set(Object.values(OFFERS).filter((o) => o.lot1).flatMap((o) => o.delivers).flatMap((d) => Object.keys(DEFS[d].provides)));
  for (const [type, { step }] of Object.entries(WISHES)) {
    assert.ok(vendus.has(step.need), step.need); assert.ok(!step.required); assert.ok(Object.keys(step.alts).length); const id = ids.find((i) => stepsFor(apres(), i, type).some((s) => s.need === step.need)); const eux = stepsFor(apres(), id, type);
    assert.deepEqual(eux.filter((s) => s.required), ARCHETYPES[type].steps.filter((s) => s.required)); assert.ok(eux.reduce((a, s) => a + s.min, 0) <= ARCHETYPES[type].limitMin - 10);
    assert.equal(stepsFor(apres(), id, type, () => false), ARCHETYPES[type].steps, 'un curieux ne vient pas pour ce qui manque');
  }
});
test('dans une vraie partie : ni rng ni compteurs ne bougent, seules les étapes changent, et la fiche se relit à l’identique', async (t) => {
  t.after(() => { LOT1.on = true; }); const joue = async (on) => { LOT1.on = on; const g = await clubEquipe({ seed: 11 }); g.state.quests.done.Q08 = true; const day = await S('sim/day.js'); const s = g.state; const avant = Object.keys(s.people).length; for (let j = 0; j < 6; j += 1) { s.day += 1; day.scheduleDay(s); } return { s, neufs: Object.values(s.people).slice(avant) }; };
  const [a, b] = [await joue(true), await joue(false)]; assert.ok(a.neufs.length > 12); assert.deepEqual(a.neufs.map(({ steps, ...p }) => p), b.neufs.map(({ steps, ...p }) => p)); assert.equal(a.s.rng, b.s.rng); assert.equal(a.s.eventSeq, b.s.eventSeq); assert.deepEqual(a.s.nextId, b.s.nextId);
  assert.ok(a.neufs.some((p) => p.steps.some((x) => Object.values(WISHES).some((w) => w.step.need === x.need)))); assert.deepEqual(fullCards(JSON.parse(JSON.stringify(shortCards(a.s)))), JSON.parse(JSON.stringify(a.s.people)));
});
