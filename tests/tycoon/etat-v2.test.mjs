// Contrat de l'état sauvegardé v2 (docs/jeux/etat-v2.md) : version, migration, purge, identifiants.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, clubEquipe } from './helpers.mjs';

const copie = (o) => JSON.parse(JSON.stringify(o));
const LISTE_BLANCHE = new Set('v seed rng day t phase clubName cashCents ledger items inventory orders nextUid people contracts visitors visits promises thoughts reviews calls messes queue reservations dayStats closedDays quests flags scenario eventsLog eventSeq paint nextDueDay activeMembers objective ledgerSeq layoutVersion schedule report callbacks purchaseSeq seq renov parcels body hero longue books equipe'.split(' '));
const numero = (id, prefixe) => Number(new RegExp(`^${prefixe}(\\d+)$`).exec(id)?.[1] ?? 0);

// Une sauvegarde v1 fabriquée : on part d'un état v2 et on le rabaisse (étape numérique, file d'évènements, sans seq ni blocs).
async function rabaisserEnV1(state) {
  const { QUEST_BY_ID } = await S('sim/quests.js');
  const v1 = copie(state);
  v1.v = 1;
  for (const [id, pas] of Object.entries(v1.quests.step)) { const steps = QUEST_BY_ID[id].steps; v1.quests.step[id] = pas === null ? steps.length : steps.findIndex((x) => x.id === pas); }
  v1.pendingEvents = v1.eventsLog.slice(-5);
  for (const k of ['seq', 'renov', 'parcels', 'body', 'hero']) delete v1[k];
  return v1;
}

// Même mise en place que le test devSkipTo(31) de jeu.test.mjs (graine 5).
const clubDeTest = () => clubEquipe({ seed: 5 });

// Joue la journée en cours jusqu'à la fermeture : vend à l'arrivée, congédie au retour, décide les attentes, règle la fuite.
function jouerJournee(g, { jusqua = () => g.state.phase === 'closed' } = {}) {
  for (let i = 0; i < 40000 && !jusqua(); i += 1) {
    g.advance(1 / 6);
    for (const v of g.atCounter()) {
      if (v.state === 'counter_return') { g.serve(v.id, { type: 'dismiss' }); continue; }
      if (!g.serve(v.id, { type: 'sell', payment: 'card' }).ok) g.serve(v.id, { type: 'trial' });
    }
    const w = g.waitingDecision(); if (w) g.intervene(w.id, w.decisionInfo.canRotate ? 'rotate' : 'wait');
    if (g.state.quests.flags.leakStarted && !g.state.quests.flags.leakFixed) { g.interact('leak_close'); g.interact('leak_clean'); g.interact('leak_open'); }
  }
}

test('§1 : createState produit directement un état v2 (version, compteurs, blocs facultatifs par défaut)', async () => {
  const st = await S('sim/state.js');
  assert.equal(st.SAVE_VERSION, 2);
  const s = st.createState();
  assert.equal(s.v, 2);
  assert.deepEqual(s.seq, { visit: 1, person: 1, review: 1, promise: 1, call: 1, contract: 1 });
  assert.deepEqual(s.renov, st.freshRenov()); assert.deepEqual(s.parcels, []); assert.equal(s.body, null); assert.equal(s.hero, null);
});

test('§1 : serialize n’écrit jamais pendingEvents et la file en mémoire reste bornée à 200', async () => {
  const { Game } = await S('game.js'); const st = await S('sim/state.js');
  const g = Game.fresh();
  for (let i = 0; i < 450; i += 1) st.emit(g.state, 'Essai', { i });
  assert.ok(g.state.pendingEvents.length <= 200, `${g.state.pendingEvents.length} évènements en attente`);
  assert.equal(g.state.pendingEvents.at(-1).i, 449, 'on garde les plus récents');
  const json = g.serialize();
  assert.equal('pendingEvents' in JSON.parse(json), false);
  assert.equal(JSON.stringify(g.state).includes('pendingEvents'), false, 'aucune autre sérialisation ne l’écrit');
  assert.equal(g.events().length, 200); assert.equal(g.events().length, 0);
});

test('§2 : une partie jouée ne sauvegarde que des champs de la liste blanche', async () => {
  const g = await etatApresQ03();
  const extra = Object.keys(JSON.parse(g.serialize())).filter((k) => !LISTE_BLANCHE.has(k));
  assert.deepEqual(extra, []);
});

test('§1 : migrate v1 → v2 (étapes par identifiant, blocs, seq, file retirée, v: 2) sans toucher l’objet reçu', async () => {
  const { migrate } = await S('sim/migrate.js');
  const v1 = await rabaisserEnV1((await etatApresQ03()).state);
  assert.equal(typeof v1.quests.step.Q04, 'number');
  const avant = copie(v1);
  const v2 = migrate(v1);
  assert.deepEqual(v1, avant, 'l’objet reçu est intact');
  assert.equal(v2.v, 2);
  assert.deepEqual(v2.quests.step, { Q01: null, Q02: null, Q03: null, Q04: 'nora' });
  assert.equal('pendingEvents' in v2, false);
  assert.equal(v2.renov, null); assert.deepEqual(v2.parcels, []); assert.equal(v2.body, null); assert.equal(v2.hero, null);
  assert.deepEqual(v2.seq, { visit: 1, person: 1, review: 1, promise: 1, call: 2, contract: 1 }, 'un appel déjà passé : call1');
  assert.deepEqual(migrate(JSON.stringify(v1)), v2, 'une chaîne JSON donne le même résultat');
});

