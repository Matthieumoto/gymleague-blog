// Jour, heure et caisse, en haut à droite : une pilule, un anneau de la soirée autour du jour, et le montant qui paraît
// dessous quand la caisse bouge. Le chiffre défile à l'affichage seulement : le solde vient toujours de la simulation.
import { h } from '../ui/dom.js';
import { icon } from './icons.js';
import { AMOUNT, signedEur, spokenAmount, mergeAmount, rollCents } from './amounts.js';

const NB = '\u00a0';
const setText = (el, v) => { const t = String(v ?? ''); if (el.textContent !== t) el.textContent = t; };
export const eurText = (cents) => `${(cents / 100).toFixed(2).replace('.', ',')}${NB}€`;
const setHidden = (el, off) => { if (el.hidden !== off) el.hidden = off; };
const HOUR = /^\d/;                        // « 18 h 12 » ; « Avant l'ouverture » n'est pas une heure
const clamp01 = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

// Caisse qui défile et montant qui paraît quand elle bouge : la même pièce sert à la pilule du HUD et à la barre de menus du PC.
// still() : animations réduites (le chiffre ne défile pas) ; onAmount(centimes) : montant à annoncer.
export function createCashMeter({ timers = globalThis, still = () => false, onAmount = () => {} } = {}) {
  const cash = h('span', { class: 'fp-cash' });
  const amount = h('p', { class: 'fp-amount', 'aria-hidden': 'true' }); amount.hidden = true;
  let cents = null; let roll = null; let shown = null; let hideTimer = null;

  function showAmount(delta, now) {
    shown = mergeAmount(shown, delta, now);
    if (shown.cents === 0) { amount.hidden = true; return; }
    setText(amount, signedEur(shown.cents)); onAmount(shown.cents);
    amount.dataset.sign = shown.cents > 0 ? 'plus' : 'minus';
    // Même nœud pour des montants regroupés ; un nouveau montant relance l'animation.
    if (shown.at === now && !amount.hidden && shown.cents === delta) { amount.dataset.turn = amount.dataset.turn === 'a' ? 'b' : 'a'; } else amount.dataset.turn ??= 'a';
    amount.hidden = false;
    timers.clearTimeout(hideTimer);
    hideTimer = timers.setTimeout(() => { amount.hidden = true; hideTimer = null; shown = null; }, AMOUNT.showMs);
  }
  return {
    cash, amount,
    set(next, now) {
      if (cents === null) { cents = next; setText(cash, eurText(next)); return; }      // première valeur : rien à fêter
      if (next !== cents) {
        showAmount(next - cents, now);
        roll = still() ? null : { from: roll ? rollCents(roll.from, roll.to, (now - roll.at) / AMOUNT.rollMs) : cents, to: next, at: now };
        cents = next;
      }
      const k = roll ? (now - roll.at) / AMOUNT.rollMs : 1;
      setText(cash, eurText(roll ? rollCents(roll.from, roll.to, k) : cents));
      if (k >= 1) roll = null;
    },
    // Solde changé sans fête (chargement, avance de développement, PC refermé).
    reset() { cents = null; roll = null; },
    dispose() { timers.clearTimeout(hideTimer); hideTimer = null; },
  };
}

export function createStatusView({ timers = globalThis, still = () => false } = {}) {
  const live = h('p', { class: 'fp-sr', role: 'status', 'aria-live': 'polite' });
  let quiet = false;
  const meter = createCashMeter({ timers, still, onAmount: (cents) => { if (!quiet) setText(live, spokenAmount(cents)); } }); const { cash, amount } = meter;
  const dayText = h('span', { class: 'fp-day-text', 'aria-hidden': 'true' });
  const paused = h('span', { class: 'fp-day-pause', 'aria-hidden': 'true' }, icon('pause'));
  const daySr = h('span', { class: 'fp-sr' });
  const day = h('span', { class: 'fp-day' }, h('span', { class: 'fp-day-core' }, dayText, paused), daySr);
  const clock = h('span', { class: 'fp-clock' }); const speed = h('span', { class: 'fp-fast-rate' }); const fast = h('span', { class: 'fp-fast', 'aria-hidden': 'true' }, icon('fast'), speed); fast.hidden = true; const clockSr = h('span', { class: 'fp-sr' }); const rule = h('i', { class: 'fp-status-rule', 'aria-hidden': 'true' }); const cashSr = h('span', { class: 'fp-sr' }, 'Caisse\u00a0:');
  const el = h('div', { class: 'fp-status' }, day, clockSr, clock, fast, rule, cashSr, cash);
  day.hidden = true; el.hidden = true; paused.hidden = true; let till = true;      // la caisse se montre-t-elle ?

  return {
    el, amount, live,
    // { clock (texte ; '' : rien), cash (texte), ou cashCents avec now (ms) et cash (montrer la caisse ou non), day (numéro ; null : aucun), share (part
    // de la soirée, 0 à 1), stopped, quiet (le PC couvre la salle et annonce lui-même les montants) } : fp/moment.js donne clock, day et cash.
    set({ clock: c, cash: text, cashCents, now = 0, day: d, share, stopped, quiet: off = false } = {}) {
      quiet = Boolean(off);
      if (c !== undefined) { setText(clock, c); setText(clockSr, HOUR.test(c) ? 'Heure\u00a0:' : ''); setHidden(clock, !c); }
      if (typeof text === 'boolean') till = text; else if (text !== undefined) setText(cash, text);
      if (Number.isFinite(cashCents) && till) meter.set(cashCents, now);      // cachée, la caisse ne défile pas non plus
      if (d === null) setHidden(day, true); else if (d !== undefined) {
        setHidden(day, false); setText(dayText, `J${d}`);
        const halted = Boolean(stopped); dayText.hidden = halted; paused.hidden = !halted;
        setText(daySr, `${halted ? 'Temps arrêté, jour' : 'Jour'} ${d}`);
        const part = String(Math.round(clamp01(share) * 1000) / 1000);
        if (day.dataset.share !== part) { day.dataset.share = part; day.style.setProperty?.('--share', part); }
      }
      const money = till && Boolean(cash.textContent); for (const e of [cash, cashSr]) setHidden(e, !money);
      setHidden(rule, !(money && clock.textContent)); setHidden(el, !(clock.textContent || money));
    },
    // Le temps file : l'heure grossit (fast) ; deux flèches et l'allure à côté (haste). rate : fois l'allure normale ; 0 : rien.
    fast(on) { el.dataset.fast = String(Boolean(on)); }, haste(rate) { setHidden(fast, !rate); if (rate) setText(speed, `×${rate}`); },
    reset: meter.reset, dispose: meter.dispose,
  };
}
