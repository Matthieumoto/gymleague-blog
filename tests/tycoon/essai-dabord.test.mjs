// « On essaie d'abord, on signe après » (règles R5, R6, R8 et R9) : dès le jour 2, un nouveau client demande à essayer ; après une
// bonne séance il revient signer et dit pourquoi ; sinon il s'en va en donnant la vraie cause, lue dans sa visite. Le premier soir
// garde la vente directe. Les phrases sont choisies par l'identité de la visite, jamais par l'aléa sauvegardé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, clubEquipe } from './helpers.mjs';

const H = (h, m = 0) => h * 3600 + m * 60;
const CASIERS = ['lockers', 11.75, 5, 1];
const TAPIS = ['treadmill', 9, 2.5, 0];
const coureur = (o = {}) => ({ id: 'ana', name: 'Ana', limitMin: 60, patienceMin: 8, refMin: 12, acceptAlt: false, rotate: false, budgetCents: 4500, fidelity: 'moyen', writes: false, steps: [{ need: 'run', min: 20, required: true }], ...o });
// Fautes à ne jamais lire (mêmes règles que textes-accords.test.mjs).
const FAUTES = [/\((?:e|s|es)\)/, /\{|\}/, /\bde un\b|\bde une\b|\bde des\b|\bde le\b|\bde les\b|\bà le\b|\bà les\b|\bde [aeéiou]|\bde h/i, /\b[01] minutes\b/, /undefined|null|NaN/, /\s{2,}/, /[^.!?…»]$/];
const sansFaute = (t) => { assert.match(t, /^[\p{Lu}«]/u, t); for (const f of FAUTES) assert.ok(!f.test(t), `${f} : ${t}`); };

// Soir d'un jour donné, une ou plusieurs personnes inconnues qui poussent la porte. Rien n'est attendu d'autre.
async function soir({ day = 2, items = [CASIERS], people = [coureur()], flags = {} } = {}) {
  const st = await S('sim/state.js'); const vis = await S('sim/visits.js'); const jour = await S('sim/day.js'); const ctr = await S('sim/counter.js'); const { reasonOf } = await S('sim/reasons.js');
  vis.resetPathCache?.();
  const state = st.createState({ seed: 7 }); Object.assign(state.flags, flags);
  state.day = day; state.phase = day === 1 ? 'preopen' : 'open'; state.t = H(17, 30); state.schedule = []; state.quests.flags.clockRunning = true;
  state.dayStats[day] = { visits: 0, entered: 0, before_badge: 0, sales: 0, trials: 0 };
  state.items = items.map(([def, x, z, rot, etat = {}], i) => ({ id: `t${i + 1}`, def, stored: false, serviceable: true, x, z, rot, level: 1, wear: 0, dirt: 0.05, status: 'ok', ...etat }));
  for (const sp of people) { state.people[sp.id] = vis.makePerson(sp); state.schedule.push({ t: state.t + (sp.arriveIn ?? 0), personId: sp.id }); }
  const visite = (id) => Object.values(state.visits).find((v) => v.personId === id);
  // Avance jusqu'à la condition ; servir(v) : appelé pour chaque client au comptoir.
  const jusqua = (fin, { servir = () => {}, max = 3 * 3600 } = {}) => { for (let i = 0; i < max && !fin(); i += 1) { jour.tick(state, 1); for (const v of vis.visitorsAtCounter(state)) servir(v); } assert.ok(fin(), `attendu avant ${max} s (${JSON.stringify(Object.values(state.visits).map((v) => [v.personId, v.state]))})`); };
  const essayer = (v) => { if (v.state === 'counter_wait') assert.equal(ctr.serve(state, v.id, { type: 'trial' }).ok, true); };
  return { state, ctr, vis, visite, jusqua, essayer, raison: (id) => reasonOf(state, visite(id).id), info: (id) => ctr.counterInfo(state, visite(id).id) };
}

// ---------- R5 : première rencontre ----------

test('R5 : dès le jour 2, une première rencontre ne signe jamais, même dans une salle complète ; l’essai est accepté', async () => {
  for (const day of [2, 15]) {
    const s = await soir({ day, items: [CASIERS, TAPIS] }); s.jusqua(() => s.visite('ana')?.state === 'counter_wait');
    const v = s.visite('ana'); const avant = JSON.stringify(s.state); const info = s.info('ana');
    assert.equal(JSON.stringify(s.state), avant, 'lecture pure');
    assert.deepEqual([info.offer, info.wouldSign, info.trialPossible, info.returning, info.reason], ['try_first', false, true, false, null]); sansFaute(info.line);
    assert.equal(info.coverage.value, 1, 'la salle a tout ce qu’il lui faut');
    for (const payment of ['card', 'cash']) {
      const r = s.ctr.serve(s.state, v.id, { type: 'sell', payment, givenCents: 5000, changeCents: 800, promise: 'alt' });
      assert.deepEqual([r.ok, r.refused, r.code], [false, true, 'try_first']); assert.match(r.message, /^Ana : « .*» ?$/);
    }
    assert.equal(JSON.stringify(s.state), avant, 'vente refusée : ni débit, ni contrat, ni promesse');
    assert.equal(s.ctr.serve(s.state, v.id, { type: 'trial' }).ok, true); assert.equal(v.state, 'to_locker'); assert.equal(v.trial, true); assert.deepEqual(s.state.contracts, {});
  }
});

