// S'entraîner, câblé pour app.js : une machine visée, le corps s'y installe (ui/liftbody.js), le joueur choisit sa charge et la touche tenue lance la
// première répétition. Le rythme : fp/rhythm.js ; l'écran : fp/trainview.js ; les règles : Game (sim/training.js). Rien n'est décidé ici, rien n'est
// sauvegardé. Une série finie, le joueur reste en place : la même touche en relance une. Un client qui veut la machine passe avant.
import { REST, STAGES, cueOf, poseTime, ringOf, stepRhythm } from '../fp/rhythm.js';
import { liftOf } from '../fp/herolift.js';
import { RUN_RATE, STILL, readingOf, stepGauge } from '../fp/gauges.js';
import { LOOPS, SOUNDS } from '../fp/audio.js';
import { SET_UI } from '../data/train-text.js';
import { BODY_STEPS } from '../data/reputation.js';
import { fmt } from '../data/texts.js';
import { qualityOf } from '../sim/training.js';
import { skillOf } from '../sim/aims.js';

const GLIDE_SEC = 0.6;                // s : s'installer, se relever
const EARLY = 0.55;                   // part du glissement après laquelle la première répétition peut partir
const CHECK_SEC = 0.25;               // s entre deux lectures de la machine (un client arrive ?)
const REST_SEC = 0.9;                 // s après une série : l'appui de trop n'en lance pas une autre
const LINGER_SEC = 3;                 // s : le bilan reste lisible une fois debout
const WARM = 4;                       // instruments à préparer, un par image
const LEARN = 3;                      // séries pendant lesquelles l'anneau dit aussi « Maintiens » et « Relâche »
const LOOK = Object.freeze({ yaw: 0.95, up: 0.55, down: 0.6, rad: 0.0016 });      // regard libre pendant la série : bornes et radians par pixel
const NOTE = Object.freeze({ from: 3, soft: 2, tight: 7 });      // rang de la première note juste, de celle d'un « presque », et de ce qu'ajoute une zone étroite réussie
const PACE = Object.freeze({ idle: 0.4, breathe: 0.12, ease: 2.4, least: 0.72, most: 1.35 });      // allure au cardio : avant la série, en plus sur l'inspiration, 1/s, bornes
const FEET = Object.freeze(['treadmill', 'carry_lane']);
const STACKED = Object.freeze(['pec_fly', 'lat_pulldown', 'leg_curl', 'bench', 'cable_station', 'incline_bench']);      // la fonte se pose en haut de la répétition
const HOME = Object.freeze({ x: 0, y: 0, size: 1 });      // le rond au milieu : première répétition, série sans rythme, animations réduites
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// shell : fpshell.js ; fp : fpview.js ; still() : animations réduites ; held() : la touche d'action est tenue ; drop() : elle est lâchée pour le reste du jeu ; onEnd(bilan) : une série vient de finir.
export function createTrainControl({ game, renderer, shell, fp, still = () => false, held = () => false, drop = () => {}, onEnd = () => {}, view, doc = globalThis.document }) {
  const { hud, audio } = shell; let job = null; let seenAt = { id: null, at: -1, ok: false }; let clock = 0; let lingering = 0; const picks = new Map();
  const keys = () => shell.settings.keys; const steady = () => Boolean(shell.settings.steady); const loadOf = (id) => job.info.loads.find((l) => l.id === id);

  // --- Avant la série : la machine, la charge ---
  function paintPick() { const { info } = job; view.choose({ name: info.name, machine: info.machine, loads: info.loads, load: job.load, dose: info.fatigue.text, doseId: info.fatigue.id }); }
  function choose(step) {
    const list = job.info.loads; const i = clamp(list.findIndex((l) => l.id === job.load) + step, 0, list.length - 1); if (list[i].id === job.load) return; job.load = list[i].id; picks.set(job.def, job.load); audio.play(SOUNDS.CLICK); setZone(); paintPick();
  }
  // La zone de la répétition i (sim/aims.js) : elle change de place et de taille dès que la précédente est jugée, le temps de la poussée pour la voir.
  // Série « sans rythme » : la touche fait tout, rien ne bouge.
  function aimAt(i) {
    const load = loadOf(job.load); const flat = { tempo: job.info.tempo, window: load.window, span: undefined, tight: false, spot: HOME }; const aim = steady() ? flat : load.aims[Math.min(i, load.aims.length - 1)];
    job.aim = aim; view.place(still() || i === 0 ? HOME : aim.spot); job.zone = { ...ringOf(aim), key: [aim.tempo.down, aim.window.juste, aim.window.presque, aim.span].join('/') };
  }
  const setZone = () => aimAt(0);
  function begin(itemId) {
    if (job || renderer.view !== 'fp') return { ok: false, message: '' }; const info = game.trainView(itemId); if (!info.ok) return { ok: false, code: info.code, message: info.message };
    const item = game.state.items.find((i) => i.id === itemId); const { body } = fp; const from = { x: body.x, y: fp.eye.y, z: body.z, yaw: body.yaw, pitch: body.pitch }; renderer.tool?.set(null); hud.setTool(null); hud.clearFlash();
    const sit = () => renderer.lift?.start({ def: info.def, itemId, item, from }) !== false; lingering = 0;
    job = { itemId, def: info.def, info, load: picks.get(info.def) ?? info.load, phase: 'pick', k: 0, from, look: { yaw: 0, pitch: 0 }, beat: { ...REST, armed: false }, turn: 0, rate: 0, checked: 0, cool: 0, warm: 0, music: null, gauge: STILL, before: null, end: null, leaving: false, sit, seated: sit(), cardio: info.kind === 'cardio', aim: null, mark: 0, zone: null };
    setZone(); view.clearDots(); view.result(null); paintPick(); view.dial(true); view.show(true); doc.body.classList.add('training'); if (STACKED.includes(job.def)) audio.play(SOUNDS.CLOTH, { gain: 0.6 }); return { ok: true, message: '' };
  }
  // Se lever : la série en cours s'arrête, ce qui est fait compte. told : phrase à dire.
  function leave(told = null) {
    if (!job || job.leaving) return; if (game.currentSet()) finish(game.endSet('left')); job.leaving = true; drop(); job.beat = job.beat.stage === STAGES.DOWN ? voided(job.beat) : job.beat; quiet();
    view.dial(false); view.choose(null); if (job.end) lingering = LINGER_SEC; else view.show(false); doc.body.classList.remove('training'); if (told) hud.flash(told);
  }
  const voided = (s) => Object.freeze({ ...s, stage: STAGES.UP, at: 0, from: s.lift, long: 0.8, counted: false, armed: false });
  function quiet() { job.music?.stop(); job.music = null; }

  // --- La série ---
  function launch() {
    const r = game.startSet(job.itemId, { load: job.load, assist: steady() }); if (!r.ok) { leave(r.message); return false; }
    job.phase = 'set'; job.end = null; job.before = game.body(); view.result(null); view.choose(null); view.clearDots(); job.music = audio.loop(LOOPS.SET_MUSIC, { intensity: 0 }); return true;
  }
  function judge(offset) {
    const { tight, window } = job.aim; const r = game.rep(steady() ? 1 : qualityOf(offset, window)); if (!r.ok) return; const { verdict, layer, streak, index } = r; const feat = tight && verdict === 'juste'; view.beat({ index, verdict, layer, feat, streak }); job.music?.set(layer / 4);
    if (verdict === 'juste') { audio.play(SOUNDS.NOTE, { note: NOTE.from + streak }); if (feat) audio.play(SOUNDS.NOTE, { note: NOTE.from + streak + NOTE.tight, gain: 0.45 }); } else if (verdict === 'presque') audio.play(SOUNDS.NOTE, { note: NOTE.soft, gain: 0.35 });
    audio.play(SOUNDS.BREATH, { note: 0.45, gain: 0.3 }); if (r.end) finish(r.end); else aimAt(index);
  }
  function news(end) {
    const list = []; if (end.palier) list.push({ kind: 'big', text: fmt(SET_UI.step, { title: BODY_STEPS[end.palier - 1].title }) }); if (end.record) list.push({ kind: end.record.first ? 'seen' : 'big', text: fmt(end.record.first ? SET_UI.recordFirst : SET_UI.record, { charge: end.record.text }) });
    const skill = skillOf(game.body().series); if (!steady() && skill > skillOf(job.before?.series)) list.push({ kind: 'big', text: SET_UI.skill[skill - 1] });
    if (end.reputation > 0) list.push({ kind: 'seen', text: fmt(SET_UI.more, { name: end.palier ? 'Réputation' : SET_UI.seen, n: end.reputation }) }); return list;
  }
  // Le chemin vers le prochain palier du corps, avant et après la série : c'est lui qui bouge sous les yeux, bien plus que des forces sur cent.
  const ahead = (body) => body.next && { label: fmt(SET_UI.next, { title: body.next.title }), from: job.before?.palier === body.palier ? job.before.next.share : 0, to: body.next.share };
  function finish(end) {
    if (!job || !end?.ok) return; const body = game.body(); const stats = body.stats.filter((s) => end.gains[s.id] > 0).map((s) => ({ id: s.id, label: s.name, value: s.value, from: s.value - end.gains[s.id], gain: end.gains[s.id] }));
    job.phase = 'pick'; job.checked = CHECK_SEC; job.stale = true; job.cool = REST_SEC; quiet(); if (end.reps > 0) { job.end = end; view.result({ title: end.clean ? SET_UI.clean : end.reason === 'whole' ? SET_UI.whole : fmt(SET_UI.reps[end.reps > 1 ? 1 : 0], { n: end.reps }), stats, next: ahead(body), news: news(end) }); if (end.palier) audio.play(SOUNDS.LEVEL); else if (end.clean) audio.play(SOUNDS.CHORD); }
    if (end.reason === 'whole' && !game.hasSeen('serie')) game.markSeen('serie'); onEnd(end); if (['wanted', 'gone'].includes(end.reason)) leave(end.message);
  }

  // --- Une image ---
  // La machine est-elle encore à nous ? Avant la série, on relit ; pendant, la façade arrête la série elle-même.
  function watch(dt) {
    if (job.phase === 'set') { if (!game.currentSet()) finish(game.lastSet); return; }
    job.checked += dt; if (job.checked < CHECK_SEC) return; job.checked = 0; if (!job.seated && job.sit()) { job.seated = true; job.k = 0; }      // son geste vient d'arriver : il s'installe
    const info = game.trainView(job.itemId); if (!info.ok) { leave(info.message); return; }
    const changed = job.stale || info.fatigue.text !== job.info.fatigue.text || info.loads.some((l, i) => l.text !== job.info.loads[i].text); job.info = info; job.stale = false; if (changed) { setZone(); paintPick(); }
  }
  function rhythm(dt, playing) {
    if (!playing) { if (job.beat.stage === STAGES.DOWN) job.beat = voided(job.beat); return; }      // pause en plein geste : la charge remonte, rien n'est compté
    const press = held(); const was = job.beat; if (job.phase === 'pick' && (job.k < EARLY || job.cool > 0 || was.stage === STAGES.UP)) { job.cool -= dt; job.beat = { ...was, armed: !press }; if (was.stage !== STAGES.UP) return; }
    if (job.phase === 'pick' && was.stage === STAGES.READY && press && job.beat.armed && !launch()) return;
    const r = stepRhythm(job.beat, { dt, held: press && job.phase === 'set', assist: steady(), ...job.aim }); job.beat = job.phase === 'set' ? r.state : { ...r.state, armed: !press }; if (r.beat) judge(r.beat.offset);
    if (was.stage === STAGES.UP && r.state.stage === STAGES.READY && was.counted && STACKED.includes(job.def)) audio.play(SOUNDS.IRON, { note: 0.25, gain: 0.6 });
  }
  // Au cardio, la machine tourne sans s'arrêter ; l'allure monte un peu quand on inspire.
  function pace(dt) {
    const speed = job.def === 'treadmill' ? loadOf(job.load).value * RUN_RATE : job.def === 'bike_upright' ? 0.9 : 1; const going = job.phase === 'set'; const want = going ? clamp(speed, PACE.least, PACE.most) + (job.beat.stage === STAGES.DOWN ? PACE.breathe : 0) : job.def === 'carry_lane' || job.leaving ? 0 : PACE.idle;
    job.rate += (want - job.rate) * Math.min(1, dt * PACE.ease); if (job.rate < 0.02) job.rate = 0; const turn = job.turn + (dt * job.rate) / liftOf(job.def).cycle;
    if (FEET.includes(job.def) && job.rate > 0.3 && Math.floor(turn * 2) !== Math.floor(job.turn * 2)) audio.play(SOUNDS.STEP_RUBBER, { gain: 0.35 }); job.turn = turn; dials(dt);
  }
  function dials(dt) {
    job.gauge = stepGauge(job.gauge, { dt, load: loadOf(job.load).value, going: job.phase === 'set', rate: job.rate }); renderer.items?.station(job.itemId)?.screen?.set(readingOf(job.def, job.gauge, job.rate));
  }
  function paintRing() {
    const { beat, aim } = job; const cue = job.k < EARLY ? null : cueOf(beat, aim); const words = SET_UI[job.cardio ? 'cardio' : 'force']; const learning = game.body().series < LEARN;
    const word = steady() ? (cue === 'hold' ? SET_UI.assist : '') : cue === 'hold' ? (learning || job.phase === 'pick' ? words.hold : '') : cue && learning ? words.release : ''; if (beat.stage === STAGES.DOWN) job.mark = Math.min(1, beat.at / job.zone.span); const at = beat.stage === STAGES.DOWN ? job.mark : beat.stage === STAGES.UP && beat.from > 0 ? job.mark * (beat.lift / beat.from) : 0;
    view.ring({ zone: job.zone, at, cue, word, hot: cue === 'release' && beat.at <= aim.tempo.down + aim.window.juste });
  }

  return {
    // Une machine est prise : le joueur est installé, ou s'installe, ou se relève.
    get busy() { return job !== null; }, get phase() { return job ? (job.leaving ? 'out' : job.phase) : null; }, get itemId() { return job?.itemId ?? null; },
    // La même machine, pour l'invite : libre et faite pour s'entraîner ? Relu quatre fois par seconde au plus.
    can(itemId) { if (seenAt.id !== itemId || clock - seenAt.at > CHECK_SEC) seenAt = { id: itemId, at: clock, ok: game.trainView(itemId).ok }; return seenAt.ok; },
    begin, leave,
    // Touches prises pendant l'entraînement (fp/input.js captureKey). Rend vrai si personne d'autre ne doit la lire.
    key(code) {
      if (!job) return false; const k = keys(); if (code === k.interact || code === k.pause || code === 'Escape') return false; if (job.leaving) return true;
      if ([k.train, k.forward, k.back].includes(code)) { leave(); return true; } if (job.phase !== 'pick') return true;
      const step = { [k.left]: -1, ArrowLeft: -1, [k.right]: 1, ArrowRight: 1 }[code] ?? 0; const direct = ['Digit1', 'Digit2', 'Digit3'].indexOf(code); if (step) choose(step); else if (direct >= 0) choose(direct - job.info.loads.findIndex((l) => l.id === job.load)); return true;
    },
    // Souris : on regarde autour de soi sans quitter la machine.
    look(dx, dy) { if (!job) return; const s = shell.settings; const g = LOOK.rad * s.sensitivity; job.look = { yaw: clamp(job.look.yaw + dx * g, -LOOK.yaw, LOOK.yaw), pitch: clamp(job.look.pitch + (s.invertY ? 1 : -1) * dy * g, -LOOK.down, LOOK.up) }; },
    // Pose de la caméra de l'image d'avant, repère du plan ; null : le joueur est debout, ou son corps n'est pas chargé.
    camera() { return job ? renderer.lift?.view ?? job.from : null; },
    // Une image, avant le dessin. playing : le joueur est aux commandes.
    frame(dt, { playing = false } = {}) {
      clock += dt; if (lingering > 0 && (lingering -= dt) <= 0 && (!job || job.leaving)) { view.result(null); view.show(false); } if (!job) return;
      job.k = clamp(job.k + (still() ? 1 : dt / GLIDE_SEC) * (job.leaving ? -1 : 1), 0, 1); if (job.leaving && job.k <= 0) { renderer.lift?.stop(); job = null; return; }
      if (job.warm < WARM) audio.warmMusic?.(job.warm++); if (!job.leaving) watch(dt); if (!job) return; if (!job.leaving) rhythm(dt, playing); else if (job.beat.stage === STAGES.UP) job.beat = stepRhythm(job.beat, { dt, held: false, ...job.aim }).state;
      if (job.cardio && playing) pace(dt); renderer.lift?.set({ t: job.cardio ? job.turn : poseTime(job.beat), k: job.k, look: job.look, rate: job.rate }); if (!job.leaving) paintRing();
    },
    // Debout sur-le-champ, sans glissement : vue plan, intro revue.
    reset() { if (!job) return; leave(); renderer.lift?.stop(); job = null; lingering = 0; view.result(null); view.show(false); },
  };
}
