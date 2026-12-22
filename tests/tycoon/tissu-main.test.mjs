// Autour du tissu simulé : surface lissée envoyée au rendu (ui/cloth/surface.js) et main virtuelle qui tire (ui/cloth/hand.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

// --- Surface -----------------------------------------------------------------------------------
const grid = (nx, nz, fn) => { const p = new Float64Array(nx * nz * 3); for (let j = 0; j < nz; j += 1) for (let i = 0; i < nx; i += 1) p.set(fn(i, j), (j * nx + i) * 3); return p; };

test('surface : maille affinée, coins et bords exacts, plan resté plan, normales vers le haut', async () => {
  const { createSurface } = await S('ui/cloth/surface.js');
  const s = createSurface(5, 4, 3);
  assert.deepEqual([s.fx, s.fz, s.count], [13, 10, 130]);
  assert.equal(s.index.length, 12 * 9 * 6);
  s.update(grid(5, 4, (i, j) => [i * 0.1, 1, j * 0.1]));
  assert.ok(near(s.position[0], 0) && near(s.position[2], 0) && near(s.position[(s.count - 1) * 3], 0.4) && near(s.position[(s.count - 1) * 3 + 2], 0.3));
  for (let i = 0; i < s.count; i += 1) { assert.ok(near(s.position[i * 3 + 1], 1)); assert.ok(near(s.normal[i * 3 + 1], 1), 'normale'); }
  assert.ok(near(s.position[3], 0.1 / 3, 1e-4), 'points réguliers');
  // Premier triangle vu du dessus : même côté que la normale.
  const [a, b, c] = s.index; const v = (i, k) => s.position[i * 3 + k];
  const up = (v(b, 2) - v(a, 2)) * (v(c, 0) - v(a, 0)) - (v(b, 0) - v(a, 0)) * (v(c, 2) - v(a, 2));
  assert.ok(up > 0, 'endroit du tissu vers le haut');
  assert.ok(near(s.uv[0], 0) && near(s.uv[1], 1) && near(s.uv[(s.count - 1) * 2], 1) && near(s.uv[(s.count - 1) * 2 + 1], 0));
});

test('surface : version légère pour les vues lointaines, mêmes coins, une maille simulée par carreau', async () => {
  const { createSurface } = await S('ui/cloth/surface.js'); const s = createSurface(5, 4, 2);
  assert.equal(s.index.length, 8 * 6 * 6); assert.equal(s.coarse.length, 4 * 3 * 6, 'quatre fois moins de triangles');
  assert.deepEqual([Math.min(...s.coarse), Math.max(...s.coarse)], [0, s.count - 1], 'd’un coin à l’autre'); assert.ok(s.coarse.every((i) => (i % s.fx) % 2 === 0 && Math.floor(i / s.fx) % 2 === 0));
});

test('surface : un pli net est arrondi, l’ourlet reste une courbe lisse ; aucune allocation', async () => {
  const { createSurface } = await S('ui/cloth/surface.js');
  const s = createSurface(9, 5, 2); const { position, normal } = s;
  s.update(grid(9, 5, (i, j) => [i * 0.05, i % 2 ? 0.01 : 0, j * 0.05]));   // tremblement d’un point sur deux
  let min = Infinity; let max = -Infinity;
  for (let i = 4; i < 13; i += 1) { const y = s.position[(4 * s.fx + i) * 3 + 1]; min = Math.min(min, y); max = Math.max(max, y); }
  assert.ok(max - min < 0.009, `dents de scie adoucies (${max - min})`);
  assert.equal(s.position, position); assert.equal(s.normal, normal);
  assert.throws(() => createSurface(1, 5, 2), RangeError);
});

// --- Main virtuelle ----------------------------------------------------------------------------
// Caméra à (0 ; 1,65 ; 1,5), regard vers le banc (-z du rendu), un peu vers le bas.
const camAt = ({ x = 0, y = 1.65, z = 1.5, yaw = 0, pitch = -0.6 } = {}) => {
  const c = Math.cos(pitch); const s = Math.sin(pitch); const fx = Math.sin(yaw); const fz = -Math.cos(yaw);
  return { x, y, z, fx: fx * c, fy: s, fz: fz * c, rx: Math.cos(yaw), rz: Math.sin(yaw) };
};
const FROM = Object.freeze({ x: 0, y: 0.5, z: 0.1 });
const BODY = Object.freeze({ hw: 0.6, hd: 0.225 });
const BOUNDS = Object.freeze({ x0: -10, x1: 1.4, z0: -1.1, z1: 8 });
const opts = { from: FROM, body: BODY, bounds: BOUNDS, clear: 1.1 };

