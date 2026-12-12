// Fenêtre « Tenues » et toast de déblocage : DOM construit avec h(), jamais innerHTML.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom, HUD_IDS } from './helpers/fake-dom.mjs';

const { doc, registry } = installFakeDom(HUD_IDS);
const { createInitialState } = await import('../../static/jeu/js/economy.js');
const { outfitsBody } = await import('../../static/jeu/js/outfits-ui.js');
const { createBanners } = await import('../../static/jeu/js/banners.js');
const { createDialogs } = await import('../../static/jeu/js/dialogs.js');
const { OUTFITS } = await import('../../static/jeu/js/outfits.js');

const state = (extra = {}) => ({ ...createInitialState(0), ...extra });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('grille : une carte par tenue, avec aperçu, nom et état', () => {
  const body = outfitsBody(state(), { onPick() {} });
  const cards = body.querySelectorAll('button');
  assert.equal(cards.length, OUTFITS.length);
  assert.equal(body.querySelectorAll('svg').length, OUTFITS.length, 'un aperçu de couleurs par tenue');
  OUTFITS.forEach((o) => assert.ok(body.textContent.includes(o.name), o.name));
});

test('états : portée, disponible, verrouillée avec sa condition', () => {
  const body = outfitsBody(state({ stage: 1, outfit: 'basique' }), { onPick() {} });
  const [basique, orange, oldschool, , , dore] = body.querySelectorAll('button');
  assert.match(basique.textContent, /Portée/);
  assert.ok(basique.classList.contains('is-worn'));
  assert.equal(basique.getAttribute('aria-pressed'), 'true');
  assert.match(orange.textContent, /Disponible/);
  assert.equal(orange.getAttribute('aria-pressed'), 'false');
  assert.match(oldschool.textContent, /Verrouillée/);
  assert.match(oldschool.textContent, /rang Titan/);
  assert.equal(oldschool.getAttribute('aria-disabled'), 'true');
  assert.match(dore.textContent, /Panthéon/);
});

test('clic : une tenue disponible est choisie, une verrouillée ne fait rien', () => {
  const picked = [];
  const body = outfitsBody(state({ stage: 1 }), { onPick: (id) => picked.push(id) });
  const [basique, orange, oldschool] = body.querySelectorAll('button');
  oldschool.dispatch('click');
  assert.deepEqual(picked, []);
  orange.dispatch('click');
  assert.deepEqual(picked, ['orange']);
  basique.dispatch('click');
  assert.deepEqual(picked, ['orange'], 'la tenue déjà portée ne redéclenche rien');
});

test('la fenêtre s’ouvre dans le système de dialogues existant', () => {
  const dialogs = createDialogs(doc);
  dialogs.open({ title: 'Tenues', body: outfitsBody(state(), { onPick() {} }) });
  assert.ok(registry.get('dialog').open);
  assert.match(registry.get('dialog').textContent, /Tenues/);
  registry.get('dialog').close();
});

test('aucun innerHTML dans les modules de tenues', () => {
  ['outfits-ui.js', 'outfits.js', 'scene-outfit.js'].forEach((f) => {
    assert.ok(!readFileSync(new URL(`../../static/jeu/js/${f}`, import.meta.url), 'utf8').includes('innerHTML'), f);
  });
});

test('toastLater : attend la fin du toast en cours au lieu de l’effacer', async () => {
  const banners = createBanners(doc);
  banners.toast('histoire du chapitre', { ms: 120 });
  banners.toastLater('Nouvelle tenue : Doré');
  assert.equal(registry.get('toast').textContent, 'histoire du chapitre');
  await sleep(450);
  assert.equal(registry.get('toast').textContent, 'Nouvelle tenue : Doré');
});

test('toastLater : plusieurs messages s’enchaînent dans l’ordre', async () => {
  const banners = createBanners(doc);
  banners.toastLater('un', { ms: 60 });
  banners.toastLater('deux', { ms: 60 });
  await sleep(40);
  assert.equal(registry.get('toast').textContent, 'un');
  await sleep(500);
  assert.equal(registry.get('toast').textContent, 'deux');
});