test('§1 et §5 : migrate v1 → v2 d’une partie longue : compteurs repris du plus grand numéro, purge appliquée, registre intact', async () => {
  const { migrate } = await S('sim/migrate.js');
  const g = await clubDeTest(); g.devSkipTo(6);
  const v1 = await rabaisserEnV1(g.state);
  v1.visits.v999 = { id: 'v999', personId: 'nora', day: 1, steps: [], timeline: [], closed: true, score: 50 };   // visite ancienne non citée : partira à la purge
  const v2 = migrate(v1);
  assert.equal(v2.seq.visit, 1000, 'le compteur part du plus grand numéro existant + 1, même purgé');
  assert.equal(v2.seq.review, Math.max(...v1.reviews.map((r) => numero(r.id, 'r'))) + 1);
  assert.equal(v2.seq.contract, Math.max(...Object.keys(v1.contracts).map((c) => numero(c, 'c'))) + 1);
  assert.equal('v999' in v2.visits, false);
  assert.ok(Object.keys(v2.visits).length < Object.keys(v1.visits).length);
  assert.deepEqual(v2.ledger, v1.ledger, 'la purge ne touche jamais au registre');
  assert.equal(v2.cashCents, v1.cashCents);
});

test('§1 : migrate est idempotent et laisse une sauvegarde v2 identique', async () => {
  const { migrate } = await S('sim/migrate.js');
  const g = await clubDeTest(); g.devSkipTo(4);
  const v2 = JSON.parse(g.serialize());
  assert.deepEqual(migrate(v2), v2);
  assert.notEqual(migrate(v2), v2, 'une copie, jamais l’objet reçu');
  const v1 = await rabaisserEnV1(g.state);
  assert.deepEqual(migrate(migrate(v1)), migrate(v1));
});

test('§1 : version absente, non entière, nulle ou plus récente → erreur explicite', async () => {
  const { migrate, readSaveVersion } = await S('sim/migrate.js'); const st = await S('sim/state.js');
  const s = copie(st.createState());
  for (const v of [undefined, null, '2', 1.5, 0, 3, 99]) {
    const cas = { ...s, v }; if (v === undefined) delete cas.v;
    assert.throws(() => migrate(cas), (e) => e.code === 'save_version' && e.message.length > 20, `v = ${v}`);
    assert.throws(() => readSaveVersion(JSON.stringify(cas)), (e) => e.code === 'save_version' && e.version === cas.v, `readSaveVersion, v = ${v}`);
  }
  assert.equal(readSaveVersion(JSON.stringify(s)), 2); assert.equal(readSaveVersion({ ...s, v: 1 }), 1);
  assert.throws(() => migrate('pas du json'), SyntaxError);
  assert.throws(() => migrate({ ...s, v: 3 }), /plus récente/);
});

// §1 point 4 et §4 règle 1 : le serveur exige l'ajout seul, tous les champs identiques ; la migration ne touche jamais au registre.
test('§1 point 4 : migrate ne modifie jamais le registre, entrée par entrée et champ par champ (reventes v1 sans def comprises)', async () => {
  const { migrate } = await S('sim/migrate.js');
  const g = await clubDeTest(); g.devSkipTo(3);
  const v1 = await rabaisserEnV1(g.state);
  v1.ledger.push({ id: 'resale:inv9', type: 'resale', ref: 'inv9', period: null, day: 2, t: 64800, cents: 6000, note: 'Banc bleu' });
  v1.ledger.push({ id: 'resale:inv10', type: 'resale', ref: 'inv10', period: null, day: 2, t: 64800, cents: 1234, note: 'Objet inconnu' });
  v1.cashCents += 6000 + 1234;
  const avant = copie(v1.ledger);
  const v2 = migrate(v1);
  assert.equal(v2.ledger.length, avant.length);
  avant.forEach((e, i) => {
    assert.deepEqual(Object.keys(v2.ledger[i]), Object.keys(e), `écriture ${e.id} : mêmes champs, même ordre`);
    for (const k of Object.keys(e)) assert.equal(v2.ledger[i][k], e[k], `écriture ${e.id}, champ ${k}`);
  });
  assert.equal('def' in v2.ledger.find((e) => e.id === 'resale:inv9'), false, 'une revente v1 sans def reste telle quelle');
  assert.deepEqual(migrate(v2).ledger, avant, 'v2 → v2 : identique');
});

test('§1 : Game.restore passe par migrate : une sauvegarde v1 se recharge et la soirée continue', async () => {
  const { Game } = await S('game.js');
  const v1 = await rabaisserEnV1((await etatApresQ03()).state);
  const g = Game.restore(JSON.stringify(v1), { dev: true });
  assert.equal(g.state.v, 2);
  assert.equal(g.objective().step, 'nora');
  jouerJournee(g, { jusqua: () => g.state.quests.active[0] !== 'Q04' });
  assert.equal(g.state.quests.step.Q05, 'serve');
  assert.throws(() => Game.restore(JSON.stringify({ ...v1, v: 3 })), /plus récente/);
});

// Compte (ui/account.js) : fausse API qui note chaque appel. start prend le bail de la partie (écriture), sync, import et reset écrivent.
function fausseApi({ lu, demarre = lu }) {
  const appels = [];
  const repond = (nom, res) => async () => { appels.push(nom); return res; };
  const refus = { status: 500, data: null };
  const api = {
    session: repond('session', { authenticated: true, accountRef: 'compte-test' }),
    load: repond('load', { status: 200, data: { ok: true, exists: true, revision: 7, state: lu } }),
    start: repond('start', { status: 200, data: { ok: true, revision: 7, playSession: 'bail-test', state: demarre } }),
    sync: repond('sync', refus), import: repond('import', refus), reset: repond('reset', refus),
  };
  return { api, appels };
}
const sauvegardeEnV = async (v) => { const { Game } = await S('game.js'); return JSON.stringify({ ...JSON.parse(Game.fresh().serialize()), v }); };

