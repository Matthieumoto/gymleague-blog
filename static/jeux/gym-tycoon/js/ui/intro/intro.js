// L'intro jouée (contrat docs/jeux/J3B-HISTOIRE.md, § 3) : fp/intro.js donne l'horloge et les courbes, ui/intro/scenery.js le décor ; ici, l'écran
// d'avant, la caméra, les textes, les gestes, les sons, la pause et « Passer ». Elle écoute ses propres touches, avant celles du jeu : tout se
// fait au clavier seul, à la souris ou au doigt, même si le navigateur refuse la capture de la souris. Elle n'écrit rien dans la partie.
import { h } from '../dom.js';
import { nextHold } from '../../fp/input.js';
import { keyLabel } from '../../fp/keys.js';
import { COPY, GESTURES, VOICES, WHO } from '../../data/intro.js';
import { END, REPLAY, START, gateShare, headBack, headTurn, lineAt, sceneAt, tick, viewOf } from '../../fp/intro.js';
import { SOUNDS } from '../../fp/audio.js';
import { createIntroSounds } from './sounds.js';
import { BETA } from '../../data/config.js';

const PHASE = Object.freeze({ ASK: 'ask', LOAD: 'load', PLAY: 'play', TOLD: 'told', DONE: 'done' });
const SENS = 0.0022; const TOUCH_SENS = 0.006; const TURN = Object.freeze({ x: 1.2, y: 0.8 });      // rad par pixel, à la souris et au doigt ; rad par seconde aux flèches
const LULL = 0.3;                    // s de noir avant la première image : le moteur du son se crée au clic et prend un dixième de seconde
const DEAF = 0.8;                    // s : l'Entrée de « Commencer » ne passe pas l'intro
const TOLD = Object.freeze({ fade: 0.4, least: 0.7, sec: 6.9, rest: 0.35, most: 10 });      // s : noir, puis la phrase, jusqu'à la fin de sa voix ; un appui l'abrège
const RESUME = 'Reprendre'; const ENTER = 'Entrée'; const HOLD_NOTE = '(maintenir)';
const ENTERS = Object.freeze(['Enter', 'NumpadEnter']); const ARROWS = Object.freeze({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] });
const SHORT_KEY = 2;                 // signes : au-delà, la touche s'écrit à côté de l'anneau, pas dedans
const HELD = Object.freeze(['rideau', 'yeux']);      // gestes à tenir ; le bonnet ne demande qu'un appui

const button = (label, onclick, key = null) => h('button', { type: 'button', class: 'intro-btn', onclick }, label, key ? h('kbd', { 'aria-hidden': 'true' }, key) : null);

