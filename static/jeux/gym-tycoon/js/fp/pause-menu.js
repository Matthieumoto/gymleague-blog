// Menu pause de la première personne. À gauche : reprendre, vue plan, mission en cours, quitter. À droite : les réglages par
// rubrique (Affichage, Souris et gestes, Son, Touches), modifiables au clavier, champs natifs habillés en CSS.
// Construit avec h() (jamais innerHTML). Ne décide rien : chaque changement remonte par un rappel. createSettingsForm sert
// aussi à la fenêtre Réglages du PC : mêmes champs, avec un autre préfixe d'identifiant (les deux vivent dans la page).
import { h } from '../ui/dom.js';
import { icon } from './icons.js';
import { createLoadBar } from './loadbar.js';
import { trapTab } from './focus.js';
import { BOUNDS } from './settings.js';
import { ACTIONS, ACTION_LABELS } from './keys.js';
import { BETA } from '../data/config.js';

const NOOP = () => {};
const PERCENT = 100;
const comma = (v, d) => v.toFixed(d).replace('.', ',');

// Curseurs : l'échelle convertit le réglage (0 à 1 pour le volume) en valeur affichée par le curseur (0 à 100).
const range = (label, scale, format, note = '') => Object.freeze({ kind: 'range', label, scale, format, note });
const check = (label, note = '') => Object.freeze({ kind: 'check', label, note });
const select = (label, options, note = '') => Object.freeze({ kind: 'select', label, options, note });
const FIELDS = Object.freeze({
  quality: select('Qualité graphique', [['bas', 'Basse'], ['moyen', 'Moyenne'], ['haut', 'Haute']], 'Baisse-la si le jeu est lent'),
  guides: check('Flèches de guidage', 'Au sol, vers l’objectif, pendant les premières missions'),
  reticle: select('Taille du réticule', [['small', 'Petit'], ['medium', 'Moyen'], ['large', 'Grand']]),
  fov: range('Champ de vision', 1, (v) => `${Math.round(v)}°`),
  headBob: check('Balancement de la tête'),
  captions: check('Sous-titres des sons', 'Téléphone, clochette, caisse, pas'),
  sensitivity: range('Sensibilité de la souris', 1, (v) => comma(v, 1)),
  invertY: check('Inverser l’axe vertical'),
  holdMode: select('E et clic', [['hold', 'Maintenir'], ['toggle', 'Basculer']], 'Basculer : un appui pour commencer, un autre pour arrêter'),
  assist: check('Nettoyage assisté', 'Maintenir la touche suffit, sans bouger la souris'),
  autoRush: check('Accélérer sans tenir la touche', 'Coupé : le temps ne va vite que si tu tiens la touche « laisser passer le temps »'),
  steady: check('Série sans rythme', 'À l’entraînement, maintenir la touche fait toute la série'),
  volume: range('Volume général', PERCENT, (v) => `${Math.round(v * PERCENT)}\u202f%`),
  voices: check('Voix', 'L’intro, le téléphone et le carnet sont dits à voix haute ; le texte reste toujours écrit'),
  voice: range('Volume des voix', PERCENT, (v) => `${Math.round(v * PERCENT)}\u202f%`),
});
export const SETTINGS_TABS = Object.freeze([
  { id: 'display', label: 'Affichage', items: ['quality', 'guides', 'reticle', 'fov', 'headBob', 'captions'] },
  { id: 'mouse', label: 'Souris et gestes', items: ['sensitivity', 'invertY', 'holdMode', 'autoRush', 'assist', 'steady'] },
  { id: 'sound', label: 'Son', items: ['volume', 'voices', 'voice'] },
  { id: 'keys', label: 'Touches', items: [] },
]);
const CAPTIONS_TIP = 'Tu joues sans le son ? Active « Sous-titres des sons » dans Affichage : chaque bruit utile s’écrit à l’écran.';

const scaled = (def, v) => String(Math.round(v * def.scale * PERCENT) / PERCENT);