test('§1 compte : sauvegarde plus récente que le client → écran « recharge la page », vu avant start (aucun bail pris, aucune écriture)', async () => {
  const { enter } = await S('ui/account.js');
  for (const v of [3, 99]) {
    const { api, appels } = fausseApi({ lu: await sauvegardeEnV(v) });
    const entree = await enter(api);
    assert.equal(entree.screen, 'version', `v = ${v}`);
    assert.equal(entree.game, undefined, 'aucune partie ouverte : rien ne sera synchronisé');
    assert.equal(entree.version, v);
    assert.ok(entree.title.length > 5);
    assert.match(entree.text, /plus récente/); assert.match(entree.text, /recharge la page/i); assert.match(entree.text, /pas été modifiée/);
    assert.deepEqual(appels, ['session', 'load'], 'ni start (bail pris à l’appareil à jour), ni sync, ni import, ni reset');
  }
  const sansVersion = await enter(fausseApi({ lu: await sauvegardeEnV(undefined) }).api);
  assert.equal(sansVersion.screen, 'version');
  assert.match(sansVersion.text, /recharge la page/i);
  assert.doesNotMatch(sansVersion.text, /plus récente/, 'version absente : on ne prétend pas qu’elle est plus récente');
});

test('§1 compte : sauvegarde devenue plus récente entre load et start → même écran, aucune partie, rien après start', async () => {
  const { enter } = await S('ui/account.js');
  const { api, appels } = fausseApi({ lu: await sauvegardeEnV(2), demarre: await sauvegardeEnV(3) });
  const entree = await enter(api);
  assert.equal(entree.screen, 'version');
  assert.equal(entree.game, undefined); assert.equal(entree.playSession, undefined);
  assert.deepEqual(appels, ['session', 'load', 'start']);
});

test('§1 compte : sauvegarde v2 ou v1 → la partie s’ouvre ; une sauvegarde illisible n’est pas déguisée en écran de version', async () => {
  const { enter } = await S('ui/account.js'); const { Game } = await S('game.js');
  const v1 = JSON.stringify(await rabaisserEnV1(Game.fresh().state));
  for (const lu of [await sauvegardeEnV(2), v1]) {
    const { api, appels } = fausseApi({ lu });
    const entree = await enter(api);
    assert.equal(entree.screen, undefined);
    assert.equal(entree.game.state.v, 2);
    assert.deepEqual([entree.playSession, entree.revision, entree.accountRef], ['bail-test', 7, 'compte-test']);
    assert.deepEqual(appels, ['session', 'load', 'start']);
  }
  await assert.rejects(enter(fausseApi({ lu: 'pas du json' }).api), SyntaxError);
});

test('§1 compte : sauvegarde de version connue mais impossible à rouvrir → erreur levée avant start (aucun bail pris, aucune écriture)', async () => {
  const { enter } = await S('ui/account.js');
  for (const lu of [JSON.stringify({ v: 2 }), JSON.stringify({ v: 1, quests: 'abîmé' })]) {
    const { api, appels } = fausseApi({ lu });
    await assert.rejects(enter(api), (e) => e.code !== 'save_version');
    assert.deepEqual(appels, ['session', 'load'], lu);
  }
});

test('§1 compte : écran « partie illisible » — titre, texte clair, sauvegarde intacte, aucune partie ouverte', async () => {
  const { unreadableScreen } = await S('ui/account.js');
  const e = unreadableScreen(null, new TypeError('x is undefined'));
  assert.equal(e.screen, 'unreadable');
  assert.equal(e.game, undefined);
  assert.ok(e.title.length > 5);
  assert.match(e.text, /pas été modifiée/); assert.match(e.text, /recharge/i);
  assert.equal(e.detail, 'x is undefined');
});

test('quêtes : quests.step contient l’identifiant de l’étape en cours, null quand la quête est finie', async () => {
  const g = await etatApresQ03();
  assert.deepEqual(g.state.quests.step, { Q01: null, Q02: null, Q03: null, Q04: 'nora' });
  assert.deepEqual(g.objective(), { quest: 'Q04', title: '18 h 12', step: 'nora', text: 'Ta première cliente arrive à 18 h 12 : reçois-la au comptoir.', index: 1, count: 1 });
  jouerJournee(g, { jusqua: () => g.state.quests.active[0] !== 'Q04' });
  assert.equal(g.state.quests.step.Q04, null);
  assert.equal(g.state.quests.step.Q05, 'serve');
});

test('quêtes : identifiant d’étape inconnu (étape renommée) — reprise sans rejouer les actions des étapes faites, anomalie signalée', async () => {
  const { Game } = await S('game.js'); const day = await S('sim/day.js');
  const g = await etatApresQ03();
  for (let i = 0; i < 30; i += 1) day.tick(g.state, 1);
  const s = JSON.parse(g.serialize());
  // Sauvegarde où Q03 est encore active sur une étape renommée depuis (« hours » s'appelait « horaires ») ; toutes ses conditions sont vraies.
  s.quests.active = ['Q03']; delete s.quests.done.Q03; delete s.quests.step.Q04; s.quests.step.Q03 = 'horaires';
  const r = Game.restore(JSON.stringify(s), { dev: true });
  const evts = r.events();
  assert.equal(r.state.t, s.t, 'startClock n’est pas rejoué : l’horloge ne revient pas à 18 h');
  assert.equal(evts.filter((e) => e.type === 'DayStarted').length, 0, 'la journée ne redémarre pas');
  assert.equal(evts.filter((e) => e.type === 'QuestStepDone' && e.quest === 'Q03').length, 0, 'aucune étape revalidée en double');
  assert.deepEqual(evts.filter((e) => e.type === 'QuestStepUnknown').map((e) => [e.quest, e.step, e.resumedAt]), [['Q03', 'horaires', null]]);
  assert.equal(r.state.quests.step.Q03, null); assert.ok(r.state.quests.done.Q03);
  assert.equal(r.objective().step, 'nora', 'la quête suivante démarre normalement');
});

