// Sons de l'intro, à l'image près : les pas du joueur et des deux garçons, le souffle, les bruits écrits dans fp/intro.js (CUES), la rue qui
// s'étouffe. Ce qui vient de dehors passe par le filtre de la rue (fp/audio.js, muffle) ; le souffle du joueur, ses pas et le rideau, non.
import { CUES, breathAt, muffleAt } from '../../fp/intro.js';
import { LOOPS, SOUNDS } from '../../fp/audio.js';

const DOOR = Object.freeze({ x: 6, y: 0.05, z: 0 }); const FOOT_Y = 0.05; const MOUTH_Y = 1.55;
const STRIDE = 0.74; const QUIET = 0.15;                     // m : foulée des deux garçons ; m par seconde : en dessous, ils sont à l'arrêt
const WHISTLE = Object.freeze({ near: 1, behind: 0.6 });      // force des notes : dans la rue, puis à travers la vitre (elles percent, le filtre les effacerait)
const FULL = 8000; const LOW = 500; const INSIDE = 0.35;     // Hz ; part du fond de la rue qui reste derrière le rideau

export function createIntroSounds({ audio, settings }) {
  let street = null; let level = 1; let stride = 0; let gone = 0; let wait = 0.35; const walked = [0, 0];
  const place = (cue, scene) => { if (cue.at === 'door') return DOOR; if (cue.at === 'cap') return { x: scene.cap.x, y: FOOT_Y, z: scene.cap.z }; if (cue.who !== undefined) return { x: scene.two[cue.who].x, y: MOUTH_Y, z: scene.two[cue.who].z }; return null; };
  return {
    begin() { audio.muffle(FULL); street = audio.loop(LOOPS.OUTDOOR, { intensity: level, street: true }); },
    end() { street?.stop(); street = null; audio.muffle(); },
    // Pas du joueur, puis ceux des deux autres : même recette, même force. Renvoie le balancement de la tête (m).
    walk(scene, dt, { calm }) {
      stride += scene.speed * dt; const step = Math.floor(stride / scene.gait.step); if (step !== gone) { gone = step; const at = { x: scene.pose.x, y: FOOT_Y, z: scene.pose.z }; audio.play(scene.inside ? SOUNDS.STEP_PARQUET : SOUNDS.PAVE, { at }); }
      scene.two.forEach((p, i) => { if (p.speed < QUIET) return; const n = Math.floor(walked[i] / STRIDE); walked[i] += p.speed * dt; if (Math.floor(walked[i] / STRIDE) !== n) audio.play(SOUNDS.PAVE, { at: { x: p.x, y: FOOT_Y, z: p.z }, street: true }); });
      return settings().headBob && !calm ? Math.sin((stride / scene.gait.step) * Math.PI * 2) * scene.gait.rise * Math.min(1, scene.speed) : 0;
    },
    // Bruits passés entre deux instants.
    cues(from, to, scene) {
      for (const c of CUES) { if (!(c.t > from && c.t <= to)) continue; const whistle = c.sound === SOUNDS.WHISTLE; audio.play(c.sound, { at: place(c, scene), note: c.note ?? 0, gain: whistle ? (scene.inside ? WHISTLE.behind : WHISTLE.near) : c.gain ?? 1, street: c.who !== undefined && !scene.inside }); }
      const hz = muffleAt(to); audio.muffle(hz); const next = INSIDE + (1 - INSIDE) * (Math.log2(hz / LOW) / Math.log2(FULL / LOW)); if (Math.abs(next - level) > 0.02) { level = next; street?.set(level); }
    },
    // Le souffle suit le temps du joueur, pas l'horloge : il continue pendant qu'on attend son geste.
    breathe(t, dt) { const b = breathAt(t); if (!b) { wait = 0.1; return; } wait -= dt; if (wait > 0) return; wait = b.every; audio.play(SOUNDS.BREATH, { note: b.effort }); },
  };
}
