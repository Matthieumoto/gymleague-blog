// Fumée des modules d'interface avec un faux DOM : aucune exception sur un parcours complet de l'état du jeu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, HUD_IDS } from './helpers/fake-dom.mjs';

const { doc, registry } = installFakeDom(HUD_IDS);
const { createInitialState, buy } = await import('../../static/jeu/js/economy.js');
const { createHud } = await import('../../static/jeu/js/hud.js');
const { createBanners } = await import('../../static/jeu/js/banners.js');
const { createDialogs, journalBody, achievementsBody, rivalsBody, shopBody } = await import('../../static/jeu/js/dialogs.js');
const { openRebirthDialog, openWheelDialog, openAwayDialog } = await import('../../static/jeu/js/dialog-flow.js');
const { createController } = await import('../../static/jeu/js/controller.js');
const { createEventRouter } = await import('../../static/jeu/js/ui-events.js');
const { createNumbers, formatGain } = await import('../../static/jeu/js/numbers.js');
const { createWords, wordStyle } = await import('../../static/jeu/js/words.js');
const { UPGRADES } = await import('../../static/jeu/js/config.js');

const progress = (extra) => ({ ...createInitialState(0), kg: 1e12, totalKg: 1e13, stage: 3, records: 2, rivals: 6, rebirths: 1, trophies: 3, ...extra });

test('le HUD se dessine à tous les stades sans exception, avec le bon nombre de cartes', () => {
  const hud = createHud(doc, { onBuy() {} });
  assert.equal(registry.get('upgrade-list').children.length, UPGRADES.length);
  [createInitialState(0), progress(), progress({ stage: 9, records: 40, totalKg: 1e30, kg: 1e30 })].forEach((s) => {
    const ctrl = createController({ state: s, rng: () => 0.3 });
    ctrl.settle();
    hud.render(ctrl.state);
    hud.frame(ctrl.state, 0.016, { combo: 0.5, tier: ctrl.comboTier, boost: ctrl.boostInfo(), reduced: false });
  });
  assert.equal(registry.get('quest-list').children.length, 3);
  assert.ok(registry.get('stat-kg').textContent.length > 0);
});

test('le bouton Rebirth annonce « +N trophées → production ×M » quand il est prêt', () => {
  const hud = createHud(doc, { onBuy() {} });
  hud.render({ ...progress({ trophies: 0, rebirths: 0, totalKg: 8e13, stage: 4 }) });
  const sub = registry.get('rebirth-sub').textContent;
  assert.match(sub, /^\+\d+ trophées → production ×/);
  assert.ok(registry.get('rebirth-btn').classList.contains('is-ready'));
  hud.render(createInitialState(0));
  assert.ok(registry.get('rebirth-btn').hidden);
});

test('combo : jauge et libellé suivent le palier ; bonus actifs listés', () => {
  const hud = createHud(doc, { onBuy() {} });
  const c = createController({ state: createInitialState(0), rng: () => 0.9 });
  for (let i = 0; i < 12; i += 1) c.rep(i * 80);
  hud.frame(c.state, 0.016, { combo: c.combo, tier: c.comboTier, boost: { ...c.boostInfo(), boostLeft: 20, frenzyLeft: 5, adLeft: 100 }, reduced: false });
  assert.ok(registry.get('combo').classList.contains('is-on'));
  assert.match(registry.get('combo-label').textContent, /COMBO ×/);
  assert.equal(registry.get('boosts').children.length, 3);
});

test('bannières, toasts et succès', () => {
  const banners = createBanners(doc);
  banners.toast('Disques : +10 niveaux');
  assert.equal(registry.get('toast').textContent, 'Disques : +10 niveaux');
  banners.toast('histoire', { big: true, ms: 9000 });
  assert.ok(registry.get('toast').classList.contains('is-big'));
  banners.banner('TU AS DÉPASSÉ BOB BICEPS !', { sub: 'Rival (PNJ)', kind: 'rival' });
  assert.match(registry.get('banner').textContent, /TU AS DÉPASSÉ/);
  banners.shine('Succès : Première rep', 'Faire 1 rep');
  assert.ok(registry.get('shine').classList.contains('is-on'));
});

