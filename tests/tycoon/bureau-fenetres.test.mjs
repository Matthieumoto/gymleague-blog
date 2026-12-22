// J1c, PC du bureau : gestionnaire de fenêtres (ui/pc/windows.js), fonctions pures. Unité : le rem. Bureau de 80 × 45 rem
// (1280 × 720 à 16 px).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const W = () => S('ui/pc/windows.js');
const PAGE = { width: 1280, height: 720, rem: 16 };
const CATALOGUE = { w: 64, h: 36 }; const AVIS = { w: 36, h: 34 };
const dans = (r, d) => { assert.ok(r.x >= 0.5 && r.x + r.w <= d.w - 0.5 + 1e-9, `x ${r.x} + ${r.w} dans ${d.w}`); assert.ok(r.y >= 3.25 && r.y + r.h <= d.h - 0.5 + 1e-9, `y ${r.y} + ${r.h} dans ${d.h}`); };

test('fenêtres : ouvrir pose la première à 15 rem du bord, les suivantes décalées, jamais hors de la zone utile', async () => {
  const { createDesk, openWindow, rectOf, activeId } = await W();
  const vide = createDesk(PAGE); assert.deepEqual([vide.w, vide.h, vide.compact, vide.windows.length, activeId(vide)], [80, 45, false, 0, null]);
  const un = openWindow(vide, 'reviews', AVIS); assert.deepEqual({ ...rectOf(un, 'reviews') }, { x: 15, y: 3.5, w: 36, h: 34 });
  const deux = openWindow(un, 'catalog', CATALOGUE); const r = rectOf(deux, 'catalog');
  dans(r, deux); assert.deepEqual([r.w, r.h, r.x], [64, 36, 15.5], 'ramenée dans l’écran, à la taille voulue'); assert.ok(r.y + r.h <= 45 - 5.5, 'une fenêtre qui s’ouvre ne passe pas sous le Dock');
  assert.equal(activeId(deux), 'catalog'); assert.equal(vide.windows.length, 0, 'états figés, jamais modifiés'); assert.ok(Object.isFrozen(deux) && Object.isFrozen(deux.windows));
});

test('fenêtres : une application déjà ouverte revient devant, sans deuxième fenêtre', async () => {
  const { createDesk, openWindow, focusWindow, activeId, minimizeWindow, windowOf } = await W();
  let d = openWindow(openWindow(createDesk(PAGE), 'reviews', AVIS), 'catalog', CATALOGUE);
  d = openWindow(d, 'reviews', AVIS); assert.deepEqual([d.windows.length, activeId(d)], [2, 'reviews']);
  d = focusWindow(d, 'catalog'); assert.deepEqual(d.windows.map((w) => w.id), ['reviews', 'catalog']);
  d = minimizeWindow(d, 'catalog'); assert.equal(windowOf(d, 'catalog').min, true); assert.equal(activeId(d), 'reviews', 'la fenêtre d’en dessous devient active');
  d = minimizeWindow(d, 'reviews'); assert.equal(activeId(d), null);
  d = openWindow(d, 'catalog', CATALOGUE); assert.equal(windowOf(d, 'catalog').min, false); assert.equal(activeId(d), 'catalog');
  assert.equal(focusWindow(d, 'inconnue'), d); assert.equal(minimizeWindow(d, 'inconnue'), d);
});

test('fenêtres : déplacer, au pointeur ou au clavier, reste borné à l’écran', async () => {
  const { createDesk, openWindow, moveWindow, nudgeWindow, rectOf } = await W();
  const d = openWindow(createDesk(PAGE), 'reviews', AVIS);
  assert.deepEqual([rectOf(moveWindow(d, 'reviews', 20, 6), 'reviews').x, rectOf(moveWindow(d, 'reviews', 20, 6), 'reviews').y], [20, 6]);
  for (const [x, y] of [[-50, -50], [500, 500], [-3, 80]]) dans(rectOf(moveWindow(d, 'reviews', x, y), 'reviews'), d);
  assert.equal(rectOf(nudgeWindow(d, 'reviews', 1, 0), 'reviews').x, 17, 'une flèche : 2 rem');
  assert.equal(rectOf(nudgeWindow(d, 'reviews', 0, -1), 'reviews').y, 3.25);
  assert.equal(moveWindow(d, 'reviews', NaN, 3), d); assert.equal(moveWindow(d, 'x', 1, 1), d);
});

test('fenêtres : agrandir laisse la barre de menus et le Dock, rétablir rend la place d’avant ; agrandie, elle ne se déplace pas', async () => {
  const { createDesk, openWindow, toggleMax, moveWindow, rectOf, windowOf } = await W();
  const d = moveWindow(openWindow(createDesk(PAGE), 'reviews', AVIS), 'reviews', 20, 6);
  const grand = toggleMax(d, 'reviews'); assert.equal(windowOf(grand, 'reviews').max, true);
  assert.deepEqual({ ...rectOf(grand, 'reviews') }, { x: 0.5, y: 3.25, w: 79, h: 45 - 3.25 - 5.5 });
  assert.equal(moveWindow(grand, 'reviews', 1, 1), grand);
  assert.deepEqual({ ...rectOf(toggleMax(grand, 'reviews'), 'reviews') }, { ...rectOf(d, 'reviews') });
});

test('fenêtres : fermer retient la place pour la session ; fermer une inconnue ne change rien', async () => {
  const { createDesk, openWindow, moveWindow, closeWindow, rectOf, windowOf } = await W();
  let d = moveWindow(openWindow(createDesk(PAGE), 'reviews', AVIS), 'reviews', 30, 8); d = closeWindow(d, 'reviews');
  assert.equal(windowOf(d, 'reviews'), null); d = openWindow(d, 'reviews', AVIS); assert.deepEqual([rectOf(d, 'reviews').x, rectOf(d, 'reviews').y], [30, 8]);
  assert.equal(closeWindow(d, 'x'), d);
});

test('fenêtres : à droite de l’écran sur demande (Finances après la clôture)', async () => {
  const { createDesk, openWindow, rectOf } = await W();
  const d = openWindow(openWindow(createDesk(PAGE), 'today', { w: 34, h: 30 }), 'money', { w: 36, h: 36 }, { side: 'right' });
  assert.equal(rectOf(d, 'money').x, 80 - 0.5 - 36);
});

test('fenêtres : page plus petite, tout reste à l’écran ; très petite page, tout est agrandi et fixe', async () => {
  const { createDesk, openWindow, resizeDesk, moveWindow, rectOf } = await W();
  let d = moveWindow(openWindow(openWindow(createDesk({ width: 1920, height: 1080, rem: 19 }), 'reviews', AVIS), 'catalog', CATALOGUE), 'reviews', 60, 20);
  d = resizeDesk(d, { width: 1024, height: 768, rem: 16.4 }); for (const w of d.windows) dans(rectOf(d, w.id), d); assert.equal(d.compact, false);
  const petit = resizeDesk(d, { width: 640, height: 360, rem: 16 }); assert.equal(petit.compact, true);
  assert.deepEqual({ ...rectOf(petit, 'reviews') }, { x: 0.5, y: 3.25, w: 39, h: 22.5 - 3.25 - 5.5 }); assert.equal(moveWindow(petit, 'reviews', 2, 5), petit);
  assert.equal(resizeDesk(petit, { width: 640, height: 360, rem: 16 }), petit, 'même taille : même objet');
  assert.equal(rectOf(petit, 'x'), null);
});