// Réglages par rubrique. Renvoie { el, update(réglages, libellé de touche), cancelCapture, select(id) }.
// prefix : début des identifiants de la page (« fp » : menu pause).
export function createSettingsForm({ settings, prefix = 'fp', keyLabel = (c) => c, onSettingChange = NOOP, onRebind = () => ({ ok: true, message: '' }), onResetKeys = NOOP }) {
  let current = settings; let label = keyLabel; let capturing = null;
  const idOf = (name) => `${prefix}-set-${name}`;
  const fields = new Map();   // nom → { input, output?, def }
  const rebinds = new Map();  // action → bouton
  const msg = h('p', { class: 'fp-menu-msg', role: 'status' });

  const row = (name, def, control) => h('div', { class: 'fp-row', dataset: { kind: def.kind } },
    h('div', { class: 'fp-row-text' }, h('label', { for: idOf(name) }, def.label), def.note ? h('small', { id: `${prefix}-note-${name}` }, def.note) : null), control);
  const noteOf = (name, def) => (def.note ? `${prefix}-note-${name}` : null);
  const fill = (input, def) => { const b = BOUNDS[input.dataset.name]; input.style.setProperty?.('--v', `${((Number(input.value) / def.scale - b.min) / (b.max - b.min)) * PERCENT}%`); };
  const BUILD = {
    range(name, def) {
      const b = BOUNDS[name];
      const input = h('input', { type: 'range', class: 'slider', id: idOf(name), min: b.min * def.scale, max: b.max * def.scale, step: b.step * def.scale, 'aria-describedby': `${prefix}-out-${name}`, dataset: { name } });
      const output = h('output', { id: `${prefix}-out-${name}`, for: idOf(name) });
      input.addEventListener('input', () => { const v = Number(input.value) / def.scale; output.textContent = def.format(v); fill(input, def); onSettingChange(name, v); });
      fields.set(name, { input, output, def });
      return row(name, def, h('div', { class: 'fp-slide' }, input, output));
    },
    check(name, def) {
      const input = h('input', { type: 'checkbox', class: 'switch', role: 'switch', id: idOf(name), 'aria-describedby': noteOf(name, def) });
      input.addEventListener('change', () => onSettingChange(name, input.checked));
      fields.set(name, { input, def });
      return row(name, def, input);
    },
    select(name, def) {
      const input = h('select', { class: 'fp-select', id: idOf(name), 'aria-describedby': noteOf(name, def) }, def.options.map(([value, text]) => h('option', { value }, text)));
      input.addEventListener('change', () => onSettingChange(name, input.value));
      fields.set(name, { input, def });
      return row(name, def, input);
    },
  };

  // --- touches réaffectables ---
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
    return h('div', { class: 'fp-key-row' }, h('span', { class: 'fp-key-name' }, ACTION_LABELS[action]), btn);
  }

  // Équivalent visuel des sons : proposé tant que les sous-titres sont coupés.
  const tip = h('p', { class: 'fp-menu-tip' }, CAPTIONS_TIP);
  const EXTRA = {
    sound: () => [tip],
    keys: () => [h('div', { class: 'fp-keys' }, ACTIONS.map(rebindRow)), h('p', { class: 'fp-keys-note' }, 'Les flèches du clavier tournent aussi la tête.'),
      h('button', { type: 'button', class: 'fp-reset-keys', onclick: () => { stopCapture(); onResetKeys(); msg.textContent = 'Touches par défaut rétablies.'; } }, 'Touches par défaut')],
  };

  // --- rubriques : onglets, flèches gauche et droite ---
  const tabs = new Map();
  function selectTab(id, { focus = false } = {}) {
    stopCapture();
    tabs.forEach((t, k) => { const on = k === id; t.btn.setAttribute('aria-selected', String(on)); t.btn.setAttribute('tabindex', on ? '0' : '-1'); t.panel.hidden = !on; if (on && focus) t.btn.focus(); });
  }
  function onTabKey(e) {
    const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!dir) return;
    e.preventDefault();
    const ids = SETTINGS_TABS.map((t) => t.id); const at = ids.findIndex((id) => tabs.get(id).btn.getAttribute('aria-selected') === 'true');
    selectTab(ids[(at + dir + ids.length) % ids.length], { focus: true });
  }
  for (const t of SETTINGS_TABS) {
    const btn = h('button', { type: 'button', role: 'tab', id: `${prefix}-tab-${t.id}`, 'aria-controls': `${prefix}-panel-${t.id}`, dataset: { tab: t.id }, onclick: () => selectTab(t.id) }, t.label);
    btn.addEventListener('keydown', onTabKey);
    tabs.set(t.id, { btn, panel: h('div', { class: 'fp-tab-panel', role: 'tabpanel', id: `${prefix}-panel-${t.id}`, 'aria-labelledby': `${prefix}-tab-${t.id}`, dataset: { panel: t.id } }, t.items.map((n) => BUILD[FIELDS[n].kind](n, FIELDS[n])), EXTRA[t.id]?.() ?? []) });
  }
  const el = h('form', { class: 'fp-settings', onsubmit: (e) => e.preventDefault() },
    h('div', { class: 'segs', role: 'tablist', 'aria-label': 'Réglages' }, [...tabs.values()].map((t) => t.btn)), h('div', { class: 'fp-panels' }, [...tabs.values()].map((t) => t.panel)), msg);

  function update(next = current, nextLabel = label) {
    current = next; label = nextLabel;
    for (const [name, { input, output, def }] of fields) {
      const v = current[name];
      if (def.kind === 'check') input.checked = Boolean(v);
      else if (def.kind === 'range') { input.value = scaled(def, v); output.textContent = def.format(v); fill(input, def); } else input.value = String(v);
    }
    ACTIONS.forEach(paintRebind);
    tip.hidden = Boolean(current.captions);
  }
  selectTab(SETTINGS_TABS[0].id); update();
  return { el, update, cancelCapture: stopCapture, select: selectTab };
}