test('main : part du point saisi, passe devant la caméra en bas à droite, finit à côté du joueur, loin du banc', async () => {
  const { handPoint, clearance } = await S('ui/cloth/hand.js');
  const out = { x: 0, y: 0, z: 0 }; const cam = camAt();
  handPoint(cam, 0, opts, out);
  assert.deepEqual(out, { ...FROM });
  handPoint(cam, 0.75, opts, out);
  const dx = out.x - cam.x; const dy = out.y - cam.y; const dz = out.z - cam.z;
  const ahead = dx * cam.fx + dy * cam.fy + dz * cam.fz;
  assert.ok(ahead > 0.25, `devant (${ahead})`); assert.ok(dx * cam.rx + dz * cam.rz > 0.1, 'à droite'); assert.ok(out.y < cam.y - 0.3 && out.y > 0.7, `en bas de la vue (${out.y})`);
  handPoint(cam, 1, opts, out);
  assert.ok(clearance(out, BODY) >= 1.1 - 1e-9, `loin du banc (${clearance(out, BODY)})`);
  assert.ok(out.x - cam.x > 0.4, 'à droite du joueur');
  const end = { ...out }; handPoint(cam, 1.25, opts, out);
  assert.ok(out.y < end.y - 0.1, 'puis la main descend avant de lâcher');
  assert.ok(out.y > 0.2, 'jamais dans le sol');
});

test('main : avance sans à-coup, et suit la tête et le corps (tourner ou reculer tire sur le drap)', async () => {
  const { handPoint } = await S('ui/cloth/hand.js');
  const a = { x: 0, y: 0, z: 0 }; const b = { x: 0, y: 0, z: 0 }; let worst = 0; let first = 0;
  for (let k = 1; k <= 100; k += 1) { handPoint(camAt(), (k - 1) / 100, opts, a); handPoint(camAt(), k / 100, opts, b); const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); worst = Math.max(worst, d); if (k === 1) first = d; }
  assert.ok(worst < 0.045, `régulière (${worst})`); assert.ok(first < worst, 'départ en douceur');
  handPoint(camAt(), 0.6, opts, a);
  handPoint(camAt({ z: 2.1 }), 0.6, opts, b); assert.ok(b.z > a.z + 0.3, 'reculer tire');
  handPoint(camAt({ yaw: 0.8 }), 0.6, opts, b); assert.ok(Math.hypot(b.x - a.x, b.z - a.z) > 0.1, 'tourner la tête déplace la main');
});

test('main : reste dans la pièce ; contre le mur de droite, le drap part à gauche ; collé au banc, il part quand même loin', async () => {
  const { handPoint, clearance } = await S('ui/cloth/hand.js');
  const out = { x: 0, y: 0, z: 0 };
  handPoint(camAt({ x: 1.0 }), 1, opts, out);
  assert.ok(out.x < 1.0, 'à gauche du joueur'); assert.ok(out.x <= BOUNDS.x1 - 0.2);
  handPoint(camAt({ z: 0.7 }), 1, opts, out);
  assert.ok(clearance(out, BODY) >= 1.1 - 1e-9, `collé au banc (${clearance(out, BODY)})`);
  for (const cam of [camAt({ x: -9.9, z: 7.9 }), camAt({ x: 1.35, z: -0.9, yaw: 3 }), camAt({ yaw: 2, pitch: 1.4 })]) for (const s of [0.3, 0.8, 1, 1.25]) {
    handPoint(cam, s, opts, out);
    assert.ok(out.x >= BOUNDS.x0 && out.x <= BOUNDS.x1 && out.z >= BOUNDS.z0 && out.z <= BOUNDS.z1 && out.y > 0.1 && out.y < 2.2, `dans la pièce (${JSON.stringify(out)})`);
  }
});
