// Sons de l'intro et du lendemain, synthétisés en WebAudio avec les outils de fp/sounds.js (aucun fichier) : pas sur le trottoir, souffle, trois
// notes sifflées, semelle, tissu, trousseau, et le fond de la rue la nuit. Aucun rire, aucune voix. Les pas ont la même recette et le même
// niveau pour les trois personnes : aucun son ne parle du corps du héros.

// Do dièse, fa dièse, fa : hors de la gamme du ménage, et jamais l'air de la moquerie des enfants (sol, mi, la), à aucune hauteur.
export const WHISTLE = Object.freeze([[1109, 0.16], [1480, 0.16], [1397, 0.34]].map(Object.freeze));
const HELD = 0.42;                   // s : à deux notes, la seconde reste suspendue en haut
const TONE = Object.freeze({ level: 0.42, gap: 0.035, turn: 0.09, deep: 9, air: 1600 });      // turn : s entre deux bouts de l'ondulation ; deep : son amplitude (Hz)
const KEYS = Object.freeze({ hits: 6, sec: 0.52, high: 5200, rings: [3100, 4700] });
const AIR_MAX = 0.98;                // s : le tampon de bruit dure une seconde

export function introRecipes({ hit, tone, noise, filter, envelope }) {
  // Bouffée d'air : bruit filtré qui glisse d'une hauteur à l'autre.
  function puff(v, t, env, { from, to, q, peak, sec, attack }) {
    const f = filter(v, 'bandpass', from, q); f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + sec); noise(v, t, sec, env).connect(f).connect(envelope(v, t, peak, attack, sec - attack - 0.02)).connect(v.out);
  }
  function pave(v, t, env) {
    const r = env.random; const o = tone(v, t, 78 + r() * 8, 'sine', 0.12); o.frequency.setValueAtTime(o.frequency.value, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.1); o.connect(envelope(v, t, 0.34, 0.003, 0.09)).connect(v.out);
    hit(v, t, env, { type: 'lowpass', freq: 900 + r() * 200, q: 0.7, peak: 0.34, attack: 0.002, decay: 0.05 }); hit(v, t + 0.05 + r() * 0.02, env, { type: 'bandpass', freq: 3200 + r() * 900, q: 0.8, peak: 0.07, attack: 0.004, decay: 0.05 });
  }
  // Inspiration plus aiguë, puis expiration. env.note : effort, de 0 (calme et long) à 1 (haché).
  function breath(v, t, env) {
    const k = Math.min(1, Math.max(0, env.note ?? 0.3)); const long = 0.85 - 0.42 * k; const force = 0.12 + 0.26 * k;
    puff(v, t, env, { from: 1500, to: 2300, q: 1.1, peak: force * 0.7, sec: long, attack: long * 0.6 }); puff(v, t + long + 0.06, env, { from: 1250, to: 620, q: 0.9, peak: force, sec: Math.min(AIR_MAX, long * 1.25), attack: 0.07 });
  }
  // env.note : nombre de notes (3, ou 2).
  function whistle(v, t, env) {
    const two = env.note === 2; let at = t; for (const [i, [hz, sec]] of WHISTLE.slice(0, two ? 2 : 3).entries()) {
      const long = two && i === 1 ? HELD : sec; const o = tone(v, at, hz, 'sine', long + 0.08); o.frequency.setValueAtTime(hz * 0.97, at); o.frequency.exponentialRampToValueAtTime(hz, at + 0.03); for (let s = 0.03 + TONE.turn, up = 1; s < long; s += TONE.turn, up = -up) o.frequency.linearRampToValueAtTime(hz + up * TONE.deep, at + s);
      o.connect(envelope(v, at, TONE.level, 0.02, long)).connect(v.out); noise(v, at, Math.min(AIR_MAX, long + 0.02), env).connect(filter(v, 'bandpass', TONE.air, 1.6)).connect(envelope(v, at, TONE.level * 0.22, 0.015, long * 0.8)).connect(v.out); at += long + TONE.gap;
    }
  }
  // Semelle qui se pose et appuie : bruit court à 500 Hz sur un choc mat.
  function sole(v, t, env) {
    const o = tone(v, t, 105, 'sine', 0.16); o.frequency.setValueAtTime(105, t); o.frequency.exponentialRampToValueAtTime(62, t + 0.12); o.connect(envelope(v, t, 0.2, 0.004, 0.12)).connect(v.out);
    hit(v, t, env, { type: 'bandpass', freq: 500, q: 0.7, peak: 0.9, attack: 0.003, decay: 0.12 }); hit(v, t + 0.035, env, { type: 'lowpass', freq: 260, q: 0.7, peak: 0.6, attack: 0.006, decay: 0.12 });
  }
  const cloth = (v, t, env) => { puff(v, t, env, { from: 1200, to: 820, q: 0.7, peak: 0.26, sec: 0.3, attack: 0.07 }); hit(v, t + 0.05, env, { type: 'highpass', freq: 4200, q: 0.7, peak: 0.04, attack: 0.05, decay: 0.12 }); };
  // Trousseau : chocs au-dessus de 5 kHz, deux résonances de métal mince.
  function keys(v, t, env) {
    for (let i = 0; i < KEYS.hits; i += 1) { const at = t + (KEYS.sec * i) / KEYS.hits + env.random() * 0.03; const k = 1 - i / (KEYS.hits * 1.6); hit(v, at, env, { type: 'highpass', freq: KEYS.high, q: 0.8, peak: 0.24 * k, attack: 0.001, decay: 0.03 }); for (const hz of KEYS.rings) tone(v, at, hz * (0.98 + env.random() * 0.04), 'sine', 0.2).connect(envelope(v, at, 0.045 * k, 0.001, 0.16)).connect(v.out); }
  }
  return { pave, breath, whistle, sole, cloth, keys };
}
// Souffle long et calme, sans inspiration, qui tient dans le silence du miroir (fp/sounds-clean.js).
export const calmBreath = ({ noise, filter, envelope }) => (v, t, env) => { const f = filter(v, 'bandpass', 980, 0.8); f.frequency.setValueAtTime(980, t); f.frequency.exponentialRampToValueAtTime(520, t + AIR_MAX); noise(v, t, AIR_MAX, env).connect(f).connect(envelope(v, t, 0.15, 0.3, 0.64)).connect(v.out); };

