#!/usr/bin/env node
// Simulateur de rythme : un joueur « typique » (jeu ouvert, 3 poussées/s) et un joueur « passif » (0 poussée).
// Importe les vrais modules purs du jeu. Usage : node tools/simulate-jeu.mjs [heures] [--json]
import { pathToFileURL } from 'node:url';
import { createInitialState, buy, doRep, tick, addPlayTime, totalRate, upgradeCost, critChance, grantKg, lumpAmount, isUnlocked } from '../static/jeu/js/economy.js';
import { UPGRADES } from '../static/jeu/js/config.js';
import { advance } from '../static/jeu/js/progress.js';
import { canRebirth, rebirthPreview, startRebirth } from '../static/jeu/js/rebirth.js';
import { buyPerk, nextPerks } from '../static/jeu/js/perks.js';
import { comboHit, comboDecay, rollRep, goldenDelay, goldenReward, noBoosts, startBoost, boostFactor, frenzyActive } from '../static/jeu/js/juice.js';
import { CHAPTERS, recordThreshold } from '../static/jeu/js/story.js';

// Règles du joueur simulé (documentées dans docs/jeu/game-design.md).
export const POLICY = Object.freeze({
  rebirthRatio: 1.25,     // prend un Rebirth dès qu'il multiplie le bonus de trophées par ≥ 1,25
  clicksPerSecond: 3,
  roiClicks: 4.5,         // poussées/s « effectives » (combo, critiques) utilisées pour juger le retour sur investissement
});

