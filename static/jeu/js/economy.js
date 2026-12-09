// Économie du jeu : fonctions pures, état immuable (chaque action renvoie un nouvel objet).
import {
  BAR_WEIGHT, UPGRADES, GEAR_ORDER, MUSCLE_LEVELS_PER_STAGE, MAX_BUILD_STAGE,
  CRIT_BASE_CHANCE, CRIT_MAX_CHANCE, BASE_IDLE_RPS,
} from './config.js';
import { achievementBonus, achievementCritBonus } from './achievements.js';
import { trophyBonus } from './rebirth.js';
import { entitlementMult } from './entitlements.js';
import { DEFAULT_OUTFIT } from './outfits.js';

export const UPGRADE_IDS = Object.freeze(UPGRADES.map((u) => u.id));
const BY_ID = new Map(UPGRADES.map((u) => [u.id, u]));
const ofKind = (kind) => UPGRADES.filter((u) => u.kind === kind);
const BAR_UPS = ofKind('bar');
const RPS_UPS = ofKind('rps');
const RPS_PCT_UPS = ofKind('rpsPct');
const MULT_UPS = ofKind('gainMult');
const PCT_UPS = ofKind('gainPct');

export const COUNTER_KEYS = Object.freeze(['crits', 'levels', 'plates', 'golden', 'spins', 'quests']);

export function getUpgrade(id) {
  return BY_ID.get(id) ?? null;
}

export function createInitialState(now = 0) {
  return Object.freeze({
    kg: 0, totalKg: 0, seasonKg: 0, reps: 0, repFrac: 0, manualReps: 0,
    levels: Object.freeze(Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0]))),
    trophies: 0, rebirths: 0, stage: 0, records: 0, playSeconds: 0,
    achievements: Object.freeze({}),
    counters: Object.freeze(Object.fromEntries(COUNTER_KEYS.map((k) => [k, 0]))),
    quests: Object.freeze([]), pending: Object.freeze([]), samples: Object.freeze([]), lastSpinAt: 0, lastDay: -1, streak: 0,
    lastSeen: now, muted: false,
    entitlements: Object.freeze({}), playerId: '', outfit: DEFAULT_OUTFIT, outfitsSeen: Object.freeze([DEFAULT_OUTFIT]),
    achievementsSeen: Object.freeze([]), journalSeen: 0,
  });
}

export function upgradeCost(id, level) {
  const def = BY_ID.get(id);
  if (!def) throw new RangeError(`Amélioration inconnue : ${id}`);
  return Math.round(def.baseCost * def.growth ** level);
}

export function barWeight(state) {
  return BAR_UPS.reduce((w, u) => w + u.per * state.levels[u.id], BAR_WEIGHT);
}

export function multiplier(state) {
  let m = 1;
  MULT_UPS.forEach((u) => { m *= u.per ** state.levels[u.id]; });
  let pct = 0;
  PCT_UPS.forEach((u) => { pct += u.per * state.levels[u.id]; });
  return m * (1 + pct) * trophyBonus(state.trophies) * achievementBonus(state.achievements) * entitlementMult(state);
}

export const repGain = (state) => barWeight(state) * multiplier(state);

export function repsPerSecond(state) {
  let base = BASE_IDLE_RPS;
  RPS_UPS.forEach((u) => { base += u.per * state.levels[u.id]; });
  let pct = 0;
  RPS_PCT_UPS.forEach((u) => { pct += u.per * state.levels[u.id]; });
  return base * (1 + pct);
}

export const kgPerSecond = (state) => repsPerSecond(state) * repGain(state);

// Revenu estimé avec `clicksPerSecond` poussées manuelles par seconde (aide à la décision, simulateur).
export const totalRate = (state, clicksPerSecond = 0) => (repsPerSecond(state) + clicksPerSecond) * repGain(state);

export function critChance(state) {
  const gear = ofKind('gainMult').reduce((s, u) => s + (u.crit ?? 0) * state.levels[u.id], 0);
  return Math.min(CRIT_MAX_CHANCE, CRIT_BASE_CHANCE + gear + achievementCritBonus(state.achievements));
}

export function nextCost(state, id) {
  const def = BY_ID.get(id);
  const level = state.levels[id];
  return level >= def.maxLevel ? null : upgradeCost(id, level);
}

