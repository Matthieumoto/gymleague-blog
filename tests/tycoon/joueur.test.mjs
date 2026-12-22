// Joueur en première personne : cercle de 0,3 m, collisions contre les murs, le comptoir, les meubles et les machines,
// sous-pas, glissement, jamais de traversée. Module pur : mêmes entrées, même sortie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const P = () => S('sim/player.js');
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const EVENING = [['bench', 3, 5, 0], ['dumbbell_rack', 8, 6, 0], ['lockers', 11.75, 5, 1], ['wc', 1.5, 8, 0]];
const items = (list = EVENING) => list.map(([def, x, z, rot], i) => ({ id: `p${i}`, def, x, z, rot, stored: false }));

// Marche par petits pas (une image à 60 i/s) vers un point, comme le ferait le rendu.
function walkTo(step, solids, from, to, { speed = 1.5, frames = 600 } = {}) {
  let p = from;
  for (let i = 0; i < frames; i += 1) {
    const dx = to.x - p.x; const dz = to.z - p.z; const d = Math.hypot(dx, dz);
    if (d < 0.02) break;
    const len = Math.min(d, speed / 60);
    p = step(p, { x: (dx / d) * len, z: (dz / d) * len }, solids);
  }
  return p;
}
function freeOf(g, p, solids, r) { return solids.every((b) => !g.circleHitsBox(p, r - 1e-6, b)); }

test('constantes : rayon 0,3 m, yeux à 1,65 m, marche et course en temps réel, sous-pas d’au plus la moitié du rayon', async () => {
  const { PLAYER, SUBSTEP } = await P();
  assert.equal(PLAYER.radius, 0.3); assert.equal(PLAYER.eyeHeight, 1.65);
  assert.ok(PLAYER.walkSpeed >= 1.3 && PLAYER.walkSpeed <= 1.7);
  assert.ok(PLAYER.runSpeed >= 2.3 && PLAYER.runSpeed <= 2.9);
  assert.ok(SUBSTEP <= PLAYER.radius / 2 + 1e-12);
});

test('glisse le long d’un mur : pousser en diagonale contre le mur du fond fait avancer le long du mur', async () => {
  const { stepPlayer, playerSolids, PLAYER } = await P();
  const solids = playerSolids([]);
  const p = stepPlayer({ x: 6, z: 9.5 }, { x: 1, z: 1 }, solids);
  assert.ok(near(p.z, 10 - PLAYER.radius), `collé au mur (${p.z})`);
  assert.ok(near(p.x, 7, 1e-6), `glisse de 1 m (${p.x})`);
  assert.equal(p.blocked, true);
});

test('franchit le portillon, la porte du bureau et celle de la réserve (zones du personnel ouvertes au joueur)', async () => {
  const { stepPlayer, playerSolids } = await P();
  const g = await S('sim/geometry.js');
  const solids = playerSolids(items());
  let p = walkTo(stepPlayer, solids, g.PLAYER_SPAWN, { x: 4.6, z: 3.7 });
  p = walkTo(stepPlayer, solids, p, { x: 2.75, z: 3.7 });
  assert.ok(near(p.x, 2.75, 0.03) && near(p.z, 3.7, 0.03), `dans le passage (${p.x}, ${p.z})`);
  p = walkTo(stepPlayer, solids, p, { x: 2.75, z: 0.6 });
  p = walkTo(stepPlayer, solids, p, { x: 1.65, z: 0.6 });
  const office = g.ROOMS.find((r) => r.id === 'office');
  assert.ok(p.x < office.x1 && p.z > office.z0 && p.z < office.z1, `dans le bureau (${p.x}, ${p.z})`);
  let q = walkTo(stepPlayer, solids, { x: 2.75, z: 0.6 }, { x: 2.75, z: 2.7 });
  q = walkTo(stepPlayer, solids, q, { x: 1.3, z: 2.7 });
  const reserve = g.ROOMS.find((r) => r.id === 'reserve');
  assert.ok(q.x < reserve.x1 && q.z > reserve.z0 && q.z < reserve.z1, `dans la réserve (${q.x}, ${q.z})`);
});

