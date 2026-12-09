import test from 'node:test';
import assert from 'node:assert/strict';
import { SAVE_KEY, LEGACY_SAVE_KEY, SAVE_VERSION } from '../../static/jeu/js/config.js';
import { createInitialState, buy, doRep, kgPerSecond } from '../../static/jeu/js/economy.js';
import { serialize, parse, loadGame, saveGame, clearGame } from '../../static/jeu/js/save.js';
import { awayGain, offlineCapSeconds } from '../../static/jeu/js/away.js';
import { advance } from '../../static/jeu/js/progress.js';

const memoryStorage = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
};

const richState = () => {
  let s = { ...createInitialState(1000), kg: 1e6, totalKg: 1e6 };
  s = buy(buy(buy(s, 'coach'), 'plates'), 'plates');
  s = doRep(s);
  return advance(s, () => 0.3).state;
};

test('aller-retour complet : tout ce qui compte est conservé', () => {
  const s = Object.freeze({
    ...richState(), trophies: 7, rebirths: 2, stage: 3, records: 4, playSeconds: 1234, lastSpinAt: 100,
    lastDay: 20000, streak: 3, muted: true, entitlements: Object.freeze({ boost2x: true }), playerId: 'abcdef0123456789',
  });
  const { state, status } = parse(serialize(s, 5000), 9000);
  assert.equal(status, 'ok');
  ['reps', 'manualReps', 'trophies', 'rebirths', 'stage', 'records', 'playSeconds', 'lastSpinAt', 'lastDay', 'streak', 'playerId'].forEach((k) => assert.equal(state[k], s[k], k));
  assert.deepEqual(state.levels, s.levels);
  assert.deepEqual(state.achievements, s.achievements);
  assert.deepEqual(state.quests, s.quests);
  assert.deepEqual(state.counters, s.counters);
  assert.equal(state.muted, true);
  assert.equal(state.entitlements.boost2x, true);
  assert.ok(Math.abs(state.kg - s.kg) < 1e-6);
  assert.equal(state.lastSeen, 5000);
});

test('sans sauvegarde : nouvel état', () => {
  const { state, status } = parse(null, 10);
  assert.equal(status, 'new');
  assert.equal(state.totalKg, 0);
});

test('la sauvegarde porte la version 2', () => {
  assert.equal(SAVE_VERSION, 2);
  assert.equal(SAVE_KEY, 'gl-clicker-v2');
  assert.equal(JSON.parse(serialize(createInitialState(0), 0)).v, 2);
});

test('migration v1 vers v2 : aucun kg perdu, lieu déduit des kg', () => {
  const v1 = JSON.stringify({ v: 1, kg: 5e6, totalKg: 2e7, reps: 900, repFrac: 0.4, levels: { plates: 12, coach: 3, pre: 2, muscles: 4, gym: 2 }, lastSeen: 100, muted: true });
  const { state, status } = parse(v1, 200);
  assert.equal(status, 'ok');
  assert.equal(state.kg, 5e6);
  assert.equal(state.totalKg, 2e7);
  assert.equal(state.levels.plates, 12);
  assert.equal(state.levels.muscles, 4);
  assert.equal(state.stage, 1);
  assert.equal(state.muted, true);
  assert.equal(state.levels.gym, undefined);
});

test('migration v0 vers v2 (chaîne complète)', () => {
  const v0 = JSON.stringify({ v: 0, kg: 50, total: 900, reps: 12, up: { plates: 3, coach: 1 }, t: 100 });
  const { state, status } = parse(v0, 200);
  assert.equal(status, 'ok');
  assert.equal(state.kg, 50);
  assert.equal(state.totalKg, 900);
  assert.equal(state.levels.plates, 3);
});

test('version future : on repart proprement sans rien casser', () => {
  assert.equal(parse(JSON.stringify({ v: 99 }), 0).status, 'future');
});

test('données corrompues : jamais d\'exception, partie neuve', () => {
  ['{pas du json', '42', 'null', '[]', '{"v":"x"}', '{"v":-1}', '{"v":1.5}'].forEach((raw) => {
    const r = parse(raw, 0);
    assert.equal(r.status, 'corrupt', raw);
    assert.equal(r.state.kg, 0);
  });
  const weird = parse(JSON.stringify({
    v: 2, kg: -5, totalKg: 'beaucoup', reps: 1e999, levels: { plates: 9999, coach: -3, gym: 'x' },
    achievements: ['nimporte-quoi', 'rep-1'], counters: { crits: 'x', quests: 4.9 }, quests: [{ id: 'inconnu' }, 7, null],
    samples: [{ t: 'x' }], stage: 99, playerId: '<script>', entitlements: ['pirate', 42],
  }), 0).state;
  assert.equal(weird.kg, 0);
  assert.equal(weird.totalKg, 0);
  assert.equal(weird.levels.plates, 100);
  assert.equal(weird.levels.coach, 0);
  assert.ok(Number.isFinite(weird.reps));
  assert.deepEqual(Object.keys(weird.achievements), ['rep-1']);
  assert.equal(weird.counters.crits, 0);
  assert.equal(weird.counters.quests, 4);
  assert.equal(weird.quests.length, 0);
  assert.equal(weird.samples.length, 0);
  assert.equal(weird.stage, 9);
  assert.equal(weird.playerId, '');
  assert.deepEqual(weird.entitlements, {});
});

