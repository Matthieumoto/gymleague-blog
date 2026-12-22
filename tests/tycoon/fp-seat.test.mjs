import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const T = () => S('fp/seat.js');
const PC = Object.freeze({ id: 'pc', x0: 0.625, x1: 1.175, z0: 4.03, z1: 4.08, y0: 0.8, y1: 1.15 });
const STAND = Object.freeze({ x: 0.9, y: 1.65, z: 3.0, yaw: 0.4, pitch: -0.1 });
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const samePose = (a, b, eps = 1e-9) => ['x', 'y', 'z', 'yaw', 'pitch'].every((k) => near(a[k], b[k], eps));

test('adoucissement : bornes 0 et 1, symétrique, croissant', async () => {
  const { easeInOut } = await T();
  assert.equal(easeInOut(0), 0);
  assert.equal(easeInOut(1), 1);
  assert.equal(easeInOut(-2), 0);
  assert.equal(easeInOut(3), 1);
  assert.ok(near(easeInOut(0.5), 0.5));
  assert.ok(near(easeInOut(0.2) + easeInOut(0.8), 1));
  let last = -1;
  for (let i = 0; i <= 20; i += 1) { const v = easeInOut(i / 20); assert.ok(v >= last); last = v; }
  assert.ok(easeInOut(0.1) < 0.1, 'départ doux');
});

test('interpolation d’angle par le plus court chemin, à travers ±π', async () => {
  const { lerpAngle, lerpPose } = await T();
  assert.ok(near(lerpAngle(0, 1, 0.5), 0.5));
  const a = lerpAngle(3, -3, 0.5);
  assert.ok(Math.abs(Math.abs(a) - Math.PI) < 1e-9, 'passe par π, pas par 0');
  const p = lerpPose({ x: 0, y: 1, z: 2, yaw: 0, pitch: 0 }, { x: 2, y: 2, z: 4, yaw: 1, pitch: -0.5 }, 0.5);
  assert.ok(samePose(p, { x: 1, y: 1.5, z: 3, yaw: 0.5, pitch: -0.25 }));
  assert.ok(Object.isFrozen(p));
});

test('pose cadrée : face à l’écran du PC, à hauteur d’œil assis, regard posé sur le centre de l’écran', async () => {
  const { seatedPose, SEATED_EYE_HEIGHT, SEAT_DISTANCE } = await T();
  const pose = seatedPose(PC, { from: { x: 0.9, z: 3.25 } });
  assert.ok(near(pose.x, 0.9));
  assert.ok(pose.z < PC.z0 && pose.z > PC.z0 - SEAT_DISTANCE.max - 1e-9, 'devant l’écran, du côté de la chaise');
  assert.equal(pose.y, SEATED_EYE_HEIGHT);
  assert.ok(near(pose.yaw, 0), 'regard vers +z');
  assert.ok(pose.pitch < 0 && pose.pitch > -0.5, 'léger regard vers le bas');
  const cy = (PC.y0 + PC.y1) / 2;
  assert.ok(near(Math.tan(-pose.pitch) * (PC.z0 - pose.z), pose.y - cy, 1e-9), 'le centre de l’écran est dans l’axe du regard');
  assert.ok(Object.isFrozen(pose));
  const behind = seatedPose(PC, { from: { x: 0.9, z: 5 } });
  assert.ok(behind.z > PC.z1);
  assert.ok(near(Math.abs(behind.yaw), Math.PI), 'de l’autre côté : regard vers -z');
  const side = seatedPose({ x0: 3, x1: 3.05, z0: 2, z1: 2.6, y0: 0.8, y1: 1.15 }, { from: { x: 2, z: 2.3 } });
  assert.ok(near(side.yaw, Math.PI / 2) && side.x < 3, 'écran tourné vers -x : on le regarde vers +x');
  const sideB = seatedPose({ x0: 3, x1: 3.05, z0: 2, z1: 2.6, y0: 0.8, y1: 1.15 }, { from: { x: 4, z: 2.3 } });
  assert.ok(near(sideB.yaw, -Math.PI / 2) && sideB.x > 3.05);
});

test('pose cadrée : distance tirée du champ de vision, bornée', async () => {
  const { seatedPose, SEAT_DISTANCE } = await T();
  const dist = (p) => PC.z0 - p.z;
  const big = { x0: 0, x1: 3, z0: 4, z1: 4.05, y0: 0.5, y1: 2.5 };
  const far = seatedPose(big, { fov: 60 });
  assert.ok(near(big.z0 - far.z, SEAT_DISTANCE.max), 'grand écran : recul au maximum');
  assert.ok(near(dist(seatedPose(PC, { fov: 100 })), SEAT_DISTANCE.min), 'petit écran, grand champ : au minimum');
  const mid = seatedPose({ x0: 0, x1: 1.0, z0: 4, z1: 4.05, y0: 0.6, y1: 1.3 }, { fov: 75, aspect: 16 / 9, margin: 1.3 });
  const tanV = Math.tan((37.5 * Math.PI) / 180);
  const expected = Math.max((0.35 * 1.3) / tanV, (0.5 * 1.3) / (tanV * (16 / 9)));
  assert.ok(expected > SEAT_DISTANCE.min && expected < SEAT_DISTANCE.max, 'cas témoin dans les bornes');
  assert.ok(near(4 - mid.z, expected, 1e-9), 'écran moyen : il remplit le cadre avec la marge');
});

