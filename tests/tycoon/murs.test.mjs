// Murs et portes (sim/walls.js) : chaque refus et sa raison, porte avant de fermer, clients qui contournent, mille poses au hasard, serveur.
import test from 'node:test'; import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs'; import { refus, suite } from './helpers/allegee.mjs';
const [{ TERRAIN, WALL_TEXT }, W, G, { siteOf }, { DEFS }, { Game }] = await Promise.all(['data/terrain.js', 'sim/walls.js', 'sim/geometry.js', 'sim/terrain.js', 'data/catalog.js', 'game.js'].map(S));
const allume = (f) => async () => { const avant = { ...TERRAIN }; Object.assign(TERRAIN, { on: true, walls: true }); try { return await f(); } finally { Object.assign(TERRAIN, avant); } };
async function club(lots = ['d1']) { const g = await clubEquipe({ seed: 5 }); g.devSkipTo(9); const s = g.state; s.quests.done.Q08 ??= 9; s.flags.catalogOpen = true; s.cashCents = 500000; if (lots.length) s.items = s.items.filter((i) => i.x < 11); for (const [i, l] of lots.entries()) assert.ok(g.buyParcel(l, `l${i}`).ok); return g; }
const MUR = 0; const PORTE = 1; const code = (s, seg, o) => W.validateWall(s, seg, o).code ?? 'ok';