test('le routeur d\'événements traduit chapitre, record, rival, succès, quête', () => {
  const played = [];
  const shown = [];
  const banners = { toast: (m) => shown.push(['toast', m]), banner: (t) => shown.push(['banner', t]), shine: (t) => shown.push(['shine', t]) };
  const route = createEventRouter({ banners, scene: { celebrate: (k) => played.push(k) }, synth: { play: (n) => played.push(n) } });
  const c = createController({ state: progress({ stage: 0, records: 0, rivals: 0, totalKg: 1e20, kg: 1e20 }), rng: () => 0.3 });
  const events = c.settle();
  route(events);
  assert.ok(shown.some(([k, m]) => k === 'banner' && /^Chapitre/.test(m)));
  assert.ok(shown.some(([k, m]) => k === 'banner' && /^TU AS DÉPASSÉ/.test(m)));
  assert.ok(shown.some(([k]) => k === 'shine'));
  assert.ok(played.includes('chapter') && played.includes('whoosh'));
  assert.equal(shown.filter(([k, m]) => k === 'banner' && /^TU AS DÉPASSÉ/.test(m)).length, 1, 'une seule bannière même avec plusieurs rivaux');
});

test('dialogues : Journal, Succès, Rivaux, Boutique, Rebirth, roue, absence', () => {
  const dialogs = createDialogs(doc);
  const state = progress({ records: 30, stage: 9, achievements: { 'rep-1': true } });
  [journalBody(state), achievementsBody(state), rivalsBody(state), shopBody(state, { onBuy() {} })].forEach((body) => assert.ok(body.textContent.length > 20));
  assert.ok(journalBody(state).textContent.includes('Record du monde n° 30'));
  assert.ok(rivalsBody(state).textContent.includes('Rivaux (PNJ)'));
  const c = createController({ state: { ...state, kg: 1e15, totalKg: 1e30 }, rng: () => 0.5 });
  let confirmed = 0;
  openRebirthDialog(dialogs, c.rebirthPreview(), () => { confirmed += 1; });
  assert.ok(registry.get('dialog').open);
  assert.match(registry.get('dialog').textContent, /Tu gardes/);
  assert.match(registry.get('dialog').textContent, /Tu perds/);
  openWheelDialog(dialogs, { ...state, playSeconds: 5 * 3600 }, { reduced: true, onSpin: (free) => c.spin({ free }), adSpin: null });
  assert.match(registry.get('dialog').textContent, /Tourner la roue/);
  let collected = 0;
  openAwayDialog(dialogs, { seconds: 7200, kg: 5e6, reps: 1440, capped: false }, { reduced: true, onCollect: () => { collected += 1; }, adDouble: null });
  assert.match(registry.get('dialog').textContent, /Pendant ton absence, il a poussé 1440 reps/);
  registry.get('dialog').close();
  assert.equal(collected, 1);
  assert.equal(confirmed, 0, 'rien n\'est confirmé tout seul');
});

test('nombres flottants et mots : création, mise à jour, nettoyage', () => {
  const layer = doc.createElement('g');
  const numbers = createNumbers(layer, () => false);
  numbers.spawn({ x: 100, y: 100 }, 1234, 5, true, 0, 10);
  numbers.spawn({ x: 100, y: 100 }, 1.5e7, 20, false, 0);
  assert.equal(numbers.count, 2);
  numbers.update(100);
  numbers.update(5000);
  assert.equal(numbers.count, 0);
  assert.equal(formatGain(1234).replace(/\s/g, ' '), '+1 234 kg');
  const words = createWords(layer, () => false);
  words.spawn({ x: 0, y: 0 }, 'CRITIQUE !', 60, 0, 1, wordStyle(4, true));
  words.update(100);
  assert.equal(words.count, 1);
  words.update(5000);
  assert.equal(words.count, 0);
});

test('amélioration achetée par lot depuis le HUD', () => {
  const calls = [];
  const hud = createHud(doc, { onBuy: (id, amount) => calls.push([id, amount]) });
  hud.render({ ...createInitialState(0), kg: 1e6 });
  const buyButtons = registry.get('upgrade-list').children.at(-UPGRADES.length).querySelectorAll('button');
  buyButtons[0].dispatch('click');
  assert.deepEqual(calls[0], ['plates', 1]);
  assert.equal(buy({ ...createInitialState(0), kg: 1e6 }, 'plates', 10).levels.plates, 10);
});
