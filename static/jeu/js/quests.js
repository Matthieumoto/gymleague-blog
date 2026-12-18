// Quêtes : 8 actives à la fois. Une quête terminée est remplacée aussitôt ; sa récompense attend dans `pending` jusqu'à ce que le joueur la réclame.
// Les objectifs s'adaptent à la vitesse mesurée du joueur : ~30 s à 2 minutes par quête, à tout stade du jeu.
import { MAX_PENDING } from './claims.js';
import { measuredRates } from './rates.js';
import { repsPerSecond, kgPerSecond } from './economy.js';
import { formatKg } from './format.js';
import { LAST_STAGE } from './config.js';

export const QUEST_SLOTS = 8;
export const QUEST_MIN_MINUTES = 0.5;
export const QUEST_MAX_MINUTES = 2;
// Récompense en production : de 40 s à 2 min (plus petit que la durée de la quête, pour ne pas fausser le rythme du jeu).
export const QUEST_LUMP_MIN_S = 40;
export const QUEST_LUMP_MAX_S = 120;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// rate(r) : unités par minute ; min/max bornent l'objectif.
const TEMPLATES = Object.freeze([
  { id: 'reps', read: (s) => s.reps, text: (n) => `Fais ${n} reps`, rate: (r) => r.repsPerMin, min: 10, max: 1e15 },
  { id: 'manual', read: (s) => s.manualReps, text: (n) => `Pousse ${n} fois toi-même`, rate: (r) => r.manualPerMin, min: 20, max: 5000 },
  { id: 'crits', read: (s) => s.counters.crits, text: (n) => `Réussis ${n} critiques`, rate: (r) => r.critsPerMin, min: 2, max: 400 },
  { id: 'plates', read: (s) => s.counters.plates, text: (n) => `Achète ${n} niveaux de disques`, rate: (r) => r.levelsPerMin * 0.3, min: 2, max: 40 },
  { id: 'levels', read: (s) => s.counters.levels, text: (n) => `Achète ${n} niveaux d'amélioration`, rate: (r) => r.levelsPerMin, min: 3, max: 400 },
  { id: 'golden', read: (s) => s.counters.golden, text: (n) => `Attrape ${n} haltère${n > 1 ? 's' : ''} bonus`, rate: () => 0.25, min: 1, max: 2 },
  { id: 'kg', read: (s) => s.totalKg, text: (n) => `Soulève ${formatKg(n)} kg`, rate: (r) => r.kgPerSec * 60, min: 1000, max: 1e300 },
  { id: 'crates', read: (s) => s.counters.crates, text: (n) => `Ouvre ${n} caisses`, rate: () => 10, min: 5, max: 20 },
  { id: 'records', read: (s) => s.records, text: (n) => `Bats ${n} record${n > 1 ? 's' : ''} du monde`, rate: () => 1, min: 1, max: 5, when: (s) => s.stage >= LAST_STAGE },
]);
export const QUEST_IDS = Object.freeze(TEMPLATES.map((t) => t.id));
const REWARD_KINDS = Object.freeze(['lump', 'frenzy', 'boost']);
export const QUEST_BOOST = Object.freeze({ kind: 'boost', seconds: 30, mult: 3 });
export const isRewardKind = (r) => Boolean(r) && REWARD_KINDS.includes(r.kind) && Number.isFinite(r.seconds) && r.seconds > 0
  && (r.kind !== 'boost' || (Number.isFinite(r.mult) && r.mult > 1 && r.mult <= 20));

const template = (id) => TEMPLATES.find((t) => t.id === id) ?? null;
export const questText = (q) => template(q.id)?.text(q.target) ?? '';
export const questValue = (state, q) => template(q.id)?.read(state) ?? 0;
export const questProgress = (state, q) => Math.min(q.target, Math.max(0, questValue(state, q) - q.base));
export const isDone = (state, q) => questProgress(state, q) >= q.target;

// Objectif d'une quête pour `minutes` de jeu au rythme mesuré.
export function questTarget(tpl, rates, minutes) {
  const raw = Math.round(tpl.rate(rates) * minutes);
  return clamp(raw, tpl.min, tpl.max);
}

function makeQuest(state, taken, rng) {
  const pool = TEMPLATES.filter((t) => !taken.includes(t.id) && (!t.when || t.when(state)));
  const tpl = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  const minutes = QUEST_MIN_MINUTES + rng() * (QUEST_MAX_MINUTES - QUEST_MIN_MINUTES);
  const roll = rng();
  const reward = roll < 0.5
    ? { kind: 'lump', seconds: Math.round((QUEST_LUMP_MIN_S + rng() * (QUEST_LUMP_MAX_S - QUEST_LUMP_MIN_S)) / 5) * 5 }
    : roll < 0.75 ? { kind: 'frenzy', seconds: 10 } : { ...QUEST_BOOST };
  const rates = measuredRates(state, repsPerSecond(state));
  const target = questTarget(tpl, rates.kgPerSec > 0 ? rates : { ...rates, kgPerSec: kgPerSecond(state) }, minutes);
  return Object.freeze({ id: tpl.id, target, base: tpl.read(state), reward: Object.freeze(reward) });
}

// Complète la liste jusqu'à QUEST_SLOTS quêtes.
export function ensureQuests(state, rng = Math.random) {
  if (state.quests.length >= QUEST_SLOTS) return state;
  const quests = [...state.quests];
  while (quests.length < QUEST_SLOTS) quests.push(makeQuest(state, quests.map((q) => q.id), rng));
  return Object.freeze({ ...state, quests: Object.freeze(quests) });
}

// Termine les quêtes accomplies : la récompense passe en attente (à réclamer), la quête est remplacée.
// Renvoie { state, done: [{ quest }] }. Si l'attente est pleine, la quête finie reste en place jusqu'à la prochaine réclamation.
export function completeQuests(state, rng = Math.random) {
  const room = Math.max(0, MAX_PENDING - state.pending.length);
  const finished = state.quests.filter((q) => isDone(state, q)).slice(0, room);
  if (finished.length === 0) return { state, done: [] };
  const gone = new Set(finished);
  const next = Object.freeze({
    ...state,
    quests: Object.freeze(state.quests.filter((q) => !gone.has(q))),
    pending: Object.freeze([...state.pending, ...finished.map((q) => Object.freeze({ ...q.reward, quest: Object.freeze({ id: q.id, target: q.target }) }))]),
    counters: Object.freeze({ ...state.counters, quests: state.counters.quests + finished.length }),
  });
  return { state: ensureQuests(next, rng), done: finished.map((quest) => ({ quest })) };
}
