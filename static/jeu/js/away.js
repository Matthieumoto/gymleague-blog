// Absence : le pratiquant continue de pousser quand la page est fermée ou l'onglet masqué.
// Efficacité 100 % (aucune pénalité cachée), plafond 8 h au départ, jusqu'à 24 h (amélioration + paliers de Rebirth).
import {
  OFFLINE_BASE_CAP_SECONDS, OFFLINE_MAX_CAP_SECONDS, OFFLINE_EFFICIENCY, UPGRADES,
} from './config.js';
import { kgPerSecond, repsPerSecond } from './economy.js';
import { entitlementCapSeconds } from './entitlements.js';

const REBIRTH_CAP_BONUS = Object.freeze([[1, 2], [5, 3], [15, 3], [40, 2]].map(([rebirths, hours]) => Object.freeze({ rebirths, seconds: hours * 3600 })));

export function offlineCapSeconds(state) {
  const upgrade = UPGRADES.filter((u) => u.kind === 'offline').reduce((s, u) => s + u.per * state.levels[u.id], 0);
  const milestones = REBIRTH_CAP_BONUS.filter((m) => state.rebirths >= m.rebirths).reduce((s, m) => s + m.seconds, 0);
  const ownedMax = OFFLINE_MAX_CAP_SECONDS + entitlementCapSeconds(state);
  return Math.min(ownedMax, OFFLINE_BASE_CAP_SECONDS + upgrade + milestones + entitlementCapSeconds(state));
}

// Gains pendant l'absence depuis state.lastSeen. Horloge incohérente => aucun gain.
export function awayGain(state, now) {
  const rawSeconds = (now - state.lastSeen) / 1000;
  if (!Number.isFinite(rawSeconds) || rawSeconds <= 0) return { seconds: 0, capped: false, kg: 0, reps: 0 };
  const cap = offlineCapSeconds(state);
  const seconds = Math.min(rawSeconds, cap);
  return {
    seconds,
    capped: rawSeconds > cap,
    kg: kgPerSecond(state) * seconds * OFFLINE_EFFICIENCY,
    reps: Math.floor(repsPerSecond(state) * seconds),
  };
}

export function applyAway(state, gain, now) {
  return Object.freeze({
    ...state,
    kg: state.kg + gain.kg,
    totalKg: state.totalKg + gain.kg,
    seasonKg: state.seasonKg + gain.kg,
    reps: state.reps + gain.reps,
    lastSeen: now,
  });
}

// Gains doublés (« ×2 sur les gains d'absence ») : même quantité de reps, kg multipliés.
export const doubleGain = (gain) => ({ ...gain, kg: gain.kg * 2, doubled: true });

// Point d'accroche : propose de doubler les gains via une publicité récompensée. `ads` vient de monetization.js ;
// sans régie (désactivée par défaut) ou si la pub échoue, renvoie false et le jeu applique les gains normaux.
export function offerAwayBonus(gain, ads = null) {
  if (!ads || !ads.available('away') || !(gain?.kg > 0)) return Promise.resolve(false);
  return ads.show('away');
}
