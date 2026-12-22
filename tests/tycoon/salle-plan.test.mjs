// Salle réaliste, partie pure : néons, lampes, sols, murs, ombre des angles, lumière de la vitrine, courant, heure, trottoir,
// proposition de baisser la qualité.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const R = () => S('fp/room-plan.js');
const E = () => S('fp/evening.js');
const plan = async () => (await S('game.js')).Game.fresh().plan();
const inBox = (p, b, m = 0) => p.x > b.x0 - m && p.x < b.x1 + m && p.z > b.z0 - m && p.z < b.z1 + m;
const near = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≈ ${b}`);

test('néons : aucun ne traverse un mur, un par pièce du personnel, la salle est couverte partout', async () => {
  const { neonSpots, NEON } = await R(); const p = await plan(); const list = neonSpots(p); assert.ok(Object.isFrozen(list));
  const full = p.walls.filter((w) => w.y1 >= p.room.h);
  for (const n of list) {
    const [hx, hz] = n.turn ? [NEON.width / 2, NEON.length / 2] : [NEON.length / 2, NEON.width / 2]; const box = { x0: n.x - hx, x1: n.x + hx, z0: n.z - hz, z1: n.z + hz };
    for (const w of full) assert.ok(box.x1 <= w.x0 || w.x1 <= box.x0 || box.z1 <= w.z0 || w.z1 <= box.z0, `${n.room} ${n.x},${n.z} dans ${w.id}`);
    assert.ok(box.x0 > 0 && box.x1 < p.room.w && box.z0 > 0 && box.z1 < p.room.d);
  }
  for (const id of ['office', 'passage', 'reserve']) assert.equal(list.filter((n) => n.room === id && inBox(n, p.rooms.find((r) => r.id === id))).length, 1, id);
  for (let x = 4.5; x < p.room.w; x += 0.5) for (let z = 0.5; z < p.room.d; z += 0.5) assert.ok(list.some((n) => Math.hypot(n.x - x, n.z - z) < 2.6), `trou de lumière en ${x},${z}`);
});

test('lampes : nombre fixe, une par pièce fermée, plus faible que celles de la salle', async () => {
  const { lampSpots } = await R(); const p = await plan(); const list = lampSpots(p);
  assert.ok(list.length <= 8, 'coût du rendu'); const hall = list.filter((l) => l.room === 'hall'); assert.equal(hall.length, 6);
  for (const id of ['office', 'reserve']) { const l = list.filter((x) => x.room === id); assert.equal(l.length, 1); assert.ok(inBox(l[0], p.rooms.find((r) => r.id === id))); assert.ok(l[0].power < 1 && l[0].power > 0); }
});

test('sols : toute la surface est couverte, sans chevauchement, et la matière suit le bruit des pas', async () => {
  const { floorZones } = await R(); const { parquetZones } = await S('fp/layout.js'); const { surfaceAt } = await S('fp/controls.js'); const p = await plan(); const zones = floorZones(p); const parquet = parquetZones(p);
  for (let i = 0; i < 48; i += 1) for (let j = 0; j < 40; j += 1) {
    const at = { x: (i + 0.5) / 4, z: (j + 0.5) / 4 }; const under = zones.filter((f) => inBox(at, f)); const wall = p.walls.some((w) => inBox(at, w, 0.13));
    assert.ok(under.length === 1 || wall, `${under.length} sols en ${at.x},${at.z}`);
    if (under.length === 1 && under[0].name !== 'beton') assert.equal(under[0].name === 'parquet', surfaceAt(at, parquet) === 'parquet', `${at.x},${at.z}`);
  }
  const reserve = p.rooms.find((r) => r.id === 'reserve'); assert.equal(zones.find((f) => inBox({ x: 1, z: (reserve.z0 + reserve.z1) / 2 }, f)).name, 'beton');
});

test('murs : une face de chaque côté des cloisons, tournée vers la pièce, jamais dehors ni dans un autre mur', async () => {
  const { outerFaces, innerFaces, lowWalls } = await R(); const p = await plan(); const h = p.room.h;
  assert.deepEqual(outerFaces(p).map((f) => f.id), ['wall_left', 'wall_right', 'wall_back']);
  const inner = innerFaces(p); assert.ok(inner.length >= 14);
  for (const f of [...outerFaces(p), ...inner]) {
    assert.ok(f.w > 0.05 && f.h > 0.5, f.id); near(Math.hypot(f.n.x, f.n.z), 1);
    // Point juste devant le milieu de la face : dans la salle, hors de tout mur.
    const u = { x: -f.n.z, z: f.n.x }; const c = { x: f.origin.x + u.x * f.w / 2 + f.n.x * 0.02, z: f.origin.z + u.z * f.w / 2 + f.n.z * 0.02 };
    assert.ok(c.x > 0 && c.x < p.room.w && c.z > 0 && c.z < p.room.d, `${f.id} dehors : ${c.x},${c.z}`);
    const y = f.y0 + f.h / 2; assert.ok(!p.walls.some((w) => y > w.y0 && y < w.y1 && inBox(c, w)), `${f.id} dans un mur`);
  }
  for (const w of p.walls.filter((x) => x.y1 >= h)) assert.ok(inner.filter((f) => f.wall === w.id).length >= 2, w.id);
  assert.deepEqual(lowWalls(p).map((w) => w.id), ['wing_low', 'front_low']);
});

test('ombre des angles : sombre au pied d’un mur et dans un coin, neutre au milieu, jamais noire', async () => {
  const { shadeAt } = await R(); const p = await plan(); const up = { x: 0, y: 1, z: 0 };
  const milieu = shadeAt(p, { x: 8, y: 0, z: 6 }, up); const pied = shadeAt(p, { x: 11.98, y: 0, z: 6 }, up); const coin = shadeAt(p, { x: 11.98, y: 0, z: 9.98 }, up);
  assert.ok(milieu > 0.97 && milieu <= 1); assert.ok(pied < 0.65 && pied > 0.4); assert.ok(coin < pied && coin > 0.25);
  const mur = shadeAt(p, { x: 12, y: 1.9, z: 6 }, { x: -1, y: 0, z: 0 }); assert.ok(mur > 0.95, `un mur ne s’assombrit pas lui-même : ${mur}`);
  const cloison = shadeAt(p, { x: 1, y: 0, z: 4.32 }, up); assert.ok(cloison < 0.65, 'au pied de la cloison du fond de la réserve');
  const couture = shadeAt(p, { x: 2.2, y: 1.6, z: 1.6 }, { x: 1, y: 0, z: 0 }); assert.ok(couture > 0.9, `deux pans du même mur ne se font pas d’ombre : ${couture}`);
});

test('jour de la vitrine : fort près des vitres, faible au fond, presque nul dans la réserve fermée', async () => {
  const { skyAt, glassPanes } = await R(); const p = await plan(); const up = { x: 0, y: 1, z: 0 }; const panes = glassPanes(p);
  for (const g of panes) assert.ok(g.x0 >= 0 && g.x1 <= p.room.w && g.y1 <= p.room.h && !(g.x0 < p.door.x1 && g.x1 > p.door.x0 && g.y0 < 2), 'la porte est derrière le rideau');
  const at = (x, z) => skyAt(p, { x, y: 0, z }, up, panes); const pres = at(8, 0.8); const milieu = at(8, 5); const fond = at(8, 9.5); const reserve = at(1, 3.2);
  assert.ok(pres > milieu * 2 && milieu > fond && fond > 0, `${pres} ${milieu} ${fond}`); assert.ok(pres < 1); assert.ok(reserve < fond, `réserve ${reserve}`);
  assert.equal(skyAt(p, { x: 0.1, y: 1, z: 3 }, { x: 1, y: 0, z: 0 }, panes) < 0.02, true);
});

test('courant : deux battements puis la lumière, jamais plus de deux éclats en une seconde ; fondu simple si animations réduites', async () => {
  const { neonLevel, NEON_START } = await E(); assert.equal(neonLevel(-1), 0); assert.equal(neonLevel(NEON_START), 1); assert.equal(neonLevel(60), 1); assert.equal(neonLevel(NaN), 0);
  const eclats = []; let avant = 0; for (let i = 0; i <= 3000; i += 1) { const v = neonLevel(i / 1000); assert.ok(v >= 0 && v <= 1); if (v >= 0.5 && avant < 0.5) eclats.push(i / 1000); avant = v; }
  assert.equal(eclats.length, 3, 'deux battements, puis l’allumage'); for (const t of eclats) assert.ok(eclats.filter((x) => x >= t && x < t + 1).length <= 2, eclats.join(', '));
  let doux = 0; for (let i = 0; i <= 3000; i += 1) { const v = neonLevel(i / 1000, { still: true }); assert.ok(v >= doux - 1e-9, 'aucun battement'); doux = v; } assert.equal(doux, 1);
});

test('heure : 17 h 30 au premier jour, bornée à 20 h, et le passage au lendemain se fait en douceur', async () => {
  const { hourOf, approachHour } = await E(); const { Game } = await S('game.js'); near(hourOf(Game.fresh().state), 17.5); assert.equal(hourOf({ t: 80000 }), 20); assert.equal(hourOf({ t: 0 }), 17); assert.equal(hourOf({}), 17);
  assert.equal(approachHour(null, 18, 0.1), 18, 'au chargement : tout de suite'); assert.equal(approachHour(18, 18.001, 1 / 60), 18.001); let h = 20; let n = 0; while (h > 17 && n < 999) { const next = approachHour(h, 17, 1 / 60); assert.ok(h - next <= 0.05); h = next; n += 1; } assert.equal(h, 17); assert.ok(n > 60 && n < 240, `${n} images`);
});

test('trottoir : les clients longent la vitrine au lieu de traverser le banc et la chaussée, même vitesse, sans saut à la porte', async () => {
  const { outsideSpot } = await S('fp/pavement.js'); const p = await plan(); const { OUTSIDE_SPAWN } = await S('sim/plan.js'); const { hashOf } = await S('ui/people-look.js');
  const dedans = { x: 6, z: 0.4, heading: 1 }; const file = { x: 4.45, z: 0.45, heading: 0 }; assert.equal(outsideSpot(p, file, 'v1'), file, 'la file au comptoir ne bouge pas');
  const seuil = outsideSpot(p, { x: 5.05, z: 0, heading: 0 }, 'v1'); assert.ok(seuil.x >= p.door.x0 + 0.3, 'il ne traverse pas le montant'); assert.ok(outsideSpot(p, { x: 6.98, z: 0.1, heading: 0 }, 'v1').x <= p.door.x1 - 0.25);
  let avant = null; for (let i = 0; i <= 200; i += 1) { const s = outsideSpot(p, { x: 6 - i * 0.0078, z: -0.6 + i * 0.008, heading: 0 }, 'v2'); if (avant) assert.ok(Math.hypot(s.x - avant.x, s.z - avant.z) < 0.03, `saut en ${i}`); avant = s; } assert.equal(outsideSpot(p, dedans, 'v1'), dedans, 'dans la salle : rien ne change');
  for (const id of ['v1', 'v2', 'v3', 'v4', 'v12']) {
    let last = null; let far = null;
    for (let z = 0; z >= OUTSIDE_SPAWN.z - 1e-9; z -= 0.05) { const s = outsideSpot(p, { x: 6.1, z, heading: 0 }, id); assert.ok(s.z >= -2, `${id} sur la chaussée ou dans le banc : ${s.z}`); if (last) { const d = Math.hypot(s.x - last.x, s.z - last.z); assert.ok(d > 0.035 && d < 0.066, `${id} pas de ${d}`); } last = s; far = s; }
    assert.ok(Math.abs(far.x - 6) > 2, 'il vient du côté'); assert.ok(far.x > 0.5 && far.x < p.room.w - 0.5);
  }
  const cap = outsideSpot(p, { x: 6, z: -4, heading: 0 }, 'v1'); const cote = Math.sign(cap.x - 6); near(cap.heading, -cote * Math.PI / 2, 1e-6, 'il marche vers la porte');
  assert.equal(new Set(['v1', 'v2', 'v3', 'v4', 'v5', 'v6'].map((id) => Math.sign(outsideSpot(p, { x: 6, z: -4, heading: 0 }, id).x - 6))).size, 2, 'des deux côtés'); assert.ok(Number.isFinite(hashOf('v1')));
});

test('images par seconde : proposer une seule fois, après 5 s de jeu sous 40, jamais en pause ni en qualité basse', async () => {
  const { createFpsWatch } = await S('fp/fps-watch.js'); const run = (w, fps, sec, o = {}) => { let n = 0; for (let i = 0; i < fps * sec; i += 1) if (w.sample(1 / fps, { playing: true, quality: 'moyen', ...o })) n += 1; return n; };
  assert.equal(run(createFpsWatch(), 60, 60), 0); const lent = createFpsWatch(); assert.equal(run(lent, 30, 4), 0, 'pas avant 5 s'); assert.equal(run(lent, 30, 4), 1); assert.equal(run(lent, 30, 60), 0, 'une seule fois');
  assert.equal(run(createFpsWatch(), 30, 60, { playing: false }), 0); assert.equal(run(createFpsWatch(), 30, 60, { quality: 'bas' }), 0, 'rien à baisser');
  const hoquet = createFpsWatch(); for (let k = 0; k < 10; k += 1) { assert.equal(run(hoquet, 30, 3), 0); assert.equal(run(hoquet, 60, 2), 0); }
  const onglet = createFpsWatch(); assert.equal(onglet.sample(20, { playing: true, quality: 'haut' }), false, 'retour d’onglet : pas une image lente'); assert.equal(run(onglet, 60, 5), 0);
  const tres = createFpsWatch(); assert.equal(run(tres, 3, 8), 1, 'même à 3 images par seconde');
});
