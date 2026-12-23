// Sons du ménage : une note par pièce ou par zone finie, chacune plus haute que la précédente, un accord pour la dernière, le balai et le
// chiffon sur la vitre. Synthétisés en WebAudio avec les outils de fp/sounds.js (aucun fichier). Timbre de lames de bois, jamais d'arcade.

export const DO4 = 261.63;                                  // Hz
const SCALE = Object.freeze([0, 2, 4, 7, 9]);               // do, ré, mi, sol, la : cinq notes qui vont toujours ensemble
export const RANKS = 15;                                    // trois octaves : une note par zone de la salle
const BAR = Object.freeze([[1, 1, 0.95], [3.93, 0.2, 0.28], [9.6, 0.06, 0.09]]);      // lame de bois : [rapport, force, durée]
const LEVEL = 0.13; const SPREAD = 0.045;                   // s entre deux notes d'un accord
const CHORD = Object.freeze([0, 4, 7, 12]);                 // demi-tons
const ROOM = Object.freeze([-12, -5, 0, 4, 7, 12, 16]);
const REVEAL = Object.freeze({ breath: 0.18, wait: 1.4, gap: 0.42, notes: [7, 12], sec: 1.9 });      // le silence, un souffle long et calme, puis deux notes
const SILENT = 0.0001; const FADE_SEC = 0.05;

// Fréquence de la note de rang n (0 : do4), bornée à la gamme.
export function noteHz(n) { const k = Math.min(RANKS - 1, Math.max(0, Math.floor(Number.isFinite(n) ? n : 0))); return DO4 * 2 ** ((SCALE[k % SCALE.length] + 12 * Math.floor(k / SCALE.length)) / 12); }
const semitone = (n) => DO4 * 2 ** (n / 12);

export function cleanRecipes({ hit, tone, noise, filter, envelope, calm }) {
  function bar(v, t, env, f0, { level = LEVEL, long = 1 } = {}) {
    hit(v, t, env, { type: 'bandpass', freq: Math.min(5200, f0 * 4), q: 1.2, peak: level * 0.35, attack: 0.001, decay: 0.018 });
    for (const [ratio, amp, sec] of BAR) tone(v, t, f0 * ratio, 'sine', sec * long + 0.05).connect(envelope(v, t, level * amp, 0.003, sec * long)).connect(v.out);
  }
  const note = (v, t, env) => bar(v, t, env, noteHz(env.note));
  const chord = (v, t, env) => CHORD.forEach((n, i) => bar(v, t + i * SPREAD, env, semitone(n + 12), { level: LEVEL * 0.8, long: 1.25 }));
  const room = (v, t, env) => ROOM.forEach((n, i) => bar(v, t + i * SPREAD * 1.6, env, semitone(n), { level: LEVEL * 0.75, long: 2 }));
  // Miroir découvert : le silence, le joueur respire, puis deux notes tenues, sans attaque.
  function reveal(v, t, env) {
    calm(v, t + REVEAL.breath, env);
    REVEAL.notes.forEach((n, i) => { const at = t + REVEAL.wait + i * REVEAL.gap; tone(v, at, semitone(n), 'sine', REVEAL.sec + 0.1).connect(envelope(v, at, 0.075, 0.09, REVEAL.sec)).connect(v.out); tone(v, at, semitone(n + 12), 'sine', REVEAL.sec * 0.7).connect(envelope(v, at, 0.014, 0.12, REVEAL.sec * 0.55)).connect(v.out); });
  }
  // Toile prise au balai : souffle bref et sec.
  function web(v, t, env) { const f = filter(v, 'bandpass', 2600, 0.8); f.frequency.setValueAtTime(3600, t); f.frequency.exponentialRampToValueAtTime(1300, t + 0.3); noise(v, t, 0.32, env).connect(f).connect(envelope(v, t, 0.13, 0.05, 0.26)).connect(v.out); hit(v, t + 0.04, env, { type: 'highpass', freq: 5200, q: 0.7, peak: 0.05, attack: 0.004, decay: 0.05 }); }
  return { note, chord, room_clean: room, reveal, web };
}

// Boucles de frottement : bruit filtré, balancé par le va-et-vient de la main. bands : [type, Hz, Q, part] ; hz : allers-retours par seconde.
const RUBS = Object.freeze({
  broom: { level: 0.5, hz: 1.35, deep: 0.55, bands: [['bandpass', 1150, 0.6, 1], ['highpass', 3600, 0.6, 0.3]] },
  glass: { level: 0.13, hz: 2.6, deep: 0.4, bands: [['bandpass', 2500, 0.9, 1], ['bandpass', 1480, 9, 0.5]] },
});
export function cleanLoops({ filter }) {
  const loop = ({ level, hz, deep, bands }) => (v, t, env) => {
    const bed = v.source(v.ctx.createBufferSource()); bed.buffer = env.noise; bed.loop = true; const amp = v.track(v.ctx.createGain()); amp.gain.value = SILENT; amp.gain.setValueAtTime(SILENT, t); amp.gain.linearRampToValueAtTime(level * env.intensity * (1 - deep), t + 0.06);
    const hand = v.source(v.ctx.createOscillator()); hand.type = 'sine'; hand.frequency.value = hz; const depth = v.track(v.ctx.createGain()); depth.gain.value = level * env.intensity * deep; hand.connect(depth).connect(amp.gain);
    for (const [type, freq, q, part] of bands) { const g = v.track(v.ctx.createGain()); g.gain.value = part; bed.connect(filter(v, type, freq, q)).connect(g).connect(amp); } amp.connect(v.out); bed.start(t); hand.start(t);
    const fade = (i, at) => { amp.gain.setTargetAtTime(level * i * (1 - deep), at, FADE_SEC); depth.gain.setTargetAtTime(level * i * deep, at, FADE_SEC); };
    return { set: fade, stop(at) { fade(0, at); bed.stop(at + FADE_SEC * 5); hand.stop(at + FADE_SEC * 5); } };
  };
  return Object.fromEntries(Object.entries(RUBS).map(([name, spec]) => [name, loop(spec)]));
}
