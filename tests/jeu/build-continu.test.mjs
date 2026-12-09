// Prise de masse continue : valeur décimale, fondu borné, « pump » et garde-fous géométriques (barre, banc, tête).
import test from 'node:test';
import assert from 'node:assert/strict';
import { muscleBuild, muscleStage, createInitialState, buy } from '../../static/jeu/js/economy.js';
import { MUSCLE_LEVELS_PER_STAGE, MAX_BUILD_STAGE } from '../../static/jeu/js/config.js';
import {
  BUILD_BLEND_S, PUMP_AMOUNT, PUMP_S, blendBuild, clampBuild, crossedUp, pumpAmount,
} from '../../static/jeu/js/scene-build.js';
import {
  buildDims, armPose, barPoint, legPose, BENCH_TOP, BAR, MAX_BUILD, GRIP_FLARE, HEAD_FRONT_Z,
} from '../../static/jeu/js/scene-pose.js';
import { SLEEVE } from '../../static/jeu/js/scene-plate-tiers.js';

const BENCH_HALF_WIDTH = 0.16;
const BUILDS = Array.from({ length: 19 }, (_, i) => i / 2); // 0, 0,5, … 9
const DEPTHS = Array.from({ length: 21 }, (_, i) => i / 20);

test('muscleBuild : valeur continue niveau / 3, plafonnée à 9', () => {
  assert.equal(muscleBuild(0), 0);
  assert.equal(muscleBuild(1), 1 / MUSCLE_LEVELS_PER_STAGE);
  assert.equal(muscleBuild(3), 1);
  assert.equal(muscleBuild(13.5), 4.5);
  assert.equal(muscleBuild(27), MAX_BUILD_STAGE);
  assert.equal(muscleBuild(999), MAX_BUILD_STAGE);
});

test('muscleBuild : entrées absurdes ramenées dans 0..9, jamais NaN', () => {
  assert.equal(muscleBuild(-4), 0);
  assert.equal(muscleBuild(NaN), 0);
  assert.equal(muscleBuild(undefined), 0);
  assert.equal(muscleBuild(Infinity), MAX_BUILD_STAGE);
});

test('compatibilité : sur un niveau multiple de 3, la valeur continue égale le palier entier', () => {
  for (let level = 0; level <= 27; level += MUSCLE_LEVELS_PER_STAGE) assert.equal(muscleBuild(level), muscleStage(level));
  const state = buy({ ...createInitialState(0), kg: 1e30, stage: 9 }, 'muscles', 27);
  assert.equal(muscleBuild(state.levels.muscles), 9);
});

test('muscleBuild croît de façon monotone, un niveau à la fois', () => {
  for (let level = 1; level <= 27; level += 1) assert.ok(muscleBuild(level) > muscleBuild(level - 1));
});

test('clampBuild : borne 0..9 et ignore les valeurs non finies', () => {
  assert.equal(clampBuild(-1), 0);
  assert.equal(clampBuild(12), MAX_BUILD);
  assert.equal(clampBuild(4.5), 4.5);
  assert.equal(clampBuild(NaN), 0);
});

test('blendBuild : part de la valeur de départ, arrive pile à la cible après ~0,6 s', () => {
  assert.equal(BUILD_BLEND_S, 0.6);
  assert.equal(blendBuild(2, 3, 0), 2);
  assert.equal(blendBuild(2, 3, BUILD_BLEND_S), 3);
  assert.equal(blendBuild(2, 3, 5), 3);
  assert.equal(blendBuild(3, 3, 0.2), 3);
});

test('blendBuild : toujours entre départ et cible, monotone, dans 0..9', () => {
  for (const [from, to] of [[0, 9], [9, 0], [4.5, 5], [4.5, 4], [1, 1.2]]) {
    let prev = from;
    for (let t = 0; t <= 1; t += 0.02) {
      const v = blendBuild(from, to, t);
      assert.ok(v >= Math.min(from, to) - 1e-12 && v <= Math.max(from, to) + 1e-12, `${from}->${to} @${t}`);
      assert.ok(v >= 0 && v <= MAX_BUILD);
      assert.ok(from <= to ? v >= prev - 1e-12 : v <= prev + 1e-12, 'monotone');
      prev = v;
    }
  }
});

test('blendBuild : temps négatif ou NaN tolérés', () => {
  assert.equal(blendBuild(1, 2, -3), 1);
  assert.equal(blendBuild(1, 2, NaN), 1);
  assert.equal(blendBuild(NaN, 2, 0.3) >= 0, true);
});

test('crossedUp : seulement quand on franchit un entier vers le haut', () => {
  assert.equal(crossedUp(0.67, 1), true);
  assert.equal(crossedUp(2.9, 3.1), true);
  assert.equal(crossedUp(0, 5), true);
  assert.equal(crossedUp(1.2, 1.9), false);
  assert.equal(crossedUp(3, 3), false);
  assert.equal(crossedUp(4, 3.5), false);
  assert.equal(crossedUp(null, 3), false, 'premier réglage au chargement : pas de pump');
});

test('pumpAmount : 0 → 5 % → 0, borné', () => {
  assert.equal(pumpAmount(-1), 0);
  assert.equal(pumpAmount(0), 0);
  assert.equal(pumpAmount(PUMP_S), 0);
  assert.equal(pumpAmount(99), 0);
  assert.equal(pumpAmount(NaN), 0);
  let peak = 0;
  for (let t = 0; t <= PUMP_S; t += 0.01) { const v = pumpAmount(t); assert.ok(v >= 0 && v <= PUMP_AMOUNT + 1e-12); peak = Math.max(peak, v); }
  assert.ok(Math.abs(peak - PUMP_AMOUNT) < 1e-3);
  assert.equal(PUMP_AMOUNT, 0.05);
});

