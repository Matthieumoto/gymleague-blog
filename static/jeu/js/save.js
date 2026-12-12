// Sauvegarde v2 : sérialisation, migration v0 → v1 → v2, validation champ par champ. Pur (le stockage est injecté).
// Règle d'or : ne jamais perdre les kg d'un joueur. Une sauvegarde abîmée donne une partie neuve, sans exception.
import { SAVE_KEY, LEGACY_SAVE_KEY, SAVE_VERSION, UPGRADES } from './config.js';
import { createInitialState, COUNTER_KEYS } from './economy.js';
import { ACHIEVEMENT_IDS } from './achievements.js';
import { QUEST_IDS, QUEST_SLOTS, QUEST_BOOST, isRewardKind } from './quests.js';
import { MAX_PENDING } from './claims.js';
import { MAX_SAMPLES } from './rates.js';
import { ENTITLEMENT_IDS } from './entitlements.js';
import { chapterFor } from './story.js';
import { awayGain, applyAway } from './away.js';
import { validOutfit, unlockedOutfitIds } from './outfits.js';
import { PERK_IDS } from './perks.js';
import { EMPTY_CALENDAR, CALENDAR_DAYS } from './calendar.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const nonNeg = (v, fallback = 0) => (isNum(v) && v >= 0 ? v : fallback);
const count = (v) => Math.floor(nonNeg(v));
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Migrations : clé = version de départ, valeur = fonction vers la version suivante.
export const MIGRATIONS = Object.freeze({
  // v0 (prototype) : { kg, total, reps, up: { plates, coach, ... } }
  0: (d) => ({
    v: 1, kg: d.kg, totalKg: d.total, reps: d.reps, repFrac: 0, levels: d.up ?? {}, lastSeen: d.t ?? 0, muted: false,
  }),
  // v1 : kg, totalKg, reps, repFrac, levels (plates, coach, pre, muscles, gym), lastSeen, muted.
  // Les kg sont conservés ; le lieu se déduit des kg à vie (sanitize), « gym » disparaît.
  1: (d) => ({ ...d, v: 2 }),
});

export function migrate(data) {
  let cur = data;
  let guard = 0;
  while (cur.v < SAVE_VERSION && guard < 20) {
    const step = MIGRATIONS[cur.v];
    if (!step) return null;
    cur = step(cur);
    guard += 1;
  }
  return cur.v === SAVE_VERSION ? cur : null;
}

// Le multiplicateur d'un bonus doit survivre à la sauvegarde, sinon la récompense réclamée ne fait rien.
const multOf = (r) => (r.kind === 'boost' ? { mult: isNum(r.mult) && r.mult > 1 && r.mult <= 20 ? r.mult : QUEST_BOOST.mult } : {});

function cleanQuests(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((q) => isObject(q) && QUEST_IDS.includes(q.id) && isNum(q.target) && q.target > 0 && isNum(q.base) && q.base >= 0
    && isObject(q.reward) && isRewardKind({ mult: QUEST_BOOST.mult, ...q.reward }))
    .slice(0, QUEST_SLOTS)
    .map((q) => Object.freeze({ id: q.id, target: q.target, base: q.base, reward: Object.freeze({ kind: q.reward.kind, seconds: q.reward.seconds, ...multOf(q.reward) }) }));
}

const MAX_PENDING_SECONDS = 600;
// Quête d'origine d'une récompense en attente (champ facultatif : absent des anciennes sauvegardes).
const cleanOrigin = (q) => (isObject(q) && QUEST_IDS.includes(q.id) && isNum(q.target) && q.target > 0
  ? { quest: Object.freeze({ id: q.id, target: q.target }) } : {});
function cleanPending(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((r) => isObject(r) && isRewardKind({ mult: QUEST_BOOST.mult, ...r })).slice(0, MAX_PENDING)
    .map((r) => Object.freeze({ kind: r.kind, seconds: Math.min(MAX_PENDING_SECONDS, r.seconds), ...multOf(r), ...cleanOrigin(r.quest) }));
}

