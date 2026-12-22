import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const L = () => S('fp/layout.js');
const plan = async () => (await S('game.js')).Game.fresh().plan();
const inBox = (p, b) => p.x >= b.x0 && p.x <= b.x1 && p.z >= b.z0 && p.z <= b.z1;

test('sols : parquet à l’accueil, dans le passage et le bureau, caoutchouc ailleurs (frontière lue dans le plan)', async () => {
  const { parquetZones } = await L();
  const { surfaceAt } = await S('fp/controls.js');
  const p = await plan(); const zones = parquetZones(p);
  assert.ok(Object.isFrozen(zones));
  const counterFront = { x: p.counter.x1 + 0.3, z: (p.counter.z0 + p.counter.z1) / 2 };
  assert.equal(surfaceAt(counterFront, zones), 'parquet', 'devant le comptoir');
  const office = p.rooms.find((r) => r.id === 'office'); const passage = p.rooms.find((r) => r.id === 'passage');
  assert.equal(surfaceAt({ x: (office.x0 + office.x1) / 2, z: (office.z0 + office.z1) / 2 }, zones), 'parquet');
  assert.equal(surfaceAt({ x: (passage.x0 + passage.x1) / 2, z: (passage.z0 + passage.z1) / 2 }, zones), 'parquet');
  assert.equal(surfaceAt({ x: p.room.w / 2 + 2, z: p.room.d / 2 }, zones), 'rubber', 'salle d’entraînement');
  assert.equal(surfaceAt(p.spawn, zones), 'rubber', 'devant la porte');
  const reserve = p.rooms.find((r) => r.id === 'reserve');
  assert.equal(surfaceAt({ x: (reserve.x0 + reserve.x1) / 2, z: (reserve.z0 + reserve.z1) / 2 }, zones), 'rubber');
});

test('objets du décor : téléphone sur le bureau, clochette côté client et caisse côté personnel sur le comptoir', async () => {
  const { phoneSpot, bellSpot, tillSpot } = await L();
  const p = await plan(); const desk = p.furniture.find((f) => f.id === 'desk');
  const phone = phoneSpot(p);
  assert.ok(inBox(phone, desk) && phone.y > desk.y1, 'posé sur le bureau');
  assert.ok(phone.z < p.pc.z0 - 0.1 || phone.x > p.pc.x1 + 0.05, 'à côté de l’écran, pas dessous');
  const bell = bellSpot(p); const till = tillSpot(p);
  assert.ok(inBox(bell, p.counter) && inBox(till, p.counter));
  assert.ok(bell.y > p.counter.y1 && till.y > p.counter.y1);
  assert.ok(bell.x > till.x, 'clochette côté salle (clients), caisse côté passage (personnel)');
});

test('coque : trois murs extérieurs avec leur normale, la façade est vitrée hors de la porte', async () => {
  const { exteriorWalls, facadeSpans, mullionXs } = await L();
  const p = await plan();
  const walls = exteriorWalls(p, 0.15);
  assert.deepEqual(walls.map((w) => w.id), ['wall_left', 'wall_right', 'wall_back']);
  assert.deepEqual(walls.map((w) => [w.n.x, w.n.z]), [[-1, 0], [1, 0], [0, 1]]);
  assert.equal(walls[0].x1, 0); assert.equal(walls[1].x0, p.room.w); assert.equal(walls[2].z0, p.room.d);
  assert.ok(walls.every((w) => w.y1 === p.room.h));
  assert.deepEqual(facadeSpans(p), [{ x0: 0, x1: p.door.x0 }, { x0: p.door.x1, x1: p.room.w }]);
  assert.deepEqual(mullionXs({ x0: 0, x1: 5 }, 1.6), [1.25, 2.5, 3.75]);
  assert.deepEqual(mullionXs({ x0: 7, x1: 8 }, 1.6), []);
});

test('éclairage : luminaires de la salle hors des pièces du personnel, un par pièce fermée', async () => {
  const { ceilingFixtures, roomLights } = await L();
  const p = await plan();
  const fx = ceilingFixtures(p);
  const hall = fx.filter((f) => f.room === 'hall');
  assert.ok(hall.length >= 6);
  for (const f of hall) assert.equal(p.staffZones.some((z) => inBox(f, z)), false, `luminaire ${f.x},${f.z} dans une pièce du personnel`);
  for (const id of ['office', 'passage', 'reserve']) {
    const r = p.rooms.find((x) => x.id === id);
    assert.equal(fx.filter((f) => f.room === id && inBox(f, r)).length, 1, id);
  }
  const lights = roomLights(p);
  assert.ok(lights.some((l) => l.room === 'office') && lights.some((l) => l.room === 'reserve'));
  assert.ok(lights.filter((l) => l.room === 'hall').length >= 1);
});