test('R5 : lui dire ce qui manque et le laisser partir', async () => {
  const s = await soir(); s.jusqua(() => s.visite('ana')?.state === 'counter_wait'); const v = s.visite('ana');
  assert.deepEqual(s.info('ana').missing.map((m) => ({ ...m })), [{ need: 'run', label: 'un tapis de course', required: true }]);
  const r = s.ctr.serve(s.state, v.id, { type: 'dismiss' }); assert.equal(r.ok, true); sansFaute(r.message.replace(/^Ana : /, ''));
  s.jusqua(() => !s.state.visitors[v.id]); assert.equal(v.score, null); assert.equal(s.raison('ana'), null, 'pas de séance, rien à expliquer');
});

test('R5 : le premier soir garde la vente directe', async () => {
  const g = await etatApresQ03(); const { visitorsAtCounter } = await S('sim/visits.js');
  while (!visitorsAtCounter(g.state).length) g.advance(1 / 6);
  const v = g.atCounter()[0]; const info = g.counterInfo(v.id);
  assert.deepEqual([info.offer, info.wouldSign, info.trialPossible, info.line], ['direct', true, true, null]);
  const r = g.serve(v.id, { type: 'sell', payment: 'card' }); assert.equal(r.ok, true); assert.ok(v.contractSigned);
});

// ---------- R5 et R6 : retour et signature ----------

test('R5 et R6 : après une bonne séance il revient au comptoir, signe, et dit pourquoi', async () => {
  const s = await soir({ items: [CASIERS, TAPIS] }); s.jusqua(() => s.visite('ana')?.state === 'counter_return', { servir: s.essayer });
  const v = s.visite('ana'); const { CFG } = await S('data/config.js'); assert.ok(v.score >= CFG.satisfaction.signThreshold);
  const info = s.info('ana'); assert.deepEqual([info.offer, info.wouldSign, info.trialPossible], ['sign', true, false]);
  assert.equal(info.reason.kind, 'sign'); assert.ok(['NO_WAIT', 'CLEAN'].includes(info.reason.cause)); sansFaute(info.reason.text); assert.equal(info.line, info.reason.text);
  assert.deepEqual(s.raison('ana'), info.reason, 'même raison par la visite');
  assert.equal(s.ctr.serve(s.state, v.id, { type: 'trial' }).ok, false, 'il a déjà essayé');
  assert.equal(s.ctr.serve(s.state, v.id, { type: 'sell', payment: 'card' }).ok, true); assert.equal(Object.keys(s.state.contracts).length, 1); assert.equal(v.state, 'leaving');
  assert.equal(s.raison('ana').kind, 'sign'); assert.equal(s.state.thoughts.some((t) => ['FULL', 'MISSING'].includes(t.cause)), false);
});

test('R6 : la raison de signer vient de la visite : attente en minutes, remplacement, exercice manqué, propreté', async () => {
  const { reasonOf } = await S('sim/reasons.js');
  const cas = async (o) => { const v = { id: 'v5', personId: 'a', day: 3, state: 'counter_return', willingToSign: true, waitSec: 0, cleanSamples: [0.95], service: 0.8, steps: [{ need: 'bench', required: true, status: 'done', waitSec: 0 }], ...o }; return reasonOf({ day: 3, people: {}, contracts: {}, visits: { v5: v } }, 'v5'); };
  const attente = await cas({ waitSec: 200, steps: [{ need: 'bench', required: true, status: 'done', waitSec: 200 }] }); assert.deepEqual([attente.cause, attente.need, attente.minutes], ['WAITED', 'bench', 3]); assert.match(attente.text, /banc.*3\s(?:minutes)|3\sminutes.*banc/);
  const alt = await cas({ steps: [{ need: 'run', required: true, status: 'alt', alt: 'bike', waitSec: 0 }] }); assert.deepEqual([alt.cause, alt.need], ['ALT', 'run']); assert.match(alt.text, /tapis/);
  const manque = await cas({ steps: [{ need: 'bench', required: true, status: 'done', waitSec: 0 }, { need: 'lat', status: 'missed', cause: 'MISSING', waitSec: 0 }] }); assert.deepEqual([manque.cause, manque.need], ['MISSING', 'lat']); assert.match(manque.text, /poulie/);
  const pris = await cas({ steps: [{ need: 'bench', required: true, status: 'done', waitSec: 0 }, { need: 'lat', status: 'missed', cause: 'FULL', waitSec: 0 }] }); assert.equal(pris.cause, 'SKIPPED');
  const sale = await cas({ cleanSamples: [0.4] }); assert.equal(sale.cause, 'NO_WAIT', 'jamais « c’est propre » dans une salle sale');
  for (const r of [attente, alt, manque, pris, sale]) { assert.equal(r.kind, 'sign'); sansFaute(r.text); }
});

// ---------- R5 : départ expliqué, une cause par cas ----------

// Une personne essaie, ne signe pas et s'en va. Renvoie sa raison et la pensée dite en partant.
async function depart(opts, id = 'ana') {
  const s = await soir(opts); s.jusqua(() => s.visite(id)?.closed && s.visite(id).state === 'leaving', { servir: s.essayer });
  const r = s.raison(id); const v = s.visite(id); assert.equal(r.kind, 'leave'); sansFaute(r.text); assert.ok(!v.contractSigned && !v.willingToSign);
  const dite = s.state.thoughts.filter((t) => t.visitId === v.id).at(-1); assert.deepEqual([dite.text, dite.cause, dite.need], [r.text, r.cause, r.need], 'il le dit en partant');
  return { r, v, s };
}

