// Réglages de la première personne : bornés, en liste blanche, lus avec garde depuis un stockage injecté (localStorage).
// Hors sauvegarde de partie (contrat etat-v2 §6) ; aucune donnée personnelle, aucun secret.
import { DEFAULT_KEYS, sanitizeKeys } from './keys.js';
import { QUALITIES } from '../ui/pbr-data.js';

export const SETTINGS_STORAGE_KEY = 'gl.tycoon.fp.settings.v1';
export const SETTINGS_MAX_CHARS = 4096;
export const RETICLE_SIZES = Object.freeze(['small', 'medium', 'large']);
export const HOLD_MODES = Object.freeze(['hold', 'toggle']);
export const QUALITY_LEVELS = Object.freeze(Object.keys(QUALITIES));      // basse, moyenne, haute (ui/pbr-data.js)

// Bornes et pas des réglages numériques (les curseurs du menu pause les reprennent).
export const BOUNDS = Object.freeze({
  sensitivity: Object.freeze({ min: 0.1, max: 5, step: 0.1, decimals: 2 }),
  fov: Object.freeze({ min: 60, max: 100, step: 1, decimals: 0 }),
  volume: Object.freeze({ min: 0, max: 1, step: 0.05, decimals: 2 }),
  voice: Object.freeze({ min: 0, max: 1, step: 0.05, decimals: 2 }),
});

export const DEFAULT_SETTINGS = Object.freeze({
  sensitivity: 1,
  invertY: false,
  fov: 75,
  headBob: true,
  bobChosen: false,        // le joueur a touché lui-même au balancement (voir effectiveSettings)
  wipeSeen: false,         // l'essuyage des machines a été dit, ou déjà fait (fp/wipenote.js)
  reticle: 'medium',
  holdMode: 'hold',
  autoRush: false,         // le temps file sans tenir F quand rien n'attend (ui/waitctl.js). L'ancien nom, rush, était activé pour tout le monde : il n'est plus lu
  assist: false,           // nettoyage assisté : maintenir la touche suffit, sans bouger la souris
  steady: false,           // série sans rythme : maintenir la touche fait toute la série
  volume: 0.8,
  voices: true,            // les répliques, le téléphone et le carnet sont dits ; coupées, leur texte reste
  voice: 1,                // volume des voix, sous le volume général
  captions: false,
  quality: 'moyen',        // qualité graphique : textures, ombres, miroir, définition
  guides: true,            // flèches au sol vers l'objectif, pendant le tutoriel
  plainHand: false,        // carnet : « Écriture simple » à la place de l'écriture à la main (réglage dans le carnet, ui/notebook.js)
  keys: DEFAULT_KEYS,
});

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const round = (v, decimals) => { const f = 10 ** decimals; return Math.round(v * f) / f; };
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function numberSetting(name, value) {
  const b = BOUNDS[name];
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_SETTINGS[name];
  return round(clamp(value, b.min, b.max), b.decimals);
}

const CHECKS = Object.freeze({
  sensitivity: (v) => numberSetting('sensitivity', v),
  fov: (v) => numberSetting('fov', v),
  volume: (v) => numberSetting('volume', v), voice: (v) => numberSetting('voice', v),
  voices: (v) => (typeof v === 'boolean' ? v : DEFAULT_SETTINGS.voices),
  invertY: (v) => (typeof v === 'boolean' ? v : DEFAULT_SETTINGS.invertY),
  headBob: (v) => (typeof v === 'boolean' ? v : DEFAULT_SETTINGS.headBob),
  bobChosen: (v) => v === true,
  wipeSeen: (v) => v === true,
  captions: (v) => (typeof v === 'boolean' ? v : DEFAULT_SETTINGS.captions),
  guides: (v) => (typeof v === 'boolean' ? v : DEFAULT_SETTINGS.guides),
  plainHand: (v) => v === true,
  quality: (v) => (QUALITY_LEVELS.includes(v) ? v : DEFAULT_SETTINGS.quality),
  reticle: (v) => (RETICLE_SIZES.includes(v) ? v : DEFAULT_SETTINGS.reticle),
  assist: (v) => (typeof v === 'boolean' ? v : DEFAULT_SETTINGS.assist),
  steady: (v) => v === true,
  autoRush: (v) => v === true,
  holdMode: (v) => (HOLD_MODES.includes(v) ? v : DEFAULT_SETTINGS.holdMode),
  keys: (v) => sanitizeKeys(v),
});

// Copie figée : seules les clés connues, chacune validée ; tout le reste prend la valeur par défaut.
export function sanitizeSettings(input) {
  if (!isPlainObject(input)) return DEFAULT_SETTINGS;
  const out = {};
  for (const [name, check] of Object.entries(CHECKS)) out[name] = check(Object.hasOwn(input, name) ? input[name] : undefined);
  return Object.freeze(out);
}

// Change un réglage (curseur, case, liste). Les touches passent par rebindKey, jamais par ici.
export function updateSetting(settings, name, value) {
  if (!Object.hasOwn(CHECKS, name) || name === 'keys') return settings;
  return Object.freeze({ ...settings, [name]: CHECKS[name](value), ...(name === 'headBob' ? { bobChosen: true } : {}) });
}
// Réglages appliqués : quand le système demande moins de mouvement, la tête ne balance que si le joueur l'a choisi.
export const effectiveSettings = (settings, { still = false } = {}) => (still && settings.headBob && !settings.bobChosen ? Object.freeze({ ...settings, headBob: false }) : settings);

function readRaw(storage, key) {
  try {
    const raw = storage?.getItem?.(key);
    return typeof raw === 'string' && raw.length <= SETTINGS_MAX_CHARS ? raw : null;
  } catch {
    return null;
  }
}

// Lecture avec garde : stockage absent ou bloqué, texte trop long, JSON cassé ou d'une autre forme → réglages par défaut.
export function loadSettings(storage, key = SETTINGS_STORAGE_KEY) {
  const raw = readRaw(storage, key);
  if (raw === null) return DEFAULT_SETTINGS;
  try {
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(storage, settings, key = SETTINGS_STORAGE_KEY) {
  try {
    if (typeof storage?.setItem !== 'function') return { ok: false, message: 'Réglages non enregistrés : stockage indisponible.' };
    storage.setItem(key, JSON.stringify(sanitizeSettings(settings)));
    return { ok: true, message: '' };
  } catch {
    return { ok: false, message: 'Réglages non enregistrés : stockage plein ou bloqué.' };
  }
}
