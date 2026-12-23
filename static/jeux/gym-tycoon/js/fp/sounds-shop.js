// Sons de la boutique, des livraisons et du saut, synthétisés en WebAudio avec les outils de fp/sounds.js : ils servent de repli tant que le vrai
// bruit (assets/sons, voir fp/samples.js) n'est pas arrivé, ou s'il manque. Courts, sobres, sans bip d'arcade.
const VAN = Object.freeze({ sec: 3.4, idle: 46, low: 27, gas: 0.62 });      // s, Hz : la camionnette ralentit, puis le moteur se coupe
const AIR_MAX = 0.98;                                                       // s : le tampon de bruit dure une seconde

export function shopRecipes({ hit, tone, noise, filter, envelope }) {
  const drop = (v, t, from, to, sec, peak) => { const o = tone(v, t, from, 'sine', sec + 0.03); o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + sec); o.connect(envelope(v, t, peak, 0.003, sec)).connect(v.out); };
  const slide = (v, t, env, { from, to, q, peak, sec, attack = 0.03 }) => { const f = filter(v, 'bandpass', from, q); f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + sec); noise(v, t, Math.min(AIR_MAX, sec), env).connect(f).connect(envelope(v, t, peak, attack, Math.max(0.02, sec - attack - 0.02))).connect(v.out); };
  // Appel du saut : la semelle pousse sur le caoutchouc. Réception : deux pieds, plus sourds et plus lourds qu'un pas.
  function jump(v, t, env) { hit(v, t, env, { type: 'bandpass', freq: 620, q: 0.7, peak: 0.34, attack: 0.012, decay: 0.09 }); drop(v, t, 88, 60, 0.09, 0.2); }
  function land(v, t, env) { drop(v, t, 74, 40, 0.13, 0.42); hit(v, t, env, { type: 'lowpass', freq: 460, q: 0.7, peak: 0.52, attack: 0.003, decay: 0.11 }); hit(v, t + 0.045, env, { type: 'lowpass', freq: 380, q: 0.7, peak: 0.3, attack: 0.004, decay: 0.1 }); }
  // Tiroir de la caisse : le verrou lâche, le tiroir glisse et arrive en butée, les pièces bougent.
  function drawer(v, t, env) {
    hit(v, t, env, { type: 'bandpass', freq: 2100, q: 1.4, peak: 0.26, attack: 0.001, decay: 0.03 }); slide(v, t + 0.04, env, { from: 1100, to: 520, q: 0.9, peak: 0.16, sec: 0.3 }); drop(v, t + 0.32, 130, 74, 0.09, 0.26);
    for (const [at, hz] of [[0.33, 4300], [0.37, 5600], [0.42, 4900]]) tone(v, t + at, hz * (0.98 + env.random() * 0.04), 'sine', 0.14).connect(envelope(v, t + at, 0.03, 0.001, 0.11)).connect(v.out);
  }
  // Camionnette : le moteur descend au ralenti, tient, puis se coupe.
  function van(v, t, env) {
    const amp = v.track(v.ctx.createGain()); amp.gain.value = 0.0001; amp.gain.setValueAtTime(0.0001, t); amp.gain.linearRampToValueAtTime(0.34, t + 0.9); amp.gain.setValueAtTime(0.34, t + VAN.sec - 0.35); amp.gain.linearRampToValueAtTime(0.0001, t + VAN.sec);
    const muffler = filter(v, 'lowpass', 240, 0.8); muffler.connect(amp).connect(v.out);
    for (const [k, type] of [[1, 'sawtooth'], [1.5, 'triangle']]) { const o = tone(v, t, VAN.idle * 1.9 * k, type, VAN.sec + 0.05); o.frequency.setValueAtTime(VAN.idle * 1.9 * k, t); o.frequency.exponentialRampToValueAtTime(VAN.idle * k, t + 1.7); o.frequency.setValueAtTime(VAN.idle * k, t + VAN.sec - 0.35); o.frequency.exponentialRampToValueAtTime(VAN.low * k, t + VAN.sec); o.connect(muffler); }
    slide(v, t + 0.6, env, { from: 900, to: 420, q: 0.6, peak: 0.07 * VAN.gas, sec: 0.95, attack: 0.3 }); hit(v, t + VAN.sec - 0.05, env, { type: 'lowpass', freq: 300, q: 0.7, peak: 0.2, attack: 0.01, decay: 0.12 });
  }
  // Porte coulissante : le roulement, puis la butée.
  function vanDoor(v, t, env) { hit(v, t, env, { type: 'bandpass', freq: 1300, q: 1.2, peak: 0.2, attack: 0.001, decay: 0.04 }); slide(v, t + 0.06, env, { from: 340, to: 760, q: 0.7, peak: 0.3, sec: 0.85, attack: 0.12 }); drop(v, t + 0.88, 118, 58, 0.14, 0.42); hit(v, t + 0.88, env, { type: 'lowpass', freq: 900, q: 0.7, peak: 0.34, attack: 0.002, decay: 0.09 }); }
  // Carton posé : le fond touche le sol, l'air s'en va dessous.
  function parcel(v, t, env) { drop(v, t, 108, 58, 0.12, 0.34); hit(v, t, env, { type: 'lowpass', freq: 640, q: 0.7, peak: 0.42, attack: 0.003, decay: 0.08 }); slide(v, t + 0.03, env, { from: 1500, to: 800, q: 0.7, peak: 0.07, sec: 0.2, attack: 0.02 }); }
  // Combiné reposé sur son socle.
  function hangup(v, t, env) { hit(v, t, env, { type: 'bandpass', freq: 1400, q: 1.2, peak: 0.26, attack: 0.001, decay: 0.04 }); drop(v, t, 150, 82, 0.07, 0.2); hit(v, t + 0.07, env, { type: 'bandpass', freq: 2300, q: 1.4, peak: 0.1, attack: 0.001, decay: 0.02 }); }
  // Page de papier qui tourne.
  function page(v, t, env) { slide(v, t, env, { from: 1800, to: 4200, q: 0.6, peak: 0.13, sec: 0.34, attack: 0.09 }); hit(v, t + 0.33, env, { type: 'highpass', freq: 2600, q: 0.7, peak: 0.07, attack: 0.006, decay: 0.07 }); }
  return { jump, land, drawer, van, van_door: vanDoor, parcel, phone_hangup: hangup, page };
}