test('départ : le poste manque', async () => { const { r } = await depart({}); assert.deepEqual([r.cause, r.need, r.also], ['MISSING', 'run', null]); assert.match(r.text, /tapis de course/); });

test('départ : trop d’attente, dite en minutes, la vraie durée de sa file', async () => {
  const occupant = coureur({ id: 'bob', name: 'Bob', limitMin: 90, steps: [{ need: 'run', min: 40, required: true }] });
  // Il fait la file jusqu'au bout, mais le poste se libère trop tard pour sa séance.
  const { r, v } = await depart({ items: [CASIERS, TAPIS], people: [occupant, coureur({ arriveIn: 240, patienceMin: 45, limitMin: 45 })] });
  const pas = v.steps[0]; assert.equal(pas.status, 'missed'); assert.ok(pas.waitSec >= 60, `${pas.waitSec} s de file`);
  assert.deepEqual([r.cause, r.need, r.minutes], ['WAITED', 'run', Math.round(pas.waitSec / 60)]); assert.match(r.text, new RegExp(`${r.minutes}\\sminutes`));
});

test('départ : du monde devant lui, il ne reste pas : aucune durée inventée', async () => {
  const occupant = coureur({ id: 'bob', name: 'Bob', limitMin: 90, steps: [{ need: 'run', min: 40, required: true }] });
  const { r, v } = await depart({ items: [CASIERS, TAPIS], people: [occupant, coureur({ arriveIn: 240, patienceMin: 2 })] });
  assert.ok(v.steps[0].waitSec < 30); assert.deepEqual([r.cause, r.need, r.minutes], ['FULL', 'run', 0]); assert.doesNotMatch(r.text, /\d/);
});

test('départ : machine en panne', async () => { const { r } = await depart({ items: [CASIERS, [...TAPIS, { status: 'broken' }]], flags: { breakdowns: true } }); assert.deepEqual([r.cause, r.need], ['BROKEN', 'run']); assert.match(r.text, /panne/); });

test('départ : machine inaccessible', async () => { const { r } = await depart({ items: [CASIERS, ['treadmill', 5, 6, 0], ['wc', 5, 7.9, 0]] }); assert.deepEqual([r.cause, r.need], ['BLOCKED', 'run']); assert.match(r.text, /passage|atteindre/); });

test('départ : pas de casier, dit en plus de la cause principale', async () => { const { r, v } = await depart({ items: [] }); assert.equal(v.noLocker, true); assert.deepEqual([r.cause, r.also], ['MISSING', 'NO_LOCKER']); assert.match(r.text, /casier/); });

test('départ : saleté, quand c’est elle qui coûte le plus à la séance', async () => {
  const { closeVisit, makePerson } = await S('sim/visits.js'); const { reasonOf } = await S('sim/reasons.js');
  const p = makePerson(coureur({ acceptAlt: true, id: 'a' }));
  const v = { id: 'v9', personId: 'a', day: 3, state: 'to_locker_back', trial: true, timeline: [], waitSec: 460, cleanSamples: [0, 0.05], service: 0.8, steps: [{ need: 'run', required: true, status: 'alt', alt: 'bike', cause: null, waitSec: 200 }] };
  const state = { day: 3, t: H(18, 40), people: { a: p }, visits: { v9: v }, contracts: {}, promises: {}, thoughts: [], eventsLog: [], eventSeq: 1, dayStats: {} };
  closeVisit(state, v); const { CFG } = await S('data/config.js'); assert.ok(v.score < CFG.satisfaction.signThreshold, `${v.score}`);
  const r = reasonOf(state, 'v9'); assert.deepEqual([r.kind, r.cause], ['leave', 'DIRTY']); assert.match(r.text, /propre/); sansFaute(r.text);
});

test('départ : bonne séance mais budget trop court', async () => { const { r } = await depart({ items: [CASIERS, TAPIS], people: [coureur({ budgetCents: 3000 })] }); assert.equal(r.cause, 'PRICE'); assert.match(r.text, /budget/); });

test('départ : revenu pour signer, il ne trouve personne au comptoir', async () => {
  const s = await soir({ items: [CASIERS, TAPIS] }); s.jusqua(() => s.visite('ana')?.state === 'leaving', { servir: s.essayer });
  const r = s.raison('ana'); assert.deepEqual([r.kind, r.cause], ['leave', 'COUNTER']); sansFaute(r.text); assert.equal(s.state.thoughts.at(-1).text, r.text);
});

test('départ : séance reportée, il dit qu’il revient demain', async () => {
  const g = await etatApresQ03(); const s = g.state; const { reasonOf } = await S('sim/reasons.js');
  for (let i = 0; i < 20000 && !g.waitingDecision(); i += 1) { g.advance(1 / 6); for (const v of g.atCounter()) g.serve(v.id, { type: 'trial' }); }
  const w = g.waitingDecision(); g.intervene(w.id, 'defer'); while (!s.visits[w.id].closed) g.advance(1 / 6);
  const r = reasonOf(s, w.id); assert.deepEqual([r.kind, r.cause], ['leave', 'DEFERRED']); assert.match(r.text, /demain/); assert.deepEqual(g.visitReason(w.id), r);
});

