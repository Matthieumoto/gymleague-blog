// Relecture de l'agrandissement : icône cachée tant qu'il est éteint, pièce jamais condamnée par une machine, machines d'avant gardées, atteinte sans chemin exacte et rapide.
import test from 'node:test'; import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs';
import { bureau } from './helpers/bureau.mjs';
const [G, { siteOf }, { TERRAIN }, { validateWall }, { DEFS }] = await Promise.all(['sim/geometry.js', 'sim/terrain.js', 'data/terrain.js', 'sim/walls.js', 'data/catalog.js'].map(S));
const avec = async (on, f) => { const avant = { ...TERRAIN }; Object.assign(TERRAIN, { on, walls: on }); try { return await f(); } finally { Object.assign(TERRAIN, avant); } };
const partie = () => clubEquipe({ seed: 5 });

test('éteint : pas d’icône Agrandir au PC, les flèches la sautent ; allumé ou salle déjà agrandie : elle est là', () => avec(false, async () => {
  const g = await partie(); await bureau(g, (t) => { t.image(); assert.equal(t.icone('expand').hidden, true); assert.equal(t.dockIcone('expand').hidden, true); assert.equal(t.icone('money').hidden, false); });
  g.state.terrain = { v: 1, lots: ['d1'], murs: [] }; await bureau(g, (t) => { t.image(); assert.equal(t.icone('expand').hidden, false); t.dockIcone('expand').click(); assert.doesNotMatch(t.win('expand').textContent, /prochaine parcelle/); });
  delete g.state.terrain; await avec(true, () => bureau(g, (t) => { t.image(); assert.equal(t.icone('expand').hidden, false); }));
}));
test('une machine devant la seule porte d’une pièce est refusée', () => avec(true, async () => {
  const murs = [12, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23].map((x) => [0, x, 10, 0]).concat([[0, 14, 10, 1]]); const state = { items: [], visitors: {}, terrain: { v: 1, lots: ['d1', 'a1'], murs } }; const pose = (x, z) => G.validatePlacement(state, 'bench', x, z, 0);
  for (const [x, z] of [[13.5, 10.75], [14, 11.25]]) assert.equal(pose(x, z).ok, false, `${x},${z}`); assert.equal(pose(15, 16).ok, true);
}));
test('salle d’origine : une machine acceptée hors d’atteinte n’est pas rangée après un achat', () => {
  const mur = [[9, 0], [10, 0], [11, 0]]; const items = [{ id: 'a', def: 'pec_fly', x: 11, z: 9, rot: 0, stored: false }]; const site = siteOf({ terrain: { v: 1, lots: ['d1'], murs: [...mur.map(([x]) => [0, x, 7, 0]), ...[7, 8, 9].map((z) => [1, 9, z, 0]), [1, 12, 7, 0]] } });
  assert.equal(G.unreached(items, G.walkGrid(items, site), site).length, 1); assert.equal(G.stationIssue(items, site), null); assert.equal(G.stationIssue([{ ...items[0], def: 'bench' }], site)?.code, 'unreachable');
});
test('atteinte : même réponse que le chemin, et une pose de mur reste vive dans une salle pleine', () => avec(true, async () => {
  let n = 11; const h = (m) => { n = (n * 16807) % 2147483647; return n % m; }; const defs = Object.keys(DEFS).filter((d) => !DEFS[d].walkable); const items = []; const g = await partie(); const state = { ...g.state, items, visitors: {}, quests: { ...g.state.quests, done: { ...g.state.quests.done, Q08: 9 } }, flags: { ...g.state.flags, catalogOpen: true }, terrain: { v: 1, lots: ['d1', 'd2', 'a1', 'a2', 'b1', 'b2'], murs: [] } };
  for (let i = 0; i < 1400 && items.length < 80; i += 1) { const [def, x, z, rot] = [defs[h(defs.length)], h(144) / 4, h(120) / 4, h(4)]; if (G.validatePlacement(state, def, x, z, rot).ok) items.push({ id: `i${i}`, def, x, z, rot, stored: false }); }
  assert.ok(items.length >= 60, `${items.length} objets`); for (let i = 0; i < 600; i += 1) { const r = validateWall(state, [h(2), h(36), h(30), h(5) ? 0 : 1]); if (r.ok) state.terrain = { ...state.terrain, murs: r.murs }; }
  const site = siteOf(state); const grid = G.walkGrid(items, site); for (let i = 0; i < 250; i += 1) { const a = { x: h(360) / 10, z: h(300) / 10 }; const b = { x: h(360) / 10, z: h(300) / 10 }; assert.equal(G.reacher(grid, a)(b), Boolean(G.findPath(grid, a, b)), JSON.stringify([a, b])); }
  const temps = []; while (temps.length < 60) { const seg = [h(2), h(36), h(30), 0]; const t = performance.now(); const { code } = validateWall(state, seg); if (!code || ['cut', 'sealed', 'queue', 'access'].includes(code)) temps.push(performance.now() - t); } temps.sort((a, b) => a - b); console.log(`# mur : ${items.length} objets, ${state.terrain.murs.length} murs, médiane ${temps[30].toFixed(1)} ms, p90 ${temps[54].toFixed(1)} ms`); assert.ok(temps[30] < 45);
}));
