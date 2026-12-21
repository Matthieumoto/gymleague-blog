import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const R = () => S('fp/settings.js');
const memoryStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => m.delete(k) };
};

test('réglages par défaut : sensibilité 1, champ de vision 75°, réticule moyen, maintenir, touches physiques', async () => {
  const { DEFAULT_SETTINGS } = await R();
  assert.equal(DEFAULT_SETTINGS.sensitivity, 1);
  assert.equal(DEFAULT_SETTINGS.invertY, false);
  assert.equal(DEFAULT_SETTINGS.fov, 75);
  assert.equal(DEFAULT_SETTINGS.headBob, true);
  assert.equal(DEFAULT_SETTINGS.reticle, 'medium');
  assert.equal(DEFAULT_SETTINGS.holdMode, 'hold');
  assert.equal(DEFAULT_SETTINGS.captions, false);
  assert.ok(DEFAULT_SETTINGS.volume > 0 && DEFAULT_SETTINGS.volume <= 1);
  assert.equal(DEFAULT_SETTINGS.keys.forward, 'KeyW');
  assert.ok(Object.isFrozen(DEFAULT_SETTINGS));
  assert.ok(Object.isFrozen(DEFAULT_SETTINGS.keys));
});

test('sanitizeSettings borne les nombres et remplace les valeurs invalides par le défaut', async () => {
  const { sanitizeSettings, DEFAULT_SETTINGS } = await R();
  const s = sanitizeSettings({ sensitivity: 9, fov: 20, volume: -1, invertY: 'oui', headBob: false, reticle: 'énorme', holdMode: 'toggle', captions: true });
  assert.equal(s.sensitivity, 5);
  assert.equal(s.fov, 60);
  assert.equal(s.volume, 0);
  assert.equal(s.invertY, false);
  assert.equal(s.headBob, false);
  assert.equal(s.reticle, 'medium');
  assert.equal(s.holdMode, 'toggle');
  assert.equal(s.captions, true);
  const t = sanitizeSettings({ sensitivity: 0.01, fov: 140, volume: 3, reticle: 'large' });
  assert.equal(t.sensitivity, 0.1);
  assert.equal(t.fov, 100);
  assert.equal(t.volume, 1);
  assert.equal(t.reticle, 'large');
  const u = sanitizeSettings({ sensitivity: Number.NaN, fov: '80', volume: Infinity });
  assert.equal(u.sensitivity, DEFAULT_SETTINGS.sensitivity);
  assert.equal(u.fov, DEFAULT_SETTINGS.fov, 'une chaîne n’est pas un nombre');
  assert.equal(u.volume, DEFAULT_SETTINGS.volume);
  assert.equal(sanitizeSettings({ fov: 82.6 }).fov, 83, 'champ de vision entier');
  assert.equal(sanitizeSettings({ sensitivity: 1.234 }).sensitivity, 1.23);
});

test('sanitizeSettings : liste blanche, aucune clé inconnue ni prototype pollué', async () => {
  const { sanitizeSettings, DEFAULT_SETTINGS } = await R();
  const evil = JSON.parse('{"__proto__": {"polluted": true}, "constructor": 1, "email": "a@b.c", "fov": 90}');
  const s = sanitizeSettings(evil);
  assert.deepEqual(Object.keys(s).sort(), Object.keys(DEFAULT_SETTINGS).sort());
  assert.equal(s.fov, 90);
  assert.equal({}.polluted, undefined);
  assert.equal(s.polluted, undefined);
  assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings([1, 2]), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings('fov'), DEFAULT_SETTINGS);
});

test('updateSetting renvoie une copie bornée et ignore les noms inconnus', async () => {
  const { updateSetting, DEFAULT_SETTINGS } = await R();
  const s = updateSetting(DEFAULT_SETTINGS, 'fov', 120);
  assert.equal(s.fov, 100);
  assert.equal(DEFAULT_SETTINGS.fov, 75);
  assert.ok(Object.isFrozen(s));
  assert.equal(updateSetting(DEFAULT_SETTINGS, 'inconnu', 3), DEFAULT_SETTINGS);
  assert.equal(updateSetting(DEFAULT_SETTINGS, 'keys', { forward: 'KeyE' }).keys.forward, 'KeyW', 'les touches passent par rebindKey');
  assert.equal(updateSetting(DEFAULT_SETTINGS, 'captions', true).captions, true);
});

test('loadSettings : stockage absent, illisible, trop gros ou JSON cassé donnent les défauts', async () => {
  const { loadSettings, DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY, SETTINGS_MAX_CHARS } = await R();
  assert.deepEqual(loadSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(loadSettings(memoryStorage()), DEFAULT_SETTINGS);
  assert.deepEqual(loadSettings({ getItem: () => { throw new Error('SecurityError'); } }), DEFAULT_SETTINGS);
  assert.deepEqual(loadSettings(memoryStorage({ [SETTINGS_STORAGE_KEY]: '{"fov": 9' })), DEFAULT_SETTINGS);
  assert.deepEqual(loadSettings(memoryStorage({ [SETTINGS_STORAGE_KEY]: 'null' })), DEFAULT_SETTINGS);
  const big = JSON.stringify({ fov: 90, pad: 'x'.repeat(SETTINGS_MAX_CHARS) });
  assert.deepEqual(loadSettings(memoryStorage({ [SETTINGS_STORAGE_KEY]: big })), DEFAULT_SETTINGS);
  assert.deepEqual(loadSettings({ getItem: () => 42 }), DEFAULT_SETTINGS);
});

test('loadSettings lit un JSON valide avec garde, sans exécuter de contenu', async () => {
  const { loadSettings, SETTINGS_STORAGE_KEY } = await R();
  const st = memoryStorage({ [SETTINGS_STORAGE_KEY]: JSON.stringify({ fov: 90, sensitivity: 2.5, keys: { forward: 'ArrowUp' }, script: 'alert(1)' }) });
  const s = loadSettings(st);
  assert.equal(s.fov, 90);
  assert.equal(s.sensitivity, 2.5);
  assert.equal(s.keys.forward, 'ArrowUp');
  assert.equal(s.script, undefined);
});

test('saveSettings écrit sous la clé du jeu une version assainie, et signale un stockage plein', async () => {
  const { saveSettings, loadSettings, sanitizeSettings, SETTINGS_STORAGE_KEY } = await R();
  assert.match(SETTINGS_STORAGE_KEY, /tycoon/);
  const st = memoryStorage();
  const r = saveSettings(st, { ...sanitizeSettings({}), fov: 300, captions: true });
  assert.equal(r.ok, true);
  const raw = JSON.parse(st.map.get(SETTINGS_STORAGE_KEY));
  assert.equal(raw.fov, 100);
  assert.equal(loadSettings(st).captions, true);
  const full = saveSettings({ setItem: () => { throw new Error('QuotaExceededError'); } }, sanitizeSettings({}));
  assert.equal(full.ok, false);
  assert.match(full.message, /enregistr/);
  assert.equal(saveSettings(null, sanitizeSettings({})).ok, false);
});
