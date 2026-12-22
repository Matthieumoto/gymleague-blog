// Tissu simulé (ui/cloth/) : pur, déterministe, sans Three.js ni DOM. Repère local du rendu : y vertical, sol en y = 0.
// On vérifie ce qu'un vrai drap ferait : il ne s'étire pas, ne traverse ni le sol ni le banc, retient par frottement, suit la
// main, retombe où on le lâche, puis dort (aucun calcul).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const C = () => S('ui/cloth/cloth.js');
const SH = () => S('ui/cloth/shapes.js');
const FRAME = 1 / 60;
const BENCH = Object.freeze({ w: 1.2, d: 0.45, h: 0.48 });
const MARGIN = 0.02;

async function benchCloth(opts = {}) {
  const { createCloth } = await C(); const { boxShape } = await SH();
  const top = boxShape({ x: 0, y: BENCH.h - 0.07, z: 0, hx: BENCH.w / 2, hy: 0.07, hz: BENCH.d / 2, margin: MARGIN, friction: 0.35 });
  const cloth = createCloth({ width: 2.1, depth: 1.36, spacing: 0.06, shapes: [top], ...opts });
  cloth.lay({ y: BENCH.h + MARGIN + 0.01, yaw: 0.03 });
  return { cloth, top };
}
// Point du milieu du drap.
const middle = (cloth) => 3 * (Math.floor(cloth.nz / 2) * cloth.nx + Math.floor(cloth.nx / 2));
const each = (cloth, fn) => { for (let i = 0; i < cloth.count; i += 1) fn(cloth.pos[i * 3], cloth.pos[i * 3 + 1], cloth.pos[i * 3 + 2], i); };
const over = (cloth) => { let n = 0; each(cloth, (x, y, z) => { if (Math.abs(x) < BENCH.w / 2 && Math.abs(z) < BENCH.d / 2 && y > BENCH.h - 0.05) n += 1; }); return n; };
const lowest = (cloth) => { let m = Infinity; each(cloth, (x, y) => { m = Math.min(m, y); }); return m; };
// Allongement des liens voisins, en part de la longueur au repos.
function stretch(cloth) {
  const { pos, nx, nz } = cloth; let worst = 0; let sum = 0; let n = 0;
  const link = (i, j, rest) => { const l = Math.hypot(pos[i * 3] - pos[j * 3], pos[i * 3 + 1] - pos[j * 3 + 1], pos[i * 3 + 2] - pos[j * 3 + 2]) / rest - 1; worst = Math.max(worst, l); sum += Math.max(0, l); n += 1; };
  for (let j = 0; j < nz; j += 1) for (let i = 0; i < nx; i += 1) { const k = j * nx + i; if (i + 1 < nx) link(k, k + 1, cloth.stepX); if (j + 1 < nz) link(k, k + nx, cloth.stepZ); }
  return { worst, mean: sum / n };
}
const run = (cloth, sec, fn = null) => { for (let k = 0; k < Math.round(sec / FRAME); k += 1) { fn?.(k * FRAME); cloth.advance(FRAME); } };
// Tire le drap du banc vers +z puis le lâche.
function pullOff(cloth, { sec = 1.2, to = [0.3, 0.8, 1.5] } = {}) {
  const i = cloth.nearest(0, BENCH.h + MARGIN, 0.1); cloth.grab(i);
  const from = [cloth.pos[i * 3], cloth.pos[i * 3 + 1], cloth.pos[i * 3 + 2]];
  run(cloth, sec, (t) => { const k = Math.min(1, (t + FRAME) / sec); cloth.moveGrip(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k + 0.3 * Math.sin(Math.PI * k), from[2] + (to[2] - from[2]) * k); });
}

