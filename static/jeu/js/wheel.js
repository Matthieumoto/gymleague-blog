// Roue gratuite (premier tour offert, puis toutes les 30 min de jeu) et cadeau du jour. Pas de minuterie truquée : la roue suit le temps réellement joué.
import { applyReward } from './rewards.js';

export const SPIN_INTERVAL_S = 30 * 60;
export const WHEEL = Object.freeze([
  { label: '2 min de kg', reward: { kind: 'lump', seconds: 120 } },
  { label: 'Production ×7', reward: { kind: 'boost', seconds: 30, mult: 7 } },
  { label: '10 min de kg', reward: { kind: 'lump', seconds: 600 } },
  { label: 'Frénésie', reward: { kind: 'frenzy', seconds: 15 } },
  { label: '30 min de kg', reward: { kind: 'lump', seconds: 1800 } },
  { label: '5 min de kg', reward: { kind: 'lump', seconds: 300 } },
  { label: 'Production ×10', reward: { kind: 'boost', seconds: 45, mult: 10 } },
  { label: 'JACKPOT 2 h', reward: { kind: 'lump', seconds: 7200 } },
].map((s) => Object.freeze(s)));

export const spinReady = (state) => state.counters.spins === 0 || state.playSeconds - state.lastSpinAt >= SPIN_INTERVAL_S;
export const spinRemaining = (state) => state.counters.spins === 0 ? 0 : Math.max(0, SPIN_INTERVAL_S - (state.playSeconds - state.lastSpinAt));

// Tourne la roue : renvoie null si elle n'est pas prête. `free` (tour offert par une pub récompensée) ne touche pas à l'horloge de 4 h.
export function spinWheel(state, rng = Math.random, free = false) {
  if (!free && !spinReady(state)) return null;
  const index = Math.min(WHEEL.length - 1, Math.floor(rng() * WHEEL.length));
  const base = Object.freeze({
    ...state, lastSpinAt: free ? state.lastSpinAt : state.playSeconds,
    counters: Object.freeze({ ...state.counters, spins: state.counters.spins + 1 }),
  });
  return { index, segment: WHEEL[index], ...applyReward(base, WHEEL[index].reward, rng) };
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
