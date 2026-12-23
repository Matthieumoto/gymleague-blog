// Le rythme d'une série, partie pure : maintenir pour descendre, relâcher pour pousser. Aucun DOM, aucune règle de jeu ; temps réel en paramètre.
// Une répétition : prêt (charge en haut) → descente (touche tenue, down secondes) → relâcher quand la charge est en bas → poussée (up secondes) → prêt.
// Seul le moment où l'on relâche se juge. Personne ne presse le joueur : entre deux répétitions, la charge l'attend. La touche reprise pendant la
// poussée compte : la descente part d'elle-même une fois en haut. Au cardio, les mêmes temps rythment le souffle, et la machine tourne sans s'arrêter.
export const STAGES = Object.freeze({ READY: 'ready', DOWN: 'down', UP: 'up' });
export const LATE_SEC = 0.75;        // s : au-delà de la seconde fenêtre, la charge repart d'elle-même
export const TAP_SEC = 0.28;         // s : plus court, l'appui n'était pas une répétition ; la charge remonte, rien n'est compté
export const LEAST_SEC = 1.4;        // s : durée minimale d'une répétition ; huit durent plus de dix secondes, ce que demande le serveur
export const MAX_DT = 0.1;           // s : un gel d'image ne fait pas rater
const F = Object.freeze;
export const REST = F({ stage: STAGES.READY, at: 0, lift: 0, from: 0, long: 0, turns: 0, armed: true, counted: false });
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// lift : place de la charge, de 0 (en haut) à 1 (en bas) ; turns : répétitions entières passées ; beat : { offset (s, du bon moment) } à l'image où la
// touche est relâchée, sinon null. assist : la touche tenue fait tout, chaque répétition est au bon moment. view : { tempo, window } (Game.trainView).
export function stepRhythm(state, { dt, held, assist = false, tempo, window }) {
  const t = clamp(Number.isFinite(dt) ? dt : 0, 0, MAX_DT); const s = held ? state : { ...state, armed: true };
  if (s.stage === STAGES.READY) return { state: F(held && s.armed ? { ...s, stage: STAGES.DOWN, at: t, lift: Math.min(1, t / tempo.down), counted: false } : { ...s, at: 0, lift: 0 }), beat: null };
  if (s.stage === STAGES.DOWN) {
    const at = s.at + t; const lift = Math.min(1, at / tempo.down); const go = (counted, armed = true) => F({ ...s, stage: STAGES.UP, at: 0, lift, from: lift, long: Math.max(tempo.up, LEAST_SEC - at), counted, armed });
    if (assist) return at >= tempo.down ? { state: go(true), beat: F({ offset: 0 }) } : { state: F({ ...s, at, lift }), beat: null };
    if (!held) return at < TAP_SEC ? { state: go(false), beat: null } : { state: go(true), beat: F({ offset: at - tempo.down }) };
    if (at >= tempo.down + window.presque + LATE_SEC) return { state: go(true, false), beat: F({ offset: at - tempo.down }) };
    return { state: F({ ...s, at, lift }), beat: null };
  }
  const at = s.at + t; const k = Math.min(1, at / s.long); if (k < 1) return { state: F({ ...s, at, lift: s.from * (1 - k) }), beat: null };
  return { state: F({ ...s, stage: STAGES.READY, at: 0, lift: 0, from: 0, turns: s.turns + (s.counted ? 1 : 0), counted: false }), beat: null };
}

// Instant à donner à heroPose : 2 par répétition. En remontée d'une descente écourtée, la charge refait le chemin inverse.
export const poseTime = ({ stage, lift, turns }) => turns * 2 + (stage === STAGES.UP ? 2 - lift : lift);

// Anneau : part du tour remplie (at), bon moment et ses deux fenêtres, sur un tour qui dure span secondes (le même pour toute une série : le trait garde sa vitesse).
export function ringOf({ tempo, window, span = tempo.down + window.presque + 0.2 }) {
  const share = (sec) => clamp(sec / span, 0, 1);
  return F({ span, juste: F([share(tempo.down - window.juste), share(tempo.down + window.juste)]), presque: F([share(tempo.down - window.presque), share(tempo.down + window.presque)]) });
}
// Ce qu'il faut dire au joueur maintenant : 'hold' (maintiens), 'release' (relâche, dans la bonne fenêtre), ou null.
export function cueOf(state, { tempo, window }) {
  if (state.stage === STAGES.READY) return 'hold'; if (state.stage !== STAGES.DOWN) return null;
  return state.at >= tempo.down - window.juste && state.at <= tempo.down + window.presque ? 'release' : null;
}
