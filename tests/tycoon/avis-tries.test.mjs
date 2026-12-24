// Avis triés, et « ce qui manque » : résumé calculé sur les visites d'hier et les avis de la semaine (sim/demand.js, ui/pc/apps/reviews.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs';
import { bureau } from './helpers/bureau.mjs';

const pas = (need, status = 'done', o = {}) => ({ need, min: 20, required: true, status, cause: null, waitSec: 0, chosen: need, alt: null, ...o });
const visite = (s, id, o = {}) => { const { steps = [pas('bench')], personId = `x${id}`, ...reste } = o; s.people[personId] ??= { id: personId, name: `Client ${id}`, steps: [], writes: true, visits: [] };
  s.visits[id] = { id, personId, day: s.day - 1, score: 80, steps, waitSec: 0, cleanSamples: [1], service: 0.8, noLocker: false, closed: true, trial: false, scoreParts: {}, ...reste }; return s.visits[id]; };
async function salle() { const g = await clubEquipe({ seed: 4 }); const s = g.state; if (s.day < 3) g.devSkipTo(3); g.state.flags.catalogOpen = true; g.state.visits = {}; g.state.reviews = []; g.state.items = g.state.items.filter((i) => i.def !== 'treadmill'); return g; }
const D = () => S('sim/demand.js');

test('cinq clients sans tapis : « Tapis de course » en tête, 5 clients, et « Voir » mène au tapis ; une personne ne compte qu’une fois par soir', async () => {
  const { demandOf } = await D(); const g = await salle(); const s = g.state;
  for (let k = 0; k < 5; k += 1) visite(s, `v${900 + k}`, { steps: [pas('run', 'missed', { cause: 'MISSING' })] });
  s.reviews.push({ id: 'r900', day: s.day, forDay: s.day - 1, personId: 'xv900', visitId: 'v900', rating: 2, text: 'x', need: 'run', cause: 'MISSING' }); visite(s, 'v910', { noLocker: true });
  const { missing } = demandOf(s); assert.deepEqual([missing[0].label, missing[0].n, missing[0].hint, missing[0].offer], ['Tapis de course', 5, 'Il n’y en a pas dans la salle', 'treadmill_refurb']);
  assert.deepEqual([missing[1].label, missing[1].n, missing[1].offer], ['Casiers', 1, 'lockers_mod']);
});
test('« il n’y en a pas » et « toujours pris » ne se confondent pas ; acheté et posé, c’est réglé, puis la ligne s’en va', async () => {
  const { demandOf } = await D(); const g = await salle(); const s = g.state; const ligne = (key) => demandOf(s).missing.find((m) => m.key === key);
  visite(s, 'v900', { steps: [pas('bench', 'missed', { cause: 'FULL' })] }); visite(s, 'v901', { steps: [pas('run', 'alt', { alt: 'bike' })] });
  assert.equal(ligne('wait:bench').hint, 'Il y en a, mais c’est toujours pris'); assert.equal(ligne('none:run').fixed, false);
  s.ledger.push({ id: 'purchase:t', type: 'purchase', offer: 'treadmill_refurb', cents: -16000, day: s.day }); s.items.push({ id: 'i900', def: 'treadmill', stored: false, status: 'ok', x: 9, z: 5, rot: 0, dirt: 0 });
  assert.deepEqual([ligne('none:run').fixed, ligne('none:run').hint, ligne('none:run').offer], [true, 'Réglé, à confirmer ce soir', null]);
  s.reviews.push({ id: 'r901', day: s.day, forDay: s.day - 1, personId: 'xv901', visitId: 'v901', rating: 3, text: 'x', need: 'run', cause: 'ALT' }); s.day += 1; assert.equal(ligne('none:run'), undefined, 'plus personne ne s’en plaint');
});
test('« ce qui va bien » : seulement ce que des clients ont utilisé, sans plainte ; cinq lignes au plus', async () => {
  const { demandOf, LINES } = await D(); const g = await salle(); const s = g.state; assert.deepEqual(demandOf(s), { missing: [], good: [] });
  for (let k = 0; k < 8; k += 1) visite(s, `v${900 + k}`); const bien = demandOf(s).good; assert.deepEqual([bien[0].label, bien[0].detail], ['Banc', '8 séances finies']); assert.ok(bien.some((x) => x.key === 'clean')); assert.ok(!bien.some((x) => x.key === 'use:lat'));
  visite(s, 'v950', { cleanSamples: [0.1], steps: ['bench', 'run', 'bike', 'lat', 'legs', 'chest'].map((n) => pas(n)) }); const apres = demandOf(s); assert.ok(!apres.good.some((x) => x.key === 'clean')); assert.ok(apres.missing.some((m) => m.key === 'dirty')); assert.ok(apres.good.length <= LINES);
});
test('avis : la vraie raison est écrite ; trois étoiles ou moins ne disent jamais que tout va bien', async () => {
  const { generateReviews } = await S('sim/day.js'); const { REVIEWS } = await S('data/texts.js'); const { CFG } = await S('data/config.js'); const { visitScore } = await S('sim/satisfaction.js'); const W = CFG.satisfaction;
  const ecrit = async (o) => { const g = await salle(); const s = g.state; const v = visite(s, 'v900', o); const r = visitScore({ steps: v.steps, waitSec: v.waitSec, refSec: 600, cleanSamples: v.cleanSamples, service: v.noLocker ? 0.5 : v.service, priceFit: o.prix ?? 1 }); v.scoreParts = r.parts; v.score = o.score ?? r.score; s.people.xv900.writes = true; generateReviews(s, v.day); return s.reviews.find((x) => x.visitId === 'v900'); };
  assert.equal(W.weightClean > 0, true);
  const casier = await ecrit({ noLocker: true, score: 68 }); assert.deepEqual([casier.cause, casier.text], ['NO_LOCKER', REVIEWS.NO_LOCKER[0]]);
  const sale = await ecrit({ cleanSamples: [0], score: 60 }); assert.deepEqual([sale.cause, sale.text], ['DIRTY', REVIEWS.DIRTY[0]]);
  const wc = await ecrit({ service: CFG.wcClosedService, score: 66 }); assert.equal(wc.cause, 'WC_CLOSED');
  const attente = await ecrit({ steps: [pas('bench', 'done', { waitSec: 580 })], waitSec: 580, score: 62 }); assert.deepEqual([attente.cause, attente.text], ['WAITED', 'J’ai tout fait, mais j’ai beaucoup attendu le banc.']);
  const gai = [...REVIEWS.OK, ...REVIEWS.FINE, ...REVIEWS.COMPLIMENT]; const { sim } = { sim: await clubEquipe({ seed: 11 }) }; for (let n = 0; n < 12; n += 1) sim.devSkipTo(sim.state.day + 1);
  const notes = sim.state.reviews.filter((r) => r.rating && r.rating <= 3); assert.ok(notes.length > 5, `${notes.length} avis`); for (const r of notes) assert.ok(!gai.includes(r.text), `${r.rating} étoiles : ${r.text}`);
});
test('écran Avis : filtres et nombres, tri, clic sur une ligne, étiquettes, « Voir » ouvre le catalogue sur la bonne offre', async () => {
  const g = await salle(); const s = g.state; s.quests.active = []; const avis = (id, rating, cause, need = null, o = {}) => { visite(s, `v${id}`, cause === 'MISSING' ? { steps: [pas(need, 'missed', { cause })] } : {}); s.reviews.push({ id: `r${id}`, day: s.day, forDay: s.day - 1, personId: `xv${id}`, visitId: `v${id}`, rating, text: `texte ${id}`, need, cause, ...o }); };
  avis(901, 2, 'MISSING', 'run'); avis(902, 5, 'OK'); avis(903, 3, 'NO_LOCKER'); avis(904, 4, 'OK'); s.reviews.push({ id: 'r905', day: s.day, forDay: s.day - 1, personId: 'xv902', visitId: null, rating: null, text: 'demande', need: 'run', cause: 'REQUEST', request: true });
  await bureau(g, (t) => {
    t.icone('reviews').click(); const w = () => t.win('reviews'); const ids = () => w().querySelectorAll('.pc-review').map((x) => x.getAttribute('data-review')); const clic = (key) => w().querySelector(`[data-key="${key}"]`).click();
    assert.deepEqual(['all', 'good', 'bad', 'ask'].map((k) => w().querySelector(`[data-key="seg:${k}"]`).textContent), ['Tous (5)', 'Positifs (2)', 'Négatifs (2)', 'Demandes (1)']);
    clic('seg:bad'); assert.deepEqual(ids(), ['r903', 'r901']); clic('seg:worst'); assert.deepEqual(ids(), ['r901', 'r903']); clic('seg:good'); assert.deepEqual(ids(), ['r904', 'r902']); clic('seg:ask'); assert.deepEqual(ids(), ['r905']); clic('seg:all'); clic('seg:recent');
    assert.deepEqual(w().querySelectorAll('.pc-topic').map((x) => x.textContent), ['Demande', 'Content', 'Pas de casier', 'Content', 'Manque : tapis']);
    clic('topic:none:run'); assert.deepEqual(ids(), ['r901']); clic('about:off'); assert.equal(ids().length, 5);
    clic('see:none:run'); const cartes = t.$$('.pc-card'); assert.equal(cartes[0].getAttribute('data-offer'), 'treadmill_refurb'); assert.equal(cartes[0].getAttribute('data-sought'), 'true');
  });
});

