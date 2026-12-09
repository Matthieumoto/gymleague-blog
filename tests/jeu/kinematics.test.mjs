import test from 'node:test';
import assert from 'node:assert/strict';
import { solveTwoBone, dist, startPush, sampleMotion } from '../../static/jeu/js/kinematics.js';
import { computePose, ARM } from '../../static/jeu/js/geometry.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test('les deux segments gardent leur longueur et le poignet atteint la cible', () => {
  const s = { x: 100, y: 100 };
  const { elbow, wrist, reached } = solveTwoBone(s, { x: 150, y: 40 }, 90, 80, 1);
  near(dist(s, elbow), 90);
  near(dist(elbow, wrist), 80);
  assert.equal(reached, true);
  near(wrist.x, 150);
  near(wrist.y, 40);
});

test('cible hors de portée : bras tendu, longueurs conservées', () => {
  const s = { x: 0, y: 0 };
  const { elbow, wrist, reached } = solveTwoBone(s, { x: 0, y: -1000 }, 90, 80, 1);
  assert.equal(reached, false);
  near(dist(s, elbow), 90);
  near(dist(elbow, wrist), 80, 1e-4);
  near(dist(s, wrist), 170, 1e-4);
});

test('cible trop proche : longueurs encore conservées', () => {
  const s = { x: 0, y: 0 };
  const { elbow, wrist } = solveTwoBone(s, { x: 1, y: 0 }, 90, 80, 1);
  near(dist(s, elbow), 90);
  near(dist(elbow, wrist), 80, 1e-4);
});

test('bend change le côté du coude', () => {
  const s = { x: 0, y: 0 };
  const a = solveTwoBone(s, { x: 100, y: 0 }, 90, 80, 1).elbow;
  const b = solveTwoBone(s, { x: 100, y: 0 }, 90, 80, -1).elbow;
  assert.ok(a.y * b.y < 0);
});

test('la pose garde les segments constants sur toute la course, bras proche et lointain', () => {
  for (let d = 0; d <= 1.0001; d += 0.05) {
    const pose = computePose(d, 0.7);
    ['near', 'far'].forEach((side) => {
      const { shoulder, elbow, wrist, grip } = pose[side];
      near(dist(shoulder, elbow), ARM.upper, 1e-6);
      near(dist(elbow, wrist), ARM.fore, 1e-6);
      near(dist(wrist, grip), 0, 1e-6); // main collée à la barre
    });
  }
});

test('la poussée descend puis remonte et se termine en ~350 ms', () => {
  const a = startPush(null, 1000);
  assert.equal(sampleMotion(a, 1000).depth, 0);
  const bottom = sampleMotion(a, 1000 + a.down);
  near(bottom.depth, 1, 1e-6);
  assert.equal(bottom.phase, 'up');
  assert.ok(sampleMotion(a, 1000 + a.down + 100).depth < 1);
  assert.equal(sampleMotion(a, 1000 + a.down + a.up + 1).done, true);
  assert.ok(a.down + a.up >= 340 && a.down + a.up <= 360);
});

test('un clic pendant la poussée relance sans saut de position', () => {
  const a = startPush(null, 0);
  const mid = sampleMotion(a, 100).depth;
  const b = startPush(a, 100);
  near(sampleMotion(b, 100).depth, mid, 1e-9);
  assert.ok(sampleMotion(b, 100 + b.down).depth > 0.99);
});

test('l\'effort (visage crispé) monte vite puis retombe', () => {
  const a = startPush(null, 0);
  assert.ok(sampleMotion(a, 60).effort > 0.9);
  assert.equal(sampleMotion(a, a.down + a.up + 5).effort, 0);
});
