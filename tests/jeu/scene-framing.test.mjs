import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFraming, keyPoints, project, KEY_BOXES, FOV_BOUNDS, MARGIN } from '../../static/jeu/js/scene-framing.js';

// Tailles réelles de la scène : téléphone 358x283, fenêtre 712x348, ordinateur 848x565 et 848x345, plus les extrêmes.
const SIZES = [[358, 283], [712, 348], [848, 565], [848, 345], [300, 300], [1200, 460]];
const RATIOS = [...SIZES.map(([w, h]) => w / h), 1.2, 1.25, 1.6, 2.4, 2.6];

test('cadrage : tous les éléments clés restent dans l\'image, du ratio 1,2 à 2,6', () => {
  for (const a of RATIOS) {
    const { fov, target } = computeFraming(a);
    for (const p of keyPoints()) {
      const s = project(p, target, fov, a);
      assert.ok(s.depth > 0, `devant la caméra (ratio ${a})`);
      assert.ok(s.x >= -1 && s.x <= 1 && s.y >= -1 && s.y <= 1, `point ${p} hors image au ratio ${a.toFixed(2)} : ${s.x.toFixed(2)}, ${s.y.toFixed(2)}`);
    }
  }
});

test('cadrage : l\'affiche (haut de la scène) respecte les marges, y compris aux ratios larges', () => {
  const [lo, hi] = KEY_BOXES.poster;
  for (const a of [1.25, 1.6, 2.05, 2.46, 2.6]) {
    const { fov, target } = computeFraming(a);
    const top = project([lo[0], hi[1], hi[2]], target, fov, a);
    const left = project([lo[0], lo[1], hi[2]], target, fov, a);
    assert.ok(top.y <= 1 - MARGIN.top + 0.02, `haut de l'affiche au ratio ${a} : ${top.y.toFixed(2)}`);
    assert.ok(left.x >= -1 + MARGIN.left - 0.02, `bord gauche de l'affiche au ratio ${a} : ${left.x.toFixed(2)}`);
  }
});

test('cadrage : fov borné, jamais NaN, ratio invalide géré', () => {
  for (const a of [0.2, NaN, undefined, 0, 5]) {
    const { fov, target } = computeFraming(a);
    assert.ok(Number.isFinite(fov) && fov >= FOV_BOUNDS.min - 1e-6 && fov <= FOV_BOUNDS.max + 1e-6, `fov ${fov}`);
    target.forEach((v) => assert.ok(Number.isFinite(v)));
  }
});

test('cadrage : plus le ratio est large, plus le fov vertical reste stable ou diminue', () => {
  let prev = Infinity;
  for (const a of [1.0, 1.2, 1.6, 2.4, 2.6]) {
    const { fov } = computeFraming(a);
    assert.ok(fov <= prev + 1e-6, `fov ${fov} au ratio ${a}`);
    prev = fov;
  }
});
