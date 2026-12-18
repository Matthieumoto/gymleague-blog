// Contrôleur du jeu : tient l'état et les effets temporaires (combo, boosts, plaque dorée, retours du coach).
// Aucun accès au DOM : chaque action renvoie ce qu'il faut afficher ou jouer (testable avec un rng injecté).
import {
  doRep, tick, addPlayTime, buy, clickGain, repGain, critChance, grantKg, lumpAmount, barWeight,
} from './economy.js';
import { advance } from './progress.js';
import {
  comboHit, comboDecay, comboTier, rollRep, goldenDelay, goldenReward, noBoosts, startBoost, boostFactor, frenzyActive, activeBoosts,
} from './juice.js';
import { createFeedback, noteManual, planAuto } from './feedback.js';
import { rebirthPreview, startRebirth, canRebirth } from './rebirth.js';
import { chooseOutfit, markOutfitsSeen } from './outfits.js';
import { markSeen } from './news.js';
import { claimPending } from './claims.js';
import { awayGain, applyAway, doubleGain } from './away.js';
import { spinWheel } from './wheel.js';
import { claimCalendar } from './calendar.js';
import { buyPerk } from './perks.js';
import { openCrate } from './crates.js';
import { applyEntitlements } from './monetization.js';
import { GOLDEN_LIFETIME_S } from './config.js';
import { PLACEMENTS } from './monetization.js';

const ADVANCE_EVERY_S = 0.25;

