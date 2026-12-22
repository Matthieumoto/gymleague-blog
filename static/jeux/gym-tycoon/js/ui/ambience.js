// Fond sonore, branché sur la partie : la rue s'entend dès l'entrée, un peu plus rideau levé ; les néons ronronnent quand le courant est là. Il se tait
// quand le jeu est suspendu, et baisse derrière un écran. Aucune règle : tout se lit dans l'état.
import { LOOPS } from '../fp/audio.js';
import { shutterLevel } from '../fp/closing.js';

const LEVEL = Object.freeze({ shut: 0.55, open: 1, screen: 0.4 });      // rideau baissé, levé ; part gardée derrière un écran
const STEP = 0.02;

export function createAmbience({ audio }) {
  const loops = {}; const levels = {};
  function set(name, level) {
    if (!audio.unlocked || audio.volume === 0) return;
    if (!loops[name]?.active) { if (level === 0) return; loops[name] = audio.loop(name, { intensity: level }); levels[name] = level; return; }
    if (Math.abs(levels[name] - level) < STEP) return; levels[name] = level; loops[name].set(level);
  }
  return {
    // Une image. state : état de la partie ; running : le temps court (ni pause ni voile) ; screen : un écran ou le PC est ouvert.
    update(state, { running, screen }) {
      const near = running ? (screen ? LEVEL.screen : 1) : 0;
      set(LOOPS.STREET, near * (shutterLevel(state) === 'down' ? LEVEL.shut : LEVEL.open)); set(LOOPS.NEON, state.quests.flags.power ? near : 0);
    },
    dispose() { for (const l of Object.values(loops)) l?.stop(); },
  };
}
