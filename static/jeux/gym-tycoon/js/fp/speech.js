// Les voix : une seule à la fois, au-dessus du reste, qui baisse un peu pendant qu'elle parle. Le texte est toujours à l'écran : voix coupées,
// fichier absent ou réseau tombé, l'appelant continue comme si elle avait fini. Contexte et sorties : fp/audio.js.
import { playTake } from './samples.js';

export const DUCK = 0.5;             // part du reste sous une voix (−6 dB)
const PATIENCE = 1.2;                // s : au-delà, on n'attend plus un fichier, le texte suffit
const GAP = 0.35;                    // s de silence entre deux répliques
const BEHIND_HZ = 1900;              // une voix derrière la vitre et le rideau : sourde, encore intelligible
const LEAD = 0.01; const NOOP = () => {};
export const voiceFile = (name) => `voix/${name}`;

// samples : fp/samples.js ; engine() : { ctx, into, place(position, options) } ou null tant que le son n'est pas débloqué ; duck(on) ; timers.
export function createSpeech({ samples, engine, duck = NOOP, timers = globalThis }) {
  let now = null; let on = true; let level = 1; let reading = 0;
  const audible = () => on && level > 0;
  function release(line) { if (now !== line) return; now = null; duck(false); }
  // La voix en cours se tait. fade : s ; net : sans attendre la fin du fondu.
  function hush(fade = 0.05) { reading += 1; const line = now; if (!line) return; now = null; line.cut = true; timers.clearTimeout(line.timer); line.take?.stop(fade); duck(false); }

  // Dit une réplique. at : d'où elle vient (null : dans l'oreille, sans direction) ; near : m, portée à pleine force ; behind : derrière la vitre.
  // onEnd : appelé une fois, quand elle finit d'elle-même ou ne peut pas être dite ; jamais si on l'a coupée. → { active, duration, move(position), stop() }
  function say(name, { at = null, near = 2.5, behind = false, gain = 1, wait = PATIENCE, onStart = NOOP, onEnd = NOOP, keep = false } = {}) {
    if (!keep) hush(); const line = { cut: false, take: null, timer: null, duration: 0 }; const file = voiceFile(name);
    const finish = () => { if (line.cut) return; line.cut = true; timers.clearTimeout(line.timer); release(line); onEnd(); };
    const api = { get active() { return now === line; }, get duration() { return line.duration; }, move: (p) => line.move?.(p), stop: () => { if (now === line) hush(); } };
    now = line; if (!audible() || !engine()) { line.timer = timers.setTimeout(finish, 0); return api; }
    function start(buffer) {
      if (line.cut || line.take) return; const e = engine(); if (!buffer || !e || !audible()) { finish(); return; } timers.clearTimeout(line.timer);
      const { ctx } = e; let out = at ? e.place(at, { near }) : { out: e.into, nodes: [] }; line.move = out.move;
      if (behind) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = BEHIND_HZ; f.connect(out.out); out = { out: f, nodes: [...out.nodes, f] }; }
      duck(true); line.duration = buffer.duration; line.take = playTake(ctx, buffer, out.out, ctx.currentTime + LEAD, { gain, onDone: () => { for (const n of out.nodes) n.disconnect(); finish(); } }); onStart(line.duration);
    }
    const ready = samples.get(file); if (ready) start(ready); else { line.timer = timers.setTimeout(finish, wait * 1000); samples.load(file).then(start); }
    return api;
  }

  // Une suite de répliques : chacune attend la fin de la précédente et un court silence. lead : s avant la première. onLine(rang) à chacune, onEnd à la fin ; hush() arrête tout.
  function recite(names, { gap = GAP, lead = 0, onLine = NOOP, onEnd = NOOP, ...how } = {}) {
    hush(); const mine = reading; samples.preload(audible() && engine() ? names.map(voiceFile) : []);
    const next = (i) => { if (mine !== reading) return; if (i >= names.length || !audible()) { onEnd(); return; } say(names[i], { ...how, keep: true, onStart: () => onLine(i), onEnd: () => { if (mine === reading) timers.setTimeout(() => next(i + 1), i + 1 < names.length ? gap * 1000 : 0); } }); };
    if (lead > 0 && names.length && audible()) timers.setTimeout(() => next(0), lead * 1000); else next(0);
  }
  return {
    say, recite, hush,
    get speaking() { return now !== null; }, get on() { return audible(); }, get level() { return level; },
    // Lit d'avance des répliques ; rend leur mémoire.
    preload: (names) => { if (audible()) samples.preload(names.map(voiceFile)); }, forget: (names) => samples.forget(names.map(voiceFile)),
    // Réglages : volume des voix (0 à 1) et voix coupées.
    set({ on: wanted = on, volume = level }) { on = Boolean(wanted); level = Math.min(1, Math.max(0, volume)); if (!audible()) hush(); },
  };
}
