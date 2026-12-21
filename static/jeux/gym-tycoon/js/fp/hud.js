// Interface tête haute de la première personne : réticule, invite d'interaction, heure et caisse, message bref,
// sous-titres des sons, voile « Clique pour reprendre » et menu pause, plus les emplacements de J1b (fp/hud-slots.js :
// choix en cercle, indicateurs, « En attente », maintien, nettoyage, outil, pose, écran du PC). Construite avec h() : jamais innerHTML.
// Le HUD n'a aucune règle : il affiche ce qu'on lui donne et remonte les gestes par des rappels.
// Styles : js/fp/hud.css (à lier dans la page).
import { h } from '../ui/dom.js';
import { createPauseMenu } from './pause-menu.js';
import { createHudSlots } from './hud-slots.js';

export const FLASH_MS = 2600;
export const CAPTION_MS = 3500;
export const MAX_CAPTIONS = 3;
const NOOP = () => {};
const VEIL_TITLES = Object.freeze({ start: 'Clique pour jouer', resume: 'Clique pour reprendre' });

// Ne réécrit le texte que s'il change (appelé à chaque image sans churn du DOM).
function setText(el, text) {
  const v = String(text ?? '');
  if (el.textContent !== v) el.textContent = v;
}

export function createHud({ root, settings, keyLabel = (c) => c, onResume = NOOP, onSettingChange = NOOP, onRebind, onResetKeys = NOOP, onStand = NOOP, menuActions = [], timers = globalThis }) {
  let current = settings; let label = keyLabel; let view = { reticle: false, veil: null, pause: false };
  let prompt = null; let flashTimer = null; let returnFocus = null;
  const captions = new Map(); // texte → { el, timer }

  const reticle = h('div', { class: 'fp-reticle', 'aria-hidden': 'true' });
  const clock = h('span', { class: 'fp-clock' });
  const cash = h('span', { class: 'fp-cash' });
  const status = h('div', { class: 'fp-status' }, h('span', { class: 'fp-status-item' }, h('span', { class: 'fp-status-label' }, 'Heure'), clock),
    h('span', { class: 'fp-status-item' }, h('span', { class: 'fp-status-label' }, 'Caisse'), cash));
  const promptKey = h('kbd', { class: 'fp-key' });
  const promptText = h('span', { class: 'fp-prompt-text' });
  const promptEl = h('div', { class: 'fp-prompt', role: 'status', 'aria-live': 'polite' }, promptKey, promptText);
  const flashEl = h('p', { class: 'fp-flash', role: 'status', 'aria-live': 'polite' });
  const captionList = h('ul', { class: 'fp-captions', role: 'log', 'aria-live': 'polite', 'aria-label': 'Sous-titres des sons' });
  const veilTitle = h('strong', { class: 'fp-veil-title' });
  const veilHint = h('span', { class: 'fp-veil-hint' });
  const veilBtn = h('button', { type: 'button', class: 'fp-veil-btn', onclick: () => onResume() }, veilTitle, veilHint);
  const veil = h('div', { class: 'fp-veil' }, veilBtn);
  const menu = createPauseMenu({ settings: current, keyLabel: label, onResume, onSettingChange, onRebind, onResetKeys, actions: menuActions });
  const slots = createHudSlots({ reticle, interactLabel: () => label(current.keys.interact), planLabel: () => label(current.keys.plan), onStand });
  // Ordre d'empilement : emplacements de J1b sous le voile ; messages et sous-titres au-dessus (un téléphone peut sonner),
  // sous le menu pause.
  const container = h('div', { class: 'fp-hud' }, reticle, status, promptEl, ...slots.nodes, veil, flashEl, captionList, menu.el);
  root.append(container);

  function paintReticle() {
    reticle.dataset.size = current.reticle;
    reticle.dataset.target = prompt && view.reticle ? 'on' : 'off';
    reticle.hidden = !view.reticle;
  }
  function paintPrompt() {
    promptEl.hidden = !(prompt && view.reticle);
    if (!prompt) return;
    setText(promptKey, label(current.keys.interact));
    setText(promptText, prompt.hold && current.holdMode === 'hold' ? `${prompt.text} (maintenir)` : prompt.text);
  }
  function paintVeil() {
    veil.hidden = !view.veil;
    if (!view.veil) return;
    const k = current.keys;
    setText(veilTitle, VEIL_TITLES[view.veil] ?? VEIL_TITLES.resume);
    setText(veilHint, `${[k.forward, k.left, k.back, k.right].map(label).join(' ')} pour marcher · souris pour regarder · ${label(k.interact)} pour interagir · ${label(k.pause)} pour la pause`);
  }
  function paint() { paintReticle(); paintPrompt(); paintVeil(); slots.setPlay(view.reticle); menu.el.hidden = !view.pause; }

  // view : { reticle, veil: 'start' | 'resume' | null, pause } (describeMode de input.js).
  // Focus : sur Reprendre à l'ouverture du menu pause (l'élément d'avant est noté), sur le voile quand il paraît, sinon rendu
  // à l'élément d'avant la pause quand le menu se ferme.
  function show(next) {
    const before = view;
    view = { reticle: Boolean(next.reticle), veil: next.veil ?? null, pause: Boolean(next.pause) };
    paint();
    if (view.pause && !before.pause) { returnFocus = container.ownerDocument?.activeElement ?? null; menu.focus(); } else if (view.veil && view.veil !== before.veil) veilBtn.focus();
    else if (before.pause && !view.pause && returnFocus && !menu.el.contains(returnFocus)) returnFocus.focus?.();
    if (!view.pause && before.pause) { menu.cancelCapture(); returnFocus = null; }
  }

  function setPrompt(next) {
    const same = prompt && next && prompt.text === next.text && Boolean(prompt.hold) === Boolean(next.hold);
    if (same || (!prompt && !next)) return;
    prompt = next ? { text: String(next.text), hold: Boolean(next.hold) } : null;
    paintReticle(); paintPrompt();
  }

  function setStatus({ clock: c, cash: m } = {}) {
    if (c !== undefined) setText(clock, c);
    if (m !== undefined) setText(cash, m);
    status.hidden = !(clock.textContent || cash.textContent);
  }

  // Message bref ; ms allonge l'affichage d'un avis important (par défaut FLASH_MS).
  function flash(text, { ms = FLASH_MS } = {}) {
    setText(flashEl, text);
    flashEl.hidden = false;
    timers.clearTimeout(flashTimer);
    flashTimer = timers.setTimeout(() => { flashEl.hidden = true; flashTimer = null; }, ms);
  }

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
    const el = existing?.el ?? h('li', { class: minor ? 'fp-caption fp-minor' : 'fp-caption' }, `[${text}]`);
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
    timers.clearTimeout(flashTimer); flashTimer = null;
    clearCaptions();
    slots.dispose();
    container.remove();
  }

  paint();
  flashEl.hidden = true;
  status.hidden = true;
  return { el: container, show, setPrompt, setStatus, flash, caption, setSettings, setKeyLabel, dispose, ...slots.api };
}