test('kg valides mais total absent : les kg sont gardés', () => {
  const s = parse(JSON.stringify({ v: 2, kg: 1234 }), 0).state;
  assert.equal(s.kg, 1234);
  assert.ok(s.totalKg >= 1234);
});

test('loadGame : stockage qui lève une exception => nouvel état', () => {
  const broken = { getItem() { throw new Error('bloqué'); } };
  assert.equal(loadGame(broken, 0).state.kg, 0);
  const noWrite = { setItem() { throw new Error('plein'); } };
  assert.equal(saveGame(noWrite, createInitialState(0), 0), false);
});

test('saveGame écrit la clé v2 sans toucher à l\'ancienne ; clearGame efface les deux', () => {
  const st = memoryStorage({ [LEGACY_SAVE_KEY]: '{"v":1,"kg":3}' });
  assert.equal(saveGame(st, richState(), 1), true);
  assert.ok(SAVE_KEY in st.data);
  assert.equal(st.data[LEGACY_SAVE_KEY], '{"v":1,"kg":3}');
  clearGame(st);
  assert.equal(SAVE_KEY in st.data, false);
  assert.equal(LEGACY_SAVE_KEY in st.data, false);
});

test('loadGame lit l\'ancienne clé v1 à défaut, mais la clé v2 prime', () => {
  const only1 = loadGame(memoryStorage({ [LEGACY_SAVE_KEY]: JSON.stringify({ v: 1, kg: 77, totalKg: 77, levels: {}, lastSeen: 0 }) }), 0);
  assert.equal(only1.state.kg, 77);
  const both = loadGame(memoryStorage({
    [LEGACY_SAVE_KEY]: JSON.stringify({ v: 1, kg: 77, totalKg: 77, lastSeen: 0 }),
    [SAVE_KEY]: serialize({ ...createInitialState(0), kg: 500, totalKg: 500 }, 0),
  }), 0);
  assert.equal(both.state.kg, 500);
});

test('gains d\'absence : proportionnels au temps absent, avec la production de base', () => {
  const s = createInitialState(0);
  const g = awayGain(s, 600 * 1000);
  assert.equal(g.seconds, 600);
  assert.equal(g.capped, false);
  assert.ok(g.kg > 0, 'même sans coach, il pousse un peu');
  assert.ok(Math.abs(g.kg - kgPerSecond(s) * 600) < 1e-6);
  assert.equal(g.reps, 120);
});

test('plafond d\'absence : 8 h au départ, jamais au-delà de 24 h', () => {
  const s = createInitialState(0);
  assert.equal(offlineCapSeconds(s), 8 * 3600);
  const g = awayGain(s, 30 * 24 * 3600 * 1000);
  assert.equal(g.seconds, 8 * 3600);
  assert.equal(g.capped, true);
  const maxed = { ...s, levels: { ...s.levels, overnight: 6 }, rebirths: 100 };
  assert.equal(offlineCapSeconds(maxed), 24 * 3600);
  assert.equal(offlineCapSeconds({ ...maxed, entitlements: { offline4h: true } }), 28 * 3600);
});

test('horloge qui recule : aucun gain', () => {
  assert.equal(awayGain({ ...createInitialState(0), lastSeen: 5000 }, 1000).kg, 0);
});

test('loadGame applique l\'absence, sans perdre la progression', () => {
  const s = richState();
  const st = memoryStorage({ [SAVE_KEY]: serialize(s, 0) });
  const { state, offline } = loadGame(st, 3600 * 1000);
  assert.ok(offline && offline.kg > 0);
  assert.ok(Math.abs(state.kg - (s.kg + offline.kg)) < 1e-6);
  assert.ok(state.totalKg > s.totalKg);
  assert.equal(state.lastSeen, 3600 * 1000);
});

test('sauvegarde : tenues vues conservées, ancienne sauvegarde sans liste = tout vu', async () => {
  const { serialize, parse } = await import('../../static/jeu/js/save.js');
  const { createInitialState } = await import('../../static/jeu/js/economy.js');
  const { unseenOutfits } = await import('../../static/jeu/js/outfits.js');
  const advanced = { ...createInitialState(0), stage: 1, totalKg: 1e6 };
  const roundTrip = parse(serialize(advanced, 0), 0).state;
  assert.deepEqual(unseenOutfits(roundTrip), ['orange']);
  const old = JSON.parse(serialize(advanced, 0));
  delete old.outfitsSeen;
  assert.deepEqual(unseenOutfits(parse(JSON.stringify(old), 0).state), []);
});

test('sauvegarde : Journal et Succès vus conservés, ancienne sauvegarde = tout vu', async () => {
  const { serialize, parse } = await import('../../static/jeu/js/save.js');
  const { createInitialState } = await import('../../static/jeu/js/economy.js');
  const { unseenChapters } = await import('../../static/jeu/js/news.js');
  const advanced = { ...createInitialState(0), stage: 3, totalKg: 1e9, journalSeen: 1 };
  assert.equal(unseenChapters(parse(serialize(advanced, 0), 0).state), 2);
  const old = JSON.parse(serialize(advanced, 0));
  delete old.journalSeen;
  assert.equal(unseenChapters(parse(JSON.stringify(old), 0).state), 0);
});
