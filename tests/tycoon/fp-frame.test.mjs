import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const F = () => S('fp/frame.js');
const NONE = Object.freeze({ forward: false, back: false, left: false, right: false, run: false });
const SPEEDS = Object.freeze({ walkSpeed: 1.5, runSpeed: 2.6 });
// Pas libre (aucun solide) et pas contre un mur en x = 2.
const free = (p, d) => ({ x: p.x + d.x, z: p.z + d.z, blocked: false });
const wallAt2 = (p, d) => { const x = Math.min(1.7, p.x + d.x); return { x, z: p.z + d.z, blocked: x !== p.x + d.x }; };

test('corps : point d’apparition, regard horizontal, foulée et balancement nuls', async () => {
  const { bodyAt } = await F();
  const b = bodyAt({ x: 5.1, z: 1, yaw: 0.25 });
  assert.deepEqual({ ...b }, { x: 5.1, z: 1, yaw: 0.25, pitch: 0, stride: 0, bob: 0 });
  assert.ok(Object.isFrozen(b));
  assert.equal(bodyAt({ x: 1, z: 2 }).yaw, 0);
});

test('pas d’image : marche vers l’avant à la vitesse de CFG.player, temps réel, indépendant de la cadence', async () => {
  const { bodyAt, stepBody } = await F();
  let b = bodyAt({ x: 5, z: 1, yaw: 0 });
  for (let i = 0; i < 60; i += 1) b = stepBody(b, { actions: { ...NONE, forward: true }, dt: 1 / 60, enabled: true, headBob: true, speeds: SPEEDS }, free).body;
  assert.ok(Math.abs(b.z - 2.5) < 1e-9, `1,5 m en 1 s, obtenu ${b.z}`);
  let c = bodyAt({ x: 5, z: 1, yaw: 0 });
  for (let i = 0; i < 20; i += 1) c = stepBody(c, { actions: { ...NONE, forward: true }, dt: 1 / 20, enabled: true, headBob: true, speeds: SPEEDS }, free).body;
  assert.ok(Math.abs(c.z - b.z) < 1e-9, '20 images par seconde : même distance');
});

test('pas d’image : la course va plus vite, un long gel d’image est écrêté', async () => {
  const { bodyAt, stepBody, MAX_FRAME_DT } = await F();
  const b = bodyAt({ x: 5, z: 1, yaw: Math.PI / 2 });
  const r = stepBody(b, { actions: { ...NONE, forward: true, run: true }, dt: 0.05, enabled: true, headBob: false, speeds: SPEEDS }, free);
  assert.ok(Math.abs(r.body.x - (5 + 2.6 * 0.05)) < 1e-9);
  assert.equal(r.running, true);
  const long = stepBody(b, { actions: { ...NONE, forward: true }, dt: 3, enabled: true, headBob: false, speeds: SPEEDS }, free);
  assert.ok(Math.abs(long.body.x - (5 + 1.5 * MAX_FRAME_DT)) < 1e-9, 'gel de 3 s : pas plus de MAX_FRAME_DT');
  const bad = stepBody(b, { actions: { ...NONE, forward: true }, dt: Number.NaN, enabled: true, headBob: false, speeds: SPEEDS }, free);
  assert.equal(bad.body.x, 5);
});

test('pas d’image : immobile hors du jeu (menu, feuille, pause), les collisions viennent du pas fourni', async () => {
  const { bodyAt, stepBody } = await F();
  const b = bodyAt({ x: 1, z: 1, yaw: Math.PI / 2 });
  const off = stepBody(b, { actions: { ...NONE, forward: true }, dt: 0.1, enabled: false, headBob: true, speeds: SPEEDS }, free);
  assert.equal(off.body.x, 1); assert.equal(off.moved, 0);
  let w = b;
  for (let i = 0; i < 30; i += 1) w = stepBody(w, { actions: { ...NONE, forward: true }, dt: 0.1, enabled: true, headBob: true, speeds: SPEEDS }, wallAt2).body;
  assert.equal(w.x, 1.7, 'arrêté par le mur');
});

test('foulée : un pas compté tous les 0,95 m en marchant ; balancement présent en marche, revenu à zéro à l’arrêt', async () => {
  const { bodyAt, stepBody } = await F();
  let b = bodyAt({ x: 5, z: 1, yaw: 0 }); let steps = 0; let minBob = 0;
  for (let i = 0; i < 100; i += 1) {
    const r = stepBody(b, { actions: { ...NONE, forward: true }, dt: 0.02, enabled: true, headBob: true, speeds: SPEEDS }, free);
    steps += r.steps; b = r.body; minBob = Math.min(minBob, b.bob);
  }
  assert.equal(steps, Math.floor(3 / 0.95), '3 m parcourus');
  assert.ok(minBob < -0.01, 'la tête descend à la pose du pied');
  for (let i = 0; i < 60; i += 1) b = stepBody(b, { actions: NONE, dt: 0.02, enabled: true, headBob: true, speeds: SPEEDS }, free).body;
  assert.ok(Math.abs(b.bob) < 1e-3, `balancement revenu à zéro (${b.bob})`);
});

test('balancement désactivé par le réglage : la tête ne bouge pas', async () => {
  const { bodyAt, stepBody } = await F();
  let b = bodyAt({ x: 5, z: 1, yaw: 0 });
  for (let i = 0; i < 50; i += 1) b = stepBody(b, { actions: { ...NONE, forward: true }, dt: 0.02, enabled: true, headBob: false, speeds: SPEEDS }, free).body;
  assert.equal(b.bob, 0);
});

test('regard et téléportation : copies figées, valeurs invalides refusées', async () => {
  const { bodyAt, withLook, teleportBody } = await F();
  const b = bodyAt({ x: 5, z: 1, yaw: 0 });
  const l = withLook(b, { yaw: 1, pitch: -0.2 });
  assert.deepEqual([l.yaw, l.pitch, l.x], [1, -0.2, 5]);
  assert.ok(Object.isFrozen(l));
  const t = teleportBody(b, { x: 2, z: 3, yaw: 0.5, pitch: 0.1 });
  assert.deepEqual([t.x, t.z, t.yaw, t.pitch, t.stride], [2, 3, 0.5, 0.1, 0]);
  assert.equal(teleportBody(b, { x: Number.NaN, z: 3 }), null);
  assert.equal(teleportBody(b, { x: 2, z: 3 }).yaw, 0, 'cap gardé s’il est absent');
  assert.equal(teleportBody(b, { x: 2, z: 3, pitch: 3 }).pitch, (85 * Math.PI) / 180, 'tangage borné');
});