test('un abonné et un client en pleine séance n’ont rien à expliquer', async () => {
  const s = await soir({ items: [CASIERS, TAPIS] }); s.jusqua(() => s.visite('ana')?.state === 'use', { servir: s.essayer }); assert.equal(s.raison('ana'), null);
  const { reasonOf } = await S('sim/reasons.js'); assert.equal(reasonOf(s.state, 'inconnue'), null);
  const g = await clubEquipe({ seed: 1812 }); g.devSkipTo(6); const abonnes = Object.values(g.state.visits).filter((v) => v.member && !v.trial && v.closed); assert.ok(abonnes.length > 0); for (const v of abonnes) assert.equal(g.visitReason(v.id), null);
});

// ---------- Hasard et textes ----------

test('R6 : les phrases ne consomment aucun aléa et dépendent de la visite seule', async () => {
  const { reasonOf } = await S('sim/reasons.js'); const { nextFloat } = await S('sim/rng.js');
  const mk = (id) => ({ day: 4, rng: 99, people: {}, contracts: {}, visits: { [id]: { id, personId: 'a', day: 4, state: 'leaving', closed: true, trial: true, score: 40, waitSec: 0, cleanSamples: [1], service: 0.8, steps: [{ need: 'run', required: true, status: 'missed', cause: 'MISSING', waitSec: 0 }] } } });
  const textes = new Set();
  for (let i = 1; i <= 40; i += 1) { const s = mk(`v${i}`); const t = reasonOf(s, `v${i}`).text; nextFloat(s); assert.equal(reasonOf(s, `v${i}`).text, t); assert.equal(reasonOf(mk(`v${i}`), `v${i}`).text, t); textes.add(t); }
  assert.ok(textes.size >= 2, 'plusieurs tournures');
  const a = await soir(); a.jusqua(() => a.visite('ana')?.state === 'to_locker_back', { servir: a.essayer }); const rng = a.state.rng;
  a.jusqua(() => a.visite('ana').state === 'leaving'); assert.equal(a.state.rng, rng, 'partir en disant pourquoi ne tire rien au sort');
});

test('textes : chaque phrase du comptoir se lit sans faute, pour chaque équipement et chaque attente', async () => {
  const { COUNTER_LINES, WHY_SIGN, WHY_LEAVE, WHY_ALSO, phrase, minutesText } = await S('data/texts.js'); const besoins = ['bench', 'run', 'bike', 'dumbbells', 'carry', 'kettlebells', 'lat', 'chest', 'legs'];
  for (const table of [COUNTER_LINES, WHY_SIGN, WHY_LEAVE, WHY_ALSO]) for (const [cause, liste] of Object.entries(table)) {
    assert.ok(liste.length >= 2, `${cause} : au moins deux tournures`);
    for (const tpl of liste) for (const need of besoins) for (const min of [1, 2, 11]) sansFaute(phrase(tpl, { need, minutes: minutesText(min) }));
  }
  assert.deepEqual([minutesText(1), minutesText(6)], ['1 minute', '6 minutes'].map((t) => t.replace(' ', '\u00a0')));
});

test('au comptoir : une première venue demande à essayer, une personne déjà venue le rappelle, même sur rappel', async () => {
  const { COUNTER_LINES, phrase } = await S('data/texts.js'); const lignes = (k) => COUNTER_LINES[k].map((t) => phrase(t, { need: 'run' }));
  const s = await soir(); s.jusqua(() => s.visite('ana')?.state === 'counter_wait'); s.visite('ana').callback = true;
  assert.ok(lignes('ASK').includes(s.info('ana').line), 'demande d’essai par rappel : c’est sa première fois');
  s.state.people.ana.visits.unshift('v0'); assert.ok(lignes('AGAIN').includes(s.info('ana').line));
});

// ---------- R8 et R9 ----------

test('R8 : chaque besoin de chaque client peut être rempli par une offre du catalogue achetable après le tutoriel', async () => {
  const { ARCHETYPES } = await S('data/people.js'); const { OFFERS, DEFS } = await S('data/catalog.js');
  const vendus = new Set(Object.values(OFFERS).filter((o) => !o.tutorial && !o.demo).flatMap((o) => o.delivers).flatMap((d) => Object.keys(DEFS[d].provides)));
  const possibles = new Set(Object.values(DEFS).flatMap((d) => Object.keys(d.provides)));
  for (const [id, a] of Object.entries(ARCHETYPES)) for (const st of a.steps) {
    assert.ok(possibles.has(st.need), `${id} : ${st.need} n’existe pas`);
    assert.ok([st.need, ...Object.keys(st.alts ?? {})].some((n) => vendus.has(n)), `${id} : ${st.need} ne s’achète pas`);
  }
});
test('R8 : un client hybride d’une ancienne partie ne demande plus de rameur, lot 1 éteint ou allumé ; une envie de rameur, elle, reste', async (t) => {
  const { LOT1 } = await S('data/lot1.js'); t.after(() => { LOT1.on = true; });
  const { Game } = await S('game.js'); const { ARCHETYPES } = await S('data/people.js'); const g = await clubEquipe(); g.devSkipTo(3); const s = JSON.parse(g.serialize()); const [id] = Object.keys(s.people);
  s.people[id].steps = [{ need: 'run', min: 10, alts: { bike: 0.75 } }, { need: 'rower', min: 8 }, { need: 'carry', min: 10, required: true }];
  const allume = Game.restore(JSON.stringify(s), { dev: true }).state.people[id].steps; assert.deepEqual(allume, ARCHETYPES.hybrid.steps.map((x) => ({ ...x })));
  const { WISHES } = await S('data/people.js'); const envie = JSON.parse(JSON.stringify(s)); envie.people[id].steps[1] = { ...WISHES.hybrid.step }; assert.deepEqual(Game.restore(JSON.stringify(envie), { dev: true }).state.people[id].steps, envie.people[id].steps); LOT1.on = false;
  const r = Game.restore(JSON.stringify(s), { dev: true }); assert.deepEqual(r.state.people[id].steps, ARCHETYPES.hybrid.steps.map((x) => ({ ...x })));
  assert.equal(r.state.people[id].steps.some((x) => x.need === 'rower'), false);
});

