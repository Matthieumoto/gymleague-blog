// Plus court chemin du joueur (sim/playerpath.js) : A* sur la grille du joueur (cases de 25 cm), chemin lissé par ligne de vue
// exacte (cercle du joueur contre les solides). Sert aux robots : ils marchent ensuite par stepPlayer, sans téléportation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, POSE_SOIREE } from './helpers.mjs';

const geo = () => S('sim/geometry.js');
const PP = () => S('sim/playerpath.js');
const SOIREE = Object.freeze([['bench', 3, 5, 0], ...POSE_SOIREE]);
const asItems = (list) => list.map(([def, x, z, rot], i) => ({ id: `s${i}`, def, x, z, rot, stored: false, status: 'ok' }));
const R = 0.3;

// Le cercle du joueur ne touche aucun solide le long du segment (pas de 2 cm).
async function segmentLibre(solids, a, b) {
  const { circleHitsBox } = await geo();
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.02));
  for (let i = 0; i <= n; i += 1) {
    const p = { x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n };
    if (solids.some((s) => circleHitsBox(p, R - 1e-6, s))) return false;
  }
  return true;
}
async function cheminLibre(grid, from, path) {
  let p = from;
  for (const q of path) { if (!(await segmentLibre(grid.solids, p, q))) return false; p = q; }
  return true;
}
// Suit le chemin à 1,5 m/s par pas de 0,1 s avec stepPlayer : position atteinte et nombre de pas.
async function suivre(solids, from, path, maxSteps = 2000) {
  const { stepPlayer } = await S('sim/player.js');
  let pos = { ...from }; let i = 0; let steps = 0;
  while (i < path.length && steps < maxSteps) {
    const q = path[i]; const d = Math.hypot(q.x - pos.x, q.z - pos.z);
    if (d < 1e-6) { i += 1; continue; }
    const k = Math.min(1, 0.15 / d);
    pos = stepPlayer(pos, { x: (q.x - pos.x) * k, z: (q.z - pos.z) * k }, solids);
    steps += 1;
    if (Math.hypot(q.x - pos.x, q.z - pos.z) < 1e-6) i += 1;
  }
  return { pos, steps };
}

test('du point d’apparition au PC et derrière le comptoir : chemin lissé, libre, suivi jusqu’au bout par stepPlayer', async () => {
  const { playerGrid, PLAYER_SPAWN, PLAYER_ACCESS, roomAt } = await geo(); const { findPlayerPath } = await PP();
  for (const items of [[], asItems(SOIREE)]) {
    const grid = playerGrid(items);
    for (const id of ['pc', 'counter', 'reserve', 'water', 'curtain', 'breaker']) {
      const goal = PLAYER_ACCESS.find((a) => a.id === id);
      const path = findPlayerPath(grid, PLAYER_SPAWN, goal);
      assert.ok(path && path.length >= 1, `${id} : un chemin`);
      assert.deepEqual(path.at(-1), { x: goal.x, z: goal.z }, `${id} : finit au point voulu`);
      assert.ok(await cheminLibre(grid, PLAYER_SPAWN, path), `${id} : chaque segment est libre`);
      const { pos } = await suivre(grid.solids, PLAYER_SPAWN, path);
      assert.ok(Math.hypot(pos.x - goal.x, pos.z - goal.z) < 0.02, `${id} : atteint en marchant (${pos.x.toFixed(2)}, ${pos.z.toFixed(2)})`);
      if (id === 'pc') assert.ok(path.some((p) => roomAt(p) === 'passage'), 'le bureau se rejoint par le passage');
    }
  }
});

test('chemin lissé : peu de points, longueur proche du plus court', async () => {
  const { playerGrid, PLAYER_SPAWN } = await geo(); const { findPlayerPath, pathLength } = await PP();
  const grid = playerGrid(asItems(SOIREE));
  const goal = { x: 10.5, z: 8.5 };
  const path = findPlayerPath(grid, PLAYER_SPAWN, goal);
  assert.ok(path.length <= 4, `${path.length} points`);
  const direct = Math.hypot(goal.x - PLAYER_SPAWN.x, goal.z - PLAYER_SPAWN.z);
  assert.ok(pathLength(PLAYER_SPAWN, path) < direct * 1.25, 'presque en ligne droite dans la salle');
  assert.deepEqual(findPlayerPath(grid, PLAYER_SPAWN, goal), path, 'déterministe');
});

test('cible dans un meuble : on s’arrête à la case libre la plus proche ; zone fermée : null ; entrée invalide : null', async () => {
  const { playerGrid, PLAYER_SPAWN, circleHitsBox, FURNITURE } = await geo(); const { findPlayerPath } = await PP();
  const grid = playerGrid([]);
  const desk = FURNITURE.find((f) => f.id === 'desk');
  const path = findPlayerPath(grid, PLAYER_SPAWN, { x: 0.9, z: 3.85 });
  assert.ok(path, 'un chemin vers le bord du bureau');
  const end = path.at(-1);
  assert.ok(!grid.solids.some((s) => circleHitsBox(end, R - 1e-6, s)), 'point d’arrivée libre');
  assert.ok(Math.hypot(end.x - 0.9, end.z - 3.85) < 1, 'à moins d’un mètre du point voulu');
  assert.ok(!(end.x > desk.x0 && end.x < desk.x1 && end.z > desk.z0 && end.z < desk.z1), 'hors du bureau');
  const ring = [[5, 7, 5, 5.1], [5, 7, 6.9, 7], [5, 5.1, 5, 7], [6.9, 7, 5, 7]].map(([x0, x1, z0, z1], i) => ({ id: `r${i}`, x0, x1, z0, z1 }));
  assert.equal(findPlayerPath(playerGrid([], ring), PLAYER_SPAWN, { x: 6, z: 6 }), null, 'enclos : aucun chemin');
  assert.equal(findPlayerPath(grid, null, { x: 6, z: 6 }), null);
  assert.equal(findPlayerPath(grid, PLAYER_SPAWN, { x: Number.NaN, z: 6 }), null);
  assert.deepEqual(findPlayerPath(grid, PLAYER_SPAWN, PLAYER_SPAWN), [{ x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z }], 'déjà arrivé');
});

test('façade : playerPath contourne une machine posée (solide du joueur)', async () => {
  const { Game } = await S('game.js'); const g = Game.fresh({ dev: true });
  const it = g.state.items.find((x) => x.def === 'bench'); Object.assign(it, { stored: false, status: 'ok', x: 10.5, z: 8.5, rot: 0 }); g.state.items = [...g.state.items];
  const from = { x: 10.5, z: 7 }; const to = { x: 10.6, z: 9.7 };
  const path = g.playerPath(from, to);
  assert.ok(path && path.length > 1, 'un chemin autour du banc');
  assert.ok(await cheminLibre(g.playerGrid(), from, path));
  const { DEFS } = await S('data/catalog.js'); const { footprint } = await S('sim/geometry.js'); const f = footprint(DEFS.bench, it.x, it.z, it.rot);
  assert.ok(g.playerSolids().some((b) => b.x0 === f.x0 && b.z0 === f.z0), 'le banc bloque le joueur');
  const { pos } = await suivre(g.playerSolids(), from, path);
  assert.ok(Math.hypot(pos.x - to.x, pos.z - to.z) < 0.02);
  assert.equal(g.playerGrid(), g.playerGrid(), 'grille en cache tant que la disposition ne change pas');
});
