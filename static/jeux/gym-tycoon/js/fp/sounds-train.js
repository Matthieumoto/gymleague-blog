// Sons d'une série et de la réputation, synthétisés en WebAudio (aucun fichier). Chaque répétition juste joue la note suivante de la gamme du ménage
// (SOUNDS.NOTE) ; ici : la fonte qui se pose, le niveau gagné, et la musique de la série, quatre instruments qui entrent l'un après l'autre.
import { DO4 } from './sounds-clean.js';

const semitone = (n) => DO4 * 2 ** (n / 12);
const LEVEL_UP = Object.freeze([0, 4, 7, 12, 16, 19]);              // demi-tons : l'accord de la salle, une marche après l'autre

export function trainRecipes({ hit, tone, envelope }) {
  // La fonte se pose : contact sourd, puis deux disques qui se touchent. note : force, de 0 à 1.
  function iron(v, t, env) {
    const k = 0.45 + 0.55 * Math.min(1, Math.max(0, env.note ?? 0)); hit(v, t, env, { type: 'lowpass', freq: 520, q: 0.8, peak: 0.24 * k, attack: 0.002, decay: 0.07 });
    for (const [hz, amp, sec, at] of [[1480, 0.05, 0.16, 0], [2290, 0.03, 0.11, 0.004], [3410, 0.016, 0.07, 0.012]]) tone(v, t + at, hz * (1 + (env.random() - 0.5) * 0.02), 'sine', sec + 0.04).connect(envelope(v, t + at, amp * k, 0.001, sec)).connect(v.out);
  }
  // Un niveau de réputation : six notes qui montent, la dernière tenue.
  function level(v, t) {
    LEVEL_UP.forEach((n, i) => { const at = t + i * 0.085; const long = i === LEVEL_UP.length - 1 ? 1.5 : 0.5; for (const [ratio, amp] of [[1, 0.1], [2, 0.03], [3.93, 0.012]]) tone(v, at, semitone(n) * ratio, 'sine', long + 0.05).connect(envelope(v, at, amp, 0.004, long)).connect(v.out); });
  }
  // Un point de réputation : une petite note claire.
  function point(v, t) { tone(v, t, semitone(19), 'sine', 0.3).connect(envelope(v, t, 0.05, 0.004, 0.24)).connect(v.out); tone(v, t + 0.06, semitone(24), 'sine', 0.36).connect(envelope(v, t + 0.06, 0.045, 0.004, 0.3)).connect(v.out); }
  return { iron, level, point };
}

