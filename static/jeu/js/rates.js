// Mesure de la vitesse du joueur : un échantillon toutes les 30 s de jeu, sur une fenêtre glissante de 6 min.
export const SAMPLE_EVERY_S = 30;
export const MAX_SAMPLES = 12;
const MIN_SPAN_S = 60;

const sampleOf = (state) => Object.freeze({
  t: state.playSeconds, reps: state.reps, manual: state.manualReps, crits: state.counters.crits,
  levels: state.counters.levels, kg: state.totalKg,
});

// Ajoute un échantillon si 30 s de jeu se sont écoulées depuis le dernier.
export function recordSample(state) {
  const last = state.samples.at(-1);
  if (last && state.playSeconds - last.t < SAMPLE_EVERY_S) return state;
  if (last && state.playSeconds < last.t) return Object.freeze({ ...state, samples: Object.freeze([sampleOf(state)]) });
  return Object.freeze({ ...state, samples: Object.freeze([...state.samples, sampleOf(state)].slice(-MAX_SAMPLES)) });
}

// Vitesses mesurées (par minute, kg/s) ; valeurs plausibles par défaut tant que la fenêtre est trop courte.
export function measuredRates(state, fallbackRepsPerSecond = 0) {
  const first = state.samples[0];
  const last = state.samples.at(-1);
  const span = first && last ? last.t - first.t : 0;
  if (span < MIN_SPAN_S) {
    return { measured: false, repsPerMin: (fallbackRepsPerSecond + 2) * 60, manualPerMin: 120, critsPerMin: 6, levelsPerMin: 4, kgPerSec: 0 };
  }
  const perMin = (key) => Math.max(0, (last[key] - first[key]) / span * 60);
  return {
    measured: true, repsPerMin: perMin('reps'), manualPerMin: perMin('manual'), critsPerMin: perMin('crits'),
    levelsPerMin: perMin('levels'), kgPerSec: Math.max(0, (last.kg - first.kg) / span),
  };
}
