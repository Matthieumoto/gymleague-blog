import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const P = () => S('fp/placement.js');
const EYE = Object.freeze({ x: 6, y: 1.65, z: 2 });
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

test('rayon du réticule : point du sol visé (y = 0)', async () => {
  const { aimFloor } = await P();
  const a = aimFloor({ eye: EYE, yaw: 0, pitch: -Math.atan2(1.65, 2) });
  assert.equal(a.clamped, false);
  assert.ok(near(a.x, 6) && near(a.z, 4));
  assert.ok(near(a.distance, 2));
  assert.ok(Object.isFrozen(a));
  const right = aimFloor({ eye: EYE, yaw: Math.PI / 2, pitch: -Math.atan2(1.65, 1.5) });
  assert.ok(near(right.x, 7.5) && near(right.z, 2), 'cap π/2 : vers +x');
});

test('portée de 4 m : au-delà, ou en regardant vers le haut, la machine reste à 4 m dans l’axe du regard', async () => {
  const { aimFloor, PLACE_MAX_DISTANCE } = await P();
  assert.equal(PLACE_MAX_DISTANCE, 4);
  const far = aimFloor({ eye: EYE, yaw: 0, pitch: -0.1 });
  assert.equal(far.clamped, true);
  assert.ok(near(far.distance, 4) && near(far.z, 6) && near(far.x, 6));
  const up = aimFloor({ eye: EYE, yaw: Math.PI, pitch: 0.4 });
  assert.equal(up.clamped, true);
  assert.ok(near(up.z, -2));
  const custom = aimFloor({ eye: EYE, yaw: 0, pitch: -0.1, maxDistance: 2.5 });
  assert.ok(near(custom.distance, 2.5));
  const flat = aimFloor({ eye: EYE, yaw: 0, pitch: 0 });
  assert.equal(flat.clamped, true, 'regard horizontal : jamais de division par zéro');
  const bad = aimFloor({ eye: { x: Number.NaN, y: 1.65, z: 2 }, yaw: 0, pitch: -0.5 });
  assert.equal(bad, null, 'œil invalide : aucun point');
});

test('aimant 50 / 25 cm, bascule avec M', async () => {
  const { snapToGrid, toggleSnap, SNAP_STEPS, DEFAULT_SNAP } = await P();
  assert.deepEqual([...SNAP_STEPS], [0.5, 0.25]);
  assert.equal(DEFAULT_SNAP, 0.5);
  assert.deepEqual({ ...snapToGrid({ x: 3.37, z: 5.12 }, 0.5) }, { x: 3.5, z: 5 });
  assert.deepEqual({ ...snapToGrid({ x: 3.37, z: 5.12 }, 0.25) }, { x: 3.25, z: 5 });
  assert.deepEqual({ ...snapToGrid({ x: 0.1 + 0.2, z: 7.374999 }, 0.25) }, { x: 0.25, z: 7.25 }, 'pas d’erreur d’arrondi visible');
  assert.deepEqual({ ...snapToGrid({ x: 3.37, z: 5.12 }, 0) }, { x: 3.37, z: 5.12 }, 'pas invalide : point brut');
  assert.equal(toggleSnap(0.5), 0.25);
  assert.equal(toggleSnap(0.25), 0.5);
  assert.equal(toggleSnap(1), 0.5);
});

test('R pivote d’un quart de tour (0 à 3)', async () => {
  const { rotateQuarter } = await P();
  assert.equal(rotateQuarter(0), 1);
  assert.equal(rotateQuarter(3), 0);
  assert.equal(rotateQuarter(0, -1), 3);
  assert.equal(rotateQuarter(5, 0), 1);
  assert.equal(rotateQuarter(Number.NaN), 1);
});

test('touches de pose : R pivote, M bascule l’aimant (M d’un clavier QWERTY ou AZERTY)', async () => {
  const { placingKeyAction } = await P();
  assert.equal(placingKeyAction('KeyR'), 'rotate');
  assert.equal(placingKeyAction('KeyM'), 'snap');
  assert.equal(placingKeyAction('Semicolon'), 'snap', 'AZERTY : M est à la place du point-virgule');
  assert.equal(placingKeyAction('KeyX', 'm'), 'snap', 'repli sur le caractère tapé');
  assert.equal(placingKeyAction('KeyX', 'R'), 'rotate');
  assert.equal(placingKeyAction('KeyX', 'x'), null);
  assert.equal(placingKeyAction(undefined), null);
  assert.equal(placingKeyAction('Backspace'), 'cancel', 'Retour arrière annule sans libérer la souris');
  assert.equal(placingKeyAction('Escape'), 'cancel');
});