test('quêtes : étape inconnue au milieu d’une quête — reprise à la première étape non remplie ; un alias renvoie au nouvel identifiant', async () => {
  const q = await S('sim/quests.js');
  const g = await etatApresQ03();
  const st = g.state;
  assert.deepEqual(q.STEP_ALIASES, {}, 'table vide tant qu’aucune étape n’a été renommée');
  st.quests.step.Q04 = 'ancienne'; q.updateQuests(st);
  assert.equal(st.quests.step.Q04, 'nora', 'Nora n’est pas encore passée : reprise sur sa première étape');
  const n = st.eventsLog.length;
  st.quests.step.Q04 = 'accueil'; q.updateQuests(st, { aliases: { Q04: { accueil: 'nora' } } });
  assert.equal(st.quests.step.Q04, 'nora');
  assert.equal(st.eventsLog.slice(n).some((e) => e.type === 'QuestStepUnknown'), false, 'un alias connu n’est pas une anomalie');
  assert.equal(q.stepIndex(q.QUEST_BY_ID.Q07, 'lire', { Q07: { lire: 'review' } }), 1);
  assert.equal(q.stepIndex(q.QUEST_BY_ID.Q07, 'inconnue'), -1);
  assert.equal(q.stepIndex(q.QUEST_BY_ID.Q07, null), 3);
});

test('quêtes : quête ACTIVE d’identifiant inconnu — aucune exception, retirée de active, anomalie signalée une fois, partie lisible', async () => {
  const { Game } = await S('game.js'); const q = await S('sim/quests.js');
  const g = await etatApresQ03();
  const s = JSON.parse(g.serialize());
  s.quests.active = ['QXX', ...s.quests.active]; s.quests.step.QXX = 'etape';   // quête d'une autre version du jeu, placée en tête
  const r = Game.restore(JSON.stringify(s), { dev: true });
  assert.deepEqual(r.state.quests.active, ['Q04']);
  assert.equal(r.objective().step, 'nora', 'l’objectif suit la première quête connue');
  assert.deepEqual(r.events().filter((e) => e.type === 'QuestUnknown').map((e) => [e.quest, e.step]), [['QXX', 'etape']]);
  q.updateQuests(r.state);
  assert.equal(r.state.eventsLog.filter((e) => e.type === 'QuestUnknown').length, 1, 'rappeler updateQuests ne signale rien de plus');
  assert.equal(r.state.quests.done.QXX, undefined, 'une quête inconnue n’est pas marquée finie');
  // Appels directs, sans passer par la reprise : objectiveOf ne lève pas, updateQuests vide la liste.
  const seul = copie(g.state); seul.quests.active = ['QXX'];
  assert.doesNotThrow(() => q.objectiveOf(seul));
  assert.equal(q.objectiveOf(seul), null);
  const avant = copie(g.state); avant.quests.active = ['QXX', 'Q04'];
  assert.equal(q.objectiveOf(avant).step, 'nora', 'objectiveOf saute la quête inconnue sans rien modifier');
  assert.deepEqual(avant.quests.active, ['QXX', 'Q04']);
  assert.doesNotThrow(() => q.updateQuests(seul));
  assert.deepEqual(seul.quests.active, []);
  assert.equal(seul.objective, 'Journée libre : accueille, équipe, fidélise.');
});

test('quêtes : une quête inconnue SEULE ne relance pas le tutoriel aux rechargements suivants', async () => {
  const { Game } = await S('game.js');
  const g = await etatApresQ03();
  const s = JSON.parse(g.serialize());
  s.quests.active = ['QXX']; s.quests.done = {}; s.quests.step = { QXX: 'etape' };   // club avancé, seule quête d'une autre version
  const r1 = Game.restore(JSON.stringify(s), { dev: true });
  assert.deepEqual(r1.state.quests.active, []);
  const r2 = Game.restore(r1.serialize(), { dev: true });
  assert.deepEqual(r2.state.quests.active, [], 'Q01 n’est pas relancée sur un club déjà avancé');
  assert.equal(r2.events().some((e) => e.type === 'QuestStarted'), false);
  assert.equal(Game.fresh({ seed: 5, dev: true }).state.quests.active[0], 'Q01', 'une partie neuve commence toujours par Q01');
});

test('rechargement : sérialiser puis restaurer en cours de partie donne exactement la même suite', async () => {
  const { Game } = await S('game.js');
  const a = await clubDeTest(); a.devSkipTo(8);
  const b = Game.restore(a.serialize(), { dev: true });
  a.devSkipTo(14); b.devSkipTo(14);
  assert.equal(b.serialize(), a.serialize());
});

