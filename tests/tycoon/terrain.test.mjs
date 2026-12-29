// Terrain (sim/terrain.js) : sans parcelle, la salle d'origine ; avec, le contour, les murs, les portes et les chemins suivent.
import test from 'node:test'; import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs';
const [t, g, m, { firstSpot }, { clearPaths, storeMisplaced }, { Game }] = await Promise.all(['sim/terrain.js', 'sim/geometry.js', 'sim/magnet.js', 'sim/goals.js', 'sim/relayout.js', 'game.js'].map(S));
const terrain = (lots, murs = []) => ({ v: 1, lots, murs }); const site = (lots, murs) => t.siteOf({ terrain: terrain(lots, murs) });
const pose = (id, def, x, z, rot = 0) => ({ id, def, x, z, rot, stored: false, dirt: 0 });
const PORTE = { x: 6, z: 0.6 };
// Mur en travers de l'annexe, z = 5, de x = 12 à 24 ; type du segment k : porte.
const cloison = (porte) => Array.from({ length: 12 }, (_, i) => [0, 12 + i, 5, i === porte ? 1 : 0]);

test('terrain : absent, la salle d’origine, toujours le même objet ; présent, calculé une fois', () => {
  assert.equal(t.siteOf({}), t.BASE); assert.equal(t.BASE.key, ''); const s = { terrain: terrain(['d1']) }; assert.equal(t.siteOf(s), t.siteOf(s)); assert.deepEqual([t.siteOf(s).cols, t.siteOf(s).rows], [96, 40]); assert.deepEqual([site(['d1', 'a1']).cols, site(['d1', 'a1']).rows], [96, 80]);
  assert.notEqual(site(['d1']).key, site(['d1', 'a1']).key); assert.notEqual(site(['d1']).key, site(['d1'], cloison(2)).key);
});

test('contour : aucune boîte dans une parcelle, et tout le tour est fermé pour le joueur', () => {
  for (const lots of [['d1'], ['d1', 'a1'], ['d1', 'd2'], ['d1', 'd2', 'a1', 'a2'], ['d1', 'a1', 'a2'], ['d1', 'a1', 'b1'], ['d1', 'd2', 'a1', 'a2', 'b1', 'b2']]) {
    const s = site(lots); for (const b of s.exterior) for (const l of s.lots) assert.equal(g.overlaps(b, l), false, `${lots} : ${b.id} dans ${l.id}`);
    const { blocked, cols } = g.playerGrid([], [], { site: s }); const seen = g.reachableCells(g.playerGrid([], [], { site: s }), g.PLAYER_SPAWN); const vus = seen.reduce((a, v) => a + v, 0); assert.ok(vus > 0 && blocked.length === seen.length);
    for (let i = 0; i < seen.length; i += 1) if (seen[i]) assert.ok(t.lotAt(s, ((i % cols) + 0.5) / 4, (Math.floor(i / cols) + 0.5) / 4), `${lots} : le joueur sort`);
    for (const l of s.lots) assert.ok(g.cellReached(seen, { x: l.x0 + 3.1, z: l.z0 + 5.1 }, s), `${lots} : ${l.id} fermée au joueur`); assert.ok(g.accessFor([], false, s).access.every(Boolean));
  }
});

test('clients : ils atteignent chaque parcelle depuis la porte, sans sortir de la salle ni traverser l’ancien mur', () => {
  const s = site(['d1', 'd2', 'a1', 'a2', 'b1', 'b2']); const grid = g.walkGrid([], s);
  for (const l of s.lots) { const p = g.findPath(grid, PORTE, { x: l.x0 + 5, z: l.z0 + 9 }); assert.ok(p, l.id); for (const q of p) assert.ok(t.lotAt(s, q.x, q.z)); }
  const [avant, apres] = [g.findPath(grid, { x: 11, z: 9.5 }, { x: 13, z: 9.5 }), g.findPath(g.walkGrid([], site(['d1'])), { x: 11, z: 9.5 }, { x: 13, z: 9.5 })]; for (const p of [avant, apres]) assert.ok(p.some((q) => q.z < 8), 'il passe par l’ouverture');
});

