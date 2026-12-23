// Textes de l'histoire (contrat docs/jeux/J3B-HISTOIRE.md, lot 1) : appels, étapes, carnet, intro, campagne, prénoms tirés au hasard.
// Mesures d'écran (mots, signes, signes par seconde) et mots interdits : le ton, lui, se relit à l'œil.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const LONG_NAME = 'W'.repeat(28);
const REPLIES_MAX = 3; const WORDS_MAX = 75; const PAGE_WORDS_MAX = 70; const TITLE_MAX = 32; const DETAIL_MAX = 60; const SIGNS_PER_SEC = 19;
const INTRO_END = 80; const KEYS_SEC = 7; const SKIPPED_SEC = 6.5; const NEXT_SEC = 2.4;      // durées d'affichage : H6, H24, H9, H24
const words = (t) => t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const signs = (t) => Array.from(t).length;
const texts = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(texts) : []);
const said = (list, name) => list.join(' ').replaceAll('{caisse}', '1386,00\u00a0€').replaceAll('{toi}', `, ${name}`);

// ---------- Appels ----------

test('appels : trois répliques et 75 mots au plus par écran, prénom de 28 lettres compris', async () => {
  const { CALLS } = await S('data/calls.js');
  for (const [id, c] of Object.entries(CALLS)) for (const [k, list] of [['lines', c.lines], ...c.answers.map((a) => [a.id, a.reply])]) {
    assert.ok(list.length <= REPLIES_MAX, `${id}/${k} : ${list.length} répliques`);
    const n = words(said(list, LONG_NAME)); assert.ok(n <= WORDS_MAX, `${id}/${k} : ${n} mots`);
  }
});

test('appels : Marc est l’ancien gérant, sans nom de famille ; identifiants et drapeaux inchangés', async () => {
  const { CALLS } = await S('data/calls.js');
  for (const [id, c] of Object.entries(CALLS)) { assert.deepEqual([c.from, c.role], ['Marc', 'ancien gérant'], id); assert.equal(c.variants, undefined, id); }
  assert.doesNotMatch(texts(CALLS).join(' '), /directeur|patron|Delmas/i);
  assert.deepEqual(Object.fromEntries(Object.entries(CALLS).map(([id, c]) => [id, c.answers.map((a) => [a.id, a.set])])), {
    marc_intro: [['equipped', { hintReserve: true }], ['prices', { hintReserve: true, pricesAsked: true }]],
    marc_close_4: [['ok', {}]], marc_close_some: [['ok', {}]], marc_close_none: [['ok', {}]], marc_axial: [['ok', {}]],
  });
  assert.deepEqual([CALLS.marc_intro.stranger, CALLS.marc_intro.ask], [{ from: 'Quelqu’un', role: 'au téléphone' }, 'name']);
  for (const id of ['marc_close_4', 'marc_close_some', 'marc_close_none', 'marc_axial']) assert.deepEqual([CALLS[id].stranger, CALLS[id].ask], [undefined, undefined], id);
});

test('appels : rien ne reste entre accolades après callView, avec ou sans prénom', async () => {
  const { CALLS } = await S('data/calls.js'); const { callView } = await S('sim/quests.js'); const { Game } = await S('game.js');
  for (const hero of [null, { v: 1, name: 'Samir' }]) for (const callId of Object.keys(CALLS)) for (const status of ['ringing', 'answered']) {
    const state = { ...Game.fresh().state, hero }; const v = callView(state, { id: 'call1', callId, status, day: 1 });
    assert.doesNotMatch(texts(v).join(' '), /[{}]/, callId); assert.equal(v.lines.length, CALLS[callId].lines.length);
  }
});

test('rouvrir coûte moins que le camion : 365 € sur les 600 € de départ', async () => {
  const { OFFERS } = await S('data/catalog.js'); const { CFG } = await S('data/config.js');
  const reopening = ['bench_kit', 'lot_force', 'lockers_mod', 'wc_kit'].reduce((sum, id) => sum + OFFERS[id].priceCents, 0);
  assert.deepEqual([reopening, CFG.startCash], [36500, 60000]);
});

// ---------- Missions ----------

test('étapes : titres de 32 signes au plus, détails de 60, chaque étape de sim/quests.js a les siens', async () => {
  const { STEPS } = await S('data/steps.js'); const { QUESTS, STEP_ALIASES } = await S('sim/quests.js');
  for (const [quest, list] of Object.entries(STEPS)) for (const [id, base] of Object.entries(list)) for (const s of [base, ...(base.unless ?? [])]) {
    assert.ok(signs(s.title) <= TITLE_MAX, `${quest}/${id} titre : ${signs(s.title)}`);
    const detail = s.detail.replace('{lieu}', 'dans le passage derrière le comptoir'); assert.ok(signs(detail) <= DETAIL_MAX, `${quest}/${id} détail : ${signs(detail)}`);
  }
  assert.deepEqual(Object.fromEntries(QUESTS.map((q) => [q.id, q.steps.map((s) => s.id)])), Object.fromEntries(Object.entries(STEPS).map(([q, l]) => [q, Object.keys(l)])));
  assert.deepEqual(STEP_ALIASES, {}, 'aucune étape renommée');
});

test('étapes : le joueur ne connaît pas encore les noms des quatre premiers clients', async () => {
  const { STEPS } = await S('data/steps.js'); const { QUESTS } = await S('sim/quests.js');
  assert.doesNotMatch([...texts(STEPS), ...QUESTS.flatMap((q) => q.steps.map((s) => s.text))].join(' '), /Nora|Malik|Lucie|Sami\b/);
});