test('§5 : purge — visites, personnes, avis, pensées et rapports gardés selon le contrat', async () => {
  const { purgeState } = await S('sim/purge.js'); const st = await S('sim/state.js');
  const s = st.createState(); s.day = 50;
  const visite = (id, personId, day, extra = {}) => { s.visits[id] = { id, personId, day, steps: [], timeline: [], ...extra }; };
  const personne = (id, extra = {}) => { s.people[id] = { id, name: id, visits: [], ...extra }; };
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'k', 'n', 'z', 'm', 'o']) personne(id);
  visite('v1', 'a', 50); visite('v2', 'a', 49); visite('v3', 'z', 48);                    // jour courant, veille, avant-veille
  for (let i = 0; i < 70; i += 1) s.reviews.push({ id: `r${i + 2}`, day: 40, personId: 'a', visitId: null });
  visite('v4', 'b', 10); s.reviews.push({ id: 'r1', day: 49, personId: 'b', visitId: 'v4' }); // citée par un avis (le plus récent)
  visite('v5', 'c', 12); s.callbacks = [{ personId: 'c', day: 51, retryOf: 'v5', free: true }]; // citée par un rappel
  visite('v6', 'd', 13); visite('v7', 'd', 49, { retryOf: 'v6' });                          // citée par une autre visite
  visite('v8', 'e', 14, { promiseId: 'pr1' }); s.promises.pr1 = { id: 'pr1', personId: 'e', status: 'kept' }; // liée à une promesse
  s.contracts.c1 = { id: 'c1', personId: 'f', status: 'active' }; s.people.f.contractId = 'c1';   // lié à un contrat
  s.people.g.lastVisitDay = 25; s.people.h.lastVisitDay = 21;                               // visite il y a 25 jours / 29 jours
  s.people.k.lastVisitDay = 20;                                                              // visite il y a 30 jours : part ; n : aucun lien
  s.contracts.c2 = { id: 'c2', personId: 'm', status: 'ended' }; s.people.m.lastVisitDay = 10; // ancien abonné parti depuis 40 jours : part
  s.contracts.c3 = { id: 'c3', personId: 'o', status: 'ended' }; s.people.o.lastVisitDay = 45; // ancien abonné venu il y a 5 jours : reste
  s.people.o.thoughts = [{ text: 'vieux' }]; s.people.f.thoughts = [{ text: 'abonné' }];
  s.visits.v1.closed = false; s.visits.v2.closed = true; s.visits.v2.path = [{ x: 1, z: 1 }]; s.visits.v2.decisionInfo = { need: 'bench' };
  for (let i = 0; i < 250; i += 1) s.thoughts.push({ id: `th${i}`, day: 49 });
  for (let d = 30; d <= 49; d += 1) (s.report ??= {})[d] = { day: d };
  const ledger = copie(s.ledger);
  purgeState(s);
  assert.deepEqual(Object.keys(s.visits).sort(), ['v1', 'v2', 'v4', 'v5', 'v6', 'v7', 'v8']);
  assert.deepEqual(Object.keys(s.people).sort(), ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'o', 'z'], 'z : visite d’avant-veille, moins de 30 jours');
  assert.deepEqual([s.people.o.thoughts, s.people.f.thoughts], [[], [{ text: 'abonné' }]], 'une fiche qui ne peut plus revenir perd ses pensées en cache');
  assert.equal(s.contracts.c2.personId, 'm', 'les contrats restent tous');
  assert.deepEqual(Object.keys(s.visits.v2).sort(), ['closed', 'day', 'id', 'personId', 'steps'], 'visite close de la veille : déroulé retiré');
  assert.ok(Array.isArray(s.visits.v1.timeline), 'visite du jour : intacte');
  assert.equal(s.reviews.length, 60, 'les 60 plus récents');
  assert.ok(s.reviews.some((r) => r.id === 'r1')); assert.equal(s.reviews.some((r) => r.id === 'r2'), false);
  assert.equal(s.thoughts.length, 200); assert.equal(s.thoughts[0].id, 'th50');
  assert.deepEqual(Object.keys(s.report).map(Number), [36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49]);
  assert.deepEqual(s.ledger, ledger, 'jamais le registre');
});

test('§5 : un avis cité par un rappel ou par Q08 en cours reste, même hors des 60 plus récents', async () => {
  const { purgeState } = await S('sim/purge.js'); const st = await S('sim/state.js');
  const s = st.createState(); s.day = 30;
  s.people.x = { id: 'x', visits: [] };
  s.visits.v1 = { id: 'v1', personId: 'x', day: 5, steps: [] }; s.visits.v2 = { id: 'v2', personId: 'x', day: 6, steps: [] };
  s.visits.v3 = { id: 'v3', personId: 'x', day: 7, retryOf: 'v2', steps: [] };
  s.reviews.push({ id: 'r1', personId: 'x', visitId: 'v1' }, { id: 'r2', personId: 'x', visitId: 'v2' });
  for (let i = 0; i < 60; i += 1) s.reviews.push({ id: `r${i + 3}`, personId: 'x', visitId: null });
  s.callbacks = [{ personId: 'x', day: 31, retryOf: 'v1', free: true }];
  s.quests.active = ['Q08'];
  purgeState(s);
  assert.ok(s.reviews.some((r) => r.id === 'r1'), 'cité par un rappel');
  assert.ok(s.reviews.some((r) => r.id === 'r2'), 'cité par Q08 en cours (visite comparée)');
  assert.ok(s.visits.v1 && s.visits.v2 && s.visits.v3, 'première visite et retour restent comparables');
});

