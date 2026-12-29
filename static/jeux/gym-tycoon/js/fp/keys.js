// Touches de la première personne : lues par e.code (position physique, indépendante de la disposition du clavier).
// Sur un clavier AZERTY, KeyW KeyA KeyS KeyD sont les touches Z Q S D. Aucune donnée personnelle.

export const ACTIONS = Object.freeze(['forward', 'back', 'left', 'right', 'interact', 'train', 'move', 'phone', 'wait', 'run', 'jump', 'stats', 'plan', 'pause']);

export const DEFAULT_KEYS = Object.freeze({
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', interact: 'KeyE', train: 'KeyR', move: 'KeyB', phone: 'KeyT', wait: 'KeyF', run: 'ShiftLeft', jump: 'Space', stats: 'KeyC', plan: 'Tab', pause: 'Escape',
});

export const ACTION_LABELS = Object.freeze({
  forward: 'Avancer', back: 'Reculer', left: 'Aller à gauche', right: 'Aller à droite', interact: 'Interagir', train: 'S’entraîner', move: 'Déplacer une machine', phone: 'Décrocher le téléphone', wait: 'Laisser passer le temps', run: 'Courir', jump: 'Sauter', stats: 'Voir mes stats', plan: 'Vue plan', pause: 'Pause',
});

// Échap libère toujours la souris dans le navigateur : on ne le prête qu'à la pause.
const ESCAPE = 'Escape';
const CODE_PATTERN = /^[A-Za-z][A-Za-z0-9]{0,31}$/;
export const MAX_LEARNED = 128;

export const isValidCode = (code) => typeof code === 'string' && CODE_PATTERN.test(code);
const allowedFor = (action, code) => isValidCode(code) && (code !== ESCAPE || action === 'pause');
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// Action ajoutée après coup : chez un joueur qui a déjà donné sa touche à autre chose, elle prend la première libre au lieu de tout remettre par défaut.
const FALLBACKS = Object.freeze({ train: Object.freeze(['KeyR', 'KeyG', 'KeyX', 'KeyY', 'KeyU', 'KeyP']), wait: Object.freeze(['KeyF', 'KeyH', 'KeyJ', 'KeyK']), move: Object.freeze(['KeyB', 'KeyN', 'KeyV', 'KeyG', 'KeyC']), jump: Object.freeze(['Space', 'KeyJ', 'KeyK', 'KeyL', 'KeyO']), stats: Object.freeze(['KeyC', 'KeyX', 'KeyU', 'KeyI', 'KeyP', 'KeyY']) });
const hasDuplicates = (keys) => new Set(ACTIONS.map((a) => keys[a])).size !== ACTIONS.length;

// Liste blanche des actions ; code invalide → défaut ; doublon → toutes les touches par défaut (jamais d'action muette).
export function sanitizeKeys(input) {
  if (!isPlainObject(input)) return DEFAULT_KEYS;
  const out = {};
  const given = (action) => { const code = Object.hasOwn(input, action) ? input[action] : undefined; return allowedFor(action, code) ? code : null; };
  for (const action of ACTIONS) out[action] = given(action) ?? DEFAULT_KEYS[action];
  // Sa touche d'origine, donnée à une autre action, n'est pas un choix : l'action ajoutée après coup s'écarte.
  const yields = (action) => !given(action) || (action === 'jump' && out[action] === DEFAULT_KEYS[action] && ACTIONS.some((a) => a !== action && out[a] === out[action]));
  for (const [action, codes] of Object.entries(FALLBACKS)) if (yields(action)) out[action] = codes.find((c) => !ACTIONS.some((a) => a !== action && out[a] === c)) ?? out[action];
  return hasDuplicates(out) ? DEFAULT_KEYS : Object.freeze(out);
}

export const actionForCode = (keys, code) => ACTIONS.find((a) => keys[a] === code) ?? null;

