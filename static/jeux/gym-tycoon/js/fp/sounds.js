// Recettes de sons synthétisés en WebAudio (aucun fichier) : sobres et réalistes, sans bips d'arcade.
// Chaque recette reçoit une « voix » (nœuds suivis, débranchés quand toutes ses sources ont fini), un instant de départ
// et l'environnement { noise: AudioBuffer de bruit blanc, random: () => [0, 1) }.

export const RING_ON_SEC = 1.2;     // durée d'une sonnerie de téléphone
const SILENT = 0.0001;              // plancher des rampes exponentielles (0 est interdit par WebAudio)
const NOISE_SEC = 1;                // durée du tampon de bruit partagé

// Tampon de bruit blanc d'une seconde, créé une fois par contexte.
export function makeNoiseBuffer(ctx, random) {
  const length = Math.round(ctx.sampleRate * NOISE_SEC);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = random() * 2 - 1;
  return buffer;
}

// Voix : suit les nœuds d'un son et les débranche tous à la fin de sa dernière source.
export function createVoice(ctx, out) {
  const nodes = []; let live = 0;
  const track = (n) => { nodes.push(n); return n; };
  const source = (n) => {
    track(n); live += 1;
    n.onended = () => { live -= 1; if (live === 0) nodes.forEach((x) => x.disconnect()); };
    return n;
  };
  return { ctx, out, track, source };
}

// Enveloppe percussive : montée linéaire puis décroissance exponentielle.
function envelope(v, t, peak, attack, decay) {
  const g = v.track(v.ctx.createGain());
  g.gain.setValueAtTime(SILENT, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(SILENT, t + attack + decay);
  return g;
}

function filter(v, type, frequency, q = 1) {
  const f = v.track(v.ctx.createBiquadFilter());
  f.type = type; f.frequency.value = frequency; f.Q.value = q;
  return f;
}

function noise(v, t, dur, env) {
  const n = v.source(v.ctx.createBufferSource());
  n.buffer = env.noise;
  n.start(t, env.random() * Math.max(0, NOISE_SEC - dur));
  n.stop(t + dur);
  return n;
}

function tone(v, t, frequency, type, dur) {
  const o = v.source(v.ctx.createOscillator());
  o.type = type; o.frequency.value = frequency;
  o.start(t); o.stop(t + dur);
  return o;
}

// Choc bref de bruit filtré (talon, touche, contact métallique).
function hit(v, t, env, { type, freq, q = 1, peak, attack = 0.002, decay }) {
  noise(v, t, attack + decay + 0.01, env).connect(filter(v, type, freq, q)).connect(envelope(v, t, peak, attack, decay)).connect(v.out);
}

// Partiels sinusoïdaux inharmoniques d'un objet frappé (clochette, timbre de caisse).
function partials(v, t, env, f0, list, level) {
  for (const [ratio, amp, decay] of list) {
    const detune = 1 + (env.random() - 0.5) * 0.002;
    tone(v, t, f0 * ratio * detune, 'sine', decay + 0.05).connect(envelope(v, t, level * amp, 0.002, decay)).connect(v.out);
  }
}

// Pas sur le caoutchouc : choc sourd, grave, sans claquement.
function stepRubber(v, t, env) {
  const r = env.random;
  hit(v, t, env, { type: 'lowpass', freq: 380 + r() * 120, q: 0.7, peak: 0.5, attack: 0.004, decay: 0.09 + r() * 0.03 });
  const o = tone(v, t, 62 + r() * 10, 'sine', 0.12);
  o.frequency.setValueAtTime(o.frequency.value, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.1);
  o.connect(envelope(v, t, 0.3, 0.003, 0.08)).connect(v.out);
}

// Pas sur le parquet : « toc » boisé, talon puis pointe.
function stepParquet(v, t, env) {
  const r = env.random;
  hit(v, t, env, { type: 'bandpass', freq: 1400 + r() * 500, q: 1.2, peak: 0.42, decay: 0.05 + r() * 0.02 });
  tone(v, t, 190 + r() * 40, 'triangle', 0.09).connect(envelope(v, t, 0.26, 0.002, 0.06)).connect(v.out);
  hit(v, t + 0.035 + r() * 0.01, env, { type: 'bandpass', freq: 2100 + r() * 400, q: 1.5, peak: 0.12, decay: 0.03 });
}

// Clic d'interaction : petit contact d'interrupteur.
function click(v, t, env) {
  hit(v, t, env, { type: 'highpass', freq: 2500, q: 0.8, peak: 0.28, attack: 0.001, decay: 0.018 });
  tone(v, t, 1650, 'sine', 0.03).connect(envelope(v, t, 0.06, 0.001, 0.015)).connect(v.out);
}

// Clochette de comptoir : dôme frappé, partiels d'une plaque circulaire, longue résonance.
const BELL_PARTIALS = Object.freeze([[1, 1, 1.6], [2.32, 0.45, 0.9], [4.25, 0.22, 0.5], [6.63, 0.1, 0.3]]);
function bell(v, t, env) {
  hit(v, t, env, { type: 'highpass', freq: 4000, peak: 0.1, attack: 0.001, decay: 0.012 });
  partials(v, t, env, 1850, BELL_PARTIALS, 0.2);
}

// Sonnerie de téléphone fixe : trille de deux tons modulée à 16 Hz, entrée et sortie douces.
const TRILL_HZ = 16;
const RING_LEVEL = 0.16;
function phone(v, t) {
  const amp = v.track(v.ctx.createGain());
  amp.gain.setValueAtTime(0, t);
  const half = 1 / (TRILL_HZ * 2);
  for (let k = 0, at = t; at < t + RING_ON_SEC; k += 1, at += half) amp.gain.linearRampToValueAtTime(k % 2 === 0 ? RING_LEVEL : RING_LEVEL * 0.15, at + 0.004);
  amp.gain.linearRampToValueAtTime(0, t + RING_ON_SEC + 0.02);
  const body = filter(v, 'bandpass', 1200, 0.9);
  for (const f of [1040, 1320]) tone(v, t, f, 'triangle', RING_ON_SEC + 0.05).connect(body);
  body.connect(amp).connect(v.out);
}

// Tiroir-caisse : touche, glissement du tiroir, petit timbre.
const TILL_PARTIALS = Object.freeze([[1, 1, 0.7], [2.4, 0.4, 0.45], [3.9, 0.15, 0.25]]);
function till(v, t, env) {
  hit(v, t, env, { type: 'bandpass', freq: 2500, q: 1.4, peak: 0.25, decay: 0.02 });
  const slide = noise(v, t + 0.05, 0.3, env);
  const f = filter(v, 'bandpass', 900, 1.1);
  f.frequency.setValueAtTime(900, t + 0.05);
  f.frequency.exponentialRampToValueAtTime(480, t + 0.3);
  slide.connect(f).connect(envelope(v, t + 0.05, 0.12, 0.02, 0.22)).connect(v.out);
  partials(v, t + 0.12, env, 2600, TILL_PARTIALS, 0.14);
}

export const RECIPES = Object.freeze({ step_rubber: stepRubber, step_parquet: stepParquet, click, bell, phone, till });
