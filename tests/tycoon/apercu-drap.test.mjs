// J1b, aperçu « drap et chiffon » (D10) : mode local seulement (Game.fresh({ dev: true, preview: 'drap' })). Un banc poussiéreux
// sous un drap blanc, à un endroit libre fixe de la salle : ni objet de la simulation, ni sauvegardé, sans effet sur les quêtes,
// la caisse ou la pose ; il bloque seulement le joueur. On retire le drap en maintenant E 1,6 s, puis on l'essuie au chiffon.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, POSE_SOIREE } from './helpers.mjs';

const G = async () => (await S('game.js')).Game;
const geo = () => S('sim/geometry.js');
const apercu = async (opts = {}) => (await G()).fresh({ dev: true, preview: 'drap', ...opts });
const SOIREE = Object.freeze([['bench', 3, 5, 0], ...POSE_SOIREE, ['treadmill', 9, 2.5, 0]]);   // première soirée et tapis du jour 2
const asItems = (list) => list.map(([def, x, z, rot], i) => ({ id: `s${i}`, def, x, z, rot, stored: false, status: 'ok' }));
const overlap = (a, b, m = 0) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.z0 < b.z1 + m && a.z1 > b.z0 - m;
const inBox = (p, b, m = 0) => p.x > b.x0 - m && p.x < b.x1 + m && p.z > b.z0 - m && p.z < b.z1 + m;
const centre = (b) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: (b.z0 + b.z1) / 2 });
const toward = (eye, p) => { const dx = p.x - eye.x; const dy = p.y - eye.y; const dz = p.z - eye.z; const d = Math.hypot(dx, dy, dz); return { x: dx / d, y: dy / d, z: dz / d }; };
const PRES = { x: 10.6, z: 8.05 };   // devant le banc, côté salle

test('aperçu : seulement en mode développement et pour « drap » ; état initial couvert, sale, 0 %', async () => {
  const Game = await G();
  assert.equal(Game.fresh().preview, null);
  assert.equal(Game.fresh({ preview: 'drap' }).preview, null, 'hors développement : jamais d’aperçu');
  assert.equal(Game.fresh({ dev: true, preview: 'autre' }).preview, null);
  const p = (await apercu()).preview;
  assert.equal(p.kind, 'drap');
  const b = p.bench;
  assert.equal(b.id, 'preview_bench');
  for (const k of ['x', 'z', 'rot', 'w', 'd', 'h']) assert.ok(Number.isFinite(b[k]), k);
  assert.deepEqual([b.box.x0, b.box.x1, b.box.z0, b.box.z1, b.box.y0], [b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2, 0]);
  assert.deepEqual({ ...p.drape }, { covered: true, progress: 0 });
  assert.equal(p.mask.size, 128); assert.equal(p.percent, 0); assert.equal(p.stage, 'covered'); assert.equal(p.done, false);
});

test('aperçu : endroit libre fixe (salle principale), loin de la porte, de la file, des accès et des chemins des clients', async () => {
  const g = geo(); const { WALLS, COUNTER, FURNITURE, STAFF_ZONES, DOOR, ROOM, PLAYER_ACCESS, PLAYER_SPAWN, queueSpot, playerGrid, reachableCells, cellReached, buildGrid, findPath, accessPoint } = await g;
  const { DEFS } = await S('data/catalog.js'); const { footprint } = await g;
  const box = (await apercu()).preview.bench.box;
  assert.ok(box.x0 >= 0.6 && box.z0 >= 0.6 && box.x1 <= ROOM.w - 0.6 && box.z1 <= ROOM.d - 0.6, 'le joueur peut en faire le tour');
  for (const s of [...WALLS, COUNTER, ...FURNITURE, ...STAFF_ZONES]) assert.ok(!overlap(box, s, 0.6), `loin de ${s.id}`);
  assert.ok(!overlap(box, { x0: DOOR.x0 - 0.2, x1: DOOR.x1 + 0.2, z0: 0, z1: 1.4 }, 0.6), 'porte dégagée');
  for (let i = 0; i < 20; i += 1) assert.ok(!inBox(queueSpot(i), box, 0.6), `place ${i} de la file`);
  for (const a of PLAYER_ACCESS) assert.ok(!inBox(a, box, 0.6), `accès ${a.id}`);
  const items = asItems(SOIREE);
  for (const it of items) assert.ok(!overlap(box, footprint(DEFS[it.def], it.x, it.z, it.rot), 0.3), `loin de ${it.def}`);
  const seen = reachableCells(playerGrid(items, [box]), PLAYER_SPAWN);
  for (const a of PLAYER_ACCESS) assert.equal(cellReached(seen, a), true, `${a.id} toujours atteint avec le banc d’aperçu`);
  const grid = buildGrid(items);
  for (const it of items) {
    const path = findPath(grid, { x: 6, z: 0.6 }, accessPoint(DEFS[it.def], it.x, it.z, it.rot));
    assert.ok(path, `${it.def} atteint`);
    let p = { x: 6, z: 0.6 };
    for (const q of path) { for (let k = 0; k <= 20; k += 1) assert.ok(!inBox({ x: p.x + ((q.x - p.x) * k) / 20, z: p.z + ((q.z - p.z) * k) / 20 }, box, 0.25), `chemin vers ${it.def}`); p = q; }
  }
});

