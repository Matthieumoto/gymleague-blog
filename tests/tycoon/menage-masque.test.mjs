// J3a : masque de saleté d'une zone, en mètres (fp/dustmask.js), et repère d'une machine (fp/rub.js). Pur : ni rendu, ni hasard de la partie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const M = () => S('fp/dustmask.js'); const R = () => S('fp/rub.js'); const surfaces = async () => (await S('data/renov.js')).ZONES.filter((z) => z.rect);
const near = (a, b, e, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} ≈ ${b}`);

test('masque recréé au pourcentage sauvegardé, à 1 % près, toujours le même', async () => {
  const { createZoneMask } = await M();
  for (const z of await surfaces()) for (const p of [0, 1, 37, 50, 96, 100]) { const m = createZoneMask(z, p); near(m.percent, p, 1, `${z.id} ${p} %`); assert.equal(m.id, z.id); assert.deepEqual(createZoneMask(z, p).data, m.data); }
  const [a, b] = await surfaces(); assert.notDeepEqual(createZoneMask(a).data, createZoneMask(b).data, 'chaque zone a sa saleté');
});

test('un trait est un disque dans la salle : même rayon en largeur et en profondeur, plein sur 80 %', async () => {
  const { createZoneMask, strokeZone, spanOf } = await M(); const z = (await surfaces()).find((x) => x.id === 'floor_entry'); const s = spanOf(z); const [ca, cb] = [(s.a0 + s.a1) / 2, (s.b0 + s.b1) / 2]; const net = createZoneMask(z); const m = strokeZone(net, z, [{ a: ca, b: cb }], 0.55);
  assert.notEqual(m, net); assert.equal(net.data.some((v) => v === 0), false, 'l’ancien masque ne change pas'); const n = 128; const at = (a, b) => m.data[Math.floor(((b - s.b0) / (s.b1 - s.b0)) * n) * n + Math.floor(((a - s.a0) / (s.a1 - s.a0)) * n)];
  for (const [da, db] of [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) assert.equal(at(ca + da, cb + db), 0, `propre à ${da}, ${db}`); for (const [da, db] of [[0.62, 0], [0, 0.62], [0, -0.62]]) assert.ok(at(ca + da, cb + db) > 0, `sale à ${da}, ${db}`);
  near((m.percent / 100) * (s.a1 - s.a0) * (s.b1 - s.b0), Math.PI * 0.44 ** 2, 0.03, 'aire nettoyée'); assert.equal(strokeZone(m, z, [{ a: ca, b: cb }], 0.55), m, 'rien de neuf : même masque'); assert.equal(strokeZone(m, z, [{ a: NaN, b: 0 }, { a: ca, b: cb, r: -1 }], 0.55), m);
});

test('un trait rapide ne laisse pas de trou ; une visée qui saute reste bornée', async () => {
  const { strokePoints, MAX_POINTS } = await M(); const l = strokePoints({ a: 0, b: 0 }, { a: 1, b: 0 }); assert.ok(l.length >= 8); assert.deepEqual(l.at(-1), { a: 1, b: 0 }); for (let i = 1; i < l.length; i += 1) assert.ok(l[i].a - l[i - 1].a <= 0.12 + 1e-9);
  assert.deepEqual(strokePoints(null, { a: 2, b: 3 }), [{ a: 2, b: 3 }]); assert.equal(strokePoints({ a: 0, b: 0 }, { a: 900, b: 0 }).length, MAX_POINTS);
});

test('nettoyage assisté : chaque zone entière en « sec » secondes, depuis n’importe quel point, sans bouger la visée', async () => {
  const { createZoneMask, strokeZone, assistStep, spanOf } = await M(); const { ZONE_DONE, STROKE_R } = await S('data/renov.js');
  for (const z of await surfaces()) { const s = spanOf(z); let m = createZoneMask(z); let at = { a: s.a0 + (s.a1 - s.a0) * 0.3, b: s.b0 + (s.b1 - s.b0) * 0.8 }; let t = 0; while (m.percent < ZONE_DONE && t < 60) { const r = assistStep(m, z, at, 1 / 30); at = r.at; m = strokeZone(m, z, r.points, STROKE_R[z.tool]); t += 1 / 30; } assert.ok(t <= z.sec + 0.1 && t >= z.sec * 0.85, `${z.id} : ${t.toFixed(1)} s pour ${z.sec}`); }
  const z = (await surfaces())[0]; const m = createZoneMask(z, 60); let at = { a: 4, b: 1 }; let n = m; let t = 0; while (n.percent < ZONE_DONE && t < 60) { const r = assistStep(n, z, at, 1 / 30); at = r.at; n = strokeZone(n, z, r.points, 0.22); t += 1 / 30; } assert.ok(t < z.sec * 0.5, 'à moitié faite : moins longue');
});

test('ce qui reste, pour le rendu : plein là où rien n’est passé, nul là où c’est propre', async () => {
  const { createZoneMask, remains, strokeZone } = await M(); const z = (await surfaces()).find((x) => x.id === 'floor_desk'); const neuf = createZoneMask(z); assert.ok(remains(neuf, z).every((v) => v === 255)); const m = strokeZone(neuf, z, [{ a: 4.4, b: 2 }], 0.55); const r = remains(m, z); m.data.forEach((v, k) => { if (v === 0) assert.equal(r[k], 0); if (v === neuf.data[k]) assert.equal(r[k], 255); }); assert.ok(r.some((v) => v > 0 && v < 255), 'bord doux');
});

test('repère du modèle : aller et retour sur les quatre orientations, comme le rendu', async () => {
  const { toModel, toPlan } = await R(); for (let rot = 0; rot < 4; rot += 1) { const it = { x: 4, z: 6, rot }; const p = { x: 4.7, y: 0.5, z: 5.2 }; const q = toPlan(it, toModel(it, p)); near(q.x, p.x, 1e-9); near(q.z, p.z, 1e-9); assert.equal(q.y, 0.5); const a = (rot * Math.PI) / 2; const m = toModel(it, p); near(4 + m.x * Math.cos(a) + m.z * Math.sin(a), p.x, 1e-9, `rendu ${rot}`); near(-6 - m.x * Math.sin(a) + m.z * Math.cos(a), -p.z, 1e-9, `rendu ${rot}`); }
});

test('pièce visée : la boîte sous le réticule, sinon la plus proche du regard, sinon la suivante ; une pièce finie ne compte plus', async () => {
  const { pieceAt, toPlan } = await R(); const { PIECES } = await S('data/pieces.js'); const vue = (...faites) => ({ pieces: PIECES.bench.pieces.map((p) => ({ id: p.id, done: faites.includes(p.id) })), next: 'bar' });
  const regard = (o, c) => { const v = [c.x - o.x, c.y - o.y, c.z - o.z]; const l = Math.hypot(...v); return { x: v[0] / l, y: v[1] / l, z: v[2] / l }; };
  for (let rot = 0; rot < 4; rot += 1) {
    const it = { def: 'bench', x: 5, z: 5, rot }; const oeil = toPlan(it, { x: 0.2, y: 1.65, z: 1.5 }); const assise = toPlan(it, { x: 0, y: 0.45, z: 0.2 }); const p = pieceAt(it, vue(), oeil, regard(oeil, assise)); assert.equal(p.id, 'seat', `rot ${rot}`); assert.equal(p.touched, true); near(p.point.y, 0.5, 0.06); assert.deepEqual({ ...p.normal, x: Math.round(p.normal.x) + 0, z: Math.round(p.normal.z) + 0 }, { x: 0, y: 1, z: 0 }, 'une assise se frotte par le dessus');
    const q = pieceAt(it, vue('seat'), oeil, regard(oeil, assise)); assert.notEqual(q.id, 'seat'); const dos = pieceAt(it, vue(), oeil, regard(assise, oeil)); assert.equal(dos.id, 'bar', 'dos tourné : la pièce conseillée'); assert.equal(dos.touched, false);
  }
  assert.equal(pieceAt({ def: 'bench', x: 5, z: 5, rot: 0 }, vue('seat', 'bar', 'plates', 'posts'), { x: 5, y: 1.6, z: 3 }, { x: 0, y: 0, z: 1 }), null);
});

test('frottement : la durée de la pièce à plein rythme, trois fois plus lent immobile, sans bouger en assisté ; un gel ne termine rien', async () => {
  const { rubStep, FULL_SPEED } = await R(); const joue = (o) => { let p = 0; let t = 0; while (p < 1 && t < 60) { p = rubStep(p, { dt: 1 / 60, sec: 2, ...o }); t += 1 / 60; } return t; };
  near(joue({ speed: FULL_SPEED }), 2, 0.05); near(joue({ speed: 9 }), 2, 0.05); near(joue({ speed: 0 }), 2 / 0.3, 0.1); near(joue({ speed: 0, assist: true }), 2, 0.05); assert.ok(rubStep(0, { dt: 30, speed: 9, sec: 2 }) < 0.1); assert.equal(rubStep(0.5, { dt: NaN, speed: NaN, sec: 2 }), 0.5);
});
