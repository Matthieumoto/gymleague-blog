// Une pièce entière d'un geste (sim/enclose.js, ui/buildctl.js) : quatre murs et une porte, tout ou rien, chaque refus et sa raison, serveur, aperçu.
import './three-node.mjs';
import test from 'node:test'; import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs'; import { allege, refus, suite } from './helpers/allegee.mjs';
const [{ LOTS, WALL, WALL_TEXT }, E, W, G, { siteOf }, { OFFERS }, { fmt }] = await Promise.all(['data/terrain.js', 'sim/enclose.js', 'sim/walls.js', 'sim/geometry.js', 'sim/terrain.js', 'data/catalog.js', 'data/texts.js'].map(S));
const TOUT = ['d1', 'a1', 'd2', 'a2', 'b1', 'b2']; const r = (x0, z0, x1, z1) => ({ x0, z0, x1, z1 });
async function club(lots = ['d1']) { const g = await clubEquipe({ seed: 5 }); g.devSkipTo(9); const s = g.state; s.quests.done.Q08 ??= 9; s.flags.catalogOpen = true; s.cashCents += 2000000; s.ledger.push({ id: 'subscription:essai:p0', type: 'resale', ref: 'essai', period: null, day: s.day, t: 0, cents: 2000000, note: '' }); s.items = s.items.filter((i) => i.x < 11); for (const l of lots) assert.ok(g.buyParcel(l, l).ok, l); return g; }
const portes = (murs) => murs.filter((m) => WALL.kinds[m[3]] === 'door');

