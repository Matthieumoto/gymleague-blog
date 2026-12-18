// Combos et effets d'ouverture des caisses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_COMBO, nextCombo } from '../../static/jeu/js/crate-fx.js';
import { PRIZES } from '../../static/jeu/js/crates.js';

const by = (rarity) => PRIZES.find((p) => p.rarity === rarity);
const chain = (...rarities) => rarities.reduce((c, r) => nextCombo(c, by(r)), EMPTY_COMBO);

test('×15 = feu d’artifice, ×6 = flammes, le reste sans effet', () => {
  assert.equal(chain('legendary').effect, 'firework');
  assert.equal(chain('epic').effect, 'flame');
  assert.equal(chain('common').effect, null);
  assert.equal(chain('lose').effect, null);
});

test('les gains d’affilée font monter le combo, une perte le remet à zéro', () => {
  assert.equal(chain('common', 'rare', 'epic').streak, 3);
  assert.equal(chain('common', 'common', 'lose').streak, 0);
});

test('le meilleur combo reste après une perte', () => {
  assert.equal(chain('common', 'common', 'common', 'lose', 'common').best, 3);
});

test('chaque ×15 de la même ouverture ajoute des feux d’artifice, avec un plafond', () => {
  assert.equal(chain('legendary').power, 1);
  assert.equal(chain('legendary', 'lose', 'legendary').power, 2);
  assert.equal(chain(...Array(12).fill('legendary')).power, 6);
});
