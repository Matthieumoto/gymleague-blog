import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const K = () => S('fp/keys.js');

test('touches par défaut : positions physiques (ZQSD sur AZERTY = KeyW KeyA KeyS KeyD)', async () => {
  const { DEFAULT_KEYS, ACTIONS } = await K();
  assert.deepEqual({ ...DEFAULT_KEYS }, { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', interact: 'KeyE', train: 'KeyR', move: 'KeyB', phone: 'KeyT', wait: 'KeyF', run: 'ShiftLeft', jump: 'Space', stats: 'KeyC', plan: 'Tab', pause: 'Escape' });
  assert.deepEqual([...ACTIONS], Object.keys(DEFAULT_KEYS));
  assert.ok(Object.isFrozen(DEFAULT_KEYS));
});

test('sanitizeKeys garde les codes valides et remplace le reste par le défaut', async () => {
  const { sanitizeKeys, DEFAULT_KEYS } = await K();
  const k = sanitizeKeys({ forward: 'ArrowUp', back: 42, left: '<img>', right: 'KeyD', extra: 'KeyP', interact: 'KeyF' });
  assert.equal(k.forward, 'ArrowUp');
  assert.equal(k.back, DEFAULT_KEYS.back);
  assert.equal(k.left, DEFAULT_KEYS.left);
  assert.equal(k.interact, 'KeyF');
  assert.equal('extra' in k, false);
  assert.ok(Object.isFrozen(k));
  assert.deepEqual({ ...sanitizeKeys(null) }, { ...DEFAULT_KEYS });
  assert.deepEqual({ ...sanitizeKeys(['KeyW']) }, { ...DEFAULT_KEYS });
  assert.equal(sanitizeKeys({ forward: 'K'.repeat(40) }).forward, DEFAULT_KEYS.forward, 'code trop long refusé');
});

test('sanitizeKeys : un doublon remet toutes les touches par défaut, Échap hors pause revient au défaut', async () => {
  const { sanitizeKeys, DEFAULT_KEYS } = await K();
  assert.deepEqual({ ...sanitizeKeys({ forward: 'KeyE' }) }, { ...DEFAULT_KEYS });
  const esc = sanitizeKeys({ forward: 'Escape', pause: 'KeyP' });
  assert.equal(esc.forward, 'KeyW', 'Échap hors pause remplacé par le défaut');
  assert.equal(esc.pause, 'KeyP');
  assert.deepEqual({ ...sanitizeKeys({ forward: 'Escape' }) }, { ...DEFAULT_KEYS });
});

test('rebindKey échange avec l’action qui avait déjà la touche, sans muter', async () => {
  const { rebindKey, DEFAULT_KEYS } = await K();
  const r = rebindKey(DEFAULT_KEYS, 'forward', 'KeyE');
  assert.equal(r.ok, true);
  assert.equal(r.keys.forward, 'KeyE');
  assert.equal(r.keys.interact, 'KeyW');
  assert.equal(DEFAULT_KEYS.forward, 'KeyW', 'objet d’origine intact');
  assert.match(r.message, /Interagir/);
  const same = rebindKey(r.keys, 'forward', 'KeyE');
  assert.equal(same.ok, true);
  assert.equal(same.keys, r.keys);
});

test('rebindKey refuse une action inconnue, un code invalide et Échap hors pause', async () => {
  const { rebindKey, DEFAULT_KEYS } = await K();
  assert.equal(rebindKey(DEFAULT_KEYS, 'voler', 'KeyF').ok, false);
  assert.equal(rebindKey(DEFAULT_KEYS, 'forward', '').ok, false);
  const esc = rebindKey(DEFAULT_KEYS, 'forward', 'Escape');
  assert.equal(esc.ok, false);
  assert.equal(esc.keys, DEFAULT_KEYS);
  assert.match(esc.message, /Échap/);
  assert.equal(rebindKey({ ...DEFAULT_KEYS, pause: 'KeyP' }, 'pause', 'Escape').ok, true);
  const steal = rebindKey(DEFAULT_KEYS, 'pause', 'KeyW');
  assert.equal(steal.ok, false, 'Avancer ne peut pas recevoir Échap en échange');
  assert.match(steal.message, /Avancer/);
});

test('actionForCode retrouve l’action liée à un code', async () => {
  const { actionForCode, DEFAULT_KEYS } = await K();
  assert.equal(actionForCode(DEFAULT_KEYS, 'KeyW'), 'forward');
  assert.equal(actionForCode(DEFAULT_KEYS, 'KeyZ'), null);
});

test('keyLabel : carte du clavier d’abord, puis touches apprises, puis repli AZERTY ou lisible', async () => {
  const { keyLabel } = await K();
  const azertyMap = new Map([['KeyW', 'z'], ['KeyA', 'q']]);
  assert.equal(keyLabel('KeyW', { layoutMap: azertyMap }), 'Z');
  assert.equal(keyLabel('KeyW', { learned: { KeyW: 'Z' } }), 'Z');
  assert.equal(keyLabel('KeyW', { languages: ['fr-FR', 'en'] }), 'Z');
  assert.equal(keyLabel('KeyA', { languages: ['fr'] }), 'Q');
  assert.equal(keyLabel('KeyW', { languages: ['fr-CA'] }), 'W', 'clavier canadien : QWERTY');
  assert.equal(keyLabel('KeyW', { languages: ['en-US'] }), 'W');
  assert.equal(keyLabel('KeyW'), 'W');
  assert.equal(keyLabel('Digit3'), '3');
  assert.equal(keyLabel('Numpad4'), 'Pavé 4');
  assert.equal(keyLabel('ShiftLeft'), 'Maj gauche');
  assert.equal(keyLabel('Space'), 'Espace');
  assert.equal(keyLabel('Escape'), 'Échap');
  assert.equal(keyLabel('ArrowUp'), '↑');
  assert.equal(keyLabel('F5'), 'F5');
  assert.equal(keyLabel('IntlBackslash'), 'IntlBackslash');
  assert.equal(keyLabel('KeyE', { layoutMap: { get: () => { throw new Error('x'); } } }), 'E', 'carte défaillante ignorée');
  assert.equal(keyLabel('Space', { layoutMap: new Map([['Space', ' ']]) }), 'Espace', 'libellé vide ignoré');
});

test('learnKeyLabel apprend un caractère imprimable par e.code, sans muter ni dépasser la borne', async () => {
  const { learnKeyLabel, MAX_LEARNED } = await K();
  const a = Object.freeze({});
  const b = learnKeyLabel(a, { code: 'KeyW', key: 'z' });
  assert.deepEqual({ ...b }, { KeyW: 'Z' });
  assert.equal(Object.keys(a).length, 0);
  assert.equal(learnKeyLabel(b, { code: 'KeyQ', key: 'Dead' }), b, 'touche morte ignorée');
  assert.equal(learnKeyLabel(b, { code: 'KeyQ', key: 'a', ctrlKey: true }), b, 'raccourci ignoré');
  assert.equal(learnKeyLabel(b, { code: 'KeyW', key: 'z' }), b, 'déjà connu');
  assert.equal(learnKeyLabel(b, { code: 'bad code', key: 'x' }), b);
  let many = {};
  for (let i = 0; i < MAX_LEARNED + 10; i += 1) many = learnKeyLabel(many, { code: `Key${i}x`, key: 'x' });
  assert.equal(Object.keys(many).length, MAX_LEARNED);
});

test('readLayoutMap lit navigator.keyboard.getLayoutMap avec garde', async () => {
  const { readLayoutMap } = await K();
  const map = new Map([['KeyW', 'z']]);
  assert.equal(await readLayoutMap({ keyboard: { getLayoutMap: async () => map } }), map);
  assert.equal(await readLayoutMap({}), null);
  assert.equal(await readLayoutMap(undefined), null);
  assert.equal(await readLayoutMap({ keyboard: { getLayoutMap: async () => { throw new Error('refus'); } } }), null);
});

test('keyLabel : un code hostile (nom d’une propriété héritée d’Object) donne un libellé texte, jamais une fonction', async () => {
  const { keyLabel } = await S('fp/keys.js');
  for (const code of ['constructor', 'toString', 'hasOwnProperty', 'valueOf', '__proto__']) {
    for (const languages of [['fr-FR'], ['en-US']]) {
      const l = keyLabel(code, { languages });
      assert.equal(typeof l, 'string', `${code} (${languages[0]})`);
      assert.equal(l, code);
    }
  }
});