// Lot de `count` niveaux : nombre réellement achetable (plafonné au niveau max) et coût total.
export function bulkQuote(state, id, count = 1) {
  const def = BY_ID.get(id);
  if (!def) throw new RangeError(`Amélioration inconnue : ${id}`);
  const wanted = Number.isInteger(count) && count > 0 ? count : 0;
  const level = state.levels[id];
  const n = Math.max(0, Math.min(wanted, def.maxLevel - level));
  let cost = 0;
  for (let i = 0; i < n; i += 1) cost += upgradeCost(id, level + i);
  return { count: n, cost };
}

export const isUnlocked = (state, id) => state.stage >= BY_ID.get(id).unlock;

// On n'achète un lot que si on peut le payer en entier (comme le bouton l'affiche).
export function canBuy(state, id, count = 1) {
  if (!BY_ID.has(id) || !isUnlocked(state, id)) return false;
  const quote = bulkQuote(state, id, count);
  return quote.count > 0 && state.kg >= quote.cost;
}

export function buy(state, id, count = 1) {
  if (!canBuy(state, id, count)) return state;
  const quote = bulkQuote(state, id, count);
  return Object.freeze({
    ...state,
    kg: state.kg - quote.cost,
    levels: Object.freeze({ ...state.levels, [id]: state.levels[id] + quote.count }),
    counters: Object.freeze({
      ...state.counters,
      levels: state.counters.levels + quote.count,
      plates: state.counters.plates + (id === 'plates' ? quote.count : 0),
    }),
  });
}

const earn = (state, gain) => ({ kg: state.kg + gain, totalKg: state.totalKg + gain, seasonKg: state.seasonKg + gain });

// Une poussée manuelle. `mult` : combo × plaque dorée ; `crit` : le critique multiplie déjà `mult` côté appelant.
export function doRep(state, { mult = 1, crit = false } = {}) {
  const gain = repGain(state) * (Number.isFinite(mult) && mult > 0 ? mult : 1);
  return Object.freeze({
    ...state, ...earn(state, gain), reps: state.reps + 1, manualReps: state.manualReps + 1,
    counters: crit ? Object.freeze({ ...state.counters, crits: state.counters.crits + 1 }) : state.counters,
  });
}

// Production du coach sur dt secondes (`boost` : plaque dorée). `wholeReps` = reps entières terminées.
export function tick(state, dtSeconds, boost = 1) {
  const rps = repsPerSecond(state);
  if (rps <= 0 || !(dtSeconds > 0)) return { state, wholeReps: 0 };
  const repsFloat = state.repFrac + rps * dtSeconds;
  const wholeReps = Math.floor(repsFloat);
  const gain = rps * dtSeconds * repGain(state) * boost;
  return {
    state: Object.freeze({ ...state, ...earn(state, gain), reps: state.reps + wholeReps, repFrac: repsFloat - wholeReps }),
    wholeReps,
  };
}

export const addPlayTime = (state, dt) => Object.freeze({ ...state, playSeconds: state.playSeconds + Math.max(0, dt) });

// Cadeau de kg (récompenses) : compte comme des kg gagnés.
export function grantKg(state, amount) {
  if (!(amount > 0) || !Number.isFinite(amount)) return state;
  return Object.freeze({ ...state, ...earn(state, amount) });
}

// Valeur « N secondes de production » : au moins 3 poussées/s si le coach n'existe pas encore.
export const lumpAmount = (state, seconds) => seconds * Math.max(kgPerSecond(state), 3 * repGain(state));

export const withMuted = (state, muted) => Object.freeze({ ...state, muted: Boolean(muted) });

export const muscleStage = (level) => Math.min(MAX_BUILD_STAGE, Math.floor(level / MUSCLE_LEVELS_PER_STAGE));
export const buildStage = (state) => muscleStage(state.levels.muscles);

// Prise de masse continue pour scene.setBuild : niveau / 3, décimal, borné à 0..9 (égale muscleStage sur les multiples de 3).
export function muscleBuild(level) {
  const raw = Number(level) / MUSCLE_LEVELS_PER_STAGE;
  return Number.isNaN(raw) ? 0 : Math.min(MAX_BUILD_STAGE, Math.max(0, raw));
}
export const gymStage = (state) => state.stage;

export function gearFlags(state) {
  const n = state.levels.gear;
  return Object.fromEntries(GEAR_ORDER.map((name, i) => [name, n > i]));
}
