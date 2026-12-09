// Bulles flottantes Roue et Quêtes : pastille orange avec le nombre de nouveautés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, HUD_IDS } from './helpers/fake-dom.mjs';

const { doc, registry } = installFakeDom(HUD_IDS);
const { createInitialState } = await import('../../static/jeu/js/economy.js');
const { createController } = await import('../../static/jeu/js/controller.js');
const { createHud } = await import('../../static/jeu/js/hud.js');
const { countUnseen } = await import('../../static/jeu/js/quests-ui.js');
const { SPIN_INTERVAL_S } = await import('../../static/jeu/js/wheel.js');

const settled = (extra = {}) => {
  const ctrl = createController({ state: { ...createInitialState(0), ...extra }, rng: () => 0.3 });
  ctrl.settle();
  return ctrl.state;
};

test('countUnseen compte les quêtes jamais vues', () => {
  assert.equal(countUnseen(['a', 'b', 'c'], new Set(['a'])), 2);
  assert.equal(countUnseen([], new Set()), 0);
  assert.equal(countUnseen(['a'], new Set(['a'])), 0);
});

test('pastille de la roue : « 1 » quand le tour gratuit est prêt, cachée sinon', () => {
  const hud = createHud(doc, { onBuy() {} });
  hud.render(settled({ playSeconds: SPIN_INTERVAL_S, lastSpinAt: 0 }));
  assert.equal(registry.get('wheel-badge').hidden, false);
  assert.equal(registry.get('wheel-badge').textContent, '1');
  assert.ok(registry.get('wheel-btn').classList.contains('is-ready'));
  hud.render(settled({ playSeconds: 10, lastSpinAt: 0 }));
  assert.equal(registry.get('wheel-badge').hidden, true);
  assert.match(registry.get('wheel-label').textContent, /\d/);
});

test('pastille des quêtes : nouvelles quêtes comptées, remise à zéro à l’ouverture', () => {
  const hud = createHud(doc, { onBuy() {} });
  const state = settled();
  hud.render(state);
  assert.equal(registry.get('quests-badge').hidden, false);
  assert.equal(registry.get('quests-badge').textContent, String(state.quests.length));
  hud.questsSeen(state);
  assert.equal(registry.get('quests-badge').hidden, true);
  const next = { ...state, quests: [{ ...state.quests[0], id: 'nouvelle', base: 1 }, ...state.quests.slice(1)] };
  hud.render(next);
  assert.equal(registry.get('quests-badge').textContent, '1');
});