function cleanSamples(list) {
  if (!Array.isArray(list)) return [];
  const keys = ['t', 'reps', 'manual', 'crits', 'levels', 'kg'];
  return list.filter((s) => isObject(s) && keys.every((k) => isNum(s[k]) && s[k] >= 0)).slice(-MAX_SAMPLES)
    .map((s) => Object.freeze(Object.fromEntries(keys.map((k) => [k, s[k]]))));
}

const pickKnown = (obj, ids, convert) => Object.freeze(Object.fromEntries(ids.map((id) => [id, convert(obj?.[id])])));

// Champ facultatif : absent des anciennes sauvegardes.
function cleanCalendar(cal) {
  if (!isObject(cal)) return EMPTY_CALENDAR;
  return Object.freeze({
    month: isNum(cal.month) ? Math.floor(cal.month) : -1, days: Math.min(CALENDAR_DAYS, count(cal.days)),
    total: count(cal.total), day: isNum(cal.day) ? Math.floor(cal.day) : -1, streak: count(cal.streak),
  });
}

// Nettoie une sauvegarde de version courante : valeurs bornées, jamais d'exception.
export function sanitize(data, now) {
  const base = createInitialState(now);
  const levels = pickKnown(data.levels, UPGRADES.map((u) => u.id), (raw) => (isNum(raw) ? Math.max(0, Math.floor(raw)) : 0));
  const capped = Object.fromEntries(UPGRADES.map((u) => [u.id, Math.min(u.maxLevel, levels[u.id])]));
  const kg = nonNeg(data.kg);
  const totalKg = Math.max(nonNeg(data.totalKg), kg); // les kg d'un joueur ne se perdent jamais
  const owned = Array.isArray(data.achievements) ? data.achievements : [];
  const ownedEntitlements = Array.isArray(data.entitlements) ? data.entitlements : [];
  const perks = Array.isArray(data.perks) ? data.perks : [];
  const next = {
    ...base,
    perks: Object.freeze(Object.fromEntries(PERK_IDS.filter((id) => perks.includes(id)).map((id) => [id, true]))),
    calendar: cleanCalendar(data.calendar),
    bonusSpins: count(data.bonusSpins),
    kg, totalKg, seasonKg: Math.min(nonNeg(data.seasonKg), totalKg),
    reps: count(data.reps), repFrac: Math.min(0.999, nonNeg(data.repFrac)), manualReps: count(data.manualReps),
    levels: Object.freeze(capped),
    trophies: count(data.trophies), rebirths: count(data.rebirths),
    stage: Math.max(Math.min(9, count(data.stage)), chapterFor(totalKg)), records: count(data.records),
    playSeconds: nonNeg(data.playSeconds),
    achievements: Object.freeze(Object.fromEntries(ACHIEVEMENT_IDS.filter((id) => owned.includes(id)).map((id) => [id, true]))),
    counters: pickKnown(data.counters, COUNTER_KEYS, count),
    quests: Object.freeze(cleanQuests(data.quests)), pending: Object.freeze(cleanPending(data.pending)), samples: Object.freeze(cleanSamples(data.samples)),
    lastSpinAt: nonNeg(data.lastSpinAt), lastDay: isNum(data.lastDay) ? Math.floor(data.lastDay) : -1, streak: count(data.streak),
    lastSeen: isNum(data.lastSeen) ? data.lastSeen : now, muted: data.muted === true,
    entitlements: Object.freeze(Object.fromEntries(ENTITLEMENT_IDS.filter((id) => ownedEntitlements.includes(id)).map((id) => [id, true]))),
    playerId: typeof data.playerId === 'string' && /^[a-f0-9]{8,64}$/.test(data.playerId) ? data.playerId : '',
  };
  // Champ facultatif (pas de nouvelle version de sauvegarde) : absent, inconnu ou pas encore débloqué → tenue par défaut.
  const outfit = validOutfit(next, data.outfit);
  // Ancienne sauvegarde sans la liste des tenues vues : tout ce qui est débloqué compte comme vu (pas de pastille à l'ouverture).
  const seenSource = Array.isArray(data.outfitsSeen) ? data.outfitsSeen : unlockedOutfitIds(next);
  const outfitsSeen = Object.freeze(unlockedOutfitIds(next).filter((id) => seenSource.includes(id) || id === outfit));
  const ownedIds = Object.keys(next.achievements);
  const achSource = Array.isArray(data.achievementsSeen) ? data.achievementsSeen : ownedIds;
  const achievementsSeen = Object.freeze(ownedIds.filter((id) => achSource.includes(id)));
  const journalSeen = isNum(data.journalSeen) ? Math.max(0, Math.min(next.stage, Math.floor(data.journalSeen))) : next.stage;
  return Object.freeze({ ...next, outfit, outfitsSeen, achievementsSeen, journalSeen });
}

