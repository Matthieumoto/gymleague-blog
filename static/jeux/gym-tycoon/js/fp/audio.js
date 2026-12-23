// Moteur sonore de la première personne : contexte WebAudio créé paresseusement au premier geste de l'utilisateur,
// volume maître lié au réglage, sons positionnels (PannerNode), et pour chaque son un rappel d'équivalent visuel.
// Repère : simulation (x, y, z) → rendu (x, y, -z). Cap 0 = regard vers +z de la simulation.
import { RECIPES, LOOP_RECIPES, createVoice, makeNoiseBuffer } from './sounds.js';
import { SURFACES } from './controls.js';
import { MUSIC_LAYERS, layerBuffer } from './sounds-train.js';

export const SOUNDS = Object.freeze({ STEP_RUBBER: 'step_rubber', STEP_PARQUET: 'step_parquet', CLICK: 'click', BELL: 'bell', PHONE: 'phone', TILL: 'till',
  PHONE_PICKUP: 'phone_pickup', SHEET_SLIDE: 'sheet_slide', CHIME: 'chime', HAND_RAISE: 'hand_raise', BADGE: 'badge',
  // Retours d'action sans phrase (fp/feedback.js) : recettes dans fp/sounds-actions.js.
  POWER: 'power', SHUTTER: 'shutter', SHUTTER_DOWN: 'shutter_down', WATER: 'water', DOOR: 'door', SCRUB: 'scrub', PAPER: 'paper', THUD: 'thud', REFUSE: 'refuse', STEP_DONE: 'step_done',
  // Ménage (fp/sounds-clean.js) : pièce ou zone finie (une note, de plus en plus haute), dernière pièce, salle entière, miroir découvert, toile.
  NOTE: 'note', CHORD: 'chord', ROOM_CLEAN: 'room_clean', REVEAL: 'reveal', WEB: 'web',
  // Intro et lendemain (fp/sounds-intro.js). note : effort du souffle (0 à 1), nombre de notes sifflées (3 ou 2).
  PAVE: 'pave', BREATH: 'breath', WHISTLE: 'whistle', SOLE: 'sole', CLOTH: 'cloth', KEYS: 'keys',
  // Série et réputation (fp/sounds-train.js). note : force du choc, de 0 à 1.
  IRON: 'iron', LEVEL: 'level', POINT: 'point' });
// Sons en boucle (audio.loop) : joués tant que le geste dure.
export const LOOPS = Object.freeze({ RUB: 'rub', SHEET: 'sheet', BROOM: 'broom', GLASS: 'glass',
  SET_MUSIC: 'set_music',      // musique de la série : intensity, part des instruments entrés
  STREET: 'street', NEON: 'neon', OUTDOOR: 'outdoor' });      // fonds de la salle (fp/sounds-ambient.js) et de la rue (fp/sounds-intro.js), sans légende : ils ne disent rien au joueur
export const CAPTIONS = Object.freeze({
  step_rubber: 'Pas sur le caoutchouc', step_parquet: 'Pas sur le parquet', click: 'Clic',
  bell: 'Clochette du comptoir', phone: 'Le téléphone sonne', till: 'Tiroir-caisse',
  phone_pickup: 'Tu décroches le téléphone', sheet_slide: 'Le drap glisse', chime: 'Carillon de fin', hand_raise: 'Un client lève la main', badge: 'Un abonné badge',
  rub: 'Frottement du chiffon', sheet: 'Le drap glisse',
  power: 'Le courant revient', shutter: 'Le rideau se lève', shutter_down: 'Le rideau se baisse', water: 'L’eau coule', door: 'Porte de la cabine', scrub: 'Coup de chiffon',
  paper: 'Bruit de papier', thud: 'Choc sourd au sol', refuse: 'Refus', step_done: 'Étape finie',
  note: 'Une note claire : c’est propre', chord: 'Accord : machine propre', room_clean: 'Accord : toute la salle est propre', reveal: 'Deux notes douces', web: 'La toile se détache',
  broom: 'Coups de balai', glass: 'Chiffon sur la vitre',
  pave: 'Pas sur le trottoir', breath: 'Respiration', whistle: 'Trois notes, sifflées', sole: 'Semelle au sol', cloth: 'Tissu froissé', keys: 'Un trousseau tinte',
  iron: 'La fonte se pose', level: 'Six notes montent : un niveau de plus', point: 'Deux petites notes', set_music: 'La musique accompagne la série',
});
const MINOR = new Set([SOUNDS.STEP_RUBBER, SOUNDS.STEP_PARQUET, SOUNDS.CLICK, SOUNDS.REFUSE, SOUNDS.STEP_DONE, SOUNDS.BADGE, LOOPS.RUB, LOOPS.BROOM, LOOPS.GLASS, SOUNDS.WEB, SOUNDS.PAVE, SOUNDS.BREATH, SOUNDS.CLOTH, SOUNDS.IRON, SOUNDS.POINT]);
export const RING_CYCLE_MS = 4000;           // une sonnerie de RING_ON_SEC toutes les 4 s
const LEAD_SEC = 0.01;                        // petite avance pour ne jamais planifier dans le passé
const VOLUME_SMOOTH_SEC = 0.02;
const WIDE_HZ = 20000;                        // filtre de la rue grand ouvert : rien n'est étouffé
const SOFT_HZ = 900; const SOFT_SEC = 0.15;   // le temps passe vite : il ne reste que les graves
const NEAR_METERS = 0.75;                     // en deçà, pas de direction dans la légende
const QUARTER = Math.PI / 4;
const NOOP = () => {};
const INERT_LOOP = Object.freeze({ active: false, set: NOOP, move: NOOP, stop: NOOP });

