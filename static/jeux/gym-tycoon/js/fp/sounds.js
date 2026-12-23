// Recettes de sons synthétisés en WebAudio (aucun fichier) : sobres et réalistes, sans bips d'arcade.
// Chaque recette reçoit une « voix » (nœuds suivis, débranchés quand toutes ses sources ont fini), un instant de départ
// et l'environnement { noise: AudioBuffer de bruit blanc, random: () => [0, 1) }.

import { actionRecipes } from './sounds-actions.js';
import { cleanLoops, cleanRecipes } from './sounds-clean.js';
import { ambientLoops } from './sounds-ambient.js';
import { calmBreath, introLoops, introRecipes } from './sounds-intro.js';
import { trainLoops, trainRecipes } from './sounds-train.js';
import { shopRecipes } from './sounds-shop.js';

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
  // Silence dès la création : un gain vaut 1 avant son premier évènement, et une source qui démarre une trame plus tôt
  // (instant non aligné) laisserait passer un échantillon à pleine amplitude.
  g.gain.value = SILENT;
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
  amp.gain.value = 0;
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

// Décrocher le combiné du fixe : claquement de plastique, choc sourd, puis petit clic de la ligne.
function phonePickup(v, t, env) {
  hit(v, t, env, { type: 'bandpass', freq: 1700, q: 1.3, peak: 0.24, attack: 0.001, decay: 0.035 });
  const thump = tone(v, t, 140, 'sine', 0.1);
  thump.frequency.setValueAtTime(140, t);
  thump.frequency.exponentialRampToValueAtTime(70, t + 0.08);
  thump.connect(envelope(v, t, 0.18, 0.003, 0.07)).connect(v.out);
  hit(v, t + 0.14, env, { type: 'highpass', freq: 3000, q: 0.9, peak: 0.08, attack: 0.001, decay: 0.012 });
}

// Drap tiré d'un banc : souffle de tissu qui monte puis retombe, froissement aigu par-dessus.
const SHEET_SEC = 0.95;
function sheetSlide(v, t, env) {
  const body = filter(v, 'bandpass', 600, 0.8);
  body.frequency.setValueAtTime(600, t);
  body.frequency.exponentialRampToValueAtTime(2200, t + 0.35);
  body.frequency.exponentialRampToValueAtTime(800, t + SHEET_SEC);
  noise(v, t, SHEET_SEC, env).connect(body).connect(envelope(v, t, 0.32, 0.18, SHEET_SEC - 0.2)).connect(v.out);
  noise(v, t + 0.05, 0.6, env).connect(filter(v, 'highpass', 3800, 0.7)).connect(envelope(v, t + 0.05, 0.05, 0.12, 0.45)).connect(v.out);
}

// Carillon de fin (objet propre) : trois notes claires qui montent, timbre de lames métalliques.
const CHIME_NOTES = Object.freeze([[1046.5, 0], [1318.5, 0.12], [1568, 0.24]]);
const CHIME_PARTIALS = Object.freeze([[1, 1, 1.1], [2.76, 0.3, 0.45], [5.4, 0.12, 0.2]]);
function chime(v, t, env) {
  for (const [f0, at] of CHIME_NOTES) partials(v, t + at, env, f0, CHIME_PARTIALS, 0.1);
}

// Main levée : deux petites notes douces qui montent, discrètes (un client attend une décision).
function handRaise(v, t) {
  tone(v, t, 660, 'sine', 0.2).connect(envelope(v, t, 0.05, 0.01, 0.16)).connect(v.out);
  tone(v, t + 0.09, 880, 'sine', 0.24).connect(envelope(v, t + 0.09, 0.045, 0.01, 0.2)).connect(v.out);
}

// Borne de badge : un seul bip court et doux (l'écran passe au vert), assez bas pour ne pas lasser aux heures pleines.
function badgeBeep(v, t) {
  tone(v, t, 1180, 'sine', 0.12).connect(envelope(v, t, 0.06, 0.006, 0.09)).connect(v.out);
  tone(v, t, 2360, 'sine', 0.08).connect(envelope(v, t, 0.012, 0.004, 0.05)).connect(v.out);
}

const TOOLS = Object.freeze({ hit, tone, noise, filter, envelope });
export const RECIPES = Object.freeze({ step_rubber: stepRubber, step_parquet: stepParquet, click, bell, phone, till,
  phone_pickup: phonePickup, sheet_slide: sheetSlide, chime, hand_raise: handRaise, badge: badgeBeep, ...actionRecipes(TOOLS), ...cleanRecipes({ ...TOOLS, calm: calmBreath(TOOLS) }), ...introRecipes(TOOLS), ...trainRecipes(TOOLS), ...shopRecipes(TOOLS) });

