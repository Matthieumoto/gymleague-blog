// Menu pause de la première personne : réglages modifiables au clavier (curseurs, cases, listes, touches), bouton Reprendre.
// Construit avec h() (jamais innerHTML). Ne décide rien : chaque changement remonte par un rappel.
import { h } from '../ui/dom.js';
import { BOUNDS } from './settings.js';
import { ACTIONS, ACTION_LABELS } from './keys.js';

const NOOP = () => {};
const PERCENT = 100;
const comma = (v, d) => v.toFixed(d).replace('.', ',');

// Curseurs : l'échelle convertit le réglage (0 à 1 pour le volume) en valeur affichée par le curseur (0 à 100).
const RANGES = Object.freeze([
  { name: 'sensitivity', label: 'Sensibilité de la souris', scale: 1, format: (v) => comma(v, 1) },
  { name: 'fov', label: 'Champ de vision', scale: 1, format: (v) => `${Math.round(v)}°` },
  { name: 'volume', label: 'Volume', scale: PERCENT, format: (v) => `${Math.round(v * PERCENT)}\u202f%` },
]);
const CHECKS = Object.freeze([
  { name: 'invertY', label: 'Inverser l’axe vertical' },
  { name: 'headBob', label: 'Balancement de la tête' },
  { name: 'captions', label: 'Sous-titres des sons' },
]);
const SELECTS = Object.freeze([
  { name: 'reticle', label: 'Taille du réticule', options: [['small', 'Petit'], ['medium', 'Moyen'], ['large', 'Grand']] },
  { name: 'holdMode', label: 'E et clic', options: [['hold', 'Maintenir'], ['toggle', 'Basculer (un appui pour commencer, un autre pour arrêter)']] },
]);
const GROUPS = Object.freeze([
  { legend: 'Vue et souris', items: ['sensitivity', 'invertY', 'fov', 'headBob', 'reticle'] },
  { legend: 'Gestes', items: ['holdMode'] },
  { legend: 'Son', items: ['volume', 'captions'] },
]);

const FOCUSABLE_TAGS = new Set(['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA']);
const CAPTIONS_TIP = 'Astuce : active « Sous-titres des sons » pour voir chaque son à l’écran (téléphone, clochette, caisse, pas).';

const idOf = (name) => `fp-set-${name}`;
// Éléments où le focus peut aller, dans l'ordre du document (ni masqués, ni désactivés).
function focusables(root) {
  const out = [];
  const walk = (node) => {
    for (const c of node.children ?? []) {
      if (c.nodeType !== 1 || c.hidden) continue;
      if (FOCUSABLE_TAGS.has(c.tagName) && !c.disabled) out.push(c);
      walk(c);
    }
  };
  walk(root);
  return out;
}
// Dialogue modal : Tab et Maj+Tab bouclent à l'intérieur du menu au lieu de partir vers la page cachée derrière.
function trapTab(el, e) {
  if (e.key !== 'Tab') return;
  const list = focusables(el);
  if (!list.length) return;
  const active = el.ownerDocument?.activeElement; const first = list[0]; const last = list[list.length - 1];
  const outside = !el.contains(active);
  if (e.shiftKey && (active === first || outside)) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && (active === last || outside)) { e.preventDefault(); first.focus(); }
}
const scaled = (def, v) => String(Math.round(v * def.scale * PERCENT) / PERCENT);

