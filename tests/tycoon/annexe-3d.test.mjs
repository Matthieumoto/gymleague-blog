// Parcelles en 3D (ui/annex.js) : l'ancien mur s'ouvre, rien de nouveau à compiler, aucune lampe en plus, l'ombre couvre tout, un deuxième achat ne laisse rien traîner.
import './three-node.mjs';
import test from 'node:test'; import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
const THREE = await import('three');
const [{ createAnnex }, { createSurfaces }, Shell, { createRoomLights, shadowScreen }, { siteOf }, { shadeAt, siteBoxes, openingFaces, annexFaces }, { lineOfSight, sightWalls, facadePiers }, { sidesOf }, { Game }] = await Promise.all(['ui/annex.js', 'ui/room-surfaces.js', 'ui/room-shell.js', 'ui/room-lights.js', 'sim/terrain.js', 'fp/room-plan.js', 'fp/layout.js', 'fp/boarding.js', 'game.js'].map(S));
const plan = Game.fresh().plan(); const lieu = (...lots) => siteOf({ terrain: { v: 1, lots, murs: [] } });
function fauxPbr() { const all = new Map(); return { all, get(name, o = {}) { const k = JSON.stringify([name, o]); if (!all.has(k)) all.set(k, new THREE.MeshStandardMaterial({ name, color: o.color ?? 0xffffff, vertexColors: Boolean(o.shade) })); return all.get(k); } }; }
function salle() {
  const pbr = fauxPbr(); const power = { value: 1 }; const surfaces = createSurfaces(pbr, plan, power); const o = { pbr, plan, surfaces }; const [world, floors, inside] = [new THREE.Group(), new THREE.Group(), new THREE.Group()]; world.add(floors, inside);
  const ground = Shell.buildFloors(floors, new THREE.Group(), o); const walls = Shell.buildOuterWalls(world, { ...o, color: '#ff6a13' }); ground.push(Shell.buildCeiling(inside, o)); const neons = Shell.buildNeons(inside, plan); const lots = new Set();
  const annex = createAnnex({ ...o, power, dust: null, batch: { add: (x) => lots.add(x), remove: (x) => lots.delete(x) }, walls, world, floors, inside, ground, mats: neons.mats }); return { annex, walls, world, floors, inside, ground, pbr, lots };
}
const compte = (g) => { let n = 0; g.traverse(() => { n += 1; }); return n; };