export const footstepSound = (surface) => (surface === SURFACES.PARQUET ? SOUNDS.STEP_PARQUET : SOUNDS.STEP_RUBBER);

// Direction d'une source par rapport à l'auditeur, pour la légende : 'devant', 'à droite', 'derrière', 'à gauche' ou ''.
export function directionLabel(listener, source) {
  const dx = source.x - listener.x; const dz = source.z - listener.z;
  if (Math.hypot(dx, dz) < NEAR_METERS) return '';
  const yaw = listener.yaw ?? 0;
  const ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const side = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const a = Math.atan2(side, ahead);
  if (Math.abs(a) <= QUARTER) return 'devant';
  if (Math.abs(a) >= 3 * QUARTER) return 'derrière';
  return a > 0 ? 'à droite' : 'à gauche';
}

function defaultContext() {
  const Ctor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  if (!Ctor) throw new Error('WebAudio absent');
  return new Ctor({ latencyHint: 'interactive' });
}

const clampVolume = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);
const setParam = (param, value) => { if (param) param.value = value; };

function applyListener(ctx, l) {
  const L = ctx.listener; const fx = Math.sin(l.yaw); const fz = -Math.cos(l.yaw);
  if (L.positionX) {
    setParam(L.positionX, l.x); setParam(L.positionY, l.y); setParam(L.positionZ, -l.z);
    setParam(L.forwardX, fx); setParam(L.forwardY, 0); setParam(L.forwardZ, fz);
    setParam(L.upX, 0); setParam(L.upY, 1); setParam(L.upZ, 0);
  } else {
    L.setPosition?.(l.x, l.y, -l.z);
    L.setOrientation?.(fx, 0, fz, 0, 1, 0);
  }
}

function placePanner(p, at) {
  const y = at.y ?? 1;
  if (p.positionX) { setParam(p.positionX, at.x); setParam(p.positionY, y); setParam(p.positionZ, -at.z); } else p.setPosition?.(at.x, y, -at.z);
}

