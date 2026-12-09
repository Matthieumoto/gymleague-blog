// Rappel « Pause ? » (garde-fou) : après 2 h de jeu continu, un message discret, puis plus avant 2 h de plus.
// Une absence de 5 min ou plus remet le compteur à zéro. Aucun blocage, aucun compte à rebours.
export const BREAK_AFTER_MS = 2 * 3600 * 1000;
export const BREAK_RESET_MS = 5 * 60 * 1000;

export function createBreakReminder({ afterMs = BREAK_AFTER_MS, resetMs = BREAK_RESET_MS, startMs = 0 } = {}) {
  let since = startMs;
  let last = startMs;
  return {
    // Appelée régulièrement avec l'heure ; renvoie true quand il faut proposer une pause.
    tick(nowMs) {
      if (nowMs - last >= resetMs) since = nowMs;
      last = nowMs;
      if (nowMs - since >= afterMs) { since = nowMs; return true; }
      return false;
    },
    get playedMs() { return last - since; },
  };
}