test('s’asseoir : la caméra glisse en 0,6 s vers la pose cadrée, puis reste assise', async () => {
  const { INITIAL_SEAT, sitDown, seatTick, seatedPose, seatCamera, SEAT_DURATION, SEAT_PHASES, lerpPose, easeInOut } = await T();
  assert.equal(SEAT_DURATION, 0.6);
  assert.equal(seatCamera(INITIAL_SEAT), null, 'debout : caméra du corps');
  const seat = seatedPose(PC, { from: STAND });
  let s = sitDown(INITIAL_SEAT, { stand: STAND, seat });
  assert.equal(s.phase, SEAT_PHASES.SITTING);
  assert.ok(samePose(seatCamera(s), STAND));
  s = seatTick(s, 0.1);
  s = seatTick(s, 0.1);
  s = seatTick(s, 0.1);
  assert.equal(s.phase, 'sitting');
  assert.ok(samePose(s.pose, lerpPose(STAND, seat, easeInOut(0.5)), 1e-9), 'à mi-course : à mi-chemin adouci');
  s = seatTick(s, 0.1); s = seatTick(s, 0.1); s = seatTick(s, 0.1);
  assert.equal(s.phase, SEAT_PHASES.SEATED);
  assert.equal(s.event, 'seated');
  assert.ok(samePose(s.pose, seat));
  s = seatTick(s, 0.1);
  assert.equal(s.event, null, 'l’évènement ne sert qu’une fois');
  assert.equal(s.phase, 'seated');
  assert.ok(Object.isFrozen(s));
});

test('se lever : retour à la pose précédente en 0,6 s, puis debout (« Clique pour reprendre »)', async () => {
  const { INITIAL_SEAT, sitDown, standUp, seatTick, seatedPose, seatCamera, seatBlocksLook, monitorOpen } = await T();
  const seat = seatedPose(PC, { from: STAND });
  let s = sitDown(INITIAL_SEAT, { stand: STAND, seat });
  for (let i = 0; i < 7; i += 1) s = seatTick(s, 0.1);
  assert.equal(monitorOpen(s), true, 'assis : l’écran du PC s’affiche');
  assert.equal(seatBlocksLook(s), true);
  s = standUp(s);
  assert.equal(s.phase, 'rising');
  assert.equal(monitorOpen(s), false);
  for (let i = 0; i < 5; i += 1) s = seatTick(s, 0.1);
  assert.equal(s.phase, 'rising');
  s = seatTick(s, 0.1);
  assert.equal(s.phase, 'standing');
  assert.equal(s.event, 'stood');
  assert.ok(samePose(s.stand, STAND), 'pose rendue au corps');
  assert.equal(seatCamera(s), null);
  assert.equal(seatBlocksLook(s), false);
  assert.equal(seatTick(s, 0.1).event, null);
});

test('se lever en plein glissement : demi-tour depuis la pose courante, durée proportionnelle', async () => {
  const { INITIAL_SEAT, sitDown, standUp, seatTick, seatedPose } = await T();
  const seat = seatedPose(PC, { from: STAND });
  let s = sitDown(INITIAL_SEAT, { stand: STAND, seat });
  s = seatTick(s, 0.1); s = seatTick(s, 0.1);
  const mid = s.pose;
  s = standUp(s);
  assert.equal(s.phase, 'rising');
  assert.ok(samePose(s.pose, mid), 'pas de saut');
  assert.ok(near(s.duration, 0.2, 1e-9));
  s = seatTick(s, 0.1); s = seatTick(s, 0.1);
  assert.equal(s.phase, 'standing');
  assert.equal(s.event, 'stood');
  const instant = standUp(sitDown(INITIAL_SEAT, { stand: STAND, seat }));
  assert.ok(instant.duration > 0, 'jamais une durée nulle');
});

test('gestes hors de propos ignorés : se lever debout, s’asseoir deux fois, poses ou temps invalides', async () => {
  const { INITIAL_SEAT, sitDown, standUp, seatTick, seatedPose } = await T();
  const seat = seatedPose(PC, {});
  assert.equal(standUp(INITIAL_SEAT), INITIAL_SEAT);
  assert.equal(sitDown(INITIAL_SEAT, { stand: { x: Number.NaN }, seat }), INITIAL_SEAT);
  assert.equal(sitDown(INITIAL_SEAT, {}), INITIAL_SEAT);
  const s = sitDown(INITIAL_SEAT, { stand: STAND, seat });
  assert.equal(sitDown(s, { stand: STAND, seat }), s);
  const t = seatTick(s, Number.NaN);
  assert.ok(near(t.elapsed, 0), 'temps invalide : aucun avancement');
  const big = seatTick(s, 30);
  assert.equal(big.phase, 'sitting', 'un gel d’image ne termine pas le glissement d’un coup');
  assert.equal(seatTick(INITIAL_SEAT, 0.1), INITIAL_SEAT);
});
