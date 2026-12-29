// Interface tête haute de la première personne : réticule, invite, jour, heure et caisse, message bref, sous-titres des sons,
// voile « Clique pour reprendre » et menu pause, plus les emplacements de fp/hud-slots.js (cercle, indicateurs, « En attente »,
// maintien, nettoyage, outil, pose), la balise, les effets et la fin de mission. Construite avec h() : jamais
// innerHTML. Le HUD n'a aucune règle : il affiche ce qu'on lui donne et remonte les gestes par des rappels.
// Styles : theme.css (charte), js/fp/hud.css (jeu), js/fp/menus.css (voile et pause), liés dans la page.
import { h } from '../ui/dom.js';
import { icon } from './icons.js';
import { createPauseMenu } from './pause-menu.js';
import { createHudSlots } from './hud-slots.js';
import { createStatusView } from './status.js';
import { createEffectsView } from './effects.js';
import { createBeaconView } from './beacon.js';
import { createSubtitle } from './subtitle.js';

export const FLASH_MS = 2600;
export const LONG_FLASH_MS = 5000;
export const LONG_TEXT = 60;                 // signes : au-delà, le message reste plus longtemps
export const CAPTION_MS = 3500;
export const MAX_CAPTIONS = 3;
export const PAGE_MS = 6000;                 // le carnet reste marqué le temps de regarder l'heure
const NOOP = () => {};
const VEIL_TITLES = Object.freeze({ start: 'Clique pour jouer', resume: 'Clique pour reprendre' });
const SIGNS = Object.freeze({ refusal: 'cross', phone: 'phone', leave: 'exit', info: 'info' });

// Ne réécrit le texte que s'il change (appelé à chaque image sans churn du DOM).
function setText(el, text) {
  const v = String(text ?? '');
  if (el.textContent !== v) el.textContent = v;
}