// §4 règle 4 : closedDays contient chaque jour de 1 à day − 1, éventuellement day, rien d'autre, sans doublon ; exactement une écriture
// fixed_costs (fixed_costs:club:d<jour>, −1500) par jour clôturé, aucune pour un jour non clôturé. Renvoie la liste des écarts.
function ecartsClotures(s) {
  const clos = s.closedDays; const ecarts = [];
  if (new Set(clos).size !== clos.length) ecarts.push('closedDays : doublon');
  for (let j = 1; j < s.day; j += 1) if (!clos.includes(j)) ecarts.push(`jour ${j} non clôturé`);
  for (const j of clos) if (!Number.isInteger(j) || j < 1 || j > s.day) ecarts.push(`closedDays : ${j} hors de 1..${s.day}`);
  const frais = s.ledger.filter((e) => e.type === 'fixed_costs'); const fini = s.books?.through ?? 0;   // mois clos (règle 22) : leurs frais sont au bilan
  if (fini && s.books.byType.fixed_costs !== -1500 * fini) ecarts.push(`bilan : ${s.books.byType.fixed_costs} de frais fixes pour ${fini} jours`);
  for (const j of new Set(clos.filter((x) => x > fini))) {
    const n = frais.filter((e) => e.id === `fixed_costs:club:d${j}` && e.day === j && e.cents === -1500).length;
    if (n !== 1) ecarts.push(`jour ${j} : ${n} écriture(s) fixed_costs`);
  }
  for (const e of frais) if (!clos.includes(e.day)) ecarts.push(`${e.id} : jour non clôturé`);
  return ecarts;
}

test('§4 règle 4 : après devSkipTo(n), chaque jour de 1 à day − 1 est clôturé et a ses frais fixes, rien de plus', async () => {
  const g = await clubDeTest();
  for (const n of [1, 2, 7, 31]) {
    assert.equal(g.devSkipTo(n).ok, true);
    assert.equal(g.state.day, n);
    assert.deepEqual(ecartsClotures(g.state), [], `devSkipTo(${n})`);
    assert.deepEqual([...g.state.closedDays].sort((a, b) => a - b), Array.from({ length: n - 1 }, (_, i) => i + 1), `devSkipTo(${n}) : closedDays`);
  }
  // Le contrôle n'est pas vide : chaque entorse au contrat est vue.
  const s = copie(g.state);
  const entorses = {
    'jour manquant': (x) => { x.closedDays = x.closedDays.filter((j) => j !== 5); },
    doublon: (x) => { x.closedDays.push(3); },
    'jour futur': (x) => { x.closedDays.push(x.day + 1); },
    'frais absents': (x) => { x.ledger = x.ledger.filter((e) => e.id !== 'fixed_costs:club:d4'); },
    'frais d’un jour non clôturé': (x) => { x.ledger.push({ id: `fixed_costs:club:d${x.day}`, type: 'fixed_costs', day: x.day, cents: -1500 }); },
  };
  for (const [nom, abime] of Object.entries(entorses)) { const x = copie(s); abime(x); assert.notDeepEqual(ecartsClotures(x), [], nom); }
});

// Cibles du contrat (§5), en octets UTF-8 comme le serveur : devSkipTo(91) < 500 000 et devSkipTo(365) < 900 000.
// Mesures (graine 5, pannes désactivées) : 465 684 octets à J91, 809 073 à J365. Le registre et les contrats terminés ne sont jamais purgés ; vers J470
// l'état dépasserait le refus serveur (1 Mo) : clôture mensuelle du registre à prévoir (contrat, §5).
const TAILLE_MAX = { 91: 500000, 365: 900000 };
const octets = (texte) => Buffer.byteLength(texte, 'utf8');

test('§5 : devSkipTo(365) — état borné (< 900 000 octets), caisse = registre, clôtures et frais fixes de chaque jour', async () => {
  const g = await clubDeTest();
  assert.equal(g.devSkipTo(365).ok, true);
  assert.equal(g.state.day, 365);
  const json = g.serialize();
  assert.ok(octets(json) < TAILLE_MAX[365], `${octets(json)} octets`);
  assert.ok(g.cashCheck(), 'la caisse égale la somme du registre');
  assert.equal(new Set(g.state.ledger.map((e) => e.id)).size, g.state.ledger.length);
  assert.deepEqual(ecartsClotures(JSON.parse(json)), []);
  const statuts = new Set(Object.values(g.state.contracts).map((c) => c.status));
  assert.deepEqual([...statuts].filter((x) => !['active', 'ask', 'ended'].includes(x)), [], '§4 règle 8 : statuts de contrat connus');
});

test('§5 : devSkipTo(91) — état borné (< 500 000 octets), caisse = registre, identifiants uniques, aucune référence pendante', async () => {
  const g = await clubDeTest();
  assert.equal(g.devSkipTo(91).ok, true);
  assert.equal(g.state.day, 91);
  const json = g.serialize();
  assert.ok(octets(json) < TAILLE_MAX[91], `${octets(json)} octets`);
  assert.ok(g.cashCheck(), 'la caisse égale la somme du registre');
  assert.deepEqual(ecartsClotures(JSON.parse(json)), []);
  assert.equal(new Set(g.state.ledger.map((e) => e.id)).size, g.state.ledger.length);
  const s = JSON.parse(json);
  for (const [nom, liste] of [['visites', Object.values(s.visits)], ['personnes', Object.values(s.people)], ['avis', s.reviews]]) {
    assert.equal(new Set(liste.map((x) => x.id)).size, liste.length, `${nom} : identifiants en double`);
  }
  for (const [k, prefixe] of [['visit', 'v'], ['review', 'r'], ['contract', 'c'], ['person', 'p']]) {
    const ids = k === 'visit' ? Object.keys(s.visits) : k === 'review' ? s.reviews.map((r) => r.id) : k === 'contract' ? Object.keys(s.contracts) : Object.keys(s.people);
    assert.ok(ids.every((id) => numero(id, prefixe) < s.seq[k]), `${k} : un identifiant dépasse le compteur`);
  }
  for (const k of Object.keys(s)) assert.ok(LISTE_BLANCHE.has(k), `champ hors liste blanche : ${k}`);
  for (const v of Object.values(s.visits)) assert.ok(s.people[v.personId], `visite ${v.id} : personne ${v.personId} purgée`);
  for (const r of s.reviews) assert.ok(!r.personId || s.people[r.personId], `avis ${r.id} : personne ${r.personId} purgée`);
  for (const c of Object.values(s.contracts)) if (c.status !== 'ended') assert.ok(s.people[c.personId], `contrat ${c.id} en cours sans personne`);
  for (const p of Object.values(s.people)) assert.ok((p.visits ?? []).every((id) => s.visits[id]), `${p.id} cite une visite purgée`);
  assert.deepEqual(referencesPendantes(s), []);
  // En pleine soirée : visiteurs présents, emploi du temps, promesses et rappels du jour.
  const day = await S('sim/day.js');
  for (let i = 0; i < 3600; i += 1) day.tick(g.state, 1);
  const soir = JSON.parse(g.serialize());
  assert.ok(Object.keys(soir.visitors).length > 0, 'des visiteurs sont présents');
  assert.deepEqual(referencesPendantes(soir), []);
});

