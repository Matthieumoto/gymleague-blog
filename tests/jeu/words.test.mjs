import test from 'node:test';
import assert from 'node:assert/strict';
import { pickWord, wordSize, wordFrame } from '../../static/jeu/js/words.js';
import { WORD_LIFETIME_MS, MAX_FLOATING_WORDS } from '../../static/jeu/js/config.js';

test('les variantes de HUSS dépendent du poids', () => {
  assert.deepEqual(new Set([0, 0.4, 0.9].map((r) => pickWord(20, () => r))), new Set(['HUSS', 'HUSS !', 'HUUSS']));
  assert.ok(pickWord(200, () => 0.99).includes('!'));
});

test('le texte grossit avec le poids, borné', () => {
  assert.ok(wordSize(145) > wordSize(20));
  assert.ok(wordSize(10000) <= 92);
});

test('le mot monte, grossit puis s\'efface en ~700 ms', () => {
  assert.equal(WORD_LIFETIME_MS, 700);
  const start = wordFrame(0);
  const mid = wordFrame(350);
  const end = wordFrame(WORD_LIFETIME_MS);
  assert.ok(mid.dy < start.dy, 'monte');
  assert.ok(mid.scale > start.scale, 'grossit');
  assert.equal(start.opacity, 1);
  assert.ok(end.opacity < 1e-9);
});

test('mouvement réduit : pas de déplacement, juste un fondu', () => {
  const f = wordFrame(400, 1, true);
  assert.equal(f.dx, 0);
  assert.equal(f.dy, 0);
  assert.equal(f.rot, 0);
  assert.ok(f.opacity < 1 && f.opacity > 0);
});

test('plafond de 3 mots simultanés (lisibilité)', () => {
  assert.equal(MAX_FLOATING_WORDS, 3);
});

import { wordStyle, wordForRep, CRIT_WORD, SLANG, COMBO_FILLS } from '../../static/jeu/js/words.js';

test('critique : le mot CRITIQUE ! prime sur tout le reste', () => {
  assert.equal(wordForRep({ weight: 50, crit: true, tierIndex: 4, rng: () => 0 }), CRIT_WORD);
});

test('combo élevé : parfois un mot d\'argot, jamais avant le palier 3', () => {
  assert.ok(SLANG.includes(wordForRep({ weight: 50, tierIndex: 4, rng: () => 0.1 })));
  assert.ok(!SLANG.includes(wordForRep({ weight: 50, tierIndex: 2, rng: () => 0.1 })));
  assert.ok(!SLANG.includes(wordForRep({ weight: 50, tierIndex: 4, rng: () => 0.9 })));
  assert.ok(!SLANG.some((w) => w.includes('AURA')) && SLANG.includes('SIGMA') && SLANG.includes('GOATED') && SLANG.includes('W') && SLANG.includes('INSANE'));
});

test('couleur et taille des mots selon le combo, sans arc-en-ciel', () => {
  assert.equal(wordStyle(-1).fill, '#ffffff');
  assert.equal(wordStyle(-1).scale, 1);
  assert.ok(wordStyle(3).scale > wordStyle(1).scale);
  assert.equal(wordStyle(4).rainbow, false);
  assert.equal(wordStyle(0, true).fill, wordStyle(1).fill, 'un critique monte d\'un palier');
  assert.ok(!COMBO_FILLS.includes('rainbow'));
  assert.equal(wordStyle(99, true).fill, COMBO_FILLS.at(-1));
});
