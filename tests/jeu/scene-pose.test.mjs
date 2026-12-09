import test from 'node:test';
import assert from 'node:assert/strict';
import { armPose, barPoint, buildDims, ARM_LEN, BENCH_TOP } from '../../static/jeu/js/scene-pose.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const BUILDS = [0, 5, 9];
const DEPTHS = [0, 0.25, 0.5, 0.75, 1];

test('bras : os de longueur constante, main sur la barre', () => {
  for (const build of BUILDS) for (const depth of DEPTHS) for (const side of [-1, 1]) {
    const a = armPose(side, depth, build);
    assert.ok(Math.abs(dist(a.shoulder, a.elbow) - ARM_LEN.upper) < 1e-3, `bras b${build} d${depth}`);
    assert.ok(Math.abs(dist(a.elbow, a.wrist) - ARM_LEN.fore) < 1e-3, `avant-bras b${build} d${depth}`);
    assert.ok(dist(a.wrist, a.grip) < 1e-3, `poignet sur la prise b${build} d${depth}`);
    assert.equal(a.reached, true);
  }
});

test('bras : symétrie gauche/droite', () => {
  const l = armPose(-1, 0.4, 5);
  const r = armPose(1, 0.4, 5);
  assert.ok(Math.abs(l.shoulder.x + r.shoulder.x) < 1e-9);
  assert.ok(Math.abs(l.grip.x + r.grip.x) < 1e-9);
  assert.ok(Math.abs(l.grip.y - r.grip.y) < 1e-9);
});

test('barre : monte quand la profondeur diminue', () => {
  const top = barPoint(0, 0);
  const bottom = barPoint(1, 0);
  assert.ok(top.y > bottom.y);
  assert.ok(bottom.y > BENCH_TOP);
});

test('gabarit : une carrure plus forte élargit le torse', () => {
  const small = buildDims(0);
  const big = buildDims(9);
  const keys = Object.keys(small).filter((k) => typeof small[k] === 'number');
  assert.ok(keys.some((k) => big[k] > small[k]));
});

test('barre : valeurs hors plage tolérées', () => {
  const p = barPoint(5, 20);
  assert.ok(Number.isFinite(p.y));
});