// Réaffecte une action ; si la touche servait déjà, les deux actions échangent leurs touches.
export function rebindKey(keys, action, code) {
  if (!ACTIONS.includes(action)) return { ok: false, keys, message: 'Action inconnue.' };
  if (!isValidCode(code)) return { ok: false, keys, message: 'Touche non reconnue.' };
  if (code === ESCAPE && action !== 'pause') return { ok: false, keys, message: 'Échap est réservé à la pause.' };
  if (keys[action] === code) return { ok: true, keys, message: '' };
  const other = actionForCode(keys, code);
  if (other && !allowedFor(other, keys[action])) return { ok: false, keys, message: `${ACTION_LABELS[other]} utilise déjà cette touche.` };
  const next = { ...keys, [action]: code };
  if (other) next[other] = keys[action];
  const message = other ? `${ACTION_LABELS[action]} et ${ACTION_LABELS[other]} échangent leurs touches.` : '';
  return { ok: true, keys: Object.freeze(next), message };
}

const NAMED = Object.freeze({
  Space: 'Espace', ShiftLeft: 'Maj gauche', ShiftRight: 'Maj droite', ControlLeft: 'Ctrl gauche', ControlRight: 'Ctrl droite',
  AltLeft: 'Alt', AltRight: 'Alt Gr', MetaLeft: 'Cmd', MetaRight: 'Cmd droite', Tab: 'Tab', Escape: 'Échap', Enter: 'Entrée',
  Backspace: 'Retour arrière', CapsLock: 'Verr. maj', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
});
// Repli AZERTY quand le navigateur ne donne pas la carte du clavier (Firefox, Safari) et que la langue est le français.
const AZERTY = Object.freeze({ KeyQ: 'A', KeyA: 'Q', KeyW: 'Z', KeyZ: 'W', KeyM: ',', Semicolon: 'M' });
const QWERTY_FRENCH = ['fr-ca', 'fr-ch'];

function guessAzerty(languages) {
  const first = String(Array.isArray(languages) ? (languages[0] ?? '') : (languages ?? '')).toLowerCase();
  return (first === 'fr' || first.startsWith('fr-')) && !QWERTY_FRENCH.includes(first);
}

function fromLayoutMap(layoutMap, code) {
  try {
    const v = layoutMap?.get?.(code);
    return typeof v === 'string' && v.trim() !== '' ? v.toUpperCase() : null;
  } catch {
    return null;
  }
}

// Lectures des tables par propriété propre seulement : un code comme « constructor » ne lit pas l'héritage d'Object.
const own = (table, code) => (Object.hasOwn(table, code) ? table[code] : null);

function readable(code) {
  if (own(NAMED, code)) return NAMED[code];
  const key = /^Key([A-Z])$/.exec(code); if (key) return key[1];
  const digit = /^Digit(\d)$/.exec(code); if (digit) return digit[1];
  const pad = /^Numpad(\d)$/.exec(code); if (pad) return `Pavé ${pad[1]}`;
  return String(code);
}

// Libellé affiché : carte du clavier du navigateur, puis touches apprises, puis repli AZERTY ou lisible.
export function keyLabel(code, { layoutMap = null, learned = null, languages = null } = {}) {
  if (own(NAMED, code)) return NAMED[code];
  const mapped = fromLayoutMap(layoutMap, code); if (mapped) return mapped;
  if (learned && Object.hasOwn(learned, code)) return learned[code];
  if (guessAzerty(languages) && own(AZERTY, code)) return AZERTY[code];
  return readable(code);
}

// Apprend le caractère imprimé par une touche (e.key) pour son e.code. Renvoie une copie, ou l'objet reçu s'il n'y a rien à apprendre.
export function learnKeyLabel(learned, event) {
  const base = learned ?? {};
  const { code, key, ctrlKey, altKey, metaKey } = event ?? {};
  if (!isValidCode(code) || typeof key !== 'string' || [...key].length !== 1 || key.trim() === '') return base;
  if (ctrlKey || altKey || metaKey || Object.hasOwn(base, code) || Object.keys(base).length >= MAX_LEARNED) return base;
  return Object.freeze({ ...base, [code]: key.toUpperCase() });
}

// navigator.keyboard.getLayoutMap() quand il existe (Chrome, Edge) ; null sinon ou en cas de refus.
export async function readLayoutMap(nav = globalThis.navigator) {
  try {
    if (typeof nav?.keyboard?.getLayoutMap !== 'function') return null;
    return (await nav.keyboard.getLayoutMap()) ?? null;
  } catch {
    return null;
  }
}
