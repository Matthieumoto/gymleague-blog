// Roue gratuite (premier tour offert, puis toutes les 30 min de jeu) et cadeau du jour. Pas de minuterie truquée : la roue suit le temps réellement joué.
import { applyReward } from './rewards.js';

export const SPIN_INTERVAL_S = 30 * 60;
// Segments de tailles inégales : `weight` = largeur sur la roue ET probabilité. `reward: null` = perdu (rien gagné, rien perdu).
const seg = (short, weight, reward, color) => Object.freeze({ short, label: short, weight, reward, color });
export const WHEEL = Object.freeze([
  seg('PERDU', 16, null, '#3a3a3f'),
  seg('2 min', 14, { kind: 'lump', seconds: 120 }, '#ff6a13'),
  seg('×7', 9, { kind: 'boost', seconds: 30, mult: 7 }, '#2f9bff'),
  seg('PERDU', 14, null, '#55555b'),
  seg('10 min', 10, { kind: 'lump', seconds: 600 }, '#34c759'),
  seg('Frénésie', 8, { kind: 'frenzy', seconds: 15 }, '#af52de'),
  seg('5 min', 12, { kind: 'lump', seconds: 300 }, '#ffc247'),
  seg('×10', 5, { kind: 'boost', seconds: 45, mult: 10 }, '#ff3b6b'),
  seg('30 min', 3, { kind: 'lump', seconds: 1800 }, '#00c7be'),
  seg('JACKPOT', 1, { kind: 'lump', seconds: 7200 }, '#ffd60a'),
]);
export const WHEEL_WEIGHT = WHEEL.reduce((n, w) => n + w.weight, 0);

export const spinReady = (state) => state.counters.spins === 0 || state.playSeconds - state.lastSpinAt >= SPIN_INTERVAL_S;
export const spinRemaining = (state) => state.counters.spins === 0 ? 0 : Math.max(0, SPIN_INTERVAL_S - (state.playSeconds - state.lastSpinAt));

// Tourne la roue : renvoie null si elle n'est pas prête. `free` (tour offert par une pub récompensée) ne touche pas à l'horloge de 4 h.
export function spinWheel(state, rng = Math.random, free = false) {
  if (!free && !spinReady(state)) return null;
  let pick = rng() * WHEEL_WEIGHT;
  let index = WHEEL.length - 1;
  for (let i = 0; i < WHEEL.length; i += 1) {
    pick -= WHEEL[i].weight;
    if (pick < 0) { index = i; break; }
  }
  const base = Object.freeze({
    ...state, lastSpinAt: free ? state.lastSpinAt : state.playSeconds,
    counters: Object.freeze({ ...state.counters, spins: state.counters.spins + 1 }),
  });
  const reward = WHEEL[index].reward;
  return { index, segment: WHEEL[index], won: reward !== null, ...(reward ? applyReward(base, reward, rng) : { state: base }) };
}

// Numéro du jour calendaire local (jours depuis 1970), à partir d'un horodatage et du décalage fuseau (minutes, comme getTimezoneOffset).
export const dayNumber = (nowMs, tzOffsetMinutes = 0) => Math.floor((nowMs - tzOffsetMinutes * 60000) / 86400000);

export const GIFT_MAX_STREAK_DAYS = 7;
export const giftReward = (streak) => ({ kind: 'lump', seconds: 120 * Math.min(streak, GIFT_MAX_STREAK_DAYS) });

// Première visite d'une journée : cadeau, série (elle repart simplement à 1 si elle est brisée, sans aucune perte).
export function claimDaily(state, nowMs, tzOffsetMinutes = 0, rng = Math.random) {
  const day = dayNumber(nowMs, tzOffsetMinutes);
  if (!Number.isFinite(day) || day <= state.lastDay) return null;
  const streak = day === state.lastDay + 1 ? state.streak + 1 : 1;
  const base = Object.freeze({ ...state, lastDay: day, streak });
  const lump = applyReward(base, giftReward(streak), rng);
  return { state: lump.state, streak, kg: lump.kg };
}