test('pièce : quatre côtés, une seule porte du côté de l’entrée, le bloc est remplacé', async () => {
  const g = await club(); const s = g.state; const avant = s.terrain; const p = g.walls.setRoom(r(16, 3, 21, 7)); assert.ok(p.ok, p.message); assert.notEqual(s.terrain, avant); assert.deepEqual(avant.murs, []); assert.equal(s.terrain.murs.length, 18); assert.deepEqual(portes(s.terrain.murs), [[1, 16, 5, 1]]);
  assert.deepEqual(g.walls.rooms().map((x) => [x.kind, x.area]), [['empty', 20]]); assert.ok(G.findPath(G.walkGrid(s.items, siteOf(s)), { x: 6, z: 0.6 }, { x: 18.5, z: 5 }), 'un client y entre'); assert.ok(g.playerPath({ x: 6, z: 3 }, { x: 18.5, z: 5 }), 'le joueur aussi');
  assert.equal(g.walls.setRoom(r(16, 3, 21, 7)).code, 'same');
});
test('pièce contre le contour ou une autre pièce : les murs déjà là servent, chacune a sa porte', async () => {
  const g = await club(); const s = g.state; assert.ok(g.walls.setRoom(r(18, 0, 24, 5)).ok); assert.equal(s.terrain.murs.length, 11, 'deux côtés seulement'); const n = s.terrain.murs.length; const b = g.walls.setRoom(r(18, 5, 24, 10)); assert.ok(b.ok, b.message); assert.equal(s.terrain.murs.length, n + 5, 'mur commun compté une fois'); assert.equal(portes(s.terrain.murs).length, 2); assert.equal(g.walls.rooms().length, 2);
});
test('tout ou rien : chaque refus dit pourquoi et ne pose rien', async () => {
  const g = await club(['d1', 'a1']); const s = g.state; const bloc = s.terrain; const machine = s.items.find((i) => !i.stored && i.x > 6) ?? s.items[0];
  const cas = [[r(14, 2, 15, 8), 'small'], [r(14, 2, 14, 2), 'small'], [r(20, 5, 26, 9), 'outside'], [r(14.5, 2, 18, 6), 'outside'], [r(2, 2, 5, 5), 'staff'], [r(6, 5, 14, 15), 'outside']];
  for (const [rect, code] of cas) { const x = g.walls.setRoom(rect); assert.deepEqual([x.ok, x.code], [false, code], JSON.stringify(rect)); assert.equal(x.message, WALL_TEXT[code]); assert.equal(s.terrain, bloc); }
  const [mx, mz] = [Math.floor(machine.x), Math.floor(machine.z)]; const dessus = g.walls.setRoom(r(mx, Math.max(0, mz - 2), mx + 2, mz)); assert.equal(dessus.ok, false); assert.match(dessus.message, /\S/); assert.equal(s.terrain, bloc);
  assert.equal(g.walls.checkRoom(r(15, 3, 19, 7), { x: 15, z: 5 }).code, 'player'); s.visitors.x9 = { id: 'x9', state: 'walk', x: 17, z: 3 }; assert.equal(g.walls.checkRoom(r(15, 3, 19, 7)).code, 'person'); delete s.visitors.x9;
  delete s.quests.done.Q08; assert.equal(g.walls.checkRoom(r(15, 3, 19, 7)).code, 'closed');
});
test('une pièce qui en couperait une autre : refus clair, pas « pose une porte »', async () => {
  const g = await club(); assert.ok(g.walls.setRoom(r(14, 2, 20, 7)).ok); const n = g.state.terrain.murs.length; const x = g.walls.setRoom(r(12, 0, 16, 5)); assert.equal(x.code, 'shut'); assert.equal(g.state.terrain.murs.length, n);
});
test('murs : 400 au plus, une pièce qui dépasserait est refusée en entier', async () => {
  const lots = TOUT; const tous = []; for (let x = 13; x < 36; x += 1) for (let z = 1; z < 30; z += 1) if (x !== 24 || z) tous.push([1, x, z, 1]); const etat = (n) => ({ terrain: { v: 1, lots, murs: tous.slice(0, n) } });
  const { soundTerrain } = await S('sim/parcels.js'); assert.equal(soundTerrain(etat(400).terrain), true); assert.equal(soundTerrain(etat(401).terrain), false);
  const g = await club(TOUT); const s = g.state; s.terrain = { ...s.terrain, murs: tous.slice(0, 390) }; assert.equal(E.validateRoom(s, r(27, 1, 33, 9)).code, 'max'); assert.equal(s.terrain.murs.length, 390);
});
test('au hasard dans les 840 m² : chaque pièce acceptée laisse postes, file et accès ouverts, et le serveur accepte la partie', () => allege(async () => {
  const depart = await club([]); const etats = [depart.serialize()]; const g = depart; for (const l of TOUT) { assert.ok(g.buyParcel(l, l).ok); etats.push(g.serialize()); }
  const s = g.state; let n = 7; const h = (m) => { n = (n * 16807) % 2147483647; return n % m; }; let posees = 0; const durees = [];
  for (let i = 0; i < 120; i += 1) { const [x, z] = [12 + h(22), h(28)]; const t = performance.now(); const p = g.walls.setRoom(r(x, z, x + 2 + h(6), z + 2 + h(5))); durees.push(performance.now() - t); if (p.ok) posees += 1; assert.equal(G.stationIssue(s.items, siteOf(s)), null); }
  assert.ok(posees >= 10, `${posees} pièces`); assert.ok(s.terrain.murs.length <= WALL.max); assert.ok(G.queueReach(s.items, siteOf(s)).every(Boolean)); durees.sort((a, b) => a - b); console.log(`# pièce : ${posees} posées, ${s.terrain.murs.length} murs, médiane ${durees[60].toFixed(1)} ms, max ${durees.at(-1).toFixed(1)} ms`);
  const grid = G.walkGrid(s.items, siteOf(s)); for (const p of g.walls.rooms()) assert.ok(G.findPath(grid, { x: 6, z: 0.6 }, p), `${p.name} ${p.x},${p.z}`); etats.push(g.serialize()); assert.deepEqual(refus(suite(etats)), []);
}));
test('prix et surface : six parcelles de 120 m², chacune plus chère que la précédente', () => {
  const prix = [1, 2, 3, 4, 5, 6].map((i) => OFFERS[`parcel_${i}`].priceCents); assert.deepEqual(prix, [35000, 70000, 110000, 160000, 220000, 290000]); assert.equal(Object.values(LOTS).reduce((a, l) => a + (l.x1 - l.x0) * (l.z1 - l.z0), 0), 720); for (const l of Object.values(LOTS)) assert.ok(l.x0 >= 12 && l.z0 >= 0, 'rien derrière la salle d’origine');
});
async function atelier() {
  const { createBuildControl } = await S('ui/buildctl.js'); const mk = () => { const el = { children: [], dataset: {}, attrs: {}, hidden: false, textContent: '', append(...c) { el.children.push(...c); }, setAttribute(k, v) { el.attrs[k] = v; }, addEventListener(k, f) { el[k] = f; }, style: {}, classList: { add() {} } }; return el; };
  const avant = globalThis.document; globalThis.document = { createElement: mk, createTextNode: (t) => t }; const ids = {}; const $ = (id) => { ids[id] ??= mk(); return ids[id]; }; const vus = []; const g = await club(); const faits = []; const gens = [];
  const b = createBuildControl({ game: g, renderer: { previewWall: (...o) => vus.push(o) }, $, body: () => ({ x: 6, z: 3 }), workers: () => gens, onStart() {}, onStop() {}, onDone: (o) => faits.push(o) }); globalThis.document = avant; return { b, g, ids, vus, faits, gens };
}
test('outil : « Pièce » d’office ; on appuie, on glisse, on relâche', async () => {
  const { b, g, ids, vus, faits, gens } = await atelier(); assert.equal(b.start(), true); const msg = () => ids['build-msg'].textContent; assert.equal(ids['build-tools'].children[0].attrs['data-tool'], 'room'); assert.equal(msg(), WALL_TEXT.hint_room);
  b.press({ x: 15.2, z: 2.9 }); b.release(); assert.equal(msg(), WALL_TEXT.hint_room, 'un simple clic ne pose rien'); b.move({ x: 17, z: 5 }, false); assert.equal(g.state.terrain.murs.length, 0);
  b.press({ x: 15.2, z: 2.9 }); b.move({ x: 16.1, z: 3.2 }, true); assert.equal(ids['build-bar'].dataset.tone, 'refused'); assert.equal(msg(), WALL_TEXT.small); b.move({ x: 19.9, z: 7.1 }, true); assert.equal(msg(), fmt(WALL_TEXT.size, { l: 5, p: 4 })); assert.deepEqual(vus.at(-1), [{ x0: 15, x1: 20, z0: 3, z1: 7 }, true]);
  gens.push({ x: 20, z: 5 }); b.move({ x: 19, z: 7 }, true); b.move({ x: 20, z: 7 }, true); assert.equal(msg(), WALL_TEXT.person, 'un employé est sur le trait'); b.release(); assert.equal(g.state.terrain.murs.length, 0); gens.length = 0;
  b.press({ x: 15, z: 3 }); b.move({ x: 20, z: 7 }, true); b.release(); assert.equal(g.state.terrain.murs.length, 18); assert.deepEqual(faits, ['room']); assert.equal(msg(), WALL_TEXT.built); assert.deepEqual(vus.at(-1), [null]);
  b.press({ x: 40, z: -3 }); b.move({ x: 21, z: 4 }, true); assert.deepEqual(vus.at(-1)[0], { x0: 21, x1: 24, z0: 0, z1: 4 }, 'le coin reste dans la salle'); b.leave(); b.release(); assert.equal(g.state.terrain.murs.length, 18, 'sortir de l’image annule'); b.stop(); assert.equal(b.active, false);
});
test('aperçu : quatre côtés pour une pièce, un seul pour un mur, rien en première personne', async () => {
  const THREE = await import('three'); const { createPlacedWalls } = await S('ui/walls.js'); const { Game } = await S('game.js'); const world = new THREE.Group(); const w = createPlacedWalls({ plan: Game.fresh().plan(), pbr: null, power: { value: 1 }, dust: null, batch: { add() {}, remove() {} }, world, plain: new THREE.MeshStandardMaterial(), flat: 1.1 });
  const vus = () => world.children.filter((m) => m.name === 'mur-vise' && m.visible); const rect = { x0: 15, x1: 20, z0: 3, z1: 7 }; w.preview(rect, true); assert.equal(vus().length, 0); w.setView('plan'); w.preview(rect, true); assert.equal(vus().length, 4); w.preview([0, 15, 3], false); assert.equal(vus().length, 1); w.preview(null); assert.equal(vus().length, 0); w.dispose(); assert.equal(world.children.length, 0);
});
test('construire : la liste « En attente » ne couvre pas la consigne de l’outil', async () => {
  const { readFileSync } = await import('node:fs'); const css = readFileSync(new URL('../../static/jeux/gym-tycoon/js/fp/hud.css', import.meta.url), 'utf8');
  assert.match(css, /body:has\(#build-bar:not\(\[hidden\]\)\) \.fp-waiting \{ visibility: hidden; \}/);
});