// Fond de la rue, la nuit, quand on y est : un souffle d'air large, plus présent que derrière la vitrine (fp/sounds-ambient.js, STREET).
const OUTDOOR = Object.freeze({ level: 0.075, beds: [[0.41, 'lowpass', 300, 1], [0.67, 'bandpass', 760, 0.4]], swell: 0.09, deep: 0.3, fade: 0.4 }); const SILENT = 0.0001;
export function introLoops({ filter }) {
  function outdoor(v, t, env) {
    const amp = v.track(v.ctx.createGain()); amp.gain.value = SILENT; amp.gain.setValueAtTime(SILENT, t); amp.gain.setTargetAtTime(Math.max(SILENT, OUTDOOR.level * env.intensity), t, OUTDOOR.fade); const swell = v.track(v.ctx.createGain()); swell.gain.value = 1 - OUTDOOR.deep; swell.connect(amp).connect(v.out);
    const beds = OUTDOOR.beds.map(([rate, type, hz, part]) => { const b = v.source(v.ctx.createBufferSource()); b.buffer = env.noise; b.loop = true; b.playbackRate.value = rate; const g = v.track(v.ctx.createGain()); g.gain.value = part; b.connect(filter(v, type, hz, 0.6)).connect(g).connect(swell); return b; });
    const slow = v.source(v.ctx.createOscillator()); slow.type = 'sine'; slow.frequency.value = OUTDOOR.swell; const depth = v.track(v.ctx.createGain()); depth.gain.value = OUTDOOR.deep; slow.connect(depth).connect(swell.gain); const all = [...beds, slow]; for (const s of all) s.start(t);
    return { set(i, at) { amp.gain.setTargetAtTime(Math.max(SILENT, OUTDOOR.level * i), at, OUTDOOR.fade); }, stop(at) { amp.gain.setTargetAtTime(SILENT, at, OUTDOOR.fade / 4); for (const s of all) s.stop(at + OUTDOOR.fade); } };
  }
  return { outdoor };
}
