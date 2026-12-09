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
  hud.render(settled({ playSeconds: SPIN_INTERVAL_S, lastSpinAt: 0, counters: { ...settled().counters, spins: 1 } }));
  assert.equal(registry.get('wheel-badge').hidden, false);
  assert.equal(registry.get('wheel-badge').textContent, '1');
  assert.ok(registry.get('wheel-btn').classList.contains('is-ready'));
  hud.render(settled({ playSeconds: 10, lastSpinAt: 0, counters: { ...settled().counters, spins: 1 } }));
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

test('pastille du bouton Tenues : nouvelles tenues comptées, remise à zéro à l’ouverture', async () => {
  const { markOutfitsSeen, unseenOutfits } = await import('../../static/jeu/js/outfits.js');
  const hud = createHud(doc, { onBuy() {} });
  const base = settled();
  hud.render(base);
  assert.equal(registry.get('outfits-badge').hidden, true);
  const unlocked = { ...base, stage: 1 };
  hud.render(unlocked);
  assert.equal(registry.get('outfits-badge').hidden, false);
  assert.equal(registry.get('outfits-badge').textContent, String(unseenOutfits(unlocked).length));
  hud.render(markOutfitsSeen(unlocked));
  assert.equal(registry.get('outfits-badge').hidden, true);
});

test('pastilles Journal et Succès : nouveau chapitre ou succès compté, remise à zéro une fois vus', async () => {
  const { markSeen, unseenChapters, unseenAchievements } = await import('../../static/jeu/js/news.js');
  const hud = createHud(doc, { onBuy() {} });
  const base = settled();
  hud.render(base);
  assert.equal(registry.get('journal-badge').hidden, true);
  assert.equal(registry.get('achievements-badge').hidden, true);
  const news = { ...base, stage: 2, achievements: { a: true, b: true } };
  hud.render(news);
  assert.equal(registry.get('journal-badge').textContent, '2');
  assert.equal(registry.get('achievements-badge').textContent, '2');
  const read = markSeen(markSeen(news, 'journal'), 'achievements');
  hud.render(read);
  assert.equal(unseenChapters(read), 0);
  assert.deepEqual(unseenAchievements(read), []);
  assert.equal(registry.get('journal-badge').hidden, true);
  assert.equal(markSeen(read, 'journal'), read);
});

test('récompenses à réclamer : en haut tant qu’elles sont nouvelles, sous les quêtes en cours une fois vues', async () => {
  const { createQuestsUi } = await import('../../static/jeu/js/quests-ui.js');
  const claimBox = registry.get('claim-box');
  const list = registry.get('quest-list');
  const calls = [];
  list.before = (n) => calls.push(['before', n]);
  list.after = (n) => calls.push(['after', n]);
  const ui = createQuestsUi(doc, {});
  const state = settled();
  const quest = state.quests[0];
  const pending = { quest, reward: quest.reward };
  ui.render({ ...state, pending: [pending] });
  ui.markSeen(); // première ouverture : récompense nouvelle → en haut
  assert.deepEqual(calls.at(-1), ['before', claimBox]);
  ui.markSeen(); // ouverture suivante : déjà vue → en bas
  assert.deepEqual(calls.at(-1), ['after', claimBox]);
  ui.render({ ...state, pending: [pending, pending] });
  ui.markSeen(); // une nouvelle récompense arrive → de nouveau en haut
  assert.deepEqual(calls.at(-1), ['before', claimBox]);
});