test('« Voir » : une offre qu’on peut vraiment acheter ; une machine déjà au stock ne se rachète pas', async () => {
  const { demandOf } = await D(); const { tutorialBlock } = await S('sim/state.js'); const { OFFERS } = await S('data/catalog.js'); const g = await salle(); const s = g.state;
  s.items = s.items.filter((i) => i.def !== 'dumbbell_rack'); visite(s, 'v900', { steps: [pas('dumbbells', 'missed', { cause: 'MISSING' })] }); const ligne = () => demandOf(s).missing.find((m) => m.key === 'none:dumbbells');
  assert.ok(ligne().offer); assert.equal(tutorialBlock(s, OFFERS[ligne().offer]), null); assert.notEqual(ligne().offer, 'lot_force');
  s.inventory.push({ uid: 'inv900', def: 'dumbbell_rack', offer: 'dumbbell_set', demo: false }); assert.deepEqual([ligne().offer, ligne().stock], [null, true]);
});
test('« Voir » remonte la liste une seule fois ; vingt secondes d’attente ne font pas « beaucoup attendu »', async () => {
const { createCatalog } = await S('ui/pc/apps/catalog.js'); const c = createCatalog({ game: {}, machine: () => null }); c.show('treadmill_refurb'); assert.deepEqual([c.rewind(), c.rewind()], [true, false]);
  const { doneReview } = await S('sim/reasons.js'); const g = await salle(); const v = visite(g.state, 'v900', { steps: [pas('bench', 'done', { waitSec: 20 })], waitSec: 20, score: 62, scoreParts: { wait: 18 } });
  assert.equal(doneReview(g.state, v).cause, 'PRICE'); v.waitSec = 400; v.steps[0].waitSec = 400; assert.equal(doneReview(g.state, v).cause, 'WAITED');
});
