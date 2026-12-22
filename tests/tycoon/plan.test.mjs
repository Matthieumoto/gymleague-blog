// Plan du local (J1a, aile tournée vers la salle en J1c) : bureau où l'on entre, passage derrière le comptoir, réserve avec porte, point d'apparition,
// zones du personnel interdites aux clients et à la pose, accès du joueur protégés par la validation de pose.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const G = () => S('sim/geometry.js');
const room = (g, id) => g.ROOMS.find((r) => r.id === id);
const opening = (g, id) => g.OPENINGS.find((o) => o.id === id);
const inside = (b, p) => p.x >= b.x0 && p.x <= b.x1 && p.z >= b.z0 && p.z <= b.z1;
const emptyState = async () => { const st = await S('sim/state.js'); return st.createState(); };
const POSES = [['bench', 3, 5, 0], ['treadmill', 9.5, 8, 0], ['treadmill', 9, 2.5, 0], ['wc', 1.5, 8, 0], ['lockers', 11.75, 5, 1], ['dumbbell_rack', 8, 6, 0], ['dumbbell_rack', 8, 4, 0], ['wc', 8, 8, 0]];
const EVENING = [['bench', 3, 5, 0], ['dumbbell_rack', 8, 6, 0], ['lockers', 11.75, 5, 1], ['wc', 1.5, 8, 0]];
const asItems = (list) => list.map(([def, x, z, rot], i) => ({ id: `p${i}`, def, x, z, rot, stored: false }));

test('plan : un bureau où l’on entre, d’au moins 2 m dans sa plus petite dimension, avec un bureau (meuble) et une chaise', async () => {
  const g = await G();
  const office = room(g, 'office');
  assert.ok(office && office.staffOnly, 'le bureau est une pièce du personnel');
  assert.ok(Math.min(office.x1 - office.x0, office.z1 - office.z0) >= 2 - 1e-9, 'au moins 2 m');
  for (const id of ['desk', 'chair']) {
    const f = g.FURNITURE.find((x) => x.id === id);
    assert.ok(f, `meuble ${id}`);
    assert.equal(f.room, 'office');
    assert.ok(f.x0 >= office.x0 - 1e-9 && f.x1 <= office.x1 + 1e-9 && f.z0 >= office.z0 - 1e-9 && f.z1 <= office.z1 + 1e-9, `${id} dans le bureau`);
  }
  const desk = g.FURNITURE.find((x) => x.id === 'desk');
  assert.ok(g.PC.y0 >= desk.y1 - 1e-9, 'le PC est posé sur le bureau');
  assert.ok(inside(office, { x: (g.PC.x0 + g.PC.x1) / 2, z: (g.PC.z0 + g.PC.z1) / 2 }));
  const door = opening(g, 'office_door');
  assert.ok(door && door.width >= 0.9, 'porte du bureau d’au moins 0,9 m');
});

test('plan : un passage d’au moins 0,9 m derrière le comptoir, ouvert par un portillon', async () => {
  const g = await G();
  const p = room(g, 'passage');
  assert.ok(p.staffOnly);
  assert.ok(Math.abs(p.x1 - g.COUNTER.x0) < 1e-9, 'le passage commence juste derrière le comptoir');
  assert.ok(p.z1 - p.z0 >= 0.9 && p.x1 - p.x0 >= 0.9, 'au moins 0,9 m');
  assert.ok(g.COUNTER.z0 >= p.z0 - 1e-9 && g.COUNTER.z1 <= p.z1 + 1e-9, 'le comptoir borde le passage');
  const gate = opening(g, 'staff_gate');
  assert.ok(gate && gate.width >= 0.9, 'portillon d’au moins 0,9 m');
});

test('plan : la réserve est une vraie pièce, avec une porte d’au moins 0,9 m', async () => {
  const g = await G();
  const r = room(g, 'reserve');
  assert.ok(r.staffOnly);
  assert.ok(Math.min(r.x1 - r.x0, r.z1 - r.z0) >= 1.5, 'une pièce, pas un placard');
  const d = opening(g, 'reserve_door');
  assert.ok(d && d.width >= 0.9);
  assert.equal(d.room, 'reserve');
});

test('plan : les murs intérieurs sont des boîtes minces (environ 0,1 m) qui laissent les ouvertures libres', async () => {
  const g = await G();
  assert.ok(g.WALLS.length >= 6);
  for (const w of g.WALLS) {
    const thin = Math.min(w.x1 - w.x0, w.z1 - w.z0);
    assert.ok(thin > 0.05 && thin <= g.WALL_T + 1e-9, `mur ${w.id} mince (${thin})`);
    assert.ok(w.y1 > w.y0 && w.y1 <= g.ROOM.h + 1e-9, `mur ${w.id} : hauteur`);
    assert.ok(w.x0 >= -1e-9 && w.x1 <= g.ROOM.w + 1e-9 && w.z0 >= -1e-9 && w.z1 <= g.ROOM.d + 1e-9, `mur ${w.id} dans la salle`);
    for (const o of g.OPENINGS) if (w.y0 < 2) assert.equal(g.overlaps(w, o), false, `le mur ${w.id} ne bouche pas ${o.id}`);
  }
  assert.ok(g.WALLS.some((w) => w.y0 >= 2), 'des linteaux au-dessus des portes');
});