// renderer : render.js ; audio : fp/audio.js ; settings() : réglages appliqués ; still() : animations réduites ; gesture() : à appeler dans un geste du
// joueur (débloque le son, demande la capture de la souris) ; onDone({ skipped }) : une fois, quand la salle est rendue au jeu.
// covered() : une carte (partie ouverte ailleurs, carte graphique perdue) est devant l'intro, les touches et la souris sont à elle.
// replay : null (première fois), 'full' (« Revoir l'intro », partie encore vierge) ou 'dark' (partie commencée : noir à partir de 51 s).
export function createIntro({ renderer, audio, settings, still = () => false, until, onDone = () => {}, gesture = () => {}, covered = () => false, replay = null, keyName = (c) => keyLabel(c, { languages: globalThis.navigator?.languages ?? null }), root = document.body, doc = document, win = globalThis.window ?? globalThis }) {
  const dark = replay === 'dark'; const end = until ?? (dark ? REPLAY.end : END); const night = dark ? renderer.intro.asleep : undefined;
  let phase = PHASE.ASK; let clock = START; let head = { yaw: 0, pitch: 0 }; let held = false; let pressed = false; let halted = false; let prepared = false; let captured = false; let since = 0; let turning = Object.freeze([]); let drag = null; let said = null; let asked = null; let quietAt = null;      // quietAt : la voix de la phrase s'est tue
  const sounds = createIntroSounds({ audio, settings });

  // --- Écran ---
  const black = h('div', { class: 'intro-black' }); const who = h('b', {}); const words = h('span', {}); const line = h('p', { class: 'intro-line', role: 'status', 'aria-live': 'polite' }, who, words); line.hidden = true;
  const ring = h('span', { class: 'intro-ring', 'aria-hidden': 'true' }); const key = h('kbd', {}); const ask = h('p', { class: 'intro-ask', role: 'status' }, h('span', { class: 'intro-key' }, ring, key), h('span', { class: 'intro-ask-text' })); ask.hidden = true;
  const skip = button(COPY.skipShort, () => leave(), ENTER); skip.classList.add('intro-skip'); const panel = h('div', { class: 'intro-panel', role: 'dialog', 'aria-modal': 'true' }); const phrase = h('p', { class: 'intro-told', role: 'status', 'aria-live': 'polite' }); phrase.hidden = true;
  const el = h('div', { id: 'intro', class: 'intro' }, black, line, ask, skip, phrase, panel); root.append(el); root.classList.add('intro-on'); black.style.opacity = '1';
  function board(text, ...buttons) { panel.replaceChildren(...(text === COPY.warn ? [h('p', { class: 'intro-beta' }, BETA)] : []), h('p', { id: 'intro-panel-text' }, text), h('div', { class: 'intro-choices' }, ...buttons)); panel.setAttribute('aria-labelledby', 'intro-panel-text'); panel.hidden = false; buttons[0].focus?.(); }
  const show = () => { el.dataset.phase = phase; skip.hidden = phase !== PHASE.PLAY || halted; if (phase !== PHASE.ASK && !halted) panel.hidden = true; };

  // --- Déroulé ---
  async function begin() {
    if (phase !== PHASE.ASK) return; gesture(); sounds.prepare(true); phase = PHASE.LOAD; show(); since = 0; const ok = await start(); if (phase !== PHASE.LOAD) return; if (ok) prepared = true; else leave();
  }
  // Un décor en panne vaut un décor absent : on passe à la suite.
  async function start() { try { return await renderer.intro.start(); } catch (err) { console.error('Gym Tycoon : décor de l’intro en panne', err); return false; } }
  function open() { phase = PHASE.PLAY; since = 0; show(); sounds.begin(); }
  // Passer, ou décor pas arrivé : un noir, une phrase, puis le jeu. En revoyant l'intro, la phrase n'apprend rien : on rend la main tout de suite.
  function leave() { if (phase === PHASE.DONE || phase === PHASE.TOLD) return; if (phase === PHASE.ASK) gesture(); halt(false); sounds.end(); audio.play(SOUNDS.CLICK); quietAt = null; if (replay) { finish(true); return; } phase = PHASE.TOLD; since = 0; line.hidden = true; ask.hidden = true; show(); }
  function finish(skipped = true) {
    if (phase === PHASE.DONE) return; phase = PHASE.DONE; sounds.end(!skipped); sounds.forget(); audio.hold(false); renderer.intro.stop(); for (const [node, type, fn] of listeners) node.removeEventListener(type, fn, true);
    root.classList.remove('intro-on'); el.dataset.phase = phase; if (skipped && !still()) { el.style.pointerEvents = 'none'; win.setTimeout?.(() => el.remove(), 700); } else el.remove(); onDone({ skipped });
  }
  // Pause : tout s'arrête, le son compris. Le menu pause ordinaire ne s'ouvre pas.
  function halt(on) {
    if (halted === on || (on && phase !== PHASE.PLAY)) return; halted = on; held = false; audio.hold(on); el.dataset.halted = String(on); if (on) board(COPY.paused, button(RESUME, () => resume()), button(COPY.skip, () => leave())); else panel.hidden = true; show();
  }
  function resume() { if (!halted) return; gesture(); halt(false); }

  // --- Entrées. Écoutées avant celles du jeu, qui ne reçoit rien tant que l'intro dure ---
  // Entrée passe l'intro, toujours : un joueur qui en a fait sa touche d'action se sert d'Espace, et l'invite le lui dit.
  const actKey = () => { const k = settings().keys?.interact ?? 'KeyE'; return ENTERS.includes(k) ? 'Space' : k; };
  const press = (edge) => { const was = held; held = nextHold(held, edge, settings().holdMode); if (edge === 'down' && (held || was)) pressed = true; };
  const abridge = () => { if (phase === PHASE.TOLD && since > TOLD.least) finish(true); };
  const eat = (e) => { e.stopPropagation?.(); };
  function onKeyDown(e) {
    eat(e); if (covered()) return; if (phase === PHASE.ASK || halted) { if (halted && e.code === 'Escape' && !e.repeat) { e.preventDefault(); resume(); } return; }      // les boutons prennent Entrée et Espace d'eux-mêmes
    if (e.metaKey || e.ctrlKey) return; const act = e.code === 'Space' || e.code === actKey();
    if (ENTERS.includes(e.code) || act || Object.hasOwn(ARROWS, e.code) || e.code === 'Tab') e.preventDefault(); if (e.repeat) return;
    if (phase === PHASE.TOLD) { if (ENTERS.includes(e.code) || act) abridge(); return; } if (phase !== PHASE.PLAY) return;
    if (ENTERS.includes(e.code)) { if (since >= DEAF) leave(); } else if (e.code === 'Escape' || e.code === settings().keys?.pause) halt(true); else if (act) press('down'); else if (Object.hasOwn(ARROWS, e.code)) turning = [...turning, e.code];
  }
  function onKeyUp(e) { eat(e); turning = turning.filter((c) => c !== e.code); if (e.code === 'Space' || e.code === actKey()) press('up'); }
  const ours = (e) => Boolean(e.target?.closest?.('button'));
  function onPointer(e) { eat(e); if (ours(e) || covered()) return; if (halted) { resume(); return; } if (phase === PHASE.TOLD) { abridge(); return; } if (phase !== PHASE.PLAY) return; drag = { x: e.clientX, y: e.clientY }; press('down'); }
  function onRelease(e) { eat(e); drag = null; if (!ours(e)) press('up'); }
  function onMove(e) {
    eat(e); if (phase !== PHASE.PLAY || halted) return; if (doc.pointerLockElement || e.pointerType === 'mouse') { look(e.movementX ?? 0, e.movementY ?? 0); return; }
    if (!drag) return; const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y]; drag = { x: e.clientX, y: e.clientY }; turnHead(-dx * TOUCH_SENS, dy * TOUCH_SENS);      // au doigt : la rue suit le doigt
  }
  function onLock() { const now = Boolean(doc.pointerLockElement); if (captured && !now) halt(true); captured = now; }
  const listeners = [[win, 'keydown', onKeyDown], [win, 'keyup', onKeyUp], [win, 'pointerdown', onPointer], [win, 'pointerup', onRelease], [win, 'pointercancel', onRelease], [win, 'pointermove', onMove], ...['mousedown', 'mouseup', 'mousemove', 'contextmenu'].map((t) => [win, t, eat]), [doc, 'pointerlockchange', onLock], [doc, 'visibilitychange', () => { if (doc.visibilityState === 'hidden') halt(true); }]];
  for (const [node, type, fn] of listeners) node.addEventListener(type, fn, true);
  const turnHead = (x, y) => { head = headTurn(head, x, y); };
  function look(dx, dy) { const s = settings(); const k = SENS * (s.sensitivity ?? 1); turnHead(dx * k, (s.invertY ? 1 : -1) * dy * k); }

  // --- Une image ---
  function caption(text) { if (text === said) return; said = text; line.hidden = !text; who.textContent = text?.who ? WHO[text.who] : ''; words.textContent = text?.text ?? ''; line.dataset.voice = text?.who ?? ''; }
  function invite() {
    const id = clock.asking; if (id !== asked) { asked = id; ask.hidden = !id; ask.dataset.gesture = id ?? ''; if (id) { key.textContent = keyName(actKey()); ask.children[0].dataset.long = String(key.textContent.length > SHORT_KEY); ask.children[1].textContent = HELD.includes(id) && settings().holdMode !== 'toggle' ? `${GESTURES[id]} ${HOLD_NOTE}` : GESTURES[id]; } }
    ring.style.setProperty?.('--part', String(gateShare(clock)));
  }
  function play(dt) {
    since += dt; const before = clock.t; clock = tick(clock, dt, { held: held || pressed, replay: dark, until: sounds.until(clock.t, dt) }); pressed = false; const calm = still();
    if (settings().holdMode === 'toggle' && !HELD.includes(clock.asking)) held = false;      // « basculer » : un appui sert un geste, il ne lance pas le suivant
    const scene = sceneAt(clock.t, { still: calm, bent: clock.bent, replay: dark }); for (const c of turning) turnHead(ARROWS[c][0] * TURN.x * dt, ARROWS[c][1] * TURN.y * dt); head = headBack(head, dt);
    const fov = settings().fov; const bob = sounds.walk(scene, dt, { calm }); const view = viewOf(scene, { fov, head }); const shot = { x: scene.pose.x, y: scene.pose.y + bob, z: scene.pose.z, ...view, fov };
    renderer.setFp(shot); audio.setListener(shot); renderer.intro.set(scene, dt, night ? { night } : {}); sounds.cues(before, clock.t, scene); sounds.breathe(clock.t, dt); black.style.opacity = String(scene.veil); caption(sounds.caption(lineAt(clock.t))); invite();
    if (clock.t >= end) finish(false);
  }
  function tell() { black.style.opacity = '1'; const at = Math.max(0, since - TOLD.fade); phrase.hidden = at <= 0; if (at > 0 && !phrase.textContent) { phrase.textContent = COPY.skipped; sounds.tell(VOICES.skipped); } if (at > 0 && !sounds.speaking) quietAt ??= since; if (since >= TOLD.most || (since >= TOLD.sec && quietAt !== null && since >= quietAt + TOLD.rest)) finish(true); }

  if (replay) begin(); else { board(COPY.warn, button(COPY.start, () => begin()), button(COPY.skip, () => leave())); show(); sounds.prepare(); }
  return {
    get active() { return phase !== PHASE.DONE; }, get phase() { return phase; }, get t() { return clock.t; }, get halted() { return halted; },
    // Tête du joueur, par rapport à la pose de l'intro : { yaw, pitch }.
    get head() { return head; },
    // dt : secondes réelles ; paused : le jeu est suspendu pour une autre raison (carte graphique perdue).
    frame(dt, { paused = false } = {}) { if (phase === PHASE.LOAD && prepared) { since += Math.min(0.1, dt); if (since >= LULL) open(); } else if (phase === PHASE.PLAY) play(paused || halted ? 0 : Math.min(0.1, Math.max(0, dt))); else if (phase === PHASE.TOLD) { since += paused ? 0 : dt; tell(); } },
    // Pour l'interface du jeu et les essais : les mêmes gestes que les touches.
    look, turn({ x, y }, dt) { if (x || y) turnHead(x * dt * TURN.x, y * dt * TURN.y); }, hold(on) { press(on ? 'down' : 'up'); }, pause: () => halt(true), resume, begin, skip: () => leave(), finish: () => finish(true),
  };
}