function mulberry32(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fmtTime = (s) => {
  if (!Number.isFinite(s)) return '—';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
};

function nextPurchase(state, cps) {
  // Rien d'abordable : inutile de calculer les retours sur investissement.
  const cheapest = UPGRADES.reduce((m, u) => (state.levels[u.id] >= u.maxLevel || !isUnlocked(state, u.id) ? m : Math.min(m, upgradeCost(u.id, state.levels[u.id]))), Infinity);
  if (state.kg < cheapest) return null;
  const base = totalRate(state, cps);
  const options = [];
  UPGRADES.forEach((u) => {
    const level = state.levels[u.id];
    if (level >= u.maxLevel || !isUnlocked(state, u.id)) return;
    const cost = upgradeCost(u.id, level);
    const after = totalRate({ ...state, levels: { ...state.levels, [u.id]: level + 1 } }, cps);
    const gain = after - base;
    // Les améliorations sans effet direct sur le revenu (plafond hors ligne) ne sont jamais prioritaires.
    options.push({ id: u.id, cost, payback: gain > 0 ? cost / gain : Infinity });
  });
  const useful = options.filter((o) => Number.isFinite(o.payback));
  if (useful.length === 0) return null;
  const best = useful.reduce((a, b) => (b.payback < a.payback ? b : a));
  if (state.kg >= best.cost) return best;
  const wait = (best.cost - state.kg) / Math.max(base, 1e-9);
  const quick = useful.filter((o) => state.kg >= o.cost && o.payback < wait);
  return quick.length > 0 ? quick.reduce((a, b) => (b.payback < a.payback ? b : a)) : null;
}

export function simulate({ hours = 450, cps = POLICY.clicksPerSecond, seed = 7, stopAtRecords = 25, golden = cps > 0, rebirthRatio = POLICY.rebirthRatio } = {}) {
  const rng = mulberry32(seed);
  const dt = cps > 0 ? 1 : 5;
  const advanceEvery = cps > 0 ? 3 : 1;
  let state = createInitialState(0);
  let combo = 0;
  let boosts = noBoosts;
  let goldenAt = goldenDelay(rng);
  let lastEvent = 0;
  let gap = { length: 0, at: 0 };
  const log = { chapters: [], records: [], rebirths: [], bigGaps: [], decades: {}, firstBuy: {}, curve: [] };
  const note = (t) => {
    const g = t - lastEvent;
    if (g > gap.length) gap = { length: g, at: lastEvent };
    if (g > 15 * 60) log.bigGaps.push({ at: lastEvent, length: g });
    lastEvent = t;
  };
  const maxT = hours * 3600;
  for (let t = 0, step = 0; t < maxT; t += dt, step += 1) {
    const now = state.playSeconds;
    const frenzy = frenzyActive(boosts, now);
    const boost = boostFactor(boosts, now);
    if (cps > 0) {
      const clicks = Math.round(cps * dt);
      for (let i = 0; i < clicks; i += 1) {
        combo = comboHit(comboDecay(combo, 1 / cps));
        const roll = rollRep(critChance(state), combo, frenzy, rng);
        state = doRep(state, { mult: roll.mult * boost, crit: roll.crit });
      }
    }
    state = tick(state, dt, boost).state;
    state = addPlayTime(state, dt);
    if (golden && state.playSeconds >= goldenAt) {
      const reward = goldenReward(rng);
      if (reward.kind === 'lump') state = grantKg(state, lumpAmount(state, reward.seconds));
      else boosts = startBoost(boosts, reward, state.playSeconds);
      state = Object.freeze({ ...state, counters: Object.freeze({ ...state.counters, golden: state.counters.golden + 1 }) });
      goldenAt = state.playSeconds + goldenDelay(rng);
    }
    // Achats : toujours l'amélioration au meilleur retour sur investissement (en attendant si une meilleure est proche).
    for (let guard = 0; guard < 400; guard += 1) {
      const pick = nextPurchase(state, POLICY.roiClicks * (cps > 0 ? 1 : 0));
      if (!pick) break;
      state = buy(state, pick.id);
      if (log.firstBuy[pick.id] === undefined) log.firstBuy[pick.id] = state.playSeconds;
      note(t);
    }
    // Bonus à achat unique : pris dès qu'ils ne coûtent plus que la moitié des kg en poche.
    nextPerks(state).forEach((p) => { if (state.kg >= p.cost * 2) { state = buyPerk(state, p.id); note(t); } });
    if (canRebirth(state) && rebirthPreview(state).ratio >= rebirthRatio) {
      log.rebirths.push({ at: state.playSeconds, trophies: rebirthPreview(state).trophiesAfter });
      state = startRebirth(state);
      note(t);
    }
    if (step % advanceEvery === 0) {
      const res = advance(state, rng);
      state = res.state;
      res.events.forEach((e) => {
        if (e.type === 'chapter') { log.chapters.push({ index: e.index, at: state.playSeconds, kg: state.totalKg }); note(t); }
        if (e.type === 'record') { log.records.push({ n: e.n, at: state.playSeconds }); note(t); }
        if (e.type === 'achievement') note(t);
      });
    }
    if (step % Math.round(30 / dt) === 0) log.curve.push({ t: state.playSeconds, kg: state.totalKg });
    const decade = Math.floor(Math.log10(Math.max(1, state.totalKg)));
    if (log.decades[decade] === undefined) log.decades[decade] = state.playSeconds;
    if (log.records.length >= stopAtRecords) break;
  }
  return { state, log, gap, cps, endAt: state.playSeconds };
}

function report(label, result) {
  const { state, log, gap } = result;
  const lines = [`\n## ${label}`];
  lines.push('| Chapitre | Lieu | Atteint à | kg à vie |', '|---|---|---|---|');
  CHAPTERS.forEach((c) => {
    const hit = log.chapters.find((x) => x.index === c.index);
    lines.push(`| ${c.index + 1} | ${c.name} | ${c.index === 0 ? '0 min' : hit ? fmtTime(hit.at) : 'non atteint'} | ${c.kg.toExponential(1)} |`);
  });
  const r = log.rebirths;
  const intervals = r.slice(1).map((x, i) => x.at - r[i].at);
  const avg = intervals.length ? intervals.reduce((a, b) => a + b, 0) / intervals.length : NaN;
  lines.push('', `- Premier Rebirth : ${r[0] ? fmtTime(r[0].at) : 'aucun'} ; Rebirths : ${r.length} ; intervalle moyen : ${fmtTime(avg)} (min ${fmtTime(Math.min(...intervals))}, max ${fmtTime(Math.max(...intervals))}).`);
  const rec = log.records;
  const recLines = [1, 2, 5, 10, 20, 30].filter((n) => rec[n - 1]).map((n) => `#${n} à ${fmtTime(rec[n - 1].at)}`);
  const gaps = rec.map((x, i) => (i ? x.at - rec[i - 1].at : NaN)).filter(Number.isFinite);
  lines.push(`- Records du monde : ${rec.length} ; ${recLines.join(', ') || 'aucun'} ; intervalle ${gaps.length ? `${fmtTime(gaps[0])} (début) → ${fmtTime(gaps.at(-1))} (fin)` : '—'}.`);
  lines.push(`- Plus longue attente sans achat ni déblocage : ${fmtTime(gap.length)} (à partir de ${fmtTime(gap.at)}).`);
  lines.push(`- Fin de simulation : ${fmtTime(result.endAt)}, ${Object.keys(state.achievements).length} succès, ${state.counters.quests} quêtes.`);
  return lines.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const hours = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 450);
  console.log('# Simulation du rythme (Bench Clicker)');
  console.log(`Politique : ${JSON.stringify(POLICY)}`);
  console.log(report(`Joueur typique (3 poussées/s, plaques dorées attrapées), ${hours} h max`, simulate({ hours })));
  console.log(report('Joueur passif (0 poussée, le coach seul), 600 h max', simulate({ hours: 600, cps: 0, stopAtRecords: 25 })));
}