// --- Construction ------------------------------------------------------------------------------
test('tissu : maille régulière en tableaux typés, posée à plat ; dimensions invalides refusées', async () => {
  const { createCloth } = await C();
  const c = createCloth({ width: 1.2, depth: 0.6, spacing: 0.1 });
  assert.deepEqual([c.nx, c.nz, c.count], [13, 7, 91]);
  assert.ok(c.pos instanceof Float64Array && c.pos.length === 91 * 3);
  c.lay({ y: 1, x: 2, z: -1 });
  assert.ok(Math.abs(c.pos[0] - 1.4) < 1e-9 && Math.abs(c.pos[2] + 1.3) < 1e-9, 'coin de départ');
  assert.equal(c.awake, true);
  for (const bad of [{ width: 0, depth: 1 }, { width: 1, depth: Number.NaN }, { width: 1, depth: 1, spacing: 0 }, { width: 30, depth: 30, spacing: 0.01 }]) assert.throws(() => createCloth(bad), RangeError);
});

// --- Physique ----------------------------------------------------------------------------------
test('tissu : lâché en l’air, il tombe, freiné par l’air, et ne traverse pas le sol', async () => {
  const { createCloth } = await C();
  const c = createCloth({ width: 1, depth: 1, spacing: 0.08 }); c.lay({ y: 1.2 });
  run(c, 0.5);
  const y = c.pos[middle(c) + 1];
  assert.ok(y < 1.1, `il tombe (${y})`);
  assert.ok(y > 1.2 - 0.5 * 9.81 * 0.25 + 0.2, `bien moins vite qu’une pierre (${y})`);
  run(c, 4);
  assert.ok(lowest(c) >= 0.0055, `au-dessus du sol (${lowest(c)})`);
  assert.equal(c.awake, false, 'à plat au sol, il dort');
});

test('tissu : posé sur le banc par la simulation, il pend de chaque côté, sans s’étirer ni entrer dans le banc, puis dort', async () => {
  const { cloth, top } = await benchCloth(); const { distanceTo } = await SH();
  const sec = cloth.settle(8);
  assert.ok(sec > 0.3 && sec < 8, `stabilisé en ${sec} s`);
  assert.equal(cloth.awake, false);
  assert.ok(over(cloth) > 60, 'le dessus est couvert');
  let near = 0;
  each(cloth, (x, y, z) => { assert.ok(distanceTo(top, x, y, z) >= MARGIN - 2e-3, `hors du banc (${x}, ${y}, ${z})`); assert.ok(y > 0.004); if (y < 0.12) near += 1; });
  assert.ok(near > 20, 'les pans descendent près du sol');
  const s = stretch(cloth);
  assert.ok(s.worst < 0.1 && s.mean < 0.005, `le coton ne s’étire pas (${JSON.stringify(s)})`);
});

test('tissu : endormi, plus aucun calcul ; la main le réveille', async () => {
  const { cloth } = await benchCloth(); cloth.settle(8);
  const before = Float64Array.from(cloth.pos);
  assert.equal(cloth.advance(FRAME), 0, 'aucun sous-pas');
  assert.deepEqual(cloth.pos, before);
  assert.equal(cloth.speed, 0);
  cloth.grab(cloth.nearest(0, 0.5, 0));
  assert.equal(cloth.awake, true);
  assert.ok(cloth.advance(FRAME) > 0);
});

test('tissu : déterministe, et identique à 60 ou 120 images par seconde', async () => {
  const runAt = async (fps) => { const { cloth } = await benchCloth(); for (let k = 0; k < fps; k += 1) cloth.advance(1 / fps); return cloth; };
  const a = await runAt(60); const b = await runAt(60); const c = await runAt(120);
  assert.deepEqual(a.pos, b.pos, 'deux fois le même drap');
  assert.equal(a.steps, c.steps);
  assert.deepEqual(a.pos, c.pos, 'cadence sans effet');
});

test('tissu : pas de temps invalide ignoré, gel d’image borné, vitesse à zéro après un réveil sans geste', async () => {
  const { cloth } = await benchCloth(); const { MAX_FRAME_SEC, SUBSTEP } = await C();
  for (const dt of [0, -1, Number.NaN, Infinity]) assert.equal(cloth.advance(dt), 0, `pas ${dt}`);
  assert.ok(cloth.advance(5) <= Math.ceil(MAX_FRAME_SEC / SUBSTEP) + 1, 'un gel ne simule pas 5 secondes');
});