// --- Boucles : jouées tant que le geste dure, arrêtées par la poignée ---
const RUB_LEVEL = 0.2;           // niveau du frottement à pleine intensité
const RUB_STROKE_HZ = 3.2;       // va-et-vient du chiffon
const RUB_FADE_SEC = 0.04;       // constante des fondus d'intensité et d'arrêt

// Frottement du chiffon : bruit en boucle filtré (tissu sur métal peint), modulé par le va-et-vient. Renvoie
// { set(intensité 0..1, instant), stop(instant) }.
function rubLoop(v, t, env) {
  const bed = v.source(v.ctx.createBufferSource());
  bed.buffer = env.noise; bed.loop = true;
  const amp = v.track(v.ctx.createGain());
  const level = (i) => RUB_LEVEL * i;
  amp.gain.value = SILENT;
  amp.gain.setValueAtTime(SILENT, t);
  amp.gain.linearRampToValueAtTime(level(env.intensity) * 0.6, t + 0.06);
  const stroke = v.source(v.ctx.createOscillator());
  stroke.type = 'sine'; stroke.frequency.value = RUB_STROKE_HZ;
  const depth = v.track(v.ctx.createGain());
  depth.gain.value = level(env.intensity) * 0.4;
  stroke.connect(depth).connect(amp.gain);
  bed.connect(filter(v, 'bandpass', 1800, 0.7)).connect(filter(v, 'lowpass', 4200, 0.5)).connect(amp).connect(v.out);
  bed.start(t); stroke.start(t);
  return {
    set(intensity, at) {
      amp.gain.setTargetAtTime(level(intensity) * 0.6, at, RUB_FADE_SEC);
      depth.gain.setTargetAtTime(level(intensity) * 0.4, at, RUB_FADE_SEC);
    },
    stop(at) {
      amp.gain.setTargetAtTime(0, at, RUB_FADE_SEC);
      depth.gain.setTargetAtTime(0, at, RUB_FADE_SEC);
      bed.stop(at + RUB_FADE_SEC * 5); stroke.stop(at + RUB_FADE_SEC * 5);
    },
  };
}

// Drap tiré : le souffle de sheetSlide, tenu tant que le tissu bouge ; l'intensité (vitesse réelle du tissu) règle le niveau
// et monte le timbre de 600 à 2 200 Hz. Même poignée que rubLoop.
const SHEET_LEVEL = 0.3; const SHEET_FADE_SEC = 0.05;
function sheetLoop(v, t, env) {
  const bed = v.source(v.ctx.createBufferSource()); bed.buffer = env.noise; bed.loop = true;
  const amp = v.track(v.ctx.createGain()); const hiss = v.track(v.ctx.createGain());
  const body = filter(v, 'bandpass', 600, 0.8);
  const pitch = (i) => 600 + 1600 * i; const level = (i) => SHEET_LEVEL * i ** 1.3;
  for (const g of [amp, hiss]) { g.gain.value = SILENT; g.gain.setValueAtTime(SILENT, t); }
  amp.gain.linearRampToValueAtTime(Math.max(SILENT, level(env.intensity)), t + 0.05); hiss.gain.linearRampToValueAtTime(Math.max(SILENT, level(env.intensity) * 0.16), t + 0.05);
  body.frequency.setValueAtTime(pitch(env.intensity), t);
  bed.connect(body).connect(amp).connect(v.out); bed.connect(filter(v, 'highpass', 3800, 0.7)).connect(hiss).connect(v.out);
  bed.start(t);
  const fade = (i, at) => { amp.gain.setTargetAtTime(level(i), at, SHEET_FADE_SEC); hiss.gain.setTargetAtTime(level(i) * 0.16, at, SHEET_FADE_SEC); };
  return {
    set(intensity, at) { fade(intensity, at); body.frequency.setTargetAtTime(pitch(intensity), at, SHEET_FADE_SEC); },
    stop(at) { fade(0, at); bed.stop(at + SHEET_FADE_SEC * 5); },
  };
}

export const LOOP_RECIPES = Object.freeze({ rub: rubLoop, sheet: sheetLoop, ...cleanLoops({ filter }), ...ambientLoops({ filter }), ...introLoops({ filter }), ...trainLoops() });