test('aperçu : le banc bloque le joueur (playerSolids, stepPlayer), sans toucher aux solides sans aperçu', async () => {
  const Game = await G(); const pl = await S('sim/player.js');
  const g = await apercu(); const box = g.preview.bench.box;
  const solids = g.playerSolids();
  assert.ok(solids.includes(box)); assert.equal(g.playerSolids(), solids, 'même tableau tant que rien ne bouge');
  assert.equal(solids.length, pl.playerSolids(g.state.items).length + 1);
  assert.equal(Game.fresh({ dev: true }).playerSolids().some((b) => b.id === 'preview_bench'), false);
  const p = g.stepPlayer(PRES, { x: 0, z: 2 });
  assert.ok(p.blocked); assert.ok(p.z <= box.z0 - pl.PLAYER.radius + 1e-6, 'arrêté devant le banc');
});

test('aperçu : rien dans la sauvegarde, rien rechargé ; même sauvegarde qu’une partie sans aperçu', async () => {
  const Game = await G();
  const g = await apercu({ seed: 77 }); const sans = Game.fresh({ dev: true, seed: 77 });
  g.preview.removeSheet(); g.preview.wipe(0.5, 0.5);
  const json = g.serialize();
  assert.equal(json, sans.serialize());
  assert.ok(!/preview|drape|drap/i.test(Object.keys(JSON.parse(json)).join(' ')));
  const back = Game.restore(json, { dev: true, preview: 'drap' });
  assert.deepEqual({ ...back.preview.drape }, { covered: true, progress: 0 }, 'au rechargement l’aperçu repart de zéro');
  assert.equal(Game.restore(json, { dev: true }).preview, null);
});

test('drap : maintenir E (holdSheet) le retire en 1,6 s, relâcher remet à zéro, retirer une seconde fois est refusé', async () => {
  const p = (await apercu()).preview;
  assert.deepEqual(p.holdSheet(0.8), { ok: true, progress: 0.5, removed: false });
  assert.deepEqual(p.releaseSheet(), { ok: true, progress: 0 });
  assert.deepEqual(p.holdSheet(0.8), { ok: true, progress: 0.5, removed: false });
  assert.deepEqual(p.holdSheet(0.8), { ok: true, progress: 1, removed: true });
  assert.equal(p.stage, 'dirty');
  assert.equal(p.holdSheet(0.1).code, 'removed');
  assert.equal(p.removeSheet().code, 'removed');
  const q = (await apercu()).preview;
  assert.deepEqual(q.removeSheet(), { ok: true, removed: true });
  assert.equal(q.drape.covered, false);
});