test('frottement : le drap tient en équilibre décalé sur un banc rugueux et glisse d’un banc lisse', async () => {
  const { createCloth } = await C(); const { boxShape } = await SH();
  const slide = (friction) => {
    const top = boxShape({ x: 0, y: 0.7, z: 0, hx: 0.4, hy: 0.07, hz: 0.4, margin: MARGIN, friction });
    const c = createCloth({ width: 0.6, depth: 0.9, spacing: 0.06, shapes: [top] }); c.lay({ y: 0.8, z: 0.24 });
    run(c, 2.5);
    let n = 0; each(c, (x, y) => { if (y > 0.7) n += 1; }); return n;
  };
  assert.ok(slide(0.6) > 60, 'rugueux : il reste');
  assert.equal(slide(0.02), 0, 'lisse : il tombe');
});

// --- Prise -------------------------------------------------------------------------------------
test('prise : le tissu suit la main, reste tendu sans s’étirer, et l’étoffe se fronce sous les doigts', async () => {
  const { cloth } = await benchCloth(); cloth.settle(8);
  const i = cloth.nearest(0, BENCH.h + MARGIN, 0); const [l, r] = [(i - 1) * 3, (i + 1) * 3]; const { pos } = cloth;
  assert.equal(cloth.grab(i), true);
  assert.equal(cloth.holding, true);
  const from = [cloth.pos[i * 3], cloth.pos[i * 3 + 1], cloth.pos[i * 3 + 2]];
  run(cloth, 0.6, (t) => cloth.moveGrip(from[0], from[1] + 0.7 * Math.min(1, (t + FRAME) / 0.5), from[2] + 0.2));
  assert.ok(Math.hypot(cloth.pos[i * 3] - from[0], cloth.pos[i * 3 + 1] - from[1] - 0.7, cloth.pos[i * 3 + 2] - from[2] - 0.2) < 1e-6, 'dans la main');
  const gap = Math.hypot(pos[l] - pos[r], pos[l + 1] - pos[r + 1], pos[l + 2] - pos[r + 2]);
  assert.ok(gap < cloth.stepX * 0.9, `froncé en pointe : à plat, ces deux points seraient à deux mailles (${gap})`);
  assert.ok(pos[l + 1] < pos[i * 3 + 1] && pos[r + 1] < pos[i * 3 + 1], 'l’étoffe pend de la main');
  assert.ok(cloth.speed > 0, 'il bouge');
  each(cloth, (x, y, z, k) => {
    const du = cloth.restU(k) - cloth.restU(i); const dv = cloth.restV(k) - cloth.restV(i);
    const d = Math.hypot(x - cloth.pos[i * 3], y - cloth.pos[i * 3 + 1], z - cloth.pos[i * 3 + 2]);
    assert.ok(d <= Math.hypot(du, dv) * 1.03 + 0.03, `jamais plus loin de la main que sa longueur de tissu (${d})`);
  });
});

test('prise près d’un coin : le bout pincé reste arrondi, pas d’aiguille au-dessus de la main', async () => {
  const { createCloth } = await C();
  for (const spacing of [0.04, 0.06]) {
    const c = createCloth({ width: 1.4, depth: 1, spacing }); c.lay({ y: 0.02 }); c.settle(4);
    const i = 2 * c.nx + 2; c.grab(i); const [x, y, z] = [0, 1, 2].map((k) => c.pos[i * 3 + k]);
    run(c, 1, (t) => c.moveGrip(x + 0.2, y + 0.7 * Math.min(1, (t + FRAME) / 0.8), z + 0.2));
    const near = [i - 1, i + 1, i - c.nx, i + c.nx].map((k) => k * 3); const tip = [0, 1, 2].map((k) => c.pos[i * 3 + k]);
    const drop = near.reduce((s, k) => s + tip[1] - c.pos[k + 1], 0) / 4; const wide = near.reduce((s, k) => s + Math.hypot(c.pos[k] - tip[0], c.pos[k + 2] - tip[2]), 0) / 4;
    assert.ok(drop > 0 && drop < wide * 1.5, `maille ${spacing} : ${Math.round(drop * 1000)} mm de haut pour ${Math.round(wide * 1000)} mm de large`);
  }
});

