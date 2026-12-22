// Sons des actions qui ne disent plus rien à l'écran (C5) : courant, rideau, eau, porte, chiffon, papier, choc, refus, étape
// finie. Synthétisés en WebAudio avec les outils de fp/sounds.js (aucun fichier). Courts et sobres, sans bip d'arcade.

const POWER_FLICKERS = Object.freeze([0.02, 0.3]);      // le néon bat deux fois (comme la lumière de la salle), puis tient
const NEON_HZ = 100;                                     // bourdonnement d'un ballast, 50 Hz redressé
const SHUTTER_SEC = 1.1;
const SLAT_SEC = 0.075;                                  // une lame du rideau passe
const WATER_SEC = 0.9;

export function actionRecipes({ hit, tone, noise, filter, envelope }) {
  // Souffle filtré qui glisse d'une fréquence à l'autre.
  function sweep(v, t, env, { type, from, to, q, peak, attack, sec }) {
    const f = filter(v, type, from, q);
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + sec);
    noise(v, t, sec, env).connect(f).connect(envelope(v, t, peak, attack, sec - attack)).connect(v.out);
  }

  // Disjoncteur : claquement franc du levier, puis le néon qui bat et bourdonne un instant.
  function power(v, t, env) {
    hit(v, t, env, { type: 'bandpass', freq: 1500, q: 1.1, peak: 0.5, attack: 0.001, decay: 0.04 });
    tone(v, t, 110, 'triangle', 0.1).connect(envelope(v, t, 0.3, 0.002, 0.08)).connect(v.out);
    for (const at of POWER_FLICKERS) hit(v, t + 0.12 + at, env, { type: 'highpass', freq: 5200, q: 0.8, peak: 0.08, attack: 0.001, decay: 0.03 });
    tone(v, t + 0.45, NEON_HZ, 'sawtooth', 0.7).connect(filter(v, 'lowpass', 420, 0.8)).connect(envelope(v, t + 0.45, 0.05, 0.05, 0.6)).connect(v.out);
  }
  // Rideau métallique : roulement grave et lames qui claquent.
  function shutter(v, t, env) {
    sweep(v, t, env, { type: 'bandpass', from: 260, to: 520, q: 0.8, peak: 0.3, attack: 0.12, sec: SHUTTER_SEC });
    for (let at = 0.05; at < SHUTTER_SEC - 0.1; at += SLAT_SEC) hit(v, t + at, env, { type: 'bandpass', freq: 1900 + env.random() * 700, q: 2, peak: 0.07, attack: 0.001, decay: 0.03 });
  }
  // Arrivée d'eau : quart de tour de la vanne, puis un filet qui s'installe.
  function water(v, t, env) {
    hit(v, t, env, { type: 'bandpass', freq: 900, q: 2, peak: 0.2, attack: 0.004, decay: 0.07 });
    sweep(v, t + 0.08, env, { type: 'bandpass', from: 700, to: 2400, q: 0.7, peak: 0.16, attack: 0.25, sec: WATER_SEC });
  }
  // Porte de cabine : battant léger, puis loquet.
  function door(v, t, env) {
    tone(v, t, 150, 'triangle', 0.12).connect(envelope(v, t, 0.26, 0.003, 0.09)).connect(v.out);
    hit(v, t, env, { type: 'lowpass', freq: 700, q: 0.7, peak: 0.3, attack: 0.002, decay: 0.07 });
    hit(v, t + 0.17, env, { type: 'bandpass', freq: 2600, q: 1.6, peak: 0.14, attack: 0.001, decay: 0.02 });
  }
  // Deux allers-retours de chiffon.
  function scrub(v, t, env) {
    [[1500, 2300], [2200, 1500], [1500, 2400]].forEach(([from, to], i) => sweep(v, t + i * 0.13, env, { type: 'bandpass', from, to, q: 0.8, peak: 0.16, attack: 0.04, sec: 0.16 }));
  }
  // Feuille posée contre un mur : froissement bref, puis la paume.
  function paper(v, t, env) {
    sweep(v, t, env, { type: 'highpass', from: 2600, to: 4200, q: 0.7, peak: 0.12, attack: 0.02, sec: 0.18 });
    hit(v, t + 0.17, env, { type: 'lowpass', freq: 500, q: 0.7, peak: 0.22, attack: 0.003, decay: 0.06 });
  }
  // Machine posée : choc sourd dans le sol.
  function thud(v, t, env) {
    const o = tone(v, t, 95, 'sine', 0.22);
    o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
    o.connect(envelope(v, t, 0.5, 0.004, 0.18)).connect(v.out);
    hit(v, t, env, { type: 'lowpass', freq: 420, q: 0.7, peak: 0.42, attack: 0.003, decay: 0.09 });
  }
  // Refus : deux coups graves et courts.
  function refuse(v, t, env) {
    for (const at of [0, 0.075]) {
      tone(v, t + at, 165, 'triangle', 0.06).connect(envelope(v, t + at, 0.2, 0.003, 0.045)).connect(v.out);
      hit(v, t + at, env, { type: 'lowpass', freq: 360, q: 0.7, peak: 0.16, attack: 0.002, decay: 0.03 });
    }
  }
  // Étape finie : un disque glisse sur la barre (choc métallique doux), deux notes qui montent.
  function stepDone(v, t, env) {
    hit(v, t, env, { type: 'bandpass', freq: 1250, q: 3, peak: 0.12, attack: 0.001, decay: 0.05 });
    tone(v, t, 659.3, 'sine', 0.2).connect(envelope(v, t, 0.09, 0.006, 0.16)).connect(v.out);
    tone(v, t + 0.09, 880, 'sine', 0.26).connect(envelope(v, t + 0.09, 0.09, 0.006, 0.22)).connect(v.out);
  }
  return { power, shutter, shutter_down: shutter, water, door, scrub, paper, thud, refuse, step_done: stepDone };
}