test('ne traverse jamais une machine, un mur, le comptoir ni la façade, même avec un pas de 5 m', async () => {
  const { stepPlayer, playerSolids, PLAYER } = await P();
  const g = await S('sim/geometry.js');
  const solids = playerSolids(items());
  const R = PLAYER.radius;
  const bench = stepPlayer({ x: 3, z: 6.6 }, { x: 0, z: -5 }, solids);
  assert.ok(bench.z >= 5 + 1.32 / 2 + R - 1e-6, `banc (${bench.z})`);
  const facade = stepPlayer({ x: 6, z: 1.0 }, { x: 0, z: -5 }, solids);
  assert.ok(near(facade.z, R), `façade fermée même devant la porte (${facade.z})`);
  const back = stepPlayer({ x: 2.75, z: 3.0 }, { x: 0, z: 5 }, solids);
  assert.ok(back.z <= 4.2 - R + 1e-6, `mur du fond du passage (${back.z})`);
  const counter = stepPlayer({ x: 5, z: 2.4 }, { x: -5, z: 0 }, solids);
  assert.ok(counter.x >= g.COUNTER.x1 + R - 1e-6, `comptoir (${counter.x})`);
  const wall = stepPlayer({ x: 1.0, z: 2.6 }, { x: 0, z: -5 }, solids);
  assert.ok(wall.z >= 2.15 + R - 1e-6, `cloison entre la réserve et le bureau (${wall.z})`);
  for (const d of [{ x: 100, z: 37 }, { x: -60, z: 80 }, { x: 5, z: -5 }, { x: -5, z: -0.3 }]) {
    const p = stepPlayer({ x: 6, z: 5 }, d, solids);
    assert.ok(p.x >= R - 1e-6 && p.x <= 12 - R + 1e-6 && p.z >= R - 1e-6 && p.z <= 10 - R + 1e-6, `reste dans la salle ${JSON.stringify(d)}`);
    assert.ok(freeOf(g, p, solids, R), `jamais dans un solide ${JSON.stringify(d)} → (${p.x}, ${p.z})`);
  }
});

test('coin rentrant : pousser dans un coin ne fait pas trembler (position stable au millionième)', async () => {
  const { stepPlayer, playerSolids, PLAYER } = await P();
  const solids = playerSolids([]);
  let p = { x: 11, z: 9 }; const last = [];
  for (let i = 0; i < 80; i += 1) { p = stepPlayer(p, { x: 0.05, z: 0.05 }, solids); last.push(p); }
  const tail = last.slice(-15);
  for (const q of tail) { assert.ok(near(q.x, 12 - PLAYER.radius, 1e-9) && near(q.z, 10 - PLAYER.radius, 1e-9), `(${q.x}, ${q.z})`); }
  // Coin formé par la façade et le muret de l'accueil, côté personnel.
  let c = { x: 2.75, z: 0.8 };
  const seen = [];
  for (let i = 0; i < 80; i += 1) { c = stepPlayer(c, { x: 0.04, z: -0.04 }, solids); seen.push(`${c.x.toFixed(9)}:${c.z.toFixed(9)}`); }
  assert.equal(new Set(seen.slice(-15)).size, 1, 'immobile une fois calé');
});

test('rejeu identique : la même suite de déplacements donne exactement les mêmes positions', async () => {
  const { stepPlayer, playerSolids } = await P();
  const run = () => {
    const solids = playerSolids(items());
    let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    let p = { x: 5.1, z: 1.0 }; const out = [];
    for (let i = 0; i < 400; i += 1) { p = stepPlayer(p, { x: (rnd() - 0.5) * 0.8, z: (rnd() - 0.3) * 0.8 }, solids); out.push([p.x, p.z]); }
    return out;
  };
  assert.deepEqual(run(), run());
});

test('solides du joueur : en cache par disposition, machines posées comprises, marquages au sol et objets rangés exclus', async () => {
  const { playerSolids } = await P();
  const a = playerSolids(items());
  assert.equal(playerSolids(items()), a, 'même disposition, même tableau');
  const withLane = playerSolids([...items(), { id: 'lane', def: 'carry_lane', x: 6, z: 7, rot: 0, stored: false }]);
  assert.equal(withLane.length, a.length, 'le couloir de portage se franchit');
  const stored = playerSolids([...items(), { id: 's', def: 'treadmill', x: 6, z: 7, rot: 0, stored: true }]);
  assert.equal(stored.length, a.length, 'un objet rangé ne gêne pas');
  const moved = playerSolids(items(EVENING.map((e, i) => (i === 1 ? ['dumbbell_rack', 8, 4, 0] : e))));
  assert.notEqual(moved, a);
  assert.ok(moved.some((b) => b.id === 'p1' && near(b.z0, 4 - 0.25)));
});

test('stepPlayer : sans déplacement ou avec un déplacement invalide, la position ne bouge pas', async () => {
  const { stepPlayer, playerSolids } = await P();
  const solids = playerSolids([]);
  assert.deepEqual(stepPlayer({ x: 6, z: 5 }, { x: 0, z: 0 }, solids), { x: 6, z: 5, blocked: false });
  assert.deepEqual(stepPlayer({ x: 6, z: 5 }, { x: Number.NaN, z: 1 }, solids), { x: 6, z: 5, blocked: false });
  assert.deepEqual(stepPlayer({ x: 6, z: 5 }, null, solids), { x: 6, z: 5, blocked: false });
});

test('stepPlayer : un joueur coincé dans une machine posée sur lui en est sorti au plus court', async () => {
  const { stepPlayer, playerSolids, PLAYER } = await P();
  const g = await S('sim/geometry.js');
  const solids = playerSolids(items([['bench', 9, 4, 0]]));
  const p = stepPlayer({ x: 9, z: 4.5 }, { x: 0, z: 0.01 }, solids);
  assert.ok(freeOf(g, p, solids, PLAYER.radius), `sorti (${p.x}, ${p.z})`);
});
