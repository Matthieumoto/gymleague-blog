// Fond sonore de la salle, très bas, synthétisé en WebAudio (aucun fichier) : la rue étouffée par la vitrine, et le ronron des néons une fois le
// courant rétabli. Il se remarque quand il manque, pas quand il est là : toujours loin sous les pas et les outils.
const SILENT = 0.0001; const FADE_SEC = 0.5;      // s : le fond ne change jamais d'un coup
const STREET = Object.freeze({ level: 0.028, slow: [0.37, 0.61], low: 240, body: 520, breath: 0.07, deep: 0.35 });      // le même bruit lu à deux vitesses : la boucle ne s'entend pas
const NEON = Object.freeze({ level: 0.0028, hum: [[100, 1], [200, 0.55], [300, 0.22], [500, 0.08]] });                       // Hz (secteur redressé), part

export function ambientLoops({ filter }) {
  const gain = (v, t) => { const g = v.track(v.ctx.createGain()); g.gain.value = SILENT; g.gain.setValueAtTime(SILENT, t); return g; };
  // Poignée commune : set(intensité 0..1, instant), stop(instant).
  const handle = (amp, level, sources) => ({
    set(i, at) { amp.gain.setTargetAtTime(Math.max(SILENT, level * i), at, FADE_SEC); },
    stop(at) { amp.gain.setTargetAtTime(SILENT, at, FADE_SEC / 4); for (const s of sources) s.stop(at + FADE_SEC); },
  });
  function street(v, t, env) {
    const amp = gain(v, t); amp.gain.setTargetAtTime(Math.max(SILENT, STREET.level * env.intensity), t, FADE_SEC); const swell = v.track(v.ctx.createGain()); swell.gain.value = 1 - STREET.deep; swell.connect(amp).connect(v.out);
    const beds = STREET.slow.map((rate, i) => { const b = v.source(v.ctx.createBufferSource()); b.buffer = env.noise; b.loop = true; b.playbackRate.value = rate; const part = v.track(v.ctx.createGain()); part.gain.value = i ? 0.35 : 1; b.connect(filter(v, 'lowpass', i ? STREET.body : STREET.low, 0.5)).connect(part).connect(swell); return b; });
    const breath = v.source(v.ctx.createOscillator()); breath.type = 'sine'; breath.frequency.value = STREET.breath; const depth = v.track(v.ctx.createGain()); depth.gain.value = STREET.deep; breath.connect(depth).connect(swell.gain);
    for (const s of [...beds, breath]) s.start(t); return handle(amp, STREET.level, [...beds, breath]);
  }
  function neon(v, t, env) {
    const amp = gain(v, t); amp.gain.setTargetAtTime(Math.max(SILENT, NEON.level * env.intensity), t, FADE_SEC); amp.connect(v.out);
    const hum = NEON.hum.map(([hz, part]) => { const o = v.source(v.ctx.createOscillator()); o.type = 'sine'; o.frequency.value = hz; const g = v.track(v.ctx.createGain()); g.gain.value = part; o.connect(g).connect(amp); o.start(t); return o; });
    return handle(amp, NEON.level, hum);
  }
  return { street, neon };
}