test('plan : FIXED garde le comptoir, le bureau et la réserve (rendu vue de dessus), sans coordonnées recopiées', async () => {
  const g = await G();
  assert.deepEqual(g.FIXED.map((f) => f.id), ['counter', 'office', 'reserve']);
  assert.equal(g.FIXED[0], g.COUNTER);
  assert.equal(g.FIXED[1], room(g, 'office'));
  assert.equal(g.FIXED[2], room(g, 'reserve'));
});

test('point d’apparition : dans la salle, côté accueil, hors zone du personnel, libre, regard vers la salle', async () => {
  const g = await G();
  const sp = g.PLAYER_SPAWN;
  assert.ok(sp.x > 0.3 && sp.x < g.ROOM.w - 0.3 && sp.z > 0.3 && sp.z < g.ROOM.d / 2);
  assert.ok(Math.cos(sp.yaw) > 0.5, 'regard vers le fond de la salle');
  assert.ok(g.STAFF_ZONES.every((z) => !inside(z, sp)));
  assert.ok(Math.abs(sp.x - (g.COUNTER.x0 + g.COUNTER.x1) / 2) < 3, 'près de l’accueil');
  const blockers = g.playerBlockers([]);
  assert.ok(blockers.every((b) => g.circleHitsBox(sp, 0.3, b) === false), 'personne n’apparaît dans un mur');
});

test('zones du personnel : interdites aux clients (grille des visiteurs bloquée), accès des clients au comptoir et aux postes gardé', async () => {
  const g = await G();
  const grid = g.buildGrid(asItems(EVENING));
  for (const r of g.ROOMS) {
    const c = { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 };
    assert.equal(g.findPath(grid, { x: 6, z: 0.6 }, c), null, `${r.id} : aucun client n’y entre`);
  }
  assert.ok(g.findPath(grid, { x: 6, z: -3 }, g.COUNTER_QUEUE), 'le comptoir est atteint');
  const { DEFS } = await S('data/catalog.js');
  for (const it of asItems(EVENING)) assert.ok(g.findPath(grid, { x: 6, z: 0.6 }, g.accessPoint(DEFS[it.def], it.x, it.z, it.rot)), `poste ${it.def}`);
});

test('poses des tests et du robot : toutes valides sur un local vide, et ensemble pour la première soirée', async () => {
  const g = await G();
  for (const [def, x, z, rot] of POSES) {
    const r = g.validatePlacement(await emptyState(), def, x, z, rot);
    assert.equal(r.ok, true, `${def} ${x},${z} : ${r.message}`);
  }
  const state = await emptyState();
  for (const [def, x, z, rot] of EVENING) {
    const r = g.validatePlacement(state, def, x, z, rot);
    assert.equal(r.ok, true, `${def} : ${r.message}`);
    state.items.push({ id: `e${state.items.length}`, def, x, z, rot, stored: false });
  }
});

test('validatePlacement : une pose dans une zone du personnel est refusée et nomme la zone', async () => {
  const g = await G();
  const cases = [['kettlebell_rack', 1.0, 1.0, 0, 'bureau'], ['kettlebell_rack', 2.75, 2.4, 0, 'passage'], ['kettlebell_rack', 1.0, 3.2, 0, 'réserve'], ['kettlebell_rack', 3.7, 3.7, 1, 'portillon'], ['carry_lane', 1.0, 4.5, 0, 'réserve']];
  for (const [def, x, z, rot, mot] of cases) {
    const r = g.validatePlacement(await emptyState(), def, x, z, rot);
    assert.equal(r.code, 'staff', `${def} ${x},${z} : ${r.code}`);
    assert.match(r.message, new RegExp(mot));
  }
});

test('validatePlacement : une pose qui recouvre le joueur est refusée (position facultative)', async () => {
  const g = await G();
  const state = await emptyState();
  assert.equal(g.validatePlacement(state, 'bench', 9, 4, 0).ok, true);
  const r = g.validatePlacement(state, 'bench', 9, 4, 0, null, { player: { x: 9.2, z: 3.9 } });
  assert.equal(r.code, 'player'); assert.ok(r.message.length > 10);
  assert.equal(g.validatePlacement(state, 'bench', 9, 4, 0, null, { player: { x: 6, z: 1 } }).ok, true, 'joueur ailleurs');
  assert.equal(g.validatePlacement(state, 'carry_lane', 9, 4, 0, null, { player: { x: 9, z: 4 } }).ok, true, 'un marquage au sol se pose sous les pieds');
});