export function createController({ state, rng = Math.random }) {
  let s = state;
  let boosts = noBoosts;
  let adBoostUntil = 0;
  let combo = 0;
  let fb = createFeedback();
  let goldenDue = s.playSeconds + goldenDelay(rng);
  let goldenUntil = 0;
  let sinceAdvance = 0;

  const factor = () => boostFactor(boosts, s.playSeconds) * (s.playSeconds < adBoostUntil ? PLACEMENTS.boost.mult : 1);

  // Fait avancer chapitres, records, succès, quêtes (les récompenses de quêtes attendent d'être réclamées).
  function settle() {
    const result = advance(s, rng);
    s = result.state;
    sinceAdvance = 0;
    return result.events;
  }
  const withCounter = (key) => Object.freeze({ ...s, counters: Object.freeze({ ...s.counters, [key]: s.counters[key] + 1 }) });
  const scheduleGolden = () => { goldenUntil = 0; goldenDue = s.playSeconds + goldenDelay(rng); };

  return {
    get state() { return s; },
    get combo() { return combo; },
    get comboTier() { return comboTier(combo); },
    get golden() { return goldenUntil > 0; },
    get frenzy() { return frenzyActive(boosts, s.playSeconds); },
    boostInfo() {
      const list = activeBoosts(boosts, s.playSeconds).map((b) => ({ mult: b.mult, left: b.until - s.playSeconds }));
      return {
        mult: factor(), frenzy: frenzyActive(boosts, s.playSeconds), boosts: list,
        boostLeft: list.reduce((max, b) => Math.max(max, b.left), 0), frenzyLeft: Math.max(0, boosts.frenzyUntil - s.playSeconds),
        adLeft: Math.max(0, adBoostUntil - s.playSeconds),
      };
    },
    settle: () => settle(),
    replaceState(next) { s = next; combo = 0; boosts = noBoosts; adBoostUntil = 0; scheduleGolden(); },

    // Poussée manuelle : critique, combo, boosts. Seul chemin qui produit critiques et combo.
    rep(nowMs) {
      combo = comboHit(combo);
      const roll = rollRep(critChance(s), combo, frenzyActive(boosts, s.playSeconds), rng);
      const ratio = roll.mult * factor();
      const gain = clickGain(s) * ratio;
      s = doRep(s, { mult: ratio, crit: roll.crit });
      fb = noteManual(fb, nowMs);
      return { gain, ratio, crit: roll.crit, tierIndex: roll.tierIndex, combo, events: settle() };
    },

    // Une image : production du coach, combo qui retombe, plaque dorée, retours automatiques limités.
    frame(dtSec, nowMs) {
      combo = comboDecay(combo, dtSec);
      const stepped = tick(s, dtSec, factor());
      s = addPlayTime(stepped.state, dtSec);
      const plan = planAuto(fb, nowMs, stepped.wholeReps);
      fb = plan.fb;
      let goldenSpawn = false;
      let goldenExpired = false;
      if (!goldenUntil && s.playSeconds >= goldenDue) { goldenUntil = s.playSeconds + GOLDEN_LIFETIME_S; goldenSpawn = true; }
      else if (goldenUntil && s.playSeconds >= goldenUntil) { scheduleGolden(); goldenExpired = true; }
      sinceAdvance += dtSec;
      const events = sinceAdvance >= ADVANCE_EVERY_S ? settle() : [];
      return { wholeReps: stepped.wholeReps, plan, goldenSpawn, goldenExpired, events };
    },

    claimGolden() {
      if (!goldenUntil) return null;
      const reward = goldenReward(rng);
      let kg = 0;
      if (reward.kind === 'lump') { kg = lumpAmount(s, reward.seconds); s = grantKg(s, kg); }
      else boosts = startBoost(boosts, reward, s.playSeconds);
      s = withCounter('golden');
      scheduleGolden();
      return { reward, kg, events: settle() };
    },

    buy(id, amount = 1) {
      const next = buy(s, id, amount);
      if (next === s) return null;
      const count = next.levels[id] - s.levels[id];
      s = next;
      return { id, count, level: s.levels[id], events: settle() };
    },

    rebirthPreview: () => rebirthPreview(s),
    canRebirth: () => canRebirth(s),
    rebirth() {
      const preview = rebirthPreview(s);
      const next = startRebirth(s);
      if (next === s) return null;
      s = next;
      return { preview, events: settle() };
    },

    // Absence ou onglet masqué : gains appliqués d'un coup (jamais perdus), plafond d'absence respecté.
    absence(hiddenAtMs, nowMs) {
      const gain = awayGain({ ...s, lastSeen: hiddenAtMs }, nowMs);
      if (!(gain.kg > 0)) return { gain, events: [] };
      s = applyAway(s, gain, nowMs);
      return { gain, events: settle() };
    },
    // « ×2 sur les gains d'absence » : le complément arrive seulement après la récompense de la pub.
    doubleAbsence(gain) {
      const extra = doubleGain(gain).kg - gain.kg;
      s = grantKg(s, extra);
      return { extra, events: settle() };
    },

    spin({ free = false } = {}) {
      const result = spinWheel(s, rng, free);
      if (!result) return null;
      s = result.state;
      if (result.effect) boosts = startBoost(boosts, result.effect, s.playSeconds);
      return { ...result, events: settle() };
    },
    // Ouvre `count` caisses d'affilée (s'arrête quand les kg manquent). Renvoie les tirages, ou null si aucune n'a pu s'ouvrir.
    crate(id, count = 1) {
      const opened = [];
      for (let i = 0; i < count; i += 1) {
        const result = openCrate(s, id, rng);
        if (!result) break;
        s = result.state;
        if (result.effect) boosts = startBoost(boosts, result.effect, s.playSeconds);
        opened.push({ prize: result.prize, cost: result.cost, kg: result.kg });
      }
      return opened.length === 0 ? null : { opened, events: settle() };
    },
    calendar(nowMs, tzOffset) {
      const result = claimCalendar(s, nowMs, tzOffset, rng);
      if (!result) return null;
      s = result.state;
      result.effects.forEach((effect) => { boosts = startBoost(boosts, effect, s.playSeconds); });
      return { cell: result.cell, streak: result.streak, kg: result.kg, events: settle() };
    },
    buyPerk(id) {
      const next = buyPerk(s, id);
      if (next === s) return null;
      s = next;
      return { id, events: settle() };
    },
    startAdBoost() { adBoostUntil = s.playSeconds + PLACEMENTS.boost.seconds; },
    applyEntitlements(list) {
      const next = applyEntitlements(s, list);
      const changed = next !== s;
      s = next;
      return { changed, events: changed ? settle() : [] };
    },
    setPlayerId(id) { if (!s.playerId && /^[a-f0-9]{8,64}$/.test(id)) s = Object.freeze({ ...s, playerId: id }); },
    setMuted(muted) { s = Object.freeze({ ...s, muted: Boolean(muted) }); },
    // Choisit une tenue débloquée ; renvoie false si elle est inconnue, verrouillée ou déjà portée.
    // Réclame une récompense de quête (index) ou toutes (null). Les frénésies démarrent ici.
    claim(index = null) {
      const result = claimPending(s, index, rng);
      if (!result) return null;
      s = result.state;
      result.effects.forEach((effect) => { boosts = startBoost(boosts, effect, s.playSeconds); });
      return { kg: result.kg, count: result.count, effects: result.effects, events: settle() };
    },
    chooseOutfit(id) {
      const next = chooseOutfit(s, id);
      if (next === s) return false;
      s = next;
      return true;
    },
    // La fenêtre « Tenues » est ouverte : les tenues débloquées passent en « vues ».
    markOutfitsSeen() { s = markOutfitsSeen(s); },
    // Journal ou Succès ouvert : leurs nouveautés passent en « vues ».
    markSeen(kind) { s = markSeen(s, kind); },
    barWeight: () => barWeight(s),
  };
}
