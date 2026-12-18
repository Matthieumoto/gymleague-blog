// Sons synthétisés (Web Audio, aucun fichier) : pièce, arpège, whoosh + accord, étincelle.
// Un « son » = quelques notes planifiées ; 3 sons simultanés au plus, le plus ancien est coupé. Respecte le mode muet.
import { MAX_AUDIO_VOICES } from './config.js';

// note : f (Hz), at (s après le début), len (s), type d'oscillateur, vol (0..1), slide (Hz final, glissando).
const n = (f, at, len, type = 'sine', vol = 0.2, slide = null) => Object.freeze({ f, at, len, type, vol, slide });
export const SOUNDS = Object.freeze({
  coin: Object.freeze([n(988, 0, 0.09, 'square', 0.12), n(1319, 0.08, 0.28, 'square', 0.12)]),
  arpeggio: Object.freeze([n(523, 0, 0.12, 'triangle', 0.2), n(659, 0.09, 0.12, 'triangle', 0.2), n(784, 0.18, 0.12, 'triangle', 0.2), n(1047, 0.27, 0.34, 'triangle', 0.22)]),
  whoosh: Object.freeze([n(160, 0, 0.5, 'sawtooth', 0.08, 900), n(392, 0.38, 0.9, 'triangle', 0.15), n(494, 0.38, 0.9, 'triangle', 0.13), n(587, 0.38, 0.9, 'triangle', 0.13)]),
  click: Object.freeze([n(1200, 0, 0.03, 'square', 0.06), n(800, 0.02, 0.04, 'square', 0.05)]),
  tick: Object.freeze([n(1800, 0, 0.025, 'square', 0.07), n(1300, 0.012, 0.03, 'triangle', 0.06)]),
  win: Object.freeze([n(659, 0, 0.1, 'triangle', 0.2), n(880, 0.08, 0.1, 'triangle', 0.2), n(1175, 0.16, 0.2, 'triangle', 0.22), n(1568, 0.16, 0.3, 'sine', 0.12)]),
  jackpot: Object.freeze([n(523, 0, 0.1, 'square', 0.14), n(659, 0.08, 0.1, 'square', 0.14), n(784, 0.16, 0.1, 'square', 0.14), n(1047, 0.24, 0.1, 'square', 0.15), n(1319, 0.32, 0.1, 'square', 0.15), n(1568, 0.4, 0.5, 'triangle', 0.22), n(2093, 0.4, 0.6, 'sine', 0.14)]),
  lose: Object.freeze([n(330, 0, 0.18, 'sawtooth', 0.12, 220), n(247, 0.16, 0.18, 'sawtooth', 0.12, 165), n(165, 0.34, 0.4, 'sawtooth', 0.12, 90)]),
  sparkle: Object.freeze([n(1568, 0, 0.1, 'sine', 0.14), n(2093, 0.07, 0.1, 'sine', 0.12), n(2637, 0.14, 0.1, 'sine', 0.11), n(3136, 0.21, 0.3, 'sine', 0.1)]),
});
export const SOUND_NAMES = Object.freeze(Object.keys(SOUNDS));

// `getContext` : () => AudioContext | null ; `isMuted` : () => boolean (injectés : testable sans navigateur).
export function createSynth({ getContext, isMuted = () => false, maxVoices = MAX_AUDIO_VOICES }) {
  const live = [];

  function playNote(ctx, t0, note, stoppers) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = t0 + note.at;
    const rate = note.rate ?? 1;
    osc.type = note.type;
    osc.frequency.setValueAtTime(note.f * rate, start);
    if (note.slide) osc.frequency.exponentialRampToValueAtTime(note.slide * rate, start + note.len);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(note.vol, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + note.len);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + note.len + 0.05);
    stoppers.push(() => { try { osc.stop(); } catch { /* déjà arrêté */ } });
    return osc;
  }

  return {
    // `rate` : hauteur relative (les pièces d'une gerbe montent d'un cran à chaque arrivée).
    play(name, rate = 1) {
      const notes = SOUNDS[name];
      const ctx = getContext();
      if (!notes || !ctx || isMuted()) return false;
      if (ctx.state === 'suspended') ctx.resume?.();
      if (live.length >= maxVoices) live.shift().stop();
      const stoppers = [];
      const t0 = ctx.currentTime ?? 0;
      let last = null;
      try {
        notes.forEach((note) => { last = playNote(ctx, t0, rate === 1 ? note : { ...note, rate }, stoppers); });
      } catch {
        return false; // le jeu reste jouable sans ces sons
      }
      const voice = { stop: () => stoppers.forEach((s) => s()) };
      live.push(voice);
      if (last) last.onended = () => { const i = live.indexOf(voice); if (i >= 0) live.splice(i, 1); };
      return true;
    },
    stopAll() { live.splice(0).forEach((v) => v.stop()); },
    get activeVoices() { return live.length; },
  };
}