test('R9 : environ 200 prénoms, sans doublon ni personnage de l’histoire', async () => {
  const { FIRST_NAMES } = await S('data/people.js'); const nu = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  assert.ok(FIRST_NAMES.length >= 190 && FIRST_NAMES.length <= 220, `${FIRST_NAMES.length}`); assert.equal(new Set(FIRST_NAMES.map(nu)).size, FIRST_NAMES.length, 'aucun doublon, accents compris');
  for (const p of ['Dylan', 'Enzo', 'Nora', 'Malik', 'Lucie', 'Sami', 'Marc', 'Jo', 'Inès', 'Yann', 'Élodie', 'Suzanne', 'Louise']) assert.equal(FIRST_NAMES.map(nu).includes(nu(p)), false, p);
  for (const p of FIRST_NAMES) assert.match(p, /^\p{Lu}[\p{Ll}]+(?:-\p{Lu}\p{Ll}+)?$/u, p);
});

// ---------- Relecture : la raison ne contredit jamais la séance ----------

const VELO = ['bike_upright', 6, 6, 0];
const BANC = ['bench', 3, 5, 0];
const HALTERES = ['dumbbell_rack', 8, 6, 0];
const cycliste = (o = {}) => coureur({ steps: [{ need: 'bike', min: 20, required: true, alts: { run: 1 } }], ...o });
const occupant = (o = {}) => coureur({ id: 'bob', name: 'Bob', limitMin: 90, steps: [{ need: 'run', min: 40, required: true }], ...o });

test('départ : poste absent et remplacement pris, il manque un vélo, il n’y a pas « trop de monde »', async () => {
  for (const patienceMin of [2, 9]) {      // il renonce tout de suite, ou après avoir fait la file du tapis
    const { r, v, s } = await depart({ items: [CASIERS, TAPIS], people: [occupant(), cycliste({ arriveIn: 240, patienceMin, writes: true })] });
    assert.deepEqual([r.cause, r.need, r.minutes], ['MISSING', 'bike', 0], `patience ${patienceMin}`); assert.match(r.text, /pas (?:de vélo|ici)|n’y en a pas/); assert.match(r.text, /le tapis de course était occupé/); assert.doesNotMatch(r.text, /monde/);
    assert.equal(v.steps[0].chosen, 'run', 'le remplacement visé est noté dans la visite');
    const dites = s.state.thoughts.filter((t) => t.visitId === v.id); assert.ok(dites.every((t) => t.cause !== 'FULL'), dites.map((t) => t.text).join(' '));
    // L'avis du lendemain dit la même chose, et la raison ne change pas si un vélo arrive ensuite.
    const { generateReviews } = await S('sim/day.js'); generateReviews(s.state, s.state.day); const avis = s.state.reviews.find((x) => x.visitId === v.id); assert.equal(avis.cause, 'MISSING'); assert.match(avis.text, /vélo/); assert.doesNotMatch(avis.text, /attente|occupé/);
    s.state.items.push({ id: 'velo', def: VELO[0], stored: false, serviceable: true, x: VELO[1], z: VELO[2], rot: 0, level: 1, wear: 0, dirt: 0.05, status: 'ok' }); assert.deepEqual(s.raison('ana'), r);
  }
});

test('départ : vélo présent mais pris, il attend le vélo : la vraie cause reste le monde', async () => {
  const { r } = await depart({ items: [CASIERS, VELO], people: [occupant({ steps: [{ need: 'bike', min: 40, required: true }] }), cycliste({ arriveIn: 240, patienceMin: 2 })] });
  assert.deepEqual([r.cause, r.need], ['FULL', 'bike']);
});

// Visite close, écrite à la main : ce qu'elle dit dépend de ce qui a été fait.
async function phraseDe(steps, o = {}) {
  const { reasonOf } = await S('sim/reasons.js'); const { visitScore } = await S('sim/satisfaction.js'); const textes = new Set(); let r = null;
  const pas = steps.map((s) => ({ waitSec: 0, cause: null, ...s })); const v = { personId: 'a', day: 3, state: 'leaving', closed: true, trial: true, waitSec: pas.reduce((a, s) => a + s.waitSec, 0), cleanSamples: [0.9], service: 0.8, steps: pas, ...o };
  const note = visitScore({ steps: pas, waitSec: v.waitSec, refSec: 720, cleanSamples: v.cleanSamples, service: v.service, priceFit: 0.7, promise: v.promiseResult ?? null });
  for (let i = 0; i < 12; i += 1) { r = reasonOf({ day: 3, people: {}, contracts: {}, promises: { q1: { need: 'bench' } }, visits: { [`v${i}`]: { ...v, id: `v${i}`, score: Math.min(59, note.score), scoreParts: note.parts } } }, `v${i}`); textes.add(r.text); sansFaute(r.text); }
  return { r, textes: [...textes], tout: [...textes].join(' ') };
}
const RIEN = /pas de séance|pas pu faire ma séance|ne peux pas faire ma séance/;
const VENU_POUR = /venais pour/;

