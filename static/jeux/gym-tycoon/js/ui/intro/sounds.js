// Sons de l'intro, à l'image près : les voix, les pas du joueur et des deux garçons, le souffle, les bruits écrits dans fp/intro.js (CUES), la rue
// qui s'étouffe. De vrais bruits et de vraies voix (fp/samples.js, fp/speech.js) ; un fichier manque : le bruit synthétisé prend sa place, et la
// phrase reste écrite. Ce qui vient de dehors passe par le filtre de la rue (fp/audio.js, muffle) ; le souffle du joueur, ses pas et le rideau, non.
import { CUES, bedsAt, breathAt, fallAt, holdsBreath, muffleAt, nextLine } from '../../fp/intro.js';
import { LINES, VOICES } from '../../data/intro.js';
import { LOOPS, SOUNDS } from '../../fp/audio.js';
import { BEDS, INTRO_SOUNDS, TAKES } from '../../fp/samples.js';

const DOOR = Object.freeze({ x: 6, y: 0.05, z: 0 }); const FOOT_Y = 0.05; const MOUTH_Y = 1.55;
const STRIDE = 0.74; const QUIET = 0.15; const RUNS = 1.7;      // m : foulée des deux garçons ; m par seconde : en dessous, ils sont à l'arrêt ; au-dessus, ils courent
const WHISTLE = Object.freeze({ near: 1, behind: 0.42 });      // force des notes : dans la rue, puis à travers la vitre (elles percent, le filtre les effacerait)
const FULL = 8000; const LOW = 500; const INSIDE = 0.35;     // Hz ; part du fond de la rue qui reste derrière le rideau
const LEVEL = Object.freeze({ night: 0.9, hushed: 0.6, still: 0.32 });      // niveau des fonds enregistrés quand leur courbe vaut 1
const STEPS = Object.freeze({ mine: 0.75, theirs: 0.7, run: 0.62, near: 1.5, behind: 3.2 });      // force des pas ; run : part gardée à la course ; m : portée des leurs dehors, puis à travers la vitre
const VOICE = Object.freeze({ near: 2.5, far: 6 });      // m : portée des voix des garçons, tout près puis de loin
const LIFT = Object.freeze({ 'intro-10-autre': 1.5, 'intro-12-un': 1.5, 'intro-17-un': 0.85, 'intro-18-autre': 1.7 });      // voix enregistrées plus bas, ou dites de plus loin (mesuré sur le mixage)
const PATIENCE = 2.5;                // s : au-delà, une voix ne retient plus l'intro
const FIRST = Object.freeze({ voices: ['intro-01-louise', VOICES.skipped], sounds: [BEDS.NIGHT, TAKES.pave.file] });
const SPOKEN = Object.freeze(LINES.filter((l) => l.voice)); const SPEAKERS = Object.freeze({ un: 0, autre: 1 });
const NAMES = Object.freeze([SOUNDS.PAVE, SOUNDS.BREATH, SOUNDS.THUD, SOUNDS.SOLE, SOUNDS.SHUTTER_DOWN]);