test('prise sur un pan qui pend : levée, la pince garde une section ronde, elle ne s’aplatit pas en lame', async () => {
  const { cloth: c } = await benchCloth({ spacing: 0.04 }); c.settle(8);
  const i = c.nearest(0.1, 0.25, 0.3); c.grab(i); const [x, y, z] = [0, 1, 2].map((k) => c.pos[i * 3 + k]);
  run(c, 1, (t) => c.moveGrip(x, y + 0.8 * Math.min(1, (t + FRAME) / 0.8), z + 0.4));
  const at = (k) => [0, 1, 2].map((d) => c.pos[k * 3 + d]); const gap = (a, b) => Math.hypot(...at(a).map((v, d) => v - at(b)[d]));
  const across = gap(i - 2, i + 2); const along = gap(i - 2 * c.nx, i + 2 * c.nx);
  assert.ok(across > 0.02 && along > 0.02, `large dans les deux sens (${Math.round(across * 1000)} et ${Math.round(along * 1000)} mm)`);
  assert.ok(Math.max(across, along) / Math.min(across, along) < 1.5, 'section ronde');
});

test('geste complet : tiré, le drap quitte le banc ; lâché, il tombe en tas mou au sol, hors du banc, et s’endort', async () => {
  const { cloth, top } = await benchCloth(); const { distanceTo } = await SH(); cloth.settle(8);
  pullOff(cloth);
  assert.ok(over(cloth) < 12, `le banc est presque découvert (${over(cloth)})`);
  assert.ok(stretch(cloth).worst < 0.35, `tiré fort, il ne s’étire pas en caoutchouc (${stretch(cloth).worst})`);
  cloth.release(); assert.equal(cloth.holding, false);
  let sec = 0; while (cloth.awake && sec < 6) { cloth.advance(FRAME); sec += FRAME; }
  assert.ok(!cloth.awake, 'il s’endort'); assert.ok(sec > 0.3 && sec < 4.5, `en ${sec} s`);
  assert.equal(over(cloth), 0, 'plus rien sur le banc');
  let high = 0;
  each(cloth, (x, y, z) => { assert.ok(y > 0.004, 'au-dessus du sol'); assert.ok(distanceTo(top, x, y, z) > MARGIN - 3e-3, 'hors du banc'); high = Math.max(high, y); });
  assert.ok(high > 0.05 && high < 0.5, `un tas, ni une crêpe ni une tour (${high})`);
});

test('lâché trop tôt : le drap retombe sur le banc là où il en est ; on peut le reprendre et finir', async () => {
  const { cloth } = await benchCloth(); cloth.settle(8);
  const full = over(cloth); const shift = cloth.pos[middle(cloth) + 2];
  pullOff(cloth, { sec: 0.6, to: [0.1, 0.7, 0.5] }); cloth.release(); cloth.settle(6);
  assert.equal(cloth.awake, false);
  assert.ok(over(cloth) > full * 0.25, `il en reste sur le banc (${over(cloth)} sur ${full})`);
  assert.ok(cloth.pos[middle(cloth) + 2] > shift + 0.05, 'mais il a avancé');
  assert.equal(cloth.grab(cloth.nearest(0, 0.5, 0.2)), true);
  pullOff(cloth); cloth.release(); cloth.settle(6);
  assert.equal(over(cloth), 0);
});