test('départ : exercice principal fait, poste facultatif absent : « il me manque », jamais « sans ça, pas de séance »', async () => {
  const { r, tout } = await phraseDe([{ need: 'bench', required: true, status: 'done' }, { need: 'lat', status: 'missed', cause: 'MISSING' }, { need: 'dumbbells', status: 'missed', cause: 'FULL', chosen: 'dumbbells', waitSec: 100 }]);
  assert.deepEqual([r.cause, r.need], ['MISSING', 'lat']); assert.doesNotMatch(tout, RIEN); assert.doesNotMatch(tout, VENU_POUR); assert.match(tout, /poulie/);
});
test('départ : le reste est fait, il manque l’exercice pour lequel il venait', async () => {
  const { r, tout } = await phraseDe([{ need: 'run', status: 'done' }, { need: 'dumbbells', status: 'done' }, { need: 'carry', required: true, status: 'missed', cause: 'MISSING' }]);
  assert.deepEqual([r.cause, r.need], ['MISSING', 'carry']); assert.doesNotMatch(tout, RIEN); assert.match(tout, /le reste|autre chose/); assert.match(tout, VENU_POUR);
});
test('départ : tout est fait, mais il a trop attendu : la durée, et rien de plus', async () => {
  const { r, tout } = await phraseDe([{ need: 'bike', required: true, status: 'done', chosen: 'bike', waitSec: 520 }], { cleanSamples: [0.5] });
  assert.deepEqual([r.cause, r.need, r.minutes], ['WAITED', 'bike', 9]); assert.doesNotMatch(tout, RIEN); assert.match(tout, /c’est trop pour moi/);
});
test('départ : il a attendu le remplacement, c’est ce poste-là qu’il nomme', async () => {
  const { r } = await phraseDe([{ need: 'bike', required: true, status: 'missed', cause: 'TIME', chosen: 'run', waitSec: 300 }]); assert.deepEqual([r.cause, r.need, r.minutes], ['WAITED', 'run', 5]);
});
test('départ : rien n’a pu se faire, il le dit', async () => {
  const { tout } = await phraseDe([{ need: 'run', required: true, status: 'missed', cause: 'MISSING' }]); assert.match(tout, /je venais pour ça|pas de séance pour moi/);
});
test('départ : promesse rompue et WC fermés sont dits quand c’est ce qui a coûté le plus', async () => {
  const promesse = await phraseDe([{ need: 'bench', required: true, status: 'done', waitSec: 60 }], { promiseResult: 'broken', promiseId: 'q1' }); assert.deepEqual([promesse.r.cause, promesse.r.need], ['PROMISE', 'bench']);
  const wc = await phraseDe([{ need: 'bench', required: true, status: 'done' }], { service: 0.2, cleanSamples: [1] }); assert.equal(wc.r.cause, 'WC_CLOSED'); assert.match(wc.tout, /WC/);
});
test('départ : deuxième raison « pas très propre », seulement si c’était sale', async () => {
  const sale = await phraseDe([{ need: 'run', required: true, status: 'missed', cause: 'MISSING' }], { cleanSamples: [0.3] }); assert.equal(sale.r.also, 'DIRTY'); assert.match(sale.tout, /propre/);
  const propre = await phraseDe([{ need: 'run', required: true, status: 'missed', cause: 'MISSING' }]); assert.equal(propre.r.also, null);
});
test('congédié à son retour : il ne s’explique pas', async () => {
  const s = await soir({ items: [CASIERS, TAPIS] }); s.jusqua(() => s.visite('ana')?.state === 'counter_return', { servir: s.essayer }); const n = s.state.thoughts.length;
  assert.equal(s.ctr.serve(s.state, s.visite('ana').id, { type: 'dismiss' }).ok, true); s.jusqua(() => !s.state.visitors[s.visite('ana').id]); assert.equal(s.raison('ana'), null); assert.equal(s.state.thoughts.length, n);
});

test('parties simulées : aucune raison ne contredit la visite (6 graines, jours 2 à 14)', async () => {
  const { DEFS } = await S('data/catalog.js'); let vus = 0;
  for (let seed = 1; seed <= 6; seed += 1) {
    const g = await clubEquipe({ seed }); const s = g.state; const lus = new Set();
    g.devSkipTo(2); s.items.push({ id: 'tapis', def: 'treadmill', stored: false, serviceable: true, x: 9, z: 2.5, rot: 0, level: 1, wear: 0, dirt: 0.05, status: 'ok' });
    g.devSkipTo(14, { onSync: () => { for (const v of Object.values(s.visitors)) {
      if (s.day < 2 || lus.has(v.id) || v.state !== 'leaving') continue; const r = g.visitReason(v.id); if (r?.kind !== 'leave') continue; lus.add(v.id); vus += 1;
      const la = (need) => s.items.some((i) => !i.stored && DEFS[i.def]?.provides?.[need]); const fait = v.steps.some((x) => x.status !== 'missed'); const ou = `graine ${seed}, ${v.id}, jour ${s.day} : ${r.text} ${JSON.stringify(v.steps.map((x) => [x.need, x.status, x.cause]))}`;
      if (['FULL', 'WAITED'].includes(r.cause)) assert.ok(la(r.need), ou); if (r.cause === 'MISSING') assert.equal(la(r.need), false, ou);
      if (fait) assert.doesNotMatch(r.text, RIEN, ou); if (v.steps.filter((x) => x.required).every((x) => x.status === 'done')) assert.doesNotMatch(r.text, VENU_POUR, ou);
    } } });
  }
  assert.ok(vus > 60, `${vus} départs lus`);
});