// still() : animations réduites demandées par le système ; face, machine : images rendues par le moteur (ui/thumbs.js) ;
// layers : vues ajoutées sous le voile et sous les messages (fin de mission, bureau du PC).
export function createHud({ root, settings, keyLabel = (c) => c, onResume = NOOP, onSettingChange = NOOP, onRebind, onResetKeys = NOOP, menuActions = [], timers = globalThis, still = () => false, face, machine, layers = [] }) {
  let current = settings; let label = keyLabel; let view = { reticle: false, veil: null, pause: false };
  let prompt = null; let flashTimer = null; let returnFocus = null;
  const captions = new Map(); // texte → { el, timer }

  const reticle = h('div', { class: 'fp-reticle', 'aria-hidden': 'true' });
  const status = createStatusView({ timers, still });
  const promptKey = h('kbd', { class: 'key' });
  const promptText = h('span', { class: 'fp-prompt-text' });
  // Invite d'information (rien à faire ici) : un signe prend la place de la touche.
  const promptSign = h('span', { class: 'fp-sign', 'aria-hidden': 'true' }, icon(SIGNS.info)); promptSign.hidden = true;
  // Deuxième touche de l'invite : prendre la machine visée en main.
  const moveKey = h('kbd', { class: 'key' }); const promptMove = h('span', { class: 'fp-prompt-move' }, moveKey, h('span', {}, 'Déplacer')); promptMove.hidden = true;
  const trainKey = h('kbd', { class: 'key' }); const promptTrain = h('span', { class: 'fp-prompt-move fp-prompt-train' }, trainKey, h('span', {}, 'S’entraîner')); promptTrain.hidden = true;
  const promptEl = h('div', { class: 'fp-prompt', role: 'status', 'aria-live': 'polite' }, promptKey, promptSign, promptText, promptMove, promptTrain); promptEl.dataset.info = 'false';
  const flashSign = h('span', { class: 'fp-sign', 'aria-hidden': 'true' });
  const flashText = h('span', { class: 'fp-flash-text' });
  const flashEl = h('p', { class: 'fp-flash', role: 'status', 'aria-live': 'polite' }, flashSign, flashText);
  const heard = h('p', { class: 'fp-heard fp-sr', role: 'status', 'aria-live': 'polite' });   // message silencieux à l'écran
  const captionList = h('ul', { class: 'fp-captions', role: 'log', 'aria-live': 'polite', 'aria-label': 'Sous-titres des sons' });
  // « Tenir F : laisser passer le temps », sous l'heure.
  const waitBefore = h('span', {}); const waitKey = h('kbd', { class: 'key fine' }); const waitAfter = h('span', {}); const waitEl = h('p', { class: 'fp-wait', role: 'status', 'aria-live': 'polite' }, waitBefore, waitKey, waitAfter); let waitOn = false; waitEl.hidden = true;
  // Une page de plus dans le carnet : un petit carnet à côté de l'heure, sans un mot (la première fois, un message le dit).
  const pageEl = h('span', { class: 'fp-page', 'aria-hidden': 'true' }, icon('book')); pageEl.hidden = true; status.el.append(pageEl); let pageTimer = null;
  function markPage(on = true) { pageEl.hidden = !on; timers.clearTimeout(pageTimer); if (on) pageTimer = timers.setTimeout(() => { pageEl.hidden = true; }, PAGE_MS); }
  const effects = createEffectsView({ timers, still });
  const beacon = createBeaconView(); const story = createSubtitle({ timers });

  const veilClub = h('strong', { class: 'fp-veil-club' });
  const veilTitle = h('span', { class: 'fp-veil-title' });
  const veilHint = h('span', { class: 'fp-veil-hint' });
  const veilBtn = h('button', { type: 'button', class: 'fp-veil-btn', onclick: () => onResume(), onkeydown: () => { veilBtn.dataset.calm = 'false'; } }, veilClub, veilTitle, veilHint);
  const veil = h('div', { class: 'fp-veil' }, veilBtn);
  const menu = createPauseMenu({ settings: current, keyLabel: label, onResume, onSettingChange, onRebind, onResetKeys, actions: menuActions });
  const slots = createHudSlots({ reticle, interactLabel: () => label(current.keys.interact), planLabel: () => label(current.keys.plan), face, machine });
  // Ordre d'empilement : effets et balise au fond, emplacements de jeu sous le voile ; messages et sous-titres au-dessus (un
  // téléphone peut sonner), sous le menu pause.
  const container = h('div', { class: 'fp-hud' }, effects.el, beacon.el, reticle, status.el, status.amount, waitEl, promptEl, ...slots.nodes, ...layers, veil, flashEl, captionList, story.el, h('div', { class: 'fp-lives' }, heard, status.live), menu.el);
  root.append(container);

  function paintReticle() {
    reticle.dataset.size = current.reticle;
    reticle.dataset.target = prompt && view.reticle ? 'on' : 'off';
    reticle.hidden = !view.reticle;
  }
  function paintPrompt() {
    promptEl.hidden = !(prompt && view.reticle);
    if (!prompt) return;
    setText(promptKey, label(current.keys.interact)); promptKey.classList.toggle('goal', prompt.goal);
    setText(moveKey, label(current.keys.move)); promptMove.hidden = !prompt.move; setText(trainKey, label(current.keys.train)); promptTrain.hidden = !prompt.train;
    promptKey.hidden = prompt.info; promptSign.hidden = !prompt.info; promptEl.dataset.info = String(prompt.info);
    setText(promptText, prompt.hold && current.holdMode === 'hold' ? `${prompt.text} (maintenir)` : prompt.text);
  }
  const keyList = (codes) => codes.flatMap((c, i) => [i ? ' ' : null, h('kbd', { class: 'key fine' }, c)]);
  let veilKeys = '';
  function paintVeil() {
    veil.hidden = !view.veil;
    if (!view.veil) return;
    const k = current.keys; const walk = [k.forward, k.left, k.back, k.right].map(label); const act = label(k.interact); const hop = label(k.jump); const me = label(k.stats); const pause = label(k.pause);
    setText(veilTitle, VEIL_TITLES[view.veil] ?? VEIL_TITLES.resume);
    const next = [...walk, act, hop, me, pause].join('|');
    if (next === veilKeys) return;
    veilKeys = next;
    const item = (keys, text) => h('span', { class: 'fp-veil-item' }, h('span', { class: 'fp-veil-keys' }, keys), ' ', text, ' ');
    veilHint.replaceChildren(item(keyList(walk), 'Marcher'), item([h('kbd', { class: 'key fine' }, icon('mouse'), h('span', { class: 'fp-sr' }, 'Souris'))], 'Regarder'), item(keyList([act]), 'Interagir'), item(keyList([hop]), 'Sauter'), item(keyList([me]), 'Mes stats'), item(keyList([pause]), 'Pause'));
  }
  const paintWait = () => { waitEl.hidden = !waitOn || !view.reticle; };
  function paint() { paintReticle(); paintWait(); paintPrompt(); paintVeil(); slots.setPlay(view.reticle); menu.el.hidden = !view.pause; }

  // view : { reticle, veil: 'start' | 'resume' | null, pause } (describeMode de input.js).
  // Focus : sur Reprendre à l'ouverture du menu pause (l'élément d'avant est noté), sur le voile quand il paraît, sinon rendu
  // à l'élément d'avant la pause quand le menu se ferme. Premier voile (calm) : le contour de focus attend la première touche.
  function show(next) {
    const before = view;
    view = { reticle: Boolean(next.reticle), veil: next.veil ?? null, pause: Boolean(next.pause) };
    paint();
    if (view.veil !== before.veil) veilBtn.dataset.calm = String(view.veil === 'start');
    if (view.pause && !before.pause) { returnFocus = container.ownerDocument?.activeElement ?? null; menu.focus(); } else if (view.veil && view.veil !== before.veil) veilBtn.focus();
    else if (before.pause && !view.pause && returnFocus && !menu.el.contains(returnFocus)) returnFocus.focus?.();
    if (!view.pause && before.pause) { menu.cancelCapture(); returnFocus = null; }
  }

  // goal : la cible visée est celle de l'étape en cours (touche orange). info : rien à faire ici, l'invite renseigne sans touche. move : la machine
  // visée est libre, sa touche de déplacement s'affiche. train : on peut s'y entraîner, avec sa propre touche.
  function setPrompt(next) {
    const same = prompt && next && prompt.text === next.text && prompt.hold === Boolean(next.hold) && prompt.goal === Boolean(next.goal) && prompt.info === Boolean(next.info) && prompt.move === Boolean(next.move) && prompt.train === Boolean(next.train);
    if (same || (!prompt && !next)) return;
    prompt = next ? { text: String(next.text), hold: Boolean(next.hold), goal: Boolean(next.goal), info: Boolean(next.info), move: Boolean(next.move), train: Boolean(next.train) } : null;
    delete promptEl.dataset.nudge; paintReticle(); paintPrompt();
  }
  // Touche pressée sur une invite d'information : elle se secoue, la raison y est déjà écrite. a et b : relance l'animation.
  function nudgePrompt() { promptEl.dataset.nudge = promptEl.dataset.nudge === 'a' ? 'b' : 'a'; }

  // Message bref ; tone : 'refusal' (croix rouge), 'phone', 'leave' (un client s'en va) ou 'info' ; ms allonge l'affichage d'un avis important.
  function flash(text, { ms = null, tone = 'info' } = {}) {
    const v = String(text ?? ''); const kind = Object.hasOwn(SIGNS, tone) ? tone : 'info';
    setText(flashText, v);
    if (flashSign.dataset.tone !== kind) { flashSign.dataset.tone = kind; flashSign.replaceChildren(icon(SIGNS[kind])); }
    flashEl.dataset.tone = kind; flashEl.hidden = false;
    timers.clearTimeout(flashTimer);
    flashTimer = timers.setTimeout(() => { flashEl.hidden = true; flashTimer = null; }, ms ?? (v.length > LONG_TEXT ? LONG_FLASH_MS : FLASH_MS));
  }
  function clearFlash() { timers.clearTimeout(flashTimer); flashTimer = null; flashEl.hidden = true; }

  // info : { before, key, after } ou null. Discrète : rien ne clignote, rien ne bouge.
  function setWait(info) { waitOn = Boolean(info); if (info) { setText(waitBefore, info.before); waitBefore.hidden = !info.before; setText(waitKey, info.key); setText(waitAfter, info.after); } paintWait(); }

  function dropCaption(text) {
    const c = captions.get(text);
    if (!c) return;
    timers.clearTimeout(c.timer); c.el.remove(); captions.delete(text);
  }
  function clearCaptions() { [...captions.keys()].forEach(dropCaption); }

  // Équivalent visuel d'un son : { text, minor } ou texte simple. Un même son relance son délai au lieu de s'empiler.
  function caption(input) {
    if (!current.captions) return;
    const text = typeof input === 'string' ? input : String(input?.text ?? '');
    if (!text) return;
    const minor = typeof input === 'object' && Boolean(input?.minor);
    const existing = captions.get(text);
    const el = existing?.el ?? h('li', { class: minor ? 'fp-caption fp-minor' : 'fp-caption' }, icon('sound'), h('span', {}, `[${text}]`));
    if (existing) { timers.clearTimeout(existing.timer); captions.delete(text); }
    captionList.append(el);
    captions.set(text, { el, timer: timers.setTimeout(() => dropCaption(text), CAPTION_MS) });
    while (captions.size > MAX_CAPTIONS) dropCaption(captions.keys().next().value);
  }

  function setSettings(next) {
    current = next;
    if (!current.captions) clearCaptions();
    menu.update(current, label);
    paint();
    slots.refresh();
  }

  function setKeyLabel(fn) {
    label = fn;
    menu.update(current, label);
    paint();
    slots.refresh();
  }

  function dispose() {
    clearFlash(); clearCaptions(); timers.clearTimeout(pageTimer);
    status.dispose(); effects.dispose(); slots.dispose(); story.hide();
    container.remove();
  }

  paint();
  flashEl.hidden = true;
  return {
    el: container, show, setWait, markPage,
    setFast: status.fast, setHaste: status.haste,
    // Focus au clavier : le menu pause ou le voile, s'ils sont là.
    refocus() { if (view.pause) menu.focus(); else if (view.veil) veilBtn.focus(); }, setPrompt, nudgePrompt, flash, clearFlash, caption, setSettings, setKeyLabel, dispose, ...slots.api,
    setStatus: status.set, resetCash: status.reset,
    // Sous-titre d'histoire (le mot de Marc) : toujours affiché, l'option « Sous-titres des sons » n'y change rien. hideSubtitle : avant l'heure.
    subtitle: story.show, hideSubtitle: story.hide,
    // Message sans texte à l'écran, lu par les lecteurs d'écran.
    announce: (text) => setText(heard, text),
    setClub: (name) => setText(veilClub, name),
    // Colonne de gauche du menu pause : { where, mission, title, done, total }.
    setPauseInfo: menu.setInfo,
    effects, beacon, waitingEl: slots.waitingEl, edgesEl: slots.edgesEl, statusEl: status.el, amountEl: status.amount, flashEl,
  };
}