// Références vers une visite ou une personne absente (contrat §5) : rappels, promesses, emploi du temps, pensées récentes, visiteurs.
// Les pensées plus anciennes que la veille peuvent citer une visite purgée (le contrat garde les 200 dernières, pas leurs visites).
function referencesPendantes(s) {
  const e = [];
  const personne = (id, ou) => { if (!s.people[id]) e.push(`${ou} : personne ${id} absente`); };
  const visite = (id, ou) => { if (id && !s.visits[id]) e.push(`${ou} : visite ${id} absente`); };
  for (const c of s.callbacks ?? []) { personne(c.personId, 'rappel'); visite(c.retryOf, `rappel de ${c.personId}`); }
  for (const pr of Object.values(s.promises)) { personne(pr.personId, `promesse ${pr.id}`); visite(pr.visitId, `promesse ${pr.id}`); }
  for (const v of Object.values(s.visits)) if (v.promiseId && !s.promises[v.promiseId]) e.push(`visite ${v.id} : promesse ${v.promiseId} absente`);
  for (const v of Object.values(s.visits)) visite(v.retryOf, `retour ${v.id}`);
  for (const a of s.schedule ?? []) personne(a.personId, 'emploi du temps');
  for (const th of s.thoughts) { personne(th.personId, `pensée ${th.id}`); if (th.day >= s.day - 1) visite(th.visitId, `pensée ${th.id}`); }
  for (const [id, v] of Object.entries(s.visitors)) { visite(id, 'visiteur'); personne(v.personId, `visiteur ${id}`); }
  for (const r of s.reviews) visite(r.visitId, `avis ${r.id}`);
  return e;
}

test('références pendantes : le contrôle voit chaque référence cassée', async () => {
  const g = await clubDeTest(); g.devSkipTo(4);
  const base = JSON.parse(g.serialize());
  assert.deepEqual(referencesPendantes(base), []);
  const abimes = [
    (s) => { s.callbacks = [{ personId: 'p404', day: s.day, t: 0 }]; },
    (s) => { s.callbacks = [{ personId: Object.keys(s.people)[0], day: s.day, t: 0, retryOf: 'v404' }]; },
    (s) => { s.promises.pr404 = { id: 'pr404', personId: 'p404' }; },
    (s) => { s.schedule = [{ t: 0, personId: 'p404' }]; },
    (s) => { s.thoughts.push({ id: 'th404', day: s.day, personId: Object.keys(s.people)[0], visitId: 'v404' }); },
    (s) => { s.visitors.v404 = { id: 'v404', personId: 'p404' }; },
    (s) => { s.reviews.push({ id: 'r404', visitId: 'v404' }); },
  ];
  for (const abime of abimes) { const x = copie(base); abime(x); assert.notDeepEqual(referencesPendantes(x), [], abime.toString()); }
});

test('§5 : la purge ne change rien à la suite de la partie (graines 3, 5 et 1812, jusqu’à J62, échéance J31 comprise)', async () => {
  const { devFastForward } = await S('game.js');
  const SUITE = ['day', 'rng', 'cashCents', 'ledger', 'contracts', 'closedDays', 'seq', 'eventSeq', 'eventsLog', 'items', 'inventory', 'orders', 'quests', 'callbacks', 'schedule', 'dayStats', 'activeMembers', 'nextDueDay'];
  for (const seed of [3, 5, 1812]) {
    const avec = await clubEquipe({ seed }); devFastForward(avec.state, 62);
    const sans = await clubEquipe({ seed }); devFastForward(sans.state, 62, { purge: false });
    sans.state.dayStats = Object.fromEntries(Object.entries(sans.state.dayStats).slice(-14));      // comptes du jour : bornés comme les rapports du soir
    for (const k of SUITE) assert.deepEqual(avec.state[k], sans.state[k], `graine ${seed} : ${k}`);
    assert.ok(Object.keys(avec.state.visits).length < Object.keys(sans.state.visits).length, `graine ${seed} : la purge a retiré des visites`);
    assert.ok(Object.keys(avec.state.people).length < Object.keys(sans.state.people).length, `graine ${seed} : la purge a retiré des personnes`);
    const gardes = new Set(avec.state.reviews.map((r) => r.id));
    assert.deepEqual(sans.state.reviews.filter((r) => gardes.has(r.id)), avec.state.reviews, `graine ${seed} : les avis gardés sont ceux de la partie sans purge`);
  }
});