test('pose en main : la machine suit le point visé, aimantée ; R et M changent la pose sans perdre la visée', async () => {
  const { startPlacing, placingAim, placingKey, placementCommand } = await P();
  let p = startPlacing({ def: 'bench', itemId: 'i1' });
  assert.equal(p.def, 'bench'); assert.equal(p.rot, 0); assert.equal(p.step, 0.5);
  assert.equal(p.x, null);
  assert.equal(placementCommand(p, EYE), null, 'rien visé : rien à poser');
  p = placingAim(p, { eye: EYE, yaw: 0.1, pitch: -0.6 });
  const raw = p.aim;
  assert.ok(near(p.x % 0.5, 0) && near(p.z % 0.5, 0), 'aimanté à 50 cm');
  assert.ok(Math.abs(p.x - raw.x) <= 0.25 + 1e-9);
  p = placingKey(p, 'snap');
  assert.equal(p.step, 0.25);
  assert.ok(near((p.z * 4) % 1, 0), 're-aimanté à 25 cm depuis le point brut');
  p = placingKey(p, 'rotate');
  assert.equal(p.rot, 1);
  assert.equal(placingKey(p, 'inconnu'), p);
  const cmd = placementCommand(p, { x: 6, z: 2 });
  assert.deepEqual({ ...cmd }, { itemId: 'i1', uid: undefined, x: p.x, z: p.z, rot: 1, player: { x: 6, z: 2 } });
  const fromStock = startPlacing({ def: 'lockers', uid: 'u7', rot: 3, step: 0.25 });
  assert.equal(fromStock.rot, 3); assert.equal(fromStock.step, 0.25);
  assert.equal(startPlacing({ def: 'wc', step: 0.3 }).step, 0.5, 'pas inconnu : 50 cm');
  assert.equal(placingAim(p, { eye: { x: Number.NaN, y: 1, z: 1 }, yaw: 0, pitch: -1 }), p, 'visée invalide ignorée');
  assert.ok(Object.isFrozen(p));
});

// JOU-01 : la visée s'arrête au premier mur. Un point du sol caché (visible(p) faux) n'est jamais posable : le fantôme reste
// au pied du mur, refusé, et le clic ne pose rien.
test('visée coupée au premier mur : fantôme au pied du mur, marqué caché, aucune commande de pose', async () => {
  const { startPlacing, placingAim, placingKey, placementCommand, clipAim, HIDDEN_MESSAGE } = await P();
  const eye = { x: 3.5, y: 1.65, z: 3.5 };
  const wallAt = 4.2;
  const visible = (p) => p.x < wallAt;          // un mur plein en x = 4,2
  const view = { eye, yaw: Math.PI / 2, pitch: -0.4 };
  let p = placingAim(startPlacing({ def: 'treadmill', uid: 'u1' }), view, { visible });
  assert.equal(p.hidden, true);
  assert.ok(p.aim.x < wallAt && p.aim.x >= wallAt - 0.06, `au pied du mur (${p.aim.x})`);
  assert.ok(near(p.aim.z, 3.5, 1e-6));
  assert.equal(placementCommand(p, { x: 3.5, z: 3.5 }), null, 'caché : rien à poser');
  assert.equal(HIDDEN_MESSAGE, 'Un mur cache cet endroit. Vise un sol que tu vois.');
  p = placingKey(p, 'snap');
  assert.equal(p.hidden, true, 'changer l’aimant ne rend pas visible');
  const seen = placingAim(p, { eye, yaw: Math.PI / 2, pitch: -1.2 }, { visible });
  assert.equal(seen.hidden, false, 'point visible : pose possible');
  assert.ok(placementCommand(seen, { x: 3.5, z: 3.5 }));
  const free = placingAim(startPlacing({ def: 'treadmill', uid: 'u1' }), view);
  assert.equal(free.hidden, false, 'sans test de visibilité : comportement d’avant');
  assert.ok(free.x > wallAt);
  const raw = { x: 7.4, z: 3.5, distance: 3.9, clamped: false };
  assert.equal(clipAim(raw, eye, () => true), raw, 'visible : inchangé');
  assert.equal(clipAim(null, eye, visible), null);
  const blocked = clipAim(raw, eye, () => false);
  assert.deepEqual([blocked.x, blocked.z, blocked.distance, blocked.hidden], [eye.x, eye.z, 0, true], 'rien de visible : aux pieds du joueur');
  assert.ok(Object.isFrozen(blocked));
});

test('fantôme : vert si la pose est acceptée, rouge hachuré avec le message de validatePlacement sinon', async () => {
  const { ghostLook, placementHint } = await P();
  const ok = ghostLook({ ok: true }, { step: 0.5 });
  assert.equal(ok.tone, 'ok');
  assert.equal(ok.hatched, false);
  assert.match(ok.message, /Clic pour poser/);
  assert.match(ok.hint, /R pour pivoter/);
  assert.match(ok.hint, /M : aimant 50 cm/);
  const ko = ghostLook({ ok: false, code: 'overlap', message: 'Superposition avec Banc bleu.' }, { step: 0.25 });
  assert.equal(ko.tone, 'refused');
  assert.equal(ko.hatched, true);
  assert.equal(ko.message, 'Superposition avec Banc bleu.');
  assert.match(ko.hint, /aimant 25 cm/);
  assert.equal(ghostLook(null).tone, 'refused');
  assert.match(ghostLook(null).message, /Impossible de poser ici/);
  assert.match(placementHint(0.5), /clic droit pour annuler$/, 'annuler sans libérer la souris (JOU-02)');
  assert.match(placementHint(0.5), /Tab : vue plan/);
  assert.ok(Object.isFrozen(ok));
});