// --- Musique de la série : deux mesures à 96 à la minute (une répétition au banc dure une mesure), jouées en boucle. Do, la mineur, fa, sol : les cinq
// notes de la gamme du ménage vont avec les quatre accords. Chaque instrument est calculé une fois, puis gardé.
const BPM = 96; const BEAT = 60 / BPM; const BEATS = 8; const RATE = 22050;
const ROOTS = Object.freeze([0, -3, -7, -5]);                       // demi-tons depuis do : un accord pour deux temps
const CHORDS = Object.freeze([[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]]);
const BASS = Object.freeze([0, 0.75, 1.5]);                         // temps où la basse joue, dans chaque accord
const TUNE = Object.freeze([[0, 12], [0.5, 16], [1.5, 19], [2, 16], [2.75, 12], [3.5, 14], [4, 12], [4.5, 9], [5.5, 12], [6, 14], [6.5, 19], [7.5, 16]]);      // [temps, demi-tons]
const TAU = Math.PI * 2;
// Ajoute une note à l'échantillon : partiels [rapport, force], montée et chute en secondes. La fin d'une note déborde sur le début de la boucle.
function pluck(out, at, hz, sec, partials, { attack = 0.004, decay = sec / 4 } = {}) {
  const from = Math.round(at * RATE); const count = Math.round(sec * RATE);
  for (let i = 0; i < count; i += 1) { const t = i / RATE; const env = Math.min(1, t / attack) * Math.exp(-t / decay) * Math.min(1, (count - i) / 400); let v = 0; for (const [ratio, amp] of partials) v += amp * Math.sin(TAU * hz * ratio * t); out[(from + i) % out.length] += v * env; }
}
const LAYER = Object.freeze([
  (out) => ROOTS.forEach((n, c) => BASS.forEach((b) => pluck(out, (c * 2 + b) * BEAT, semitone(n - 24), 0.42, [[1, 0.5], [2, 0.16], [3, 0.05]], { decay: 0.2 }))),
  (out, random) => {
    for (let b = 0; b < BEATS; b += 1) {
      if (b % 2 === 0) { const from = Math.round(b * BEAT * RATE); for (let i = 0; i < RATE * 0.2; i += 1) { const t = i / RATE; out[from + i] += 0.62 * Math.sin(TAU * (46 * t + 5.4 * (1 - Math.exp(-t * 34)))) * Math.exp(-t * 17); } }
      const noise = (at, sec, level, bright) => { const from = Math.round(at * BEAT * RATE); let last = 0; for (let i = 0; i < RATE * sec; i += 1) { const n = random() * 2 - 1; const high = n - last; last = n; out[(from + i) % out.length] += level * (bright ? high : (n + high) / 2) * Math.exp((-i / RATE) * (4 / sec)); } };
      if (b % 2 === 1) noise(b, 0.13, 0.17, false); noise(b + 0.5, 0.05, 0.075, true);
    }
  },
  (out) => TUNE.forEach(([b, n]) => pluck(out, b * BEAT, semitone(n), 0.7, [[1, 0.2], [3.93, 0.035], [9.6, 0.008]], { decay: 0.2 })),
  (out) => CHORDS.forEach((notes, c) => notes.forEach((n, i) => pluck(out, c * 2 * BEAT, semitone(n) * (1 + (i - 1) * 0.0016), 2 * BEAT + 0.25, [[1, 0.085], [2, 0.03], [3, 0.01]], { attack: 0.12, decay: 2.4 }))),
]);
export const MUSIC_LAYERS = LAYER.length; const MIX = Object.freeze([0.5, 0.42, 0.5, 0.62]); const IN_SEC = 0.12; const OUT_SEC = 0.35; const SILENT = 0.0001;
const made = new WeakMap();
// Un instrument, calculé au premier besoin. Renvoie son échantillon, gardé avec le contexte sonore.
export function layerBuffer(ctx, i, random) {
  const kept = made.get(ctx) ?? []; if (kept[i]) return kept[i]; const buffer = ctx.createBuffer(1, Math.round(BEATS * BEAT * RATE), RATE); LAYER[i](buffer.getChannelData(0), random); kept[i] = buffer; made.set(ctx, kept); return buffer;
}
// intensité : instruments audibles, de 0 à 1 (0,25 : la basse seule). Tous tournent ensemble dès le début : aucun n'entre à contretemps.
export function trainLoops() {
  function setMusic(v, t, env) {
    const parts = LAYER.map((_, i) => { const s = v.source(v.ctx.createBufferSource()); s.buffer = layerBuffer(v.ctx, i, env.random); s.loop = true; const g = v.track(v.ctx.createGain()); g.gain.value = SILENT; g.gain.setValueAtTime(SILENT, t); s.connect(g).connect(v.out); s.start(t); return { s, g, level: MIX[i] }; });
    const set = (k, at) => parts.forEach(({ g, level }, i) => { const on = k * LAYER.length > i + 0.5; g.gain.setTargetAtTime(on ? level : SILENT, at, on ? IN_SEC : OUT_SEC); }); set(env.intensity, t);
    return { set, stop(at) { parts.forEach(({ s, g }) => { g.gain.setTargetAtTime(SILENT, at, OUT_SEC); s.stop(at + OUT_SEC * 6); }); } };
  }
  return { set_music: setMusic };
}