// Q08 : la comparaison doit marcher alors que la purge du passage au jour suivant a eu lieu entre la proposition et la comparaison.
async function jusquAProposition() {
  const g = await etatApresQ03();
  jouerJournee(g); g.closeCash(); g.interact('ticket');
  assert.equal(g.nextDay().ok, true);
  const avis = g.state.reviews.find((r) => r.visitId);
  g.readReview(avis.id);
  assert.ok(g.buy('treadmill_refurb').ok);
  assert.ok(g.place({ uid: g.state.inventory.find((i) => i.def === 'treadmill').uid, x: 9.5, z: 8, rot: 0 }).ok);
  assert.equal(g.proposeTrial(avis.id).ok, true);
  return { g, avis };
}
const retourFait = (g, avis) => Object.values(g.state.visits).some((v) => v.retryOf === avis.visitId && v.closed);

test('§5 et Q08 : « Comparer » fonctionne après une purge (jour suivant entre la proposition et la comparaison)', async () => {
  const { g, avis } = await jusquAProposition();
  jouerJournee(g); assert.equal(g.closeCash().ok, true);
  const nonCitees = Object.values(g.state.visits).filter((v) => v.day === 1 && v.id !== avis.visitId && !g.state.reviews.some((r) => r.visitId === v.id)).map((v) => v.id);
  assert.equal(g.nextDay().ok, true);
  assert.ok(nonCitees.every((id) => !g.state.visits[id]), 'la purge a retiré les visites non citées du premier soir');
  assert.ok(g.state.visits[avis.visitId], 'la première visite citée reste');
  jouerJournee(g, { jusqua: () => retourFait(g, avis) });
  const r = g.compare(avis.id);
  assert.equal(r.ok, true, r.message);
  assert.equal(r.comparison.first.visit, avis.visitId);
  assert.ok(g.state.quests.flags.firstRecovery || g.state.quests.flags.recoveryFailed);
});

test('§5 et Q08 : comparer plusieurs jours après le retour marche encore (première visite et retour gardés)', async () => {
  const { g, avis } = await jusquAProposition();
  jouerJournee(g); g.closeCash(); g.nextDay();
  jouerJournee(g); g.closeCash(); g.nextDay();
  jouerJournee(g); g.closeCash(); g.nextDay();
  assert.equal(g.state.day, 5);
  assert.ok(g.state.quests.active.includes('Q08'));
  const r = g.compare(avis.id);
  assert.equal(r.ok, true, r.message);
});

test('§5 identifiants : compteurs repris d’un état sans seq (références comprises), type inconnu refusé', async () => {
  const { nextId, seqFromState } = await S('sim/ids.js');
  assert.deepEqual(seqFromState({}), { visit: 1, person: 1, review: 1, promise: 1, call: 1, contract: 1 }, 'état vide');
  const s = {
    visits: { v3: { id: 'v3', personId: 'p2_0', promiseId: 'pr4' } }, people: { p2_0: { id: 'p2_0', visits: ['v9'], contractId: 'c7' } },
    reviews: [{ id: 'r5', visitId: 'v12', personId: 'p2_0' }], callbacks: [{ retryOf: 'v15' }], thoughts: [{ visitId: 'v2' }],
    contracts: { c2: { id: 'c2', personId: 'p40' } }, promises: {}, calls: [{ id: 'call3' }],
  };
  assert.deepEqual(seqFromState(s), { visit: 16, person: 41, review: 6, promise: 5, call: 4, contract: 8 });
  assert.equal(nextId(s, 'visit'), 'v16'); assert.equal(nextId(s, 'visit'), 'v17'); assert.equal(s.seq.visit, 18);
  delete s.seq.review;
  assert.equal(nextId(s, 'review'), 'r6', 'compteur manquant : repris de l’état');
  assert.throws(() => nextId(s, 'objet'), RangeError);
});

test('§5 purge : un état minimal (collections facultatives absentes) ne casse pas ; visiteur présent et promesse gardent leur visite', async () => {
  const { purgeState } = await S('sim/purge.js');
  const s = { day: 9, visits: { v1: { id: 'v1', personId: 'a', day: 2, closed: true }, v2: { id: 'v2', personId: 'b', day: 3, promiseId: 'pr1' }, v3: { id: 'v3', personId: 'c', day: 9 } },
    people: { a: { id: 'a' }, b: { id: 'b', visits: ['v2', 'v0'] }, c: { id: 'c', thoughts: [{ text: 'là' }] } }, visitors: {}, promises: { pr1: { id: 'pr1', personId: 'b' } } };
  s.visitors.v1 = s.visits.v1;
  const out = purgeState(s);
  assert.deepEqual(Object.keys(s.visits), ['v1', 'v2', 'v3']);
  assert.equal(s.visitors.v1, s.visits.v1, 'le visiteur présent pointe toujours sur sa visite');
  assert.deepEqual(s.people.b.visits, ['v2'], 'référence vers une visite absente retirée');
  assert.deepEqual([s.people.c.thoughts, s.people.a.lastVisitDay], [[], 2]);
  assert.deepEqual(s.reviews, []); assert.deepEqual(s.thoughts, []); assert.equal(s.report, undefined);
  assert.deepEqual(out, { visits: 0, people: 0, reviews: 0, thoughts: 0 });
});

test('§1 migrate : une étape v1 invalide repart de la première étape, une quête inconnue garde sa valeur, un tableau est refusé', async () => {
  const { migrate } = await S('sim/migrate.js'); const { Game } = await S('game.js');
  const v1 = await rabaisserEnV1(Game.fresh({ seed: 3 }).state);
  v1.quests.step = { Q01: -1, Q02: 1.5, QX: 4, Q03: 'lot' };
  const out = migrate(v1);
  assert.deepEqual(out.quests.step, { Q01: 'curtain', Q02: 'chassis', QX: 4, Q03: 'lot' });
  assert.throws(() => migrate([]), (e) => e.code === 'save_version');
  assert.throws(() => migrate('null'), (e) => e.code === 'save_version');
});