test('segment visé : la ligne la plus proche', () => { assert.deepEqual(W.segmentNear({ x: 13.4, z: 5.1 }), [0, 13, 5]); assert.deepEqual(W.segmentNear({ x: 14.05, z: 5.5 }), [1, 14, 5]); });
test('éteint, avant Q08 : fermé', async () => { const g = await clubEquipe({ seed: 5 }); assert.equal(code(g.state, [0, 13, 5, MUR]), 'closed'); });
test('refus : chacun dit pourquoi', allume(async () => {
  const g = await club(); const s = g.state;
  for (const [seg, attendu] of [[[0, 13, 10, MUR], 'outside'], [[0, 19, 5, MUR], 'outside'], [[0, 13.5, 5, MUR], 'outside'], [[0, 1, 2, MUR], 'staff'], [[1, 6, 0, MUR], 'door'], [[1, 12, 9, MUR], 'old'], [[0, 13, 5, 7], 'outside']]) { assert.equal(code(s, seg), attendu, JSON.stringify(seg)); assert.ok(WALL_TEXT[attendu]); }
  assert.equal(code(s, [0, 13, 5, MUR], { player: { x: 13.5, z: 5.1 } }), 'player'); assert.equal(code(s, [0, 13, 8, MUR]), 'ok', 'il s’appuie sur l’ancien mur'); assert.equal(code(s, [1, 12, 5, PORTE]), 'ok');
  const it = s.items.find((i) => !i.stored && !DEFS[i.def].walkable && i.x > 6); const sur = W.segmentNear({ x: it.x, z: it.z }); const r = W.validateWall(s, [...sur, MUR]); assert.equal(r.ok, false); assert.match(r.message, /\S/);
  s.visitors.x9 = { id: 'x9', state: 'walk', x: 15.5, z: 5 }; assert.equal(code(s, [0, 15, 5, MUR]), 'person'); delete s.visitors.x9;
}));
test('fermer l’annexe : refusé sans porte, permis avec ; la porte ne redevient pas un mur', allume(async () => {
  const g = await club(); const s = g.state; const murs = [1, 2, 3, 4, 5, 6].map((z) => [1, 12, z, MUR]); for (const m of murs) assert.ok(W.setWall(s, m).ok, JSON.stringify(m)); assert.equal(code(s, [1, 12, 7, MUR]), 'sealed');
  assert.ok(W.setWall(s, [1, 12, 7, PORTE]).ok); assert.equal(code(s, [1, 12, 7, PORTE]), 'same'); assert.equal(code(s, [1, 12, 7, MUR]), 'sealed'); assert.equal(s.terrain.murs.length, 7);
  assert.ok(G.findPath(G.walkGrid(s.items, siteOf(s)), { x: 6, z: 0.6 }, { x: 15, z: 5 }), 'les clients passent la porte'); assert.ok(g.playerPath({ x: 6, z: 3 }, { x: 15, z: 5 }), 'le joueur aussi');
  assert.equal(W.validateWall(s, [1, 12, 3, PORTE]).ok, true, 'un mur devient une porte'); assert.ok(!g.canPlace('bench', 12, 7.5, 0).ok, 'rien dans le passage');
  assert.deepEqual(refus(suite([g.serialize()])), []); const r = Game.restore(g.serialize()); assert.deepEqual((r.game ?? r).state.terrain, s.terrain);
}));
test('client en marche : il contourne le mur posé devant lui', allume(async () => {
  const g = await club(); const s = g.state; s.visitors.x9 = { id: 'x9', state: 'walk', x: 14.5, z: 2.5, path: [{ x: 14.5, z: 8.5 }], pathI: 0 }; assert.ok(W.setWall(s, [0, 14, 5, MUR]).ok); assert.ok(s.visitors.x9.path.length > 1); delete s.visitors.x9;
}));
test('retirer : libre, sauf des casiers appuyés dessus', allume(async () => {
  const g = await club(['d1', 'd2']); const s = g.state; assert.equal(W.removeWall(s, [0, 15, 5]).code, 'none'); for (const x of [15, 16]) assert.ok(W.setWall(s, [0, x, 5, MUR]).ok);
  const d = DEFS.lockers; const pose = [0, 2].map((rot) => ({ rot, z: 5 + (rot ? -1 : 1) * (0.05 + d.d / 2) })).find((p) => g.canPlace('lockers', 16, p.z, p.rot).ok); assert.ok(pose, 'des casiers contre un mur posé');
  s.items.push({ ...s.items[0], def: 'lockers', stored: false, id: 'i900', x: 16, z: pose.z, rot: pose.rot, occ: null }); const r = [15, 16].map((x) => W.removeWall(s, [0, x, 5])); assert.ok(r.some((q) => q.code === 'item')); s.items.pop();
  for (const x of [15, 16]) if (W.wallAt(s, [0, x, 5])) assert.ok(W.removeWall(s, [0, x, 5]).ok); assert.equal(s.terrain.murs.length, 0);
}));
test('salle d’origine sans parcelle : un mur s’y pose et s’en va sans trace', allume(async () => { const g = await club([]); const s = g.state; const seg = Array.from({ length: 120 }, (_, i) => [i % 2, 6 + (i % 6), 5 + (i % 5), MUR]).find((m) => W.validateWall(s, m).ok); assert.ok(seg); assert.ok(W.setWall(s, seg).ok); assert.deepEqual(refus(suite([g.serialize()])), []); assert.ok(W.removeWall(s, seg).ok); assert.equal(s.terrain, undefined); }));
test('poses au hasard : jamais de poste, de file ni d’accès coupé ; le serveur accepte la salle', allume(async () => {
  const g = await club(['d1', 'a1']); const s = g.state; let n = 7; const hasard = (m) => { n = (n * 16807) % 2147483647; return n % m; }; let poses = 0; const debut = performance.now();
  for (let i = 0; i < 400; i += 1) { const seg = [hasard(2), hasard(18), hasard(20)]; if (hasard(5) === 0) W.removeWall(s, seg); else if (W.setWall(s, [...seg, hasard(4) ? MUR : PORTE]).ok) poses += 1; }
  const ms = (performance.now() - debut) / 400; assert.ok(poses > 60, `${poses} poses`); assert.ok(ms < 60, `${ms.toFixed(1)} ms par essai`); assert.equal(G.stationIssue(s.items, siteOf(s)), null); assert.ok(G.queueReach(s.items, siteOf(s)).every(Boolean));
  const site = siteOf(s); const { seen } = G.accessFor(s.items, G.narrowed(s.items, site), site); const grid = G.playerGrid(s.items, [], { site }); let perdu = 0; for (let k = 0; k < grid.blocked.length; k += 1) if (!grid.blocked[k] && !seen[k] && k % grid.cols >= 48) perdu += 1; assert.ok(perdu < 60, `${perdu} cases perdues dans l’annexe`);
  assert.deepEqual(refus(suite([g.serialize()])), []);
}));