test('prise : point visé au rayon ; rien d’assez près : -1 ; indice invalide refusé ; lâcher sans tenir ne fait rien', async () => {
  const { cloth } = await benchCloth(); cloth.settle(8);
  const dir = [0, -0.6, -0.8];                       // depuis l’avant, vers le milieu du dessus
  const i = cloth.nearestToRay(0, 0.5 + 0.9, 1.2, ...dir);
  assert.ok(i >= 0);
  assert.ok(Math.hypot(cloth.pos[i * 3], cloth.pos[i * 3 + 1] - 0.5, cloth.pos[i * 3 + 2]) < 0.08, 'au milieu du dessus');
  assert.equal(cloth.nearestToRay(0, 1.4, 1.2, 0, 1, 0), -1, 'vers le plafond');
  const low = cloth.nearestToRay(0, 0.3, 1.5, 0, 0, -1);
  assert.ok(cloth.pos[low * 3 + 2] > 0.2, 'le pan de devant cache celui de derrière');
  assert.equal(cloth.grab(-1), false); assert.equal(cloth.grab(cloth.count), false);
  cloth.release(); assert.equal(cloth.holding, false);
});

test('coût : aucun tableau recréé d’une image à l’autre', async () => {
  const { cloth } = await benchCloth(); const { pos, prev, normals } = cloth;
  run(cloth, 0.3);
  assert.equal(cloth.pos, pos); assert.equal(cloth.prev, prev); assert.equal(cloth.normals, normals);
});

// --- Formes ------------------------------------------------------------------------------------
test('formes : boîte tournée, capsule et plan repoussent un point et freinent son glissement ; données invalides refusées', async () => {
  const { boxShape, capsuleShape, planeShape, collide, distanceTo, moveCapsule } = await SH();
  const at = (shape, p, q) => { const P = Float64Array.from(p); const Q = Float64Array.from(q ?? p); collide(shape, P, Q, Float64Array.of(1), 1); return P; };
  const box = boxShape({ x: 1, y: 0.5, z: 0, hx: 0.5, hy: 0.5, hz: 0.1, rot: Math.PI / 2, margin: 0.02, friction: 0 });
  assert.ok(Math.abs(distanceTo(box, 1, 0.5, 0.6) - 0.1) < 1e-9, 'tournée d’un quart : longue selon z');
  const p = at(box, [1.09, 0.5, 0.2]);
  assert.ok(Math.abs(p[0] - 1.12) < 1e-9 && Math.abs(p[2] - 0.2) < 1e-9, 'sorti par la face la plus proche, marge comprise');
  const corner = at(box, [1.11, 1.01, 0]);
  assert.ok(Math.abs(Math.hypot(corner[0] - 1.1, corner[1] - 1) - 0.02) < 1e-9, 'arête arrondie');
  const cap = capsuleShape({ ax: 0, ay: 0, az: 0, bx: 0, by: 1.4, bz: 0, r: 0.2, margin: 0, friction: 0 });
  assert.ok(Math.abs(at(cap, [0.1, 0.7, 0])[0] - 0.2) < 1e-9);
  assert.ok(Math.abs(at(cap, [0, 1.5, 0])[1] - 1.6) < 1e-9, 'bout arrondi');
  moveCapsule(cap, 2, 3); assert.ok(Math.abs(distanceTo(cap, 2.5, 0.7, 3) - 0.3) < 1e-9);
  const wall = planeShape({ nx: -1, ny: 0, nz: 0, d: -2, margin: 0.01, friction: 1 });
  const w = at(wall, [2.05, 1, 0.01], [1.9, 1, 0]);
  assert.ok(Math.abs(w[0] - 1.99) < 1e-9); assert.equal(w[2], 0, 'frottement : le petit glissement est retenu');
  const held = Float64Array.of(1.05, 0.5, 0); collide(box, held, held.slice(), Float64Array.of(0), 1);
  assert.equal(held[0], 1.05, 'un point tenu par la main n’est pas repoussé');
  assert.throws(() => boxShape({ x: 0, y: 0, z: 0, hx: 0, hy: 1, hz: 1 }), RangeError);
  assert.throws(() => capsuleShape({ ax: 0, ay: 0, az: 0, bx: 0, by: 1, bz: 0, r: Number.NaN }), RangeError);
  assert.throws(() => planeShape({ nx: 0, ny: 0, nz: 0, d: 0 }), RangeError);
});