test('textes : les phrases de WHY_LEAVE_CASE se lisent sans faute, pour chaque équipement', async () => {
  const { WHY_LEAVE_CASE, needWords, phrase, minutesText } = await S('data/texts.js'); const besoins = ['bench', 'run', 'bike', 'dumbbells', 'carry', 'kettlebells', 'lat', 'chest', 'legs'];
  for (const table of Object.values(WHY_LEAVE_CASE)) for (const liste of Object.values(table)) for (const tpl of liste) for (const need of besoins) for (const autre of besoins) for (const n of [1, 6]) sansFaute(phrase(tpl, { need, minutes: minutesText(n), autre: needWords(autre).le, autreOccupe: needWords(autre).occupe }));
});

// ---------- Relecture : paroles vraies, reports, prénoms, essais offerts ----------

test('pensée contente : vraie pour la visite (ni « deuxième banc » à une première venue, ni « sans attendre » après une file), un seul tirage', async () => {
  const { thought } = await S('sim/thoughts.js'); const { nextFloat } = await S('sim/rng.js'); const dire = ({ rng, waitSec = 0, causes = [null], bancs = 1 }) => {
    const s = { rng, day: 3, t: 100, eventSeq: 1, eventsLog: [], thoughts: [], people: { a: { id: 'a', causes } }, items: Array.from({ length: bancs }, (_, i) => ({ id: `b${i}`, def: 'bench', stored: false })) };
    const temoin = { rng }; nextFloat(temoin); const { text } = thought(s, { id: 'v1', personId: 'a', waitSec }, 'POSITIVE'); assert.equal(s.rng, temoin.rng, 'un seul tirage'); return text; };
  const tous = (o) => new Set(Array.from({ length: 60 }, (_, i) => dire({ rng: i * 7919, ...o })));
  assert.deepEqual([...tous({})].filter((t) => /deuxième banc/.test(t)), []); assert.deepEqual([...tous({ causes: [null, null] })].filter((t) => /deuxième banc/.test(t)), [], 'un seul banc');
  assert.ok([...tous({ causes: [null, null], bancs: 2 })].some((t) => /deuxième banc/.test(t))); assert.deepEqual([...tous({ waitSec: 200 })].filter((t) => /sans attendre/.test(t)), []);
});

test('« Reporter » : il répond tout de suite, le premier soir aussi, sans tirage ; la suite ne change pas', async () => {
  const jusqua = async () => { const g = await etatApresQ03(); for (let i = 0; i < 20000 && !g.waitingDecision(); i += 1) { g.advance(1 / 6); for (const v of g.atCounter()) g.serve(v.id, { type: 'trial' }); } return g; };
  const g = await jusqua(); const s = g.state; const w = g.waitingDecision(); const need = w.decisionInfo.need; const rng = s.rng; const n = s.thoughts.length;
  assert.equal(g.intervene(w.id, 'defer').ok, true); g.advance(1 / 6);
  const dites = s.thoughts.slice(n).filter((t) => t.visitId === w.id); assert.equal(dites.length, 1); assert.deepEqual([dites[0].cause, dites[0].need], ['DEFERRED', need]); assert.match(dites[0].text, /demain/); assert.equal(s.rng, rng);
  while (!s.visits[w.id].closed) g.advance(1 / 6); assert.equal(g.visitReason(w.id).text, dites[0].text, 'la même phrase en partant');
});

test('le premier soir, qui part sans signer ne dit pas sa raison : le jour 1 ne change pas', async () => {
  const g = await etatApresQ03(); const s = g.state; const partis = new Set();
  for (let i = 0; i < 40000 && s.phase !== 'closed'; i += 1) {
    g.advance(1 / 6); for (const v of g.atCounter()) g.serve(v.id, { type: v.state === 'counter_return' ? 'dismiss' : 'trial' }); if (s.quests.flags.leakStarted) for (const id of ['leak_close', 'leak_clean', 'leak_open']) g.interact(id);
    const w = g.waitingDecision(); if (w) g.intervene(w.id, 'wait'); for (const v of Object.values(s.visitors)) if (v.state === 'leaving' && g.visitReason(v.id)?.kind === 'leave') partis.add(v.id);
  }
  assert.ok(partis.size > 0, 'quelqu’un part sans signer'); for (const id of partis) assert.equal(s.thoughts.some((t) => t.visitId === id && t.text === g.visitReason(id).text), false, id);
});