export function serialize(state, now) {
  return JSON.stringify({
    v: SAVE_VERSION, kg: state.kg, totalKg: state.totalKg, seasonKg: state.seasonKg, reps: state.reps, repFrac: state.repFrac,
    manualReps: state.manualReps, levels: state.levels, trophies: state.trophies, rebirths: state.rebirths, stage: state.stage,
    records: state.records, playSeconds: state.playSeconds, achievements: Object.keys(state.achievements),
    counters: state.counters, quests: state.quests, pending: state.pending, samples: state.samples, lastSpinAt: state.lastSpinAt, lastDay: state.lastDay,
    streak: state.streak, lastSeen: now, muted: state.muted, entitlements: Object.keys(state.entitlements), playerId: state.playerId, outfit: state.outfit, outfitsSeen: state.outfitsSeen,
    achievementsSeen: state.achievementsSeen, journalSeen: state.journalSeen,
    perks: Object.keys(state.perks), calendar: state.calendar, bonusSpins: state.bonusSpins,
  });
}

// Renvoie { state, status } ; status : 'new' | 'ok' | 'corrupt' | 'future'.
export function parse(raw, now) {
  if (raw === null || raw === undefined) return { state: createInitialState(now), status: 'new' };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { state: createInitialState(now), status: 'corrupt' };
  }
  if (!isObject(data) || !Number.isInteger(data.v) || data.v < 0) return { state: createInitialState(now), status: 'corrupt' };
  if (data.v > SAVE_VERSION) return { state: createInitialState(now), status: 'future' };
  try {
    const migrated = migrate(data);
    if (!migrated) return { state: createInitialState(now), status: 'corrupt' };
    return { state: sanitize(migrated, now), status: 'ok' };
  } catch {
    return { state: createInitialState(now), status: 'corrupt' };
  }
}

const read = (storage, key) => {
  try { return storage.getItem(key); } catch { return null; }
};

// La clé v2 prime ; à défaut on lit l'ancienne clé v1 (qu'on ne réécrit jamais, pour qu'un vieux code en cache ne l'écrase pas).
export function loadGame(storage, now) {
  const current = read(storage, SAVE_KEY);
  const raw = current ?? read(storage, LEGACY_SAVE_KEY);
  const { state, status } = parse(raw, now);
  if (status !== 'ok') return { state, status, offline: null };
  const gain = awayGain(state, now);
  return { state: applyAway(state, gain, now), status, offline: gain.kg > 0 ? gain : null };
}

export function saveGame(storage, state, now) {
  try {
    storage.setItem(SAVE_KEY, serialize(state, now));
    return true;
  } catch {
    return false;
  }
}

export function clearGame(storage) {
  try { storage.removeItem(SAVE_KEY); storage.removeItem(LEGACY_SAVE_KEY); } catch { /* stockage indisponible : rien à effacer */ }
}