export function createPauseMenu({ settings, keyLabel = (c) => c, onResume = NOOP, onSettingChange = NOOP, onRebind = () => ({ ok: true, message: '' }), onResetKeys = NOOP, actions = [] }) {
  let current = settings; let label = keyLabel; let capturing = null;
  const fields = new Map();   // nom → { input, output?, def }
  const rebinds = new Map();  // action → bouton
  const msg = h('p', { class: 'fp-menu-msg', role: 'status' });

  function rangeRow(def) {
    const b = BOUNDS[def.name];
    const input = h('input', { type: 'range', id: idOf(def.name), min: b.min * def.scale, max: b.max * def.scale, step: b.step * def.scale, 'aria-describedby': `fp-out-${def.name}` });
    const output = h('output', { id: `fp-out-${def.name}`, for: idOf(def.name) });
    input.addEventListener('input', () => { const v = Number(input.value) / def.scale; output.textContent = def.format(v); onSettingChange(def.name, v); });
    fields.set(def.name, { input, output, def, kind: 'range' });
    return h('div', { class: 'fp-row' }, h('label', { for: idOf(def.name) }, def.label), input, output);
  }
  function checkRow(def) {
    const input = h('input', { type: 'checkbox', id: idOf(def.name) });
    input.addEventListener('change', () => onSettingChange(def.name, input.checked));
    fields.set(def.name, { input, def, kind: 'check' });
    return h('div', { class: 'fp-row fp-check' }, input, h('label', { for: idOf(def.name) }, def.label));
  }
  function selectRow(def) {
    const input = h('select', { id: idOf(def.name) }, def.options.map(([value, text]) => h('option', { value }, text)));
    input.addEventListener('change', () => onSettingChange(def.name, input.value));
    fields.set(def.name, { input, def, kind: 'select' });
    return h('div', { class: 'fp-row' }, h('label', { for: idOf(def.name) }, def.label), input);
  }
  const ROWS = new Map([...RANGES.map((d) => [d.name, () => rangeRow(d)]), ...CHECKS.map((d) => [d.name, () => checkRow(d)]), ...SELECTS.map((d) => [d.name, () => selectRow(d)])]);

  function paintRebind(action) {
    const btn = rebinds.get(action);
    const key = label(current.keys[action]);
    btn.textContent = capturing === action ? 'Appuie sur une touche… (Échap pour annuler)' : key;
    btn.setAttribute('aria-label', `${ACTION_LABELS[action]} : ${key}. Active pour changer.`);
    btn.setAttribute('aria-pressed', capturing === action ? 'true' : 'false');
  }
  function stopCapture() { const was = capturing; capturing = null; if (was) paintRebind(was); }
  function onRebindKey(action, e) {
    if (capturing !== action) return;
    e.preventDefault(); e.stopPropagation();
    if (e.code === 'Escape') { stopCapture(); msg.textContent = 'Touche inchangée.'; return; }
    const r = onRebind(action, e.code) ?? { ok: false, message: '' };
    stopCapture();
    msg.textContent = r.ok ? (r.message || `${ACTION_LABELS[action]} : ${label(e.code)}.`) : (r.message || 'Touche refusée.');
  }
  function rebindRow(action) {
    const btn = h('button', { type: 'button', class: 'fp-rebind', 'data-action': action, 'aria-pressed': 'false' });
    btn.addEventListener('click', () => { if (capturing && capturing !== action) stopCapture(); capturing = action; paintRebind(action); msg.textContent = ''; });
    btn.addEventListener('keydown', (e) => onRebindKey(action, e));
    btn.addEventListener('blur', () => { if (capturing === action) stopCapture(); });
    rebinds.set(action, btn);
    return h('div', { class: 'fp-row fp-key-row' }, h('span', { class: 'fp-key-name' }, ACTION_LABELS[action]), btn);
  }

  const resume = h('button', { type: 'button', class: 'fp-resume', onclick: () => onResume() }, 'Reprendre');
  // Actions de la page (vue plan, quitter…) : { id, label, onClick }, chacune un bouton sous l'en-tête.
  const extra = actions.length ? h('div', { class: 'fp-menu-actions' }, actions.map((a) => h('button', { type: 'button', class: 'fp-menu-action', 'data-action': a.id, onclick: () => a.onClick() }, a.label))) : null;
  const form = h('form', { class: 'fp-settings', onsubmit: (e) => e.preventDefault() },
    GROUPS.map((g) => h('fieldset', {}, h('legend', {}, g.legend), g.items.map((n) => ROWS.get(n)()))),
    h('fieldset', { class: 'fp-keys' }, h('legend', {}, 'Touches'), ACTIONS.map(rebindRow),
      h('button', { type: 'button', class: 'fp-reset-keys', onclick: () => { stopCapture(); onResetKeys(); msg.textContent = 'Touches par défaut rétablies.'; } }, 'Touches par défaut')),
    msg);
  // Équivalent visuel des sons : proposé tant que les sous-titres sont coupés.
  const tip = h('p', { class: 'fp-menu-tip' }, CAPTIONS_TIP);
  const el = h('div', { class: 'fp-pause', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fp-pause-title' },
    h('div', { class: 'fp-panel' }, h('div', { class: 'fp-pause-head' }, h('h2', { id: 'fp-pause-title' }, 'Pause'), resume), tip, extra, form));
  el.addEventListener('keydown', (e) => trapTab(el, e));

  function update(next = current, nextLabel = label) {
    current = next; label = nextLabel;
    for (const [name, { input, output, def, kind }] of fields) {
      const v = current[name];
      if (kind === 'check') input.checked = Boolean(v);
      else if (kind === 'range') { input.value = scaled(def, v); output.textContent = def.format(v); } else input.value = String(v);
    }
    ACTIONS.forEach(paintRebind);
    tip.hidden = Boolean(current.captions);
  }
  update();

  return { el, update, focus: () => resume.focus(), cancelCapture: stopCapture };
}