test('prénoms : aucun inconnu ne porte celui d’un abonné, d’un visiteur récent ou d’un autre client du soir (jours 2 à 14)', async () => {
  for (const seed of [1812, 5, 42, 7]) {
    const g = await clubEquipe({ seed }); const s = g.state; const qui = new Map();
    for (let jour = 2; jour <= 14; jour += 1) { g.devSkipTo(jour); for (const p of Object.values(s.people)) { const autre = qui.get(p.name); assert.ok(!autre || autre === p.id, `graine ${seed}, jour ${jour} : deux ${p.name}`); qui.set(p.name, p.id); } }
    assert.ok(qui.size > 30, `${qui.size} prénoms`);
  }
});

test('deux avis de la même personne : un seul essai offert à la fois, le second est refusé et le dit', async () => {
  const g = await clubEquipe({ seed: 1 }); const s = g.state; let deux = null;
  for (let jour = 3; jour <= 12 && !deux; jour += 1) { g.devSkipTo(jour); const par = Map.groupBy(s.reviews.filter((r) => r.visitId && s.visits[r.visitId]), (r) => r.personId); deux = [...par.values()].find((l) => new Set(l.map((r) => r.visitId)).size > 1) ?? null; }
  assert.ok(deux, 'une personne avec deux avis'); assert.equal(g.proposeTrial(deux[0].id).ok, true); const non = g.proposeTrial(deux[1].id);
  assert.equal(non.ok, false); assert.match(non.message, new RegExp(`déjà prévu pour ${s.people[deux[0].personId].name}`)); assert.equal(s.callbacks.filter((c) => c.free).length, 1);
  g.devSkipTo(s.day + 1); assert.equal(s.schedule.filter((a) => a.personId === deux[0].personId).length, 1); g.devSkipTo(s.day + 1); assert.equal(g.compare(deux[0].id).ok, true); assert.equal(g.proposeTrial(deux[1].id).ok, true, 'venu : on peut en proposer un autre');
});

test('essai offert à un abonné tiré au sort le même soir : c’est l’essai offert qui a lieu', async () => {
  const { scheduleDay } = await S('sim/day.js'); let vus = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const g = await clubEquipe({ seed }); g.devSkipTo(6); const s = g.state; const rng = s.rng; const seq = JSON.stringify(s.seq); s.callbacks = []; scheduleDay(s);
    const tire = s.schedule.find((a) => !a.callback && !a.fixed && s.contracts[s.people[a.personId]?.contractId]); if (!tire) continue; vus += 1;
    s.rng = rng; s.seq = JSON.parse(seq); s.callbacks = [{ personId: tire.personId, day: s.day, t: 18 * 3600 + 60, free: true, retryOf: 'v1', need: 'run' }]; scheduleDay(s);
    const venues = s.schedule.filter((a) => a.personId === tire.personId); assert.equal(venues.length, 1); assert.equal(venues[0].callback?.retryOf, 'v1', `graine ${seed}`);
  }
  assert.ok(vus >= 3, `${vus} abonnés tirés au sort`);
});

test('Q08 : « Comparer » prend le dernier retour ; un nouvel essai remet la comparaison à faire', async () => {
  const { retryStage } = await S('sim/quests.js'); const g = await clubEquipe({ seed: 5 }); g.devSkipTo(3); const s = g.state; const avis = s.reviews.find((r) => r.visitId && s.visits[r.visitId]); const premiere = s.visits[avis.visitId];
  const retour = (id, day, o) => { s.visits[id] = { ...premiere, id, day, retryOf: premiere.id, closed: true, ...o }; }; const pire = { score: 1, waitSec: 9999, steps: premiere.steps.map((x) => ({ ...x, status: 'missed', cause: 'FULL' })) }; const mieux = { score: 99, waitSec: 0, steps: premiere.steps.map((x) => ({ ...x, status: 'done', cause: null })) };
  s.schedule = []; s.callbacks = []; assert.equal(retryStage(s), 'none'); retour('v900', 3, pire); assert.equal(retryStage(s), 'back'); assert.equal(g.compare(avis.id).comparison.improved, false); assert.equal(retryStage(s), 'failed');
  assert.equal(g.proposeTrial(avis.id).ok, true); assert.equal(retryStage(s), 'planned'); s.callbacks = []; retour('v901', 4, mieux); assert.equal(retryStage(s), 'back', 'un retour neuf à comparer');
  const c = g.compare(avis.id); assert.deepEqual([c.comparison.back.visit, c.comparison.improved], ['v901', true]); assert.equal(s.quests.flags.firstRecovery, true);
});

test('comptoir : « franchise » seulement si le poste pour lequel il vient manque ; un poste facultatif absent n’empêche pas de signer', async () => {
  const { COUNTER_LINES } = await S('data/texts.js'); const muscu = coureur({ limitMin: 60, steps: [{ need: 'bench', min: 12, required: true }, { need: 'lat', min: 8 }, { need: 'dumbbells', min: 10 }] }); const salle = [CASIERS, BANC, HALTERES];
  const s = await soir({ items: salle, people: [muscu] }); s.jusqua(() => s.visite('ana')?.state === 'counter_wait'); assert.deepEqual(s.info('ana').missing.map((m) => [m.need, m.required]), [['lat', false]]);
  const dit = s.ctr.serve(s.state, s.visite('ana').id, { type: 'dismiss' }).message; assert.ok(COUNTER_LINES.BYE.some((l) => dit.includes(l)), dit);
  const t = await soir({ items: salle, people: [muscu] }); t.jusqua(() => t.visite('ana')?.state === 'counter_return', { servir: t.essayer }); assert.equal(t.raison('ana').cause, 'MISSING', 'il signe quand même');
});