// actions : [{ id, label, onClick(évènement), key? (touche réaffectable rappelée), foot? (en bas, discret) }].
export function createPauseMenu({ settings, keyLabel = (c) => c, onResume = NOOP, actions = [], ...rest }) {
  const form = createSettingsForm({ settings, keyLabel, ...rest });
  const resume = h('button', { type: 'button', class: 'fp-resume', onclick: () => onResume() }, 'Reprendre');
  const keys = [];
  const button = (a) => {
    const kbd = a.key ? h('kbd', { class: 'key fine' }) : null;
    if (kbd) keys.push({ kbd, key: a.key });
    return h('button', { type: 'button', class: `fp-menu-action${a.foot ? ' fp-menu-foot' : ''}`, 'data-action': a.id, onclick: (e) => a.onClick(e) }, a.foot ? icon('exit') : null, h('span', {}, a.label), kbd);
  };
  const where = h('p', { class: 'fp-pause-where' });
  const mission = h('p', { class: 'goal-mission' }); const step = h('p', { class: 'fp-pause-step' }); const bar = createLoadBar();
  const goal = h('div', { class: 'fp-pause-goal' }, mission, step, bar.el);
  goal.hidden = true;
  const el = h('div', { class: 'fp-pause', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fp-pause-title' },
    h('div', { class: 'fp-panel' }, h('div', { class: 'fp-pause-side' }, h('h2', { id: 'fp-pause-title' }, 'Pause'), h('p', { class: 'fp-beta' }, BETA), where, h('div', { class: 'fp-menu-actions' }, resume, actions.filter((a) => !a.foot).map(button)), goal, actions.filter((a) => a.foot).map(button)),
      h('div', { class: 'fp-pause-main' }, form.el)));
  el.addEventListener('keydown', (e) => trapTab(el, e));

  function update(next, nextLabel) { form.update(next, nextLabel); if (next && nextLabel) for (const k of keys) k.kbd.textContent = nextLabel(next.keys[k.key]); }
  update(settings, keyLabel);
  // info : { where: « Les Forges, jour 1, 18 h 23 », mission, title, done, total } (total 0 : aucune mission).
  function setInfo({ where: w = '', mission: m = '', title = '', done = 0, total = 0 } = {}) {
    if (where.textContent !== w) where.textContent = w;
    if (mission.textContent !== m) mission.textContent = m;
    if (step.textContent !== title) step.textContent = title;
    bar.set(done, total); goal.hidden = !total;
  }
  return { el, update, setInfo, focus: () => resume.focus(), cancelCapture: form.cancelCapture };
}