test('mur et porte : fermé, personne ne passe ; avec une porte, clients et joueur passent par elle', () => {
  const but = { x: 13, z: 7.5 }; const depart = { x: 13, z: 3 }; const ouvert = (lots, murs) => g.findPath(g.walkGrid([], site(lots, murs)), depart, but);
  // La cloison ne ferme que l'annexe : on en fait le tour par la salle d'origine.
  assert.ok(ouvert(['d1'], cloison(-1)).some((q) => q.x < 12)); const p = ouvert(['d1'], cloison(3)); assert.ok(p);
  const piece = [...cloison(3), ...[5, 6, 7].map((z) => [1, 12, z, 0])]; const parPorte = ouvert(['d1'], piece); const seuil = parPorte.some((q, i) => { const a = i ? parPorte[i - 1] : depart; if ((a.z - 5) * (q.z - 5) > 0) return false; const x = a.x + ((q.x - a.x) * (5 - a.z)) / (q.z - a.z); return x > 15 && x < 16; }); assert.ok(seuil, JSON.stringify(parPorte));
  assert.equal(ouvert(['d1'], piece.map(([a, x, z]) => [a, x, z, 0])), null); const s = site(['d1'], piece); assert.ok(g.cellReached(g.reachableCells(g.playerGrid([], [], { site: s }), g.PLAYER_SPAWN), { x: 15, z: 7 }, s), 'le joueur entre par la porte');
});

test('pose : dans l’annexe oui, à cheval sur le trou non, dans un mur non ; casiers contre un mur posé', () => {
  const state = (lots, murs, items = []) => ({ items, visitors: {}, terrain: terrain(lots, murs) }); const dit = (s, ...a) => g.validatePlacement(s, ...a);
  assert.equal(dit(state(['d1']), 'bench', 15, 5, 0).ok, true); assert.equal(dit(state(['d1']), 'bench', 15, 12, 0).code, 'outside'); assert.equal(dit(state(['d1', 'a1']), 'bench', 15, 10, 0).ok, true); assert.equal(dit(state(['d1', 'a1']), 'bench', 12, 15, 0).code, 'outside'); assert.equal(dit(state([]), 'bench', 15, 5, 0).code, 'outside');
  assert.equal(dit(state(['d1'], cloison(-1)), 'bench', 15, 5, 0).code, 'overlap'); assert.equal(dit(state(['d1'], cloison(0)), 'lockers', 16, 5.3, 0).ok, true); assert.equal(dit(state(['d1']), 'lockers', 16, 5.3, 0).code, 'wall');
  assert.equal(dit({ items: [], visitors: {} }, 'bench', 15, 5, 0).code, 'outside');
});

test('aimant : contre le mur posé, des deux côtés, jamais contre l’ancien mur ouvert', () => {
  const s = site(['d1'], cloison(0)); const dos = m.settle('dumbbell_rack', { x: 16, z: 5.4 }, 0, { step: 0.25, site: s }); assert.equal(dos.z, 5.3); assert.equal(m.settle('dumbbell_rack', { x: 16, z: 4.6 }, 2, { step: 0.25, site: s }).z, 4.7); assert.equal(m.backTo('dumbbell_rack', { x: 16, z: 5.3 }, s), 0); assert.equal(m.backTo('dumbbell_rack', { x: 16, z: 4.7 }, s), 2);
  assert.equal(m.backTo('dumbbell_rack', { x: 11.7, z: 4 }, s), null); assert.equal(m.backTo('dumbbell_rack', { x: 23.7, z: 4 }, s), 1);
});

test('partie : le prochain achat trouve sa place dans l’annexe ; au chargement rien n’est rangé ; un client en route contourne', async () => {
  const jeu = await clubEquipe({ seed: 5 }); const s = jeu.state; const plein = []; const libre = () => firstSpot({ ...s, items: [...s.items, ...plein] }, 'bench'); for (let k = 0; k < 40; k += 1) { const at = libre(); if (!at) break; plein.push(pose(`p${k}`, 'bench', at.x, at.z, at.rot)); } assert.equal(libre(), null);
  s.items = [...s.items, ...plein]; s.terrain = terrain(['d1']); const at = firstSpot(s, 'bench'); assert.ok(at && at.x > 12); s.items = [...s.items, pose('annexe', 'bench', at.x, at.z, at.rot)]; const avant = s.items.length; const r = storeMisplaced(s); assert.equal(s.items.filter((i) => !i.stored).length, avant, JSON.stringify(r));
  assert.ok(jeu.site().w === 24 && jeu.playerGrid().cols === 96); assert.ok(jeu.canPlace && Game);
  const v = { id: 'x', state: 'walk', x: 13, z: 2, path: [{ x: 17, z: 2 }], pathI: 0 }; const t2 = { items: [], visitors: { x: v }, queue: [], terrain: terrain(['d1']), people: {} }; const banc = pose('b', 'bench', 15, 2, 0); t2.items = [banc]; clearPaths(t2, banc); assert.ok(v.path.length > 1);
});