test('réserve : le châssis sous son drap est posé au chariot de la réserve', async () => {
  const { storedSpot } = await L();
  const p = await plan(); const { HOTSPOTS } = await S('data/hotspots.js');
  const s = storedSpot();
  assert.deepEqual({ x: s.x, z: s.z }, { x: HOTSPOTS.trolley.x, z: HOTSPOTS.trolley.z });
  assert.ok(inBox(s, p.rooms.find((r) => r.id === 'reserve')));
});

test('façade : un trumeau plein porte chaque commande posée sur la façade (rideau), le reste est vitré', async () => {
  const { facadePiers, facadeSpans } = await L();
  const p = await plan(); const { HOTSPOTS } = await S('data/hotspots.js');
  const piers = facadePiers(p);
  assert.deepEqual(piers.map((x) => x.id), ['curtain'], 'l’interrupteur général est passé au bureau (J1c)');
  for (const x of piers) {
    const hs = HOTSPOTS[x.id];
    assert.ok(hs.x > x.x0 && hs.x < x.x1, `${x.id} sur son trumeau`);
    assert.ok(x.x1 <= p.door.x0 || x.x0 >= p.door.x1, 'jamais devant la porte');
  }
  const spans = facadeSpans(p, piers);
  const glazed = spans.reduce((a, s) => a + s.x1 - s.x0, 0);
  assert.ok(Math.abs(glazed - (p.room.w - (p.door.x1 - p.door.x0) - piers.reduce((a, x) => a + x.x1 - x.x0, 0))) < 1e-9);
  for (const s of spans) assert.equal(piers.some((x) => s.x0 < x.x1 && s.x1 > x.x0), false, 'aucun vitrage sur un trumeau');
});

const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;

test('portes intérieures : battant ouvert dans la pièce, du côté où il ne cache aucun meuble', async () => {
  const { doorLeaf } = await L();
  const p = await plan();
  for (const id of ['office_door', 'reserve_door']) {
    const o = p.openings.find((x) => x.id === id); const room = p.rooms.find((r) => r.id === o.room);
    const leaf = doorLeaf(p, o);
    assert.ok(Object.isFrozen(leaf));
    assert.ok(leaf.x0 >= room.x0 && leaf.x1 <= o.x0 + 1e-9, `${id} : dans la pièce`);
    assert.ok(Math.abs(leaf.x1 - leaf.x0 - o.width) < 0.05, `${id} : largeur du passage`);
    assert.ok(leaf.z0 >= o.z0 - 1e-9 && leaf.z1 <= o.z1 + 1e-9, `${id} : contre un chambranle`);
    for (const f of p.furniture.filter((x) => x.room === o.room)) assert.ok(!overlaps({ ...leaf, z0: leaf.z0 - 0.15, z1: leaf.z1 + 0.15 }, f), `${id} : ${f.id} dégagé`);
    assert.ok(Math.abs(leaf.handle.x - leaf.x0) < 0.2, 'poignée au bout libre');
  }
  const office = p.openings.find((x) => x.id === 'office_door');
  assert.equal(doorLeaf(p, office).hinge, 'z0', 'le bureau est derrière le chambranle du fond : battant contre celui de devant');
  const lone = { ...p, furniture: [] };
  assert.equal(doorLeaf(lone, office).hinge, 'z1', 'sans meuble : chambranle du fond');
});

test('ligne de vue : les murs pleins cachent, le linteau et le comptoir non', async () => {
  const { lineOfSight } = await L();
  const p = await plan();
  const office = p.rooms.find((r) => r.id === 'office'); const door = p.openings.find((x) => x.id === 'office_door');
  const inside = { x: (office.x0 + office.x1) / 2, z: (office.z0 + office.z1) / 2 };
  assert.equal(lineOfSight(p, { x: 6, z: 5 }, { x: 9, z: 6 }), true, 'en pleine salle');
  assert.equal(lineOfSight(p, { x: 6, z: 3 }, inside), false, 'le mur du bureau cache');
  const midDoor = { x: door.x1 + 0.6, z: (door.z0 + door.z1) / 2 };
  assert.equal(lineOfSight(p, midDoor, { x: door.x0 - 0.8, z: (door.z0 + door.z1) / 2 }), true, 'par la porte ouverte');
  assert.equal(lineOfSight(p, { x: p.counter.x1 + 0.7, z: p.counter.z0 + 0.7 }, { x: p.counter.x0 - 0.3, z: (p.counter.z0 + p.counter.z1) / 2 }), true, 'par-dessus le comptoir');
  assert.equal(lineOfSight(p, { x: p.counter.x1 + 0.7, z: 0.6 }, { x: p.counter.x0 - 0.4, z: 0.6 }), true, 'par-dessus le muret de l’accueil');
  assert.equal(lineOfSight(p, { x: 1, z: 1 }, { x: 1, z: 1 }), true, 'même point');
});
