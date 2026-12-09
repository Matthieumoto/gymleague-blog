// Retours visibles / sonores des reps automatiques du coach : limités dans le temps (anti-répétition).
import { AUTO_PUSH_MIN_MS, AUTO_HUSS_MIN_MS, AUTO_CHEER_MIN_MS, MANUAL_QUIET_MS } from './config.js';

const NEVER = -1e12;
export const createFeedback = () => Object.freeze({ push: NEVER, huss: NEVER, cheer: NEVER, manual: NEVER });

// Une poussée manuelle : les retours automatiques se taisent un instant.
export const noteManual = (fb, now) => Object.freeze({ ...fb, manual: now });

// Décide quoi montrer pour `wholeReps` reps automatiques terminées à l'instant `now` (ms).
// Les reps s'accumulent en silence ; jamais de retour pendant ou juste après une poussée manuelle.
export function planAuto(fb, now, wholeReps, limits = {}) {
  const { pushMs = AUTO_PUSH_MIN_MS, hussMs = AUTO_HUSS_MIN_MS, cheerMs = AUTO_CHEER_MIN_MS, quietMs = MANUAL_QUIET_MS } = limits;
  const none = { fb, push: false, huss: false, cheer: false };
  if (!(wholeReps > 0) || now - fb.manual < quietMs) return none;
  const push = now - fb.push >= pushMs;
  const huss = now - fb.huss >= hussMs;
  const cheer = now - fb.cheer >= cheerMs;
  if (!push && !huss && !cheer) return none;
  return {
    fb: Object.freeze({ ...fb, push: push ? now : fb.push, huss: huss ? now : fb.huss, cheer: cheer ? now : fb.cheer }),
    push, huss, cheer,
  };
}
