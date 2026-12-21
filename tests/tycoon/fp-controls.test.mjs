import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const C = () => S('fp/controls.js');
const near = (a, b, eps = 1e-9, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≈ ${b}`);
const none = { forward: false, back: false, left: false, right: false, run: false };

test('forwardVector : cap 0 vers le fond de la salle (+z), cap 90° vers la droite (+x)', async () => {
  const { forwardVector, rightVector } = await C();
  near(forwardVector(0).x, 0); near(forwardVector(0).z, 1);
  near(forwardVector(Math.PI / 2).x, 1); near(forwardVector(Math.PI / 2).z, 0);
  near(rightVector(0).x, 1); near(rightVector(0).z, 0);
});

test('moveIntent : aucune touche, arrêt ; avancer suit le cap à la vitesse de marche', async () => {
  const { moveIntent, WALK_SPEED, RUN_SPEED } = await C();
  const still = moveIntent(none, 0);
  assert.deepEqual([still.x, still.z, still.speed, still.moving], [0, 0, 0, false]);
  const fwd = moveIntent({ ...none, forward: true }, 0);
  near(fwd.x, 0); near(fwd.z, WALK_SPEED); assert.equal(fwd.moving, true); assert.equal(fwd.running, false);
  const right = moveIntent({ ...none, right: true }, 0);
  near(right.x, WALK_SPEED); near(right.z, 0);
  const turned = moveIntent({ ...none, forward: true }, Math.PI / 2);
  near(turned.x, WALK_SPEED); near(turned.z, 0, 1e-9);
  const run = moveIntent({ ...none, back: true, run: true }, 0);
  near(run.z, -RUN_SPEED); assert.equal(run.running, true);
  assert.ok(Object.isFrozen(run));
});

test('moveIntent : la diagonale n’est pas plus rapide et les touches opposées s’annulent', async () => {
  const { moveIntent, WALK_SPEED } = await C();
  const diag = moveIntent({ ...none, forward: true, left: true }, 0.7);
  near(Math.hypot(diag.x, diag.z), WALK_SPEED, 1e-9, 'norme');
  near(diag.speed, WALK_SPEED);
  const cancel = moveIntent({ ...none, forward: true, back: true }, 0);
  assert.equal(cancel.moving, false);
  const all = moveIntent({ forward: true, back: true, left: true, right: true, run: true }, 0);
  assert.equal(all.moving, false);
  assert.equal(all.running, false, 'courir sur place ne compte pas');
  const custom = moveIntent({ ...none, forward: true }, 0, { walkSpeed: 1 });
  near(custom.z, 1);
});

test('look : la souris tourne le cap et le tangage, avec sensibilité et inversion', async () => {
  const { look, LOOK_RAD_PER_PX } = await C();
  const v = look({ yaw: 0, pitch: 0 }, 100, 0, { sensitivity: 1, invertY: false });
  near(v.yaw, 100 * LOOK_RAD_PER_PX); near(v.pitch, 0);
  const down = look({ yaw: 0, pitch: 0 }, 0, 50, { sensitivity: 2, invertY: false });
  near(down.pitch, -100 * LOOK_RAD_PER_PX, 1e-12, 'souris vers le bas : regard vers le bas');
  const inv = look({ yaw: 0, pitch: 0 }, 0, 50, { sensitivity: 2, invertY: true });
  near(inv.pitch, 100 * LOOK_RAD_PER_PX, 1e-12);
  assert.ok(Object.isFrozen(v));
});

test('look : tangage borné à ±85°, cap ramené dans ]-π, π], pics de souris écrêtés', async () => {
  const { look, MAX_PITCH, MAX_MOUSE_DELTA, LOOK_RAD_PER_PX } = await C();
  near(MAX_PITCH, (85 * Math.PI) / 180);
  assert.equal(look({ yaw: 0, pitch: 0 }, 0, -1e6, { sensitivity: 5 }).pitch, MAX_PITCH);
  assert.equal(look({ yaw: 0, pitch: 0 }, 0, 1e6, { sensitivity: 5 }).pitch, -MAX_PITCH);
  const wrap = look({ yaw: Math.PI - 0.01, pitch: 0 }, 20, 0, { sensitivity: 1 });
  assert.ok(wrap.yaw > -Math.PI && wrap.yaw <= Math.PI);
  assert.ok(wrap.yaw < 0, 'passe de l’autre côté');
  const spike = look({ yaw: 0, pitch: 0 }, 1e5, 0, { sensitivity: 1 });
  near(spike.yaw, MAX_MOUSE_DELTA * LOOK_RAD_PER_PX);
  const nan = look({ yaw: 0.5, pitch: 0.1 }, Number.NaN, undefined, {});
  near(nan.yaw, 0.5); near(nan.pitch, 0.1);
});

test('cameraEuler : ordre YXZ, rotation y = -cap, pour le repère rendu Vector3(x, y, -z)', async () => {
  const { cameraEuler, forwardVector } = await C();
  const yaw = 0.9; const pitch = 0.3;
  const e = cameraEuler(yaw, pitch);
  assert.equal(e.order, 'YXZ'); near(e.x, pitch); near(e.y, -yaw); assert.equal(e.z, 0);
  // Direction de la caméra Three.js (0, 0, -1) tournée par YXZ, ramenée au repère de la simulation (z = -z rendu).
  const dir = { x: -Math.sin(e.y) * Math.cos(e.x), y: Math.sin(e.x), z: Math.cos(e.y) * Math.cos(e.x) };
  const f = forwardVector(yaw);
  near(dir.x / Math.cos(pitch), f.x, 1e-12); near(dir.z / Math.cos(pitch), f.z, 1e-12); near(dir.y, Math.sin(pitch));
});

test('strideAdvance compte les pas à la longueur de foulée, sans muter', async () => {
  const { strideAdvance, STEP_LENGTH } = await C();
  const a = strideAdvance(0, 0.5, 0.7);
  assert.deepEqual([a.steps, a.phase], [0, 0.5 / 0.7]);
  const b = strideAdvance(a.stride, 0.3, 0.7);
  assert.equal(b.steps, 1); near(b.stride, 0.1, 1e-12);
  const c = strideAdvance(0, 2.2, 0.7);
  assert.equal(c.steps, 3);
  const d = strideAdvance(0.2, 0, 0.7);
  assert.equal(d.steps, 0); near(d.stride, 0.2);
  assert.equal(strideAdvance(0.2, -1, 0.7).steps, 0, 'distance négative ignorée');
  assert.equal(strideAdvance(0.2, 1, 0).steps, 0, 'foulée nulle ignorée');
  assert.ok(STEP_LENGTH.run > STEP_LENGTH.walk);
});

test('headBob : léger, nul à l’arrêt ou désactivé, proportionnel à la vitesse', async () => {
  const { headBob, BOB_AMPLITUDE } = await C();
  assert.equal(headBob(0.5, 1, false), 0);
  assert.equal(headBob(0.5, 0, true), 0);
  near(headBob(0, 1, true), -BOB_AMPLITUDE, 1e-12, 'bas à la pose du pied');
  near(headBob(0.5, 1, true), 0, 1e-12, 'haut à mi-foulée');
  near(headBob(0, 0.5, true), -BOB_AMPLITUDE / 2, 1e-12);
  near(headBob(0, 3, true), -BOB_AMPLITUDE, 1e-12, 'borné à l’amplitude');
  assert.ok(BOB_AMPLITUDE <= 0.04, 'léger (mal des transports)');
});

test('smoothToward rapproche une valeur de sa cible sans la dépasser', async () => {
  const { smoothToward } = await C();
  const v = smoothToward(0, 1, 0.1, 10);
  assert.ok(v > 0 && v < 1);
  assert.equal(smoothToward(0.4, 0.4, 0.1, 10), 0.4);
  near(smoothToward(0, 1, 100, 10), 1, 1e-9);
  assert.equal(smoothToward(0.3, 1, 0, 10), 0.3);
});

test('surfaceAt : parquet côté accueil, caoutchouc ailleurs, frontière en paramètre', async () => {
  const { surfaceAt, SURFACES } = await C();
  assert.equal(surfaceAt({ x: 6, z: 1 }, 2.4), SURFACES.PARQUET);
  assert.equal(surfaceAt({ x: 6, z: 2.4 }, 2.4), SURFACES.RUBBER);
  const zones = [{ x0: 0, z0: 0, x1: 4, z1: 3 }];
  assert.equal(surfaceAt({ x: 2, z: 2 }, zones), SURFACES.PARQUET);
  assert.equal(surfaceAt({ x: 5, z: 2 }, zones), SURFACES.RUBBER);
  assert.equal(surfaceAt({ x: 2, z: 2 }, null), SURFACES.RUBBER);
  assert.equal(surfaceAt({ x: 2, z: 2 }, [null, { x0: 0 }]), SURFACES.RUBBER, 'zone mal formée ignorée');
});