export function createIntroSounds({ audio, settings }) {
  const { speech, samples } = audio; const beds = {}; let on = false; let street = null; let level = 1; let stride = 0; let gone = 0; let wait = 0.35; let steps = 0; let breaths = 0; let rolling = false; let late = 0; let spoken = null; let line = null; const walked = [0, 0];
  const place = (cue, scene) => { if (cue.at === 'door') return DOOR; if (cue.at === 'cap') return { x: scene.cap.x, y: FOOT_Y, z: scene.cap.z }; if (cue.who !== undefined) return mouth(scene, cue.who); return null; };
  const mouth = (scene, i) => ({ x: scene.two[i].x, y: MOUTH_Y, z: scene.two[i].z });
  const has = (take) => Boolean(samples?.get(TAKES[take].file)); const speaking = () => Boolean(line?.active);

  // Fonds. Le vrai bruit de la rue remplace le fond synthétisé dès qu'il est lu, même en route.
  function bed(name, file, value, out = {}) { beds[name] ??= audio.bed?.(file, out) ?? null; beds[name]?.set(value * LEVEL[name]); return Boolean(beds[name]); }
  function backs(t) {
    const v = bedsAt(t); if (bed('night', BEDS.NIGHT, v.night, { street: true })) { street?.stop(); street = null; } if (t > 45) { bed('hushed', BEDS.HUSHED, v.hushed); bed('still', BEDS.STILL, v.still); }
    const hz = muffleAt(t); audio.muffle(hz); if (!street) return; const next = INSIDE + (1 - INSIDE) * (Math.log2(hz / LOW) / Math.log2(FULL / LOW)); if (Math.abs(next - level) > 0.02) { level = next; street.set(level); }
  }
  // Le rideau s'entend tant qu'il descend : lâché, il se tait ; repris, le bruit repart d'où il en est.
  function shutter(from, to) {
    const start = has('shutter_down') ? fallAt(to) : null; if (rolling && (start === null || to === from)) { rolling = false; if (start !== null) audio.cut(SOUNDS.SHUTTER_DOWN, 0.12); return; }
    if (!rolling && start !== null && to > from) { rolling = true; audio.play(SOUNDS.SHUTTER_DOWN, { from: start }); }
  }
  function step(at, runs, { gain, ...how }) { steps += 1; audio.play(SOUNDS.PAVE, { at, take: runs ? 'dash' : 'pave', part: steps, rate: 0.96 + (steps % 3) * 0.04, gain: runs ? gain * STEPS.run : gain, ...how }); }
  return {
    // Lus d'avance : le début pendant l'avertissement, le reste dès que l'intro commence.
    prepare(all = false) { speech?.preload(all ? [...new Set([...FIRST.voices, ...SPOKEN.map((l) => l.voice)])] : FIRST.voices); samples?.preload(all ? INTRO_SOUNDS : FIRST.sounds); },
    begin() { on = true; audio.muffle(FULL); if (!samples?.get(BEDS.NIGHT)) street = audio.loop(LOOPS.OUTDOOR, { intensity: level, street: true }); },
    // soft : l'intro finit d'elle-même, le fond s'en va doucement ; sinon tout se coupe net, voix comprise.
    end(soft = false) {
      speech?.hush(0.02); line = null; if (on) { on = false; street?.stop(); street = null; for (const [name, b] of Object.entries(beds)) { b?.stop(soft ? 1.2 : 0.03); delete beds[name]; } if (!soft) for (const n of NAMES) audio.cut?.(n, 0.02); audio.muffle(); }
    },
    // L'intro est finie : sa mémoire est rendue.
    forget() { samples?.forget(INTRO_SOUNDS.filter((f) => f !== TAKES.shutter_down.file)); speech?.forget([VOICES.skipped, ...SPOKEN.map((l) => l.voice)]); },
    // Pas du joueur, puis ceux des deux autres. Renvoie le balancement de la tête (m).
    walk(scene, dt, { calm }) {
      stride += scene.speed * dt; const n = Math.floor(stride / scene.gait.step); if (n !== gone) { gone = n; const at = { x: scene.pose.x, y: FOOT_Y, z: scene.pose.z }; if (scene.inside) audio.play(SOUNDS.STEP_PARQUET, { at }); else step(at, scene.speed > RUNS, { gain: STEPS.mine }); }
      scene.two.forEach((p, i) => { if (p.speed < QUIET) return; const k = Math.floor(walked[i] / STRIDE); walked[i] += p.speed * dt; if (Math.floor(walked[i] / STRIDE) !== k) step({ x: p.x, y: FOOT_Y, z: p.z }, p.speed > RUNS, { gain: STEPS.theirs, near: scene.inside ? STEPS.behind : STEPS.near, street: true }); });
      return settings().headBob && !calm ? Math.sin((stride / scene.gait.step) * Math.PI * 2) * scene.gait.rise * Math.min(1, scene.speed) : 0;
    },
    // Voix et bruits passés entre deux instants.
    cues(from, to, scene) {
      for (const l of SPOKEN) if (l.t > from && l.t <= to && speech) {
        const i = SPEAKERS[l.who]; spoken = l; line = speech.say(l.voice, i === undefined ? { wait: 0.6 } : { at: mouth(scene, i), near: scene.speed > RUNS || scene.inside ? VOICE.far : VOICE.near, behind: scene.inside, gain: LIFT[l.voice] ?? 1, wait: 0.6 });
      }
      if (speaking() && SPEAKERS[spoken.who] !== undefined) line.move?.(mouth(scene, SPEAKERS[spoken.who]));
      for (const c of CUES) {
        if (!(c.t > from && c.t <= to) || (c.under && has(c.under)) || (c.sound === SOUNDS.SHUTTER_DOWN && has('shutter_down'))) continue; const whistle = c.sound === SOUNDS.WHISTLE;
        audio.play(c.sound, { at: place(c, scene), note: c.note ?? 0, gain: whistle ? (scene.inside ? WHISTLE.behind : WHISTLE.near) : c.gain ?? 1, street: c.who !== undefined && !scene.inside, ...(c.take ? { take: c.take, part: 0 } : {}) });
      }
      shutter(from, to); backs(to);
    },
    // Le souffle suit le temps du joueur, pas l'horloge : il continue pendant qu'on attend son geste. Il le retient deux fois.
    breathe(t, dt) {
      const b = breathAt(t); if (!b) { wait = 0.1; return; } wait -= dt; if (wait > 0 || holdsBreath(t)) return; wait = b.every; breaths += 1; const real = has('breath');
      audio.play(SOUNDS.BREATH, real ? { note: b.effort, part: breaths, gain: 0.25 + 0.75 * b.effort, rate: 0.84 + 0.18 * b.effort } : { note: b.effort });
    },
    // Tant qu'une voix parle, le texte suivant attend (s de l'intro à ne pas dépasser), un temps raisonnable.
    until(t, dt) { if (!speaking()) { late = 0; return Infinity; } const next = nextLine(t); if (t + dt < next) return Infinity; late += dt; return late > PATIENCE ? Infinity : next - 1e-4; },
    // Texte à montrer : celui de l'heure, ou celui que la voix n'a pas fini de dire.
    caption: (now) => now ?? (speaking() ? spoken : null),
    // Dit une phrase hors de l'intro (elle a été passée).
    tell(name) { line = speech?.say(name) ?? null; }, get speaking() { return speaking(); },
  };
}