test('rideau : le geste le relève, il l’a baissé lui-même', async () => {
  const { INTERACTIONS } = await S('sim/interactions.js'); assert.equal(INTERACTIONS.curtain.label, 'Relever le rideau à moitié');
});

// ---------- Carnet ----------

test('carnet : dix pages de 70 mots au plus, ouvertes par une mission de Q01 à Q08, sans millésime', async () => {
  const { PAGES } = await S('data/notebook.js'); const { QUEST_BY_ID } = await S('sim/quests.js');
  assert.equal(PAGES.length, 10); assert.equal(new Set(PAGES.map((p) => p.id)).size, 10);
  for (const p of PAGES) {
    const n = words(p.lines.join(' ')); assert.ok(n <= PAGE_WORDS_MAX, `${p.id} : ${n} mots`); assert.ok(p.after === null || QUEST_BY_ID[p.after], p.id);
    assert.ok(['louise', 'marc'].includes(p.hand), p.id); assert.ok([null, 'whistle'].includes(p.sound), p.id); assert.doesNotMatch([p.date, ...p.lines].join(' '), /\b(?:19|20)\d\d\b/, p.id);
  }
  assert.deepEqual(PAGES.map((p) => p.after), [null, 'Q01', 'Q02', 'Q02', 'Q03', 'Q04', 'Q05', 'Q06', 'Q07', 'Q08']);
  assert.deepEqual(PAGES.filter((p) => p.sound).map((p) => p.id), ['mercredi']); assert.deepEqual(PAGES.filter((p) => p.hand === 'marc').map((p) => p.id), ['marc']);
});

// ---------- Intro ----------

test('intro : aucun sous-titre ne chevauche le suivant, 19 signes par seconde au plus, tout tient dans l’intro', async () => {
  const { LINES, WHO } = await S('data/intro.js');
  LINES.forEach((l, i) => {
    const next = LINES[i + 1]; if (next) assert.ok(l.t + l.d <= next.t + 1e-9, `${l.text} finit à ${l.t + l.d}, la suite est à ${next.t}`);
    assert.ok(signs(l.text) / l.d <= SIGNS_PER_SEC, `${l.text} : ${(signs(l.text) / l.d).toFixed(1)}`); assert.ok(l.who === null || WHO[l.who], l.text);
    assert.equal(l.who === null, !l.text.startsWith('«'), `${l.text} : une parole a son auteur, un son n’en a pas`);
  });
  assert.ok(LINES.at(-1).t + LINES.at(-1).d <= INTRO_END);
  assert.deepEqual(LINES.filter((l) => l.text === '« Laisse. Viens. »').map((l) => l.who), ['autre', 'autre'], 'la seule façon de reconnaître l’autre plus tard');
});

test('intro et lendemain : les phrases se lisent dans leur temps, prénom de 28 signes compris', async () => {
  const { COPY, GESTURES } = await S('data/intro.js'); const { callText } = await S('sim/quests.js');
  const keys = [null, 'Samir', LONG_NAME].map((name) => callText({ hero: name && { v: 1, name } }, null, COPY.keys));
  assert.match(keys[0], /si tu veux\. Tu me diras/); assert.match(keys[1], /si tu veux, Samir\. Tu me diras/);
  for (const t of keys) assert.ok(signs(t) / KEYS_SEC <= SIGNS_PER_SEC, `${signs(t)} signes`);
  assert.ok(signs(COPY.skipped) / SKIPPED_SEC <= SIGNS_PER_SEC); assert.ok(signs(COPY.next) / NEXT_SEC <= SIGNS_PER_SEC); assert.equal(COPY.cap, GESTURES.bonnet);
});

test('intro, carnet, appels : ni Dylan ni Enzo, jamais nommés dans ce jalon', async () => {
  const all = await Promise.all(['data/intro.js', 'data/notebook.js', 'data/calls.js', 'data/steps.js'].map(S)); assert.doesNotMatch(all.flatMap((m) => texts({ ...m })).join(' '), /Dylan|Enzo/);
});

// ---------- Campagne ----------

test('campagne : « en face » c’est chez Marc et nulle part ailleurs ; ni portique, ni directeur, ni patron', async () => {
  const { ARCS, CAMPAIGN, ENDINGS, SECONDARY } = await S('data/campaign.js'); const all = texts([ARCS, CAMPAIGN, ENDINGS, SECONDARY]).join(' | ');
  assert.doesNotMatch(all, /en face|portique|directeur|patron\b|commerciaux/i);
  assert.equal(CAMPAIGN.find((q) => q.id === 'Q20').title, 'L’offre d’Axial'); assert.match(CAMPAIGN.find((q) => q.id === 'Q38').trigger, /Il n’entre pas\.$/);
});

// ---------- Prénoms tirés au hasard ----------

test('prénoms : « Enzo » est remplacé sur place, aucun tirage ne glisse ; ceux d’une partie en cours gardent leur corps', async () => {
  const { FIRST_NAMES } = await S('data/people.js'); const { sexOfName } = await S('ui/people-look.js');
  for (const name of ['Enzo', 'Dylan', 'Louise', 'Suzanne', 'Marc']) assert.equal(FIRST_NAMES.includes(name), false, name);
  assert.deepEqual(FIRST_NAMES.slice(12, 15), ['Chloé', 'Loris', 'Zoé'], 'même place'); assert.equal(FIRST_NAMES.length, 200);
  assert.deepEqual(['Enzo', 'Loris', 'Dylan'].map(sexOfName), ['h', 'h', 'h']);
});
