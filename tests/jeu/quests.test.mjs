import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ensureQuests, completeQuests, questTarget, questText, questProgress, isDone, QUEST_SLOTS, QUEST_IDS, QUEST_LUMP_MIN_S, QUEST_LUMP_MAX_S, QUEST_MIN_MINUTES, QUEST_MAX_MINUTES,
} from '../../static/jeu/js/quests.js';
import { measuredRates, recordSample, SAMPLE_EVERY_S, MAX_SAMPLES } from '../../static/jeu/js/rates.js';
import { createInitialState, doRep, grantKg } from '../../static/jeu/js/economy.js';
import { claimPending } from '../../static/jeu/js/claims.js';

const seeded = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const play = (state, seconds, repsPerSecond, clicksPerSecond = 0) => {
  let s = state;
  for (let t = 0; t < seconds; t += 1) {
    s = { ...s, playSeconds: s.playSeconds + 1, reps: s.reps + repsPerSecond + clicksPerSecond, manualReps: s.manualReps + clicksPerSecond,
      counters: { ...s.counters, crits: s.counters.crits + clicksPerSecond * 0.05, levels: s.counters.levels + 0.01 } };
    s = recordSample(s);
  }
  return s;
};

test('trois quêtes actives, toutes différentes, avec des objectifs valides', () => {
  const s = ensureQuests(createInitialState(0), seeded());
  assert.equal(s.quests.length, QUEST_SLOTS);
  assert.equal(new Set(s.quests.map((q) => q.id)).size, QUEST_SLOTS);
  s.quests.forEach((q) => {
    assert.ok(QUEST_IDS.includes(q.id));
    assert.ok(q.target > 0 && questText(q).length > 5);
    assert.ok(['lump', 'frenzy', 'boost'].includes(q.reward.kind));
    if (q.reward.kind === 'lump') assert.ok(q.reward.seconds >= QUEST_LUMP_MIN_S && q.reward.seconds <= QUEST_LUMP_MAX_S);
  });
  assert.equal(ensureQuests(s, seeded()), s, 'déjà complet : même objet');
});

test('échantillons de vitesse : un toutes les 30 s, fenêtre glissante', () => {
  let s = createInitialState(0);
  s = play(s, SAMPLE_EVERY_S * 40, 1);
  assert.ok(s.samples.length <= MAX_SAMPLES);
  assert.ok(s.samples.length >= MAX_SAMPLES - 1);
  assert.equal(recordSample(s), s, 'trop tôt : rien');
});

test('vitesses mesurées : reps par minute fidèles, valeurs par défaut avant d\'avoir assez de mesures', () => {
  const fresh = measuredRates(createInitialState(0), 0.2);
  assert.equal(fresh.measured, false);
  assert.ok(fresh.repsPerMin > 0);
  const s = play(createInitialState(0), 600, 10);
  const r = measuredRates(s, 0);
  assert.equal(r.measured, true);
  assert.ok(Math.abs(r.repsPerMin - 600) < 30, `reps/min = ${r.repsPerMin}`);
});

test('les objectifs suivent la vitesse du joueur : une quête dure 30 s à 2 minutes à tout rythme', () => {
  const speeds = [0.5, 5, 50, 5000, 5e6];
  speeds.forEach((rps) => {
    const s = play(createInitialState(0), 600, rps);
    const rates = measuredRates(s, rps);
    const reps = { id: 'reps', rate: (r) => r.repsPerMin, min: 10, max: 1e15 };
    [QUEST_MIN_MINUTES, QUEST_MAX_MINUTES].forEach((minutes) => {
      const target = questTarget(reps, rates, minutes);
      const minutesNeeded = target / (rates.repsPerMin);
      assert.ok(Math.abs(minutesNeeded - minutes) < 0.35 * minutes + 0.1, `${rps} rep/s : ${minutesNeeded} min pour ${minutes}`);
    });
  });
});

test('progression, fin de quête, récompense et remplacement', () => {
  let s = ensureQuests(createInitialState(0), seeded(3));
  const q = s.quests[0];
  assert.equal(questProgress(s, q), 0);
  const target = { ...q, base: 0, target: 1 };
  s = { ...s, quests: [target, ...s.quests.slice(1)], reps: 1, manualReps: 1, counters: { ...s.counters, crits: 1, levels: 1, plates: 1, golden: 1 } };
  s = { ...s, kg: 0 };
  const forced = { ...s, quests: [{ ...target, id: 'reps', reward: { kind: 'lump', seconds: 60 } }, ...s.quests.slice(1)] };
  assert.equal(isDone(forced, forced.quests[0]), true);
  const done = completeQuests(forced, seeded(9));
  assert.ok(done.done.length >= 1);
  assert.equal(done.state.quests.length, QUEST_SLOTS);
  assert.ok(done.state.pending.length >= 1, 'la récompense attend d\'être réclamée');
  assert.equal(done.state.pending[0].quest.id, 'reps', 'la récompense garde sa mission');
  assert.equal(done.state.kg, 0, 'rien n\'est donné avant la réclamation');
  assert.ok(claimPending(done.state).state.kg > 0, 'récompense en kg à la réclamation');
  assert.equal(done.state.counters.quests, done.done.length);
  const none = completeQuests(createInitialState(0));
  assert.deepEqual(none.done, []);
});

test('la récompense en kg grandit avec la production', () => {
  const weak = createInitialState(0);
  const strong = grantKg(doRep({ ...weak, levels: { ...weak.levels, plates: 80 } }), 0);
  const a = completeQuests({ ...weak, reps: 50, quests: [{ id: 'reps', target: 1, base: 0, reward: { kind: 'lump', seconds: 100 } }] }, seeded());
  const b = completeQuests({ ...strong, reps: 50, quests: [{ id: 'reps', target: 1, base: 0, reward: { kind: 'lump', seconds: 100 } }] }, seeded());
  assert.ok(claimPending(b.state).kg > claimPending(a.state).kg);
});

test('récompense en attente : garde sa mission après sauvegarde, bouton court, anciennes sauvegardes sans mission', async () => {
  const { parse, serialize } = await import('../../static/jeu/js/save.js');
  const { missionText, claimButtonText } = await import('../../static/jeu/js/quests-ui.js');
  const state = { ...createInitialState(0), reps: 50, quests: [{ id: 'reps', target: 1, base: 0, reward: { kind: 'lump', seconds: 100 } }] };
  const { state: after } = completeQuests(state, seeded());
  const back = parse(serialize(after, 0), 0).state.pending[0];
  assert.deepEqual(back.quest, { id: 'reps', target: 1 });
  assert.equal(missionText(back), 'Fais 1 reps');
  assert.match(claimButtonText(after, back), /^Réclamer \+/);
  assert.equal(claimButtonText(after, { kind: 'frenzy', seconds: 10 }), 'Réclamer');
  assert.equal(missionText({ kind: 'lump', seconds: 60 }), 'Mission terminée');
  const bad = parse(JSON.stringify({ v: 2, pending: [{ kind: 'lump', seconds: 60, quest: { id: 'inconnu', target: 5 } }] }), 0).state.pending[0];
  assert.equal(bad.quest, undefined, 'mission inconnue ignorée');
});
