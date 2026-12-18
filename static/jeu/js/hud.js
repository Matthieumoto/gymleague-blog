// En-tête : rang, compteurs (kg lissé), objectif, Rebirth, combo, bonus actifs. Délègue améliorations et quêtes.
import { barWeight, kgPerSecond, clickGain } from './economy.js';
import { calendarView } from './calendar.js';
import { createPerksUi } from './perks-ui.js';
import { rankFor } from './ranks.js';
import { nextGoal } from './story.js';
import { rebirthPreview, rebirthNeeds, canRebirth, trophyBonus } from './rebirth.js';
import { spinReady, spinRemaining, spinsAvailable } from './wheel.js';
import { canOpenCrate } from './crates.js';
import { unseenOutfits } from './outfits.js';
import { unseenChapters, unseenAchievements } from './news.js';
import { ACHIEVEMENTS } from './achievements.js';
import { COMBO_TIERS } from './config.js';
import { formatKg, formatInt, formatRate, formatMult, formatDuration, formatTrophies } from './format.js';
import { createUpgrades } from './upgrades-ui.js';
import { createQuestsUi } from './quests-ui.js';
import { h, setText } from './dom.js';

const SMOOTH_PER_S = 9;

export function createHud(doc, { onBuy, onClaim, onPerk = () => {} }) {
  const $ = (id) => doc.getElementById(id);
  const refs = {
    click: $('stat-click'), calendar: $('calendar-btn'), calendarBadge: $('calendar-badge'),
    kg: $('stat-kg'), reps: $('stat-reps'), rate: $('stat-rate'), bar: $('stat-bar'),
    rank: $('rank-name'), rankNext: $('rank-next'), meter: $('rank-meter'), badge: $('sheet-count'),
    goalLabel: $('goal-label'), goalMeter: $('goal-meter'), goalRemaining: $('goal-remaining'),
    chipRebirths: $('chip-rebirths'), chipTrophies: $('chip-trophies'),
    rebirth: $('rebirth-btn'), rebirthSub: $('rebirth-sub'), achievements: $('achievements-count'),
    combo: $('combo'), comboLabel: $('combo-label'), comboFill: $('combo-fill'), boosts: $('boosts'),
    wheel: $('wheel-btn'), wheelBadge: $('wheel-badge'), cratesBadge: $('crates-badge'), wheelLabel: $('wheel-label'), outfitsBadge: $('outfits-badge'), journalBadge: $('journal-badge'), achievementsBadge: $('achievements-badge'), adBoost: $('ad-boost-btn'),
  };
  const upgrades = createUpgrades(doc, { onBuy });
  const perks = createPerksUi(doc, { onBuy: onPerk });
  const quests = createQuestsUi(doc, { onClaim });
  let shownKg = 0;
  let animating = false;

  const rebirthText = (state) => {
    if (canRebirth(state)) {
      const p = rebirthPreview(state);
      return { ready: true, sub: `+${formatTrophies(p.gain)} → production ×${formatMult(p.bonusAfter).slice(1)}` };
    }
    const need = rebirthNeeds(state);
    const pct = Math.min(99, Math.floor((state.totalKg / need.kg) * 100));
    return { ready: false, sub: `Rebirth à ${pct} % · encore ${formatKg(need.remaining)} kg (+${need.trophies - state.trophies} trophée${need.trophies - state.trophies > 1 ? 's' : ''})` };
  };

  function renderStatic(state) {
    setText(refs.reps, formatInt(state.reps));
    setText(refs.rate, formatRate(kgPerSecond(state)));
    setText(refs.bar, `${formatKg(barWeight(state))} kg`);
    if (refs.click) setText(refs.click, formatKg(clickGain(state)));
    if (refs.calendarBadge) {
      const open = calendarView(state, Date.now(), new Date().getTimezoneOffset()).canClaim;
      refs.calendarBadge.hidden = !open;
      setText(refs.calendarBadge, open ? '1' : '');
      refs.calendar.classList.toggle('is-ready', open);
    }
    const rank = rankFor(state.totalKg);
    setText(refs.rank, rank.name);
    setText(refs.rankNext, rank.next ? `${rank.next.name} dans ${formatKg(rank.remaining)} kg` : 'Rang maximum');
    refs.meter.style.width = `${Math.round(rank.progress * 100)}%`;
    const goal = nextGoal(state.totalKg, state.stage, state.records);
    setText(refs.goalLabel, goal.label);
    refs.goalMeter.style.width = `${Math.round(goal.progress * 100)}%`;
    setText(refs.goalRemaining, `encore ${formatKg(goal.remaining)} kg`);
    setText(refs.achievements, `${Object.keys(state.achievements).length}/${ACHIEVEMENTS.length}`);
    const has = state.rebirths > 0;
    refs.chipRebirths.hidden = !has;
    refs.chipTrophies.hidden = state.trophies === 0;
    if (has) setText(refs.chipRebirths, `Rebirth ${state.rebirths}`);
    if (state.trophies > 0 && !animating) setText(refs.chipTrophies, `${formatTrophies(state.trophies)} · production ×${formatMult(trophyBonus(state.trophies)).slice(1)}`);
    const show = state.stage >= 1 || state.trophies > 0 || canRebirth(state);
    refs.rebirth.hidden = !show;
    if (show) {
      const t = rebirthText(state);
      setText(refs.rebirthSub, t.sub);
      refs.rebirth.classList.toggle('is-ready', t.ready);
      refs.rebirth.classList.toggle('is-waiting', !t.ready);
    }
    const ready = spinReady(state);
    refs.wheel.classList.toggle('is-ready', ready);
    refs.wheel.setAttribute('aria-label', ready ? 'Roue gratuite : un tour prêt' : `Roue gratuite dans ${formatDuration(spinRemaining(state))}`);
    if (refs.wheelBadge) { refs.wheelBadge.hidden = !ready; setText(refs.wheelBadge, ready ? String(spinsAvailable(state)) : ''); }
    // Pastille de la caisse : au moins une caisse est payable.
    if (refs.cratesBadge) { const can = canOpenCrate(state, 'crate'); refs.cratesBadge.hidden = !can; setText(refs.cratesBadge, can ? '1' : ''); }
    // Pastilles orange des boutons du menu : nouveautés pas encore vues.
    [[refs.outfitsBadge, unseenOutfits(state).length], [refs.journalBadge, unseenChapters(state)], [refs.achievementsBadge, unseenAchievements(state).length]]
      .forEach(([el, n]) => { if (el) { el.hidden = n === 0; setText(el, n > 0 ? String(n) : ''); } });
    // Sous la bulle : « Roue » quand le tour est prêt, sinon le temps restant (l'attente se voit).
    if (refs.wheelLabel) setText(refs.wheelLabel, ready ? 'Roue' : formatDuration(spinRemaining(state)));
  }

  return {
    // Rendu complet (état modifié). Le compteur de kg est lissé dans frame().
    render(state) {
      renderStatic(state);
      perks.render(state);
      const n = upgrades.render(state);
      setText(refs.badge, n > 0 ? String(n) : '');
      quests.render(state);
    },
    // Fenêtre des quêtes ouverte : la pastille se vide.
    questsSeen(state) {
      quests.render(state);
      quests.markSeen();
    },
    // Chaque image : kg lissé, jauge de combo, bonus actifs.
    frame(state, dtSec, { combo, tier, boost, reduced }) {
      const target = state.kg;
      shownKg = reduced || target < shownKg || Math.abs(target - shownKg) < 1 ? target : shownKg + (target - shownKg) * Math.min(1, dtSec * SMOOTH_PER_S);
      setText(refs.kg, formatKg(shownKg));
      refs.comboFill.style.width = `${Math.round(combo * 100)}%`;
      const on = tier.index >= 0;
      refs.combo.classList.toggle('is-on', on);
      refs.combo.dataset.tier = String(tier.index);
      if (on) setText(refs.comboLabel, `COMBO ${formatMult(tier.mult)}`);
      const items = [];
      (boost.boosts ?? []).forEach((b) => items.push(['boost', `Production ×${b.mult} · ${formatDuration(b.left)}`]));
      if ((boost.boosts ?? []).length > 1) items.push(['boost', `Total ×${boost.boosts.reduce((sum, b) => sum + b.mult, 0)}`]);
      if (boost.frenzyLeft > 0) items.push(['frenzy', `Frénésie · ${formatDuration(boost.frenzyLeft)}`]);
      if (boost.adLeft > 0) items.push(['ad', `Production ×2 · ${formatDuration(boost.adLeft)}`]);
      const sig = items.map((i) => i.join(':')).join('|');
      if (refs.boosts.dataset.sig !== sig) {
        refs.boosts.dataset.sig = sig;
        refs.boosts.replaceChildren(...items.map(([kind, text]) => h('li', { 'data-kind': kind }, text)));
      }
    },
    // Compteur de trophées qui s'incrémente après un Rebirth.
    animateTrophies(from, to, ms = 1400) {
      const start = performance.now();
      refs.chipTrophies.hidden = false;
      const step = (now) => {
        const u = Math.min(1, (now - start) / ms);
        const value = Math.round(from + (to - from) * u);
        setText(refs.chipTrophies, formatTrophies(value));
        if (u < 1) requestAnimationFrame(step); else animating = false;
      };
      animating = true;
      requestAnimationFrame(step);
    },
    popStat() {
      refs.kg.classList.remove('pop');
      void refs.kg.offsetWidth;
      refs.kg.classList.add('pop');
    },
    setAdBoostVisible(visible) { refs.adBoost.hidden = !visible; },
    upgrades,
    comboTiers: COMBO_TIERS.length,
    rankBadge: refs.rank,
  };
}
