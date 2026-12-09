// Nouveautés des menus Journal et Succès (pastille orange sur le bouton). Pur, sans DOM.
// Journal : seuls les nouveaux chapitres comptent (les records s'enchaînent trop vite pour une pastille).
export const unseenChapters = (state) => Math.max(0, state.stage - (state.journalSeen ?? 0));

export function unseenAchievements(state) {
  const seen = new Set(state.achievementsSeen ?? []);
  return Object.keys(state.achievements).filter((id) => !seen.has(id));
}

// `kind` : 'journal' | 'achievements'. Même état si rien ne change.
export function markSeen(state, kind) {
  if (kind === 'journal') return unseenChapters(state) === 0 ? state : Object.freeze({ ...state, journalSeen: state.stage });
  if (kind === 'achievements') {
    return unseenAchievements(state).length === 0 ? state : Object.freeze({ ...state, achievementsSeen: Object.freeze(Object.keys(state.achievements)) });
  }
  return state;
}