export function createAudio({ createContext = defaultContext, volume = 0.8, onCaption = NOOP, random = Math.random, timers = globalThis } = {}) {
  let ctx = null; let master = null; let noise = null; let failed = false;
  let outside = null; let muffled = WIDE_HZ; let tone = null; let way = null;      // tone : filtre du temps qui passe vite ; way : ce qui suit le volume maître      // ce qui vient de la rue passe par un filtre : derrière la vitre et le rideau, il ne reste que les graves
  let level = clampVolume(volume, 0.8);
  let listener = { x: 0, y: 1.6, z: 0, yaw: 0 };
  const rings = new Set();
  const loops = new Set();

  function caption(name, at) {
    const dir = at ? directionLabel(listener, at) : '';
    const text = dir ? `${CAPTIONS[name]} (${dir})` : CAPTIONS[name];
    onCaption(Object.freeze({ sound: name, text, minor: MINOR.has(name), direction: dir }));
  }

  function build() {
    ctx = createContext();
    const comp = ctx.createDynamicsCompressor?.();
    master = ctx.createGain();
    master.gain.value = level * level;
    if (comp) master.connect(comp).connect(ctx.destination); else master.connect(ctx.destination);
    way = comp ?? ctx.destination;
    noise = makeNoiseBuffer(ctx, random);
    applyListener(ctx, listener);
  }

  // À appeler dans un geste de l'utilisateur (clic) : crée le contexte la première fois, le reprend s'il est suspendu.
  function unlock() {
    if (failed) return { ok: false, message: 'Son indisponible sur ce navigateur.' };
    try {
      if (!ctx) build();
      if (ctx.state === 'suspended') ctx.resume?.()?.catch?.(NOOP);
      return { ok: true, message: '' };
    } catch {
      failed = true; ctx = null; master = null;
      return { ok: false, message: 'Son indisponible sur ce navigateur.' };
    }
  }

  // Filtre de la rue, créé à son premier son.
  function fromStreet() { if (!outside) { outside = ctx.createBiquadFilter(); outside.type = 'lowpass'; outside.frequency.value = muffled; outside.connect(master); } return outside; }

  function output(at, street = false) {
    const into = street ? fromStreet() : master; if (!at) return { out: into, extra: null };
    const p = ctx.createPanner();
    Object.assign(p, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1, rolloffFactor: 1, maxDistance: 30 });
    placePanner(p, at);
    p.connect(into);
    return { out: p, extra: p };
  }

  function synth(name, at, note, gain, street) {
    if (!ctx || level === 0) return false;
    const { out, extra } = output(at, street);
    const soft = gain === 1 ? null : ctx.createGain(); if (soft) { soft.gain.value = gain; soft.connect(out); }
    const voice = createVoice(ctx, soft ?? out);
    for (const n of [extra, soft]) if (n) voice.track(n);
    RECIPES[name](voice, ctx.currentTime + LEAD_SEC, { noise, random, note });
    return true;
  }

  // Joue un son ; renvoie true si des nœuds ont été planifiés. La légende est toujours donnée (équivalent visuel). note : rang dans la gamme,
  // pour les sons qui montent ; gain : force, de 0 à 1 (les pas s'effacent sous le balai) ; street : le son vient de la rue (voir muffle).
  function play(name, { at = null, note = 0, gain = 1, street = false } = {}) {
    if (!Object.hasOwn(RECIPES, name)) return false;
    caption(name, at);
    return synth(name, at, note, clampVolume(gain, 1), street);
  }

  function ring(pos) {
    const handle = { pos, active: true, id: null };
    // Contexte suspendu (onglet interrompu, mise en veille) : rien n'est planifié, les sonneries ne s'accumulent pas.
    const burst = () => { if (handle.active && ctx?.state !== 'suspended') play(SOUNDS.PHONE, { at: handle.pos }); };
    burst();
    handle.id = timers.setInterval(burst, RING_CYCLE_MS);
    const api = {
      get active() { return handle.active; },
      move: (p) => { handle.pos = p; },
      stop: () => { if (!handle.active) return; handle.active = false; timers.clearInterval(handle.id); rings.delete(api); },
    };
    rings.add(api);
    return api;
  }

  // Boucle positionnelle (frottement du chiffon) : poignée { active, set(intensité 0..1), move(position), stop() }.
  // Avant le premier geste ou au volume 0 : légende seulement, poignée inerte. Nom inconnu : null.
  function loop(name, { at = null, intensity = 1, street = false } = {}) {
    if (!Object.hasOwn(LOOP_RECIPES, name)) return null;
    if (CAPTIONS[name]) caption(name, at);
    if (!ctx || level === 0) return INERT_LOOP;
    const { out, extra } = output(at, street);
    const voice = createVoice(ctx, out);
    if (extra) voice.track(extra);
    const ctl = LOOP_RECIPES[name](voice, ctx.currentTime + LEAD_SEC, { noise, random, intensity: clampVolume(intensity, 1) });
    let active = true;
    const api = {
      get active() { return active; },
      set: (i) => { if (active) ctl.set(clampVolume(i, 1), ctx.currentTime); },
      move: (p) => { if (active && extra && p) placePanner(extra, p); },
      stop: () => { if (!active) return; active = false; ctl.stop(ctx.currentTime); loops.delete(api); },
    };
    loops.add(api);
    return api;
  }

  function setVolume(v) {
    level = clampVolume(v, level);
    if (!master) return;
    const gain = level * level;
    if (typeof master.gain.setTargetAtTime === 'function') master.gain.setTargetAtTime(gain, ctx.currentTime, VOLUME_SMOOTH_SEC);
    else master.gain.value = gain;
  }

  // Étouffe ce qui vient de la rue : hz, fréquence de coupure ; sans valeur, le filtre se rouvre.
  function muffle(hz = WIDE_HZ) {
    muffled = Number.isFinite(hz) ? Math.min(WIDE_HZ, Math.max(100, hz)) : WIDE_HZ; if (outside) outside.frequency.setTargetAtTime(muffled, ctx.currentTime, VOLUME_SMOOTH_SEC);
  }

  // Le temps passe vite (touche « laisser passer le temps ») : tout s'étouffe un peu. Le filtre se pose au premier usage.
  function soften(on) {
    if (!ctx || (!tone && !on)) return;
    if (!tone) { tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = WIDE_HZ; master.disconnect(); master.connect(tone); tone.connect(way); }
    tone.frequency.setTargetAtTime(on ? SOFT_HZ : WIDE_HZ, ctx.currentTime, SOFT_SEC);
  }

  // Pause de l'intro : tout le son s'arrête net et reprend où il en était.
  function hold(on) { if (!ctx) return; (on ? ctx.suspend?.() : ctx.resume?.())?.catch?.(NOOP); }

  function setListener(l) {
    listener = { x: l.x, y: l.y ?? 1.6, z: l.z, yaw: l.yaw ?? 0 };
    if (ctx) applyListener(ctx, listener);
  }

  function dispose() {
    [...rings].forEach((r) => r.stop());
    [...loops].forEach((l) => l.stop());
    ctx?.close?.()?.catch?.(NOOP);
    ctx = null; master = null; outside = null; tone = null;
  }

  return {
    get unlocked() { return ctx !== null; },
    get volume() { return level; },
    // Calcule d'avance un instrument de la musique des séries (une dizaine de millisecondes) : un par image, pendant que le joueur s'installe.
    warmMusic(i) { if (ctx && i >= 0 && i < MUSIC_LAYERS) layerBuffer(ctx, i, random); },
    unlock, play, ring, loop, muffle, soften, hold, setVolume, setListener, dispose,
  };
}