test('achat : le mur s’ouvre, les pans regardent dedans, mêmes matières ; le bandeau d’origine ne revient pas', () => {
  const s = salle(); const avant = new Set([...s.pbr.all.values()].map((m) => m.name)); const droit = s.walls.find((w) => w.id === 'wall_right'); const vieux = droit.stripe; s.annex.set(lieu('d1'), '#ff6a13');
  for (const m of s.pbr.all.values()) assert.ok(avant.has(m.name), m.name); assert.equal(vieux.parent.name, 'ancien-mur'); assert.equal(vieux.parent.visible, false); assert.ok(!droit.deco.includes(vieux) && droit.deco.includes(droit.stripe)); assert.equal(droit.solid, null);
  assert.deepEqual(s.walls.map((w) => w.id).slice(3).sort(), ['annexe_back', 'annexe_front', 'annexe_right']); s.annex.setView('plan'); assert.equal(droit.group.getObjectByName('linteau').visible, false); s.annex.setView('fp'); assert.equal(droit.group.getObjectByName('linteau').visible, true);
  for (const f of annexFaces(lieu('d1', 'a1'), 3)) assert.ok(f.face.w > 0 && f.face.h === 3); const { room, annex } = openingFaces(plan.room); assert.ok(room.every((f) => f.n.x === -1) && annex.every((f) => f.n.x === 1));
  // Le milieu de chaque pan voit l'intérieur : un pas vers la normale reste dans la parcelle.
  for (const lots of [['d1'], ['d1', 'd2', 'a1', 'a2', 'b1', 'b2']]) { const site = lieu(...lots); for (const { face: f } of annexFaces(site, 3)) { const x = f.origin.x - (f.n.z * f.w) / 2 + f.n.x * 0.1; const z = f.origin.z + (f.n.x * f.w) / 2 + f.n.z * 0.1; assert.ok(site.lots.some((l) => x > l.x0 && x < l.x1 && z > l.z0 && z < l.z1), f.id); } }
});
test('sol d’origine : l’ombre du mur tombé s’en va, pas celle du mur du fond', () => {
  const boxes = siteBoxes(plan, lieu('d1')); const up = { x: 0, y: 1, z: 0 }; const p = (x, z) => ({ x, y: 0, z }); assert.ok(shadeAt(plan, p(11.95, 5), up) < 0.9); assert.ok(shadeAt(plan, p(11.95, 5), up, boxes) > 0.99); assert.ok(shadeAt(plan, p(12.05, 5), up, boxes) > 0.99); assert.equal(shadeAt(plan, p(3, 9.9), up, boxes), shadeAt(plan, p(3, 9.9), up));
  const s = salle(); s.annex.set(lieu('d1'), '#f00'); const a = s.ground.find((m) => m.name.includes('caoutchouc')).geometry.attributes; for (let i = 0; i < a.position.count; i += 1) if (a.position.getX(i) > 11.99 && -a.position.getZ(i) > 2.5 && -a.position.getZ(i) < 6.5) assert.ok(a.color.getX(i) > 0.98);
});
test('achats suivants : rien d’orphelin, murs et lots tenus à jour', () => {
  const s = salle(); s.annex.set(lieu('d1'), '#f00'); const n = compte(s.world); const lots = s.lots.size; s.annex.set(lieu('d1'), '#f00'); assert.equal(compte(s.world), n); assert.equal(s.lots.size, lots); s.annex.set(lieu('d1', 'a1', 'd2', 'a2', 'b1', 'b2'), '#f00'); assert.equal(new Set(s.walls.map((w) => w.id)).size, s.walls.length); for (const t of s.lots) { let o = t; while (o.parent) o = o.parent; assert.equal(o, s.world, 'un lot hors de la scène'); }
});
test('lumières : même nombre, deux ombres, chaque sol dans les deux cartes', () => {
  const scene = new THREE.Scene(); const l = createRoomLights({ toneMappingExposure: 1 }, scene, plan, { quality: 'haut', power: { value: 0 } }); const lampes = () => { const t = []; l.group.traverse((o) => { if (o.isLight) t.push(o.castShadow); }); return t; }; const avant = lampes();
  for (const lots of [['d1'], ['d1', 'd2'], ['d1', 'a1'], ['d1', 'd2', 'a1', 'a2'], ['d1', 'd2', 'a1', 'a2', 'b1', 'b2']]) { const site = lieu(...lots); l.setSite(site); l.setNight(null); assert.deepEqual(lampes(), avant);
    for (const c of [l.sun, l.overhead]) { c.shadow.updateMatrices(c); const cam = c.shadow.camera; cam.updateMatrixWorld(); for (const r of site.lots) for (const x of [r.x0, r.x1]) for (const z of [r.z0, r.z1]) { const v = new THREE.Vector3(x, 0, -z).project(cam); assert.ok(Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z <= 1, `${lots} ${x},${z}`); } } }
});
test('soleil : aucun rayon n’entre dans une parcelle autrement que par la vitrine et l’ouverture', () => {
  const l = createRoomLights({ toneMappingExposure: 1 }, new THREE.Scene(), plan, { quality: 'haut', power: { value: 0 } }); l.group.updateMatrixWorld(true); const dir = l.sun.position.clone().sub(l.sun.target.position).normalize(); const site = lieu('d1', 'd2', 'a1', 'a2', 'b1', 'b2');
  const murs = shadowScreen(plan, facadePiers(plan), site).map((g) => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))); murs.forEach((m) => m.updateMatrixWorld()); const ray = new THREE.Raycaster(); let perce = 0;
  for (const r of site.lots.slice(1)) for (let x = r.x0 + 0.3; x < r.x1; x += 0.6) for (let z = r.z0 + 0.3; z < r.z1; z += 0.6) { const o = new THREE.Vector3(x, 0.02, -z); ray.set(o, dir); if (ray.intersectObjects(murs).length) continue; const k = (12.05 - x) / dir.x; const zi = z - dir.z * k; if (k > 0 && zi > 1 && zi < 8 && 0.02 + dir.y * k < 3) continue; perce += 1; }
  assert.equal(perce, 0); assert.equal(shadowScreen(plan, facadePiers(plan)).length, 3 + facadePiers(plan).length + plan.walls.length, 'salle d’origine inchangée');
});
test('vue et côtés : on voit par l’ouverture, pas à travers l’angle ; une machine au milieu a ses deux côtés', () => {
  const site = lieu('d1', 'a1'); const murs = sightWalls(plan, site); assert.equal(sightWalls(plan, siteOf({})), plan.walls); assert.equal(lineOfSight(plan, { x: 8, z: 5 }, { x: 15, z: 5 }, murs), true); assert.equal(lineOfSight(plan, { x: 8, z: 8 }, { x: 14, z: 14 }, murs), false);
  const it = { id: 'a', def: 'bench', x: 15, z: 5, rot: 0 }; assert.deepEqual(sidesOf(it, [it], { room: null, solids: [...site.exterior, ...site.walls] }), { in: 1, out: -1 });
});