test('validatePlacement : une pose qui coupe au joueur l’accès à l’aile du personnel (portillon) ou au rideau est refusée', async () => {
  const g = await G();
  const cases = [
    ['kettlebell_rack', 4.25, 3.75, 3, /PC|comptoir/],      // devant le portillon : bureau, réserve et commandes sont derrière
    ['dumbbell_rack', 4.2, 3.7, 3, /PC|comptoir/],
    ['lockers', 9, 0.25, 0, /rideau/],
  ];
  for (const [def, x, z, rot, motif] of cases) {
    const r = g.validatePlacement(await emptyState(), def, x, z, rot);
    assert.equal(r.code, 'player_access', `${def} ${x},${z} : ${r.code} ${r.message}`);
    assert.match(r.message, motif);
  }
});

test('validatePlacement : un accès déjà coupé (vieille sauvegarde) ne bloque pas les autres poses', async () => {
  const g = await G();
  const state = await emptyState();
  state.items.push({ id: 'old', def: 'lockers', x: 9, z: 0.25, rot: 0, stored: false });
  assert.equal(g.validatePlacement(state, 'bench', 9, 4, 0).ok, true);
});

test('accès du joueur : chaque point d’accès est libre et atteint depuis le point d’apparition sur le local vide', async () => {
  const g = await G();
  const ids = g.PLAYER_ACCESS.map((a) => a.id);
  for (const id of ['pc', 'counter', 'breaker', 'water', 'reserve', 'curtain']) assert.ok(ids.includes(id), id);
  const grid = g.playerGrid([]);
  const seen = g.reachableCells(grid, g.PLAYER_SPAWN);
  for (const a of g.PLAYER_ACCESS) assert.equal(g.cellReached(seen, a), true, `${a.id} atteint`);
  const evening = g.playerGrid(asItems(EVENING));
  const seen2 = g.reachableCells(evening, g.PLAYER_SPAWN);
  for (const a of g.PLAYER_ACCESS) assert.equal(g.cellReached(seen2, a), true, `${a.id} atteint avec la première soirée`);
});

test('file au comptoir : des places distinctes, la première au comptoir, toutes dans l’espace public et atteignables', async () => {
  const g = await G();
  assert.deepEqual(g.queueSpot(0), { x: g.COUNTER_QUEUE.x, z: g.COUNTER_QUEUE.z });
  const grid = g.buildGrid(asItems(EVENING));
  const seen = new Set();
  for (let i = 0; i < 30; i += 1) {
    const p = g.queueSpot(i);
    const key = `${p.x.toFixed(3)}:${p.z.toFixed(3)}`;
    assert.ok(!seen.has(key), `place ${i} distincte`); seen.add(key);
    assert.ok(p.x > 0.2 && p.x < g.ROOM.w - 0.2 && p.z > 0.2 && p.z < g.ROOM.d - 0.2, `place ${i} dans la salle`);
    assert.ok(g.STAFF_ZONES.every((z) => !inside(z, p)) && !inside(g.COUNTER, p), `place ${i} publique`);
    if (i < 8) assert.ok(g.findPath(grid, { x: 6, z: -3 }, p), `place ${i} atteignable`);
  }
  assert.ok(Math.hypot(g.queueSpot(1).x - g.queueSpot(0).x, g.queueSpot(1).z - g.queueSpot(0).z) >= 0.6, 'chacun derrière le précédent');
  assert.throws(() => g.queueSpot(-1), RangeError);
});

test('layoutKey : change avec la disposition (définition, position, rotation, rangement), pas avec l’ordre de calcul', async () => {
  const g = await G();
  const a = asItems(EVENING);
  assert.equal(g.layoutKey(a), g.layoutKey(asItems(EVENING)));
  assert.notEqual(g.layoutKey(a), g.layoutKey([...a.slice(1)]));
  assert.notEqual(g.layoutKey(a), g.layoutKey(a.map((it, i) => (i === 0 ? { ...it, def: 'treadmill' } : it))));
  assert.notEqual(g.layoutKey(a), g.layoutKey(a.map((it, i) => (i === 0 ? { ...it, stored: true } : it))));
});

test('validatePlacement : une pose qui rend une place de la file au comptoir injoignable est refusée', async () => {
  const g = await G(); const { etatApresQ03 } = await import('./helpers.mjs');
  const game = await etatApresQ03(); const s = game.state;
  for (const [x, z, rot] of [[4.45, 1.1, 0], [4.5, 1.1, 0]]) {
    const c = g.validatePlacement(s, 'bike_upright', x, z, rot);
    assert.deepEqual([c.ok, c.code], [false, 'queue'], `vélo en (${x} ; ${z}) : ${c.message}`);
    assert.match(c.message, /file/);
  }
  assert.equal(g.validatePlacement(s, 'bike_upright', 10, 2.5, 0).ok, true, 'ailleurs, le vélo se pose');
  const grid = g.buildGrid(s.items);
  for (let i = 0; i < 6; i += 1) assert.ok(g.findPath(grid, { x: 6, z: 0.6 }, g.queueSpot(i)), `place ${i} atteinte avec la pose de la première soirée`);
});