test('gabarit : toutes les dimensions de croissance augmentent avec la masse, de façon continue', () => {
  const keys = ['torsoH', 'torsoW', 'upperT', 'foreT', 'thighT', 'shinT', 'deltT', 'trapW', 'pecT'];
  for (let i = 1; i < BUILDS.length; i += 1) {
    const a = buildDims(BUILDS[i - 1]); const b = buildDims(BUILDS[i]);
    keys.forEach((k) => assert.ok(b[k] > a[k], `${k} à ${BUILDS[i]}`));
  }
  const mid = buildDims(4.5); const lo = buildDims(4); const hi = buildDims(5);
  keys.forEach((k) => assert.ok(mid[k] > lo[k] && mid[k] < hi[k], `${k} décimal entre 4 et 5`));
});

test('gabarit : le pump gonfle les sections (+5 %) sans toucher à la hauteur du torse ni aux épaules', () => {
  for (const build of [0, 4.5, 9]) {
    const calm = buildDims(build); const pumped = buildDims(build, PUMP_AMOUNT);
    ['torsoH', 'shoulderX', 'shoulderY', 'chestTop', 'pecT'].forEach((k) => assert.equal(pumped[k], calm[k], `${k} inchangé`));
    ['upperT', 'foreT', 'thighT', 'deltT'].forEach((k) => assert.ok(Math.abs(pumped[k] / calm[k] - (1 + PUMP_AMOUNT)) < 1e-9, `${k} +5 %`));
  }
});

test('gabarit : valeurs hors plage tolérées', () => {
  assert.deepEqual(buildDims(-5), buildDims(0));
  assert.deepEqual(buildDims(40), buildDims(9));
  assert.ok(Number.isFinite(buildDims(NaN).upperT));
});

test('barre : posée sur les pectoraux à 0, 4,5 et 9, jamais dedans, y compris continue', () => {
  for (const build of BUILDS) {
    const dims = buildDims(build);
    const bottom = barPoint(1, build);
    assert.ok(bottom.y - BAR.shaftRadius >= dims.chestTop - 1e-9, `barre au-dessus des pecs (b${build})`);
    assert.ok(bottom.y - BAR.shaftRadius - dims.chestTop < 0.02, `barre posée, pas en l'air (b${build})`);
    for (const depth of DEPTHS) assert.ok(barPoint(depth, build).y >= bottom.y - 1e-9);
  }
});

test('mains : sur la partie moletée de la barre, poignet sur la prise, à chaque masse et profondeur', () => {
  for (const build of BUILDS) for (const depth of DEPTHS) for (const side of [1, -1]) {
    const a = armPose(side, depth, build);
    assert.ok(Math.abs(a.grip.x) <= BAR.gripHalf, `prise dans le moletage (b${build})`);
    assert.ok(Math.abs(Math.abs(a.grip.x) - (buildDims(build).shoulderX + GRIP_FLARE)) < 1e-9);
    assert.ok(Math.hypot(a.wrist.x - a.grip.x, a.wrist.y - a.grip.y, a.wrist.z - a.grip.z) < 1e-3);
    assert.equal(a.reached, true);
  }
});

test('coudes : jamais dans les disques, même pompés (manchon à 0,685 m)', () => {
  for (const build of BUILDS) for (const depth of DEPTHS) {
    const dims = buildDims(build, PUMP_AMOUNT);
    const a = armPose(1, depth, build);
    const outer = a.elbow.x + (dims.upperT * 1.05) / 2;
    assert.ok(outer <= SLEEVE.start - 0.003, `coude b${build} d${depth} : ${outer.toFixed(3)}`);
  }
});

test('bras et jambes : rien ne passe sous le dessus du banc, ni dans le banc', () => {
  for (const build of BUILDS) {
    const dims = buildDims(build, PUMP_AMOUNT);
    for (const depth of DEPTHS) {
      const a = armPose(1, depth, build);
      [a.elbow, a.wrist].forEach((p) => {
        const half = (p === a.elbow ? dims.upperT * 1.05 : dims.foreT) / 2;
        assert.ok(p.x - half >= BENCH_HALF_WIDTH || p.y - half >= BENCH_TOP - 1e-6, `bras dans le banc b${build} d${depth}`);
      });
    }
    for (const side of [1, -1]) {
      const leg = legPose(side, build);
      assert.ok(leg.hip.y - dims.thighT / 2 >= BENCH_TOP - 1e-6, `cuisse sous le banc (b${build})`);
      assert.ok(leg.ankle.y > 0 && leg.knee.y > leg.ankle.y);
    }
    assert.ok(BENCH_TOP + dims.torsoH * 0.9 >= BENCH_TOP, 'pelvis au-dessus du banc');
  }
});

test('trapèzes : devant la tête, derrière la barre', () => {
  for (const build of BUILDS) {
    const d = buildDims(build, PUMP_AMOUNT);
    assert.ok(d.trapZ - d.trapLen / 2 >= HEAD_FRONT_Z - 1e-9, `trapèzes dans la tête (b${build})`);
    assert.ok(d.trapZ + d.trapLen / 2 <= barPoint(0, build).z, 'trapèzes devant la barre en haut');
    assert.ok(d.trapW / 2 + 0.05 <= d.shoulderX + d.deltT / 2);
  }
});

test('masse maximale : lisible, pas grotesque (rapports bornés)', () => {
  const small = buildDims(0); const big = buildDims(9);
  assert.ok(big.torsoW / small.torsoW < 1.6, 'torse');
  assert.ok(big.upperT / small.upperT < 2, 'bras');
  assert.ok(big.thighT / small.thighT < 1.5, 'cuisses');
  assert.ok(big.upperT < 0.17 && big.thighT < 0.21);
});