test('drap : relâcher passé DRAPE_COMMIT (52 %) vaut retrait, avant non : la règle suit ce qu’on voit', async () => {
  const { DRAPE_COMMIT, DRAPE_HOLD_SEC } = await S('sim/renov.js');
  assert.ok(DRAPE_COMMIT > 0.5 && DRAPE_COMMIT < 0.6);
  for (const part of [0.3, 0.5, DRAPE_COMMIT - 0.01]) { const p = (await apercu()).preview; p.holdSheet(part * DRAPE_HOLD_SEC); assert.deepEqual(p.releaseSheet(), { ok: true, progress: 0 }, `${part}`); assert.equal(p.stage, 'covered'); }
  for (const part of [DRAPE_COMMIT, 0.6, 0.95]) { const p = (await apercu()).preview; p.holdSheet(part * DRAPE_HOLD_SEC); assert.deepEqual(p.releaseSheet(), { ok: true, progress: 1, removed: true }, `${part}`); assert.equal(p.stage, 'dirty'); assert.equal(p.wipe(0.5, 0.5).ok, true, 'le chiffon sert'); }
});

test('chiffon : refusé sous le drap ; chaque trait fait monter le pourcentage ; 100 % une seule fois (« Banc propre »)', async () => {
  const p = (await apercu()).preview;
  const cov = p.wipe(0.5, 0.5);
  assert.deepEqual([cov.ok, cov.code, cov.percent, cov.done], [false, 'covered', 0, false]); assert.match(cov.message, /drap/);
  p.removeSheet();
  const v0 = p.version;
  const a = p.wipe(0.5, 0.5);
  assert.equal(a.ok, true); assert.ok(a.percent > 0 && a.cleaned > 0); assert.equal(a.done, false);
  assert.ok(p.version > v0, 'version du masque : le rendu renvoie la texture');
  assert.equal(p.percent, a.percent);
  let last = a; let fins = 0;
  for (let v = 0; v <= 1.0001; v += 0.04) for (let u = 0; u <= 1.0001; u += 0.04) { last = p.wipe(u, v); if (last.justDone) fins += 1; }
  assert.deepEqual([last.done, last.percent, p.done, p.stage], [true, 100, true, 'clean']);
  assert.equal(fins, 1, 'signal de fin une seule fois');
  const apres = p.wipe(0.5, 0.5);
  assert.deepEqual([apres.ok, apres.done, apres.justDone, apres.percent], [true, true, false, 100]);
  assert.equal(p.wipe(Number.NaN, 0.5).cleaned, 0);
});

test('aperçu : aucun effet sur les quêtes, la caisse ou la pose', async () => {
  const Game = await G();
  const g = await apercu(); const avant = g.serialize();
  g.preview.holdSheet(2); for (let u = 0; u <= 1; u += 0.1) g.preview.wipe(u, 0.5);
  assert.equal(g.serialize(), avant);
  const sans = Game.fresh({ dev: true });
  const b = g.preview.bench;
  for (const [def, x, z] of [['dumbbell_rack', b.x, b.z], ['bench', b.x - 0.5, b.z - 1]]) assert.deepEqual(g.canPlace(def, x, z, 0), sans.canPlace(def, x, z, 0), `${def} : même verdict de pose`);
});

test('visée et E : le banc d’aperçu est une cible (libellé selon l’étape), interactAt l’ouvre à portée', async () => {
  const Game = await G();
  const g = await apercu(); const box = g.preview.bench.box;
  const eye = { x: PRES.x, y: 1.65, z: PRES.z };
  const hit = g.aim(eye, toward(eye, centre(box)));
  assert.deepEqual([hit?.id, hit?.kind, hit?.label], ['preview_bench', 'preview', 'Banc sous un drap']);
  assert.deepEqual(g.interactAt('preview_bench', PRES), { ok: true, message: '', open: 'preview', id: 'preview_bench', stage: 'covered' });
  assert.equal(g.interactAt('preview_bench', { x: 6, z: 1 }).code, 'too_far');
  g.preview.removeSheet();
  assert.equal(g.aim(eye, toward(eye, centre(box))).label, 'Banc poussiéreux');
  for (let v = 0; v <= 1.0001; v += 0.04) for (let u = 0; u <= 1.0001; u += 0.04) g.preview.wipe(u, v);
  assert.equal(g.aim(eye, toward(eye, centre(box))).label, 'Banc propre');
  assert.equal(g.interactAt('preview_bench', PRES).stage, 'clean');
  const sans = Game.fresh({ dev: true });
  assert.equal(sans.interactAt('preview_bench', PRES).code, 'unknown');
  assert.equal(sans.aim(eye, toward(eye, centre(box))), null);
});
