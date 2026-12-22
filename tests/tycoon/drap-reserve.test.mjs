// Drap du châssis dans la vraie partie (ui/storedsheet.js) : un tissu simulé posé sur le banc rangé au chariot de la réserve. Il
// couvre le banc sans que rien ne le perce, glisse quand on sort le châssis, tombe en tas, puis est ramassé hors de la vue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { S } from './helpers.mjs';

const THREE_URL = new URL('../../static/jeu/vendor/three/three.module.js', import.meta.url).href;
registerHooks({ resolve: (spec, ctx, next) => (spec === 'three' ? { url: THREE_URL, format: 'module', shortCircuit: true } : next(spec, ctx)) });
const ctx2d = new Proxy({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
const before = globalThis.document;
globalThis.document = { ...before, createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };
test.after(() => { if (before === undefined) delete globalThis.document; else globalThis.document = before; });

const FRAME = 1 / 60;
const state = (flags = {}) => ({ quests: { flags }, visitors: {}, eventsLog: [], t: 0 });

async function reserve({ from = { x: 1.375, z: 2.625 }, flags = {} } = {}) {
  const THREE = await import(THREE_URL); const { buildProps } = await S('ui/props.js'); const { Game } = await S('game.js'); const { storedSpot } = await S('fp/layout.js');
  const plan = Game.fresh().plan(); const world = new THREE.Group(); const props = buildProps(world, plan); const at = storedSpot();
  const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.05, 140); camera.rotation.order = 'YXZ';
  const look = (x, z, t = { x: at.x, y: 0.6, z: at.z }) => { camera.position.set(x, 1.65, -z); camera.rotation.set(Math.atan2(t.y - 1.65, Math.hypot(t.x - x, t.z - z)), -Math.atan2(t.x - x, t.z - z), 0); camera.updateMatrixWorld(true); };
  look(from.x, from.z); world.updateMatrixWorld(true); props.update(state(flags), 0, camera);
  const run = (sec, out) => { for (let k = 0; k < Math.round(sec / FRAME) && props.storedSheet; k += 1) props.update(state({ ...flags, chassisOut: out }), FRAME, camera); };
  return { THREE, world, props, plan, camera, look, run, at, room: plan.rooms.find((r) => r.id === 'reserve') };
}

test('réserve : au début, le banc rangé est tout entier sous le drap, rien ne le perce, et le tissu dort', async () => {
  const { THREE, props, world, at } = await reserve(); const { buildMachine } = await S('ui/machines.js'); const { STORED_Y, STORED_SCALE } = await S('ui/storedsheet.js');
  const { drape, root } = props.storedSheet; assert.equal(drape.moving, false); assert.equal(drape.covered, true);
  const cloth = root.children[0]; cloth.children.forEach((m) => { m.geometry.computeBoundingSphere(); }); world.updateMatrixWorld(true);
  const bench = new THREE.Group(); bench.add(buildMachine('bench')); bench.position.set(at.x, STORED_Y, -at.z); bench.scale.setScalar(STORED_SCALE); bench.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(); const up = new THREE.Vector3(0, 1, 0); const p = new THREE.Vector3(); const seen = new Set(); let under = 0; let bare = [];
  bench.traverse((o) => {
    if (!o.isMesh) return; const a = o.geometry.attributes.position;
    for (let i = 0; i < a.count; i += 1) { p.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); const k = p.toArray().map((v) => v.toFixed(3)).join(); if (p.y < 0.3 || seen.has(k)) continue; seen.add(k); ray.set(p, up); if (ray.intersectObjects(cloth.children, false).length) under += 1; else bare.push(k); }
  });
  assert.deepEqual(bare.slice(0, 4), [], `${bare.length} points du banc hors du drap, ${under} dessous`); assert.ok(under > 100, `${under} points contrôlés`);
});

test('réserve : châssis sorti, le drap glisse du banc et finit en tas dans la pièce ; le joueur parti, il est ramassé', async () => {
  for (const from of [{ x: 1.375, z: 2.625 }, { x: 0.8, z: 2.7 }, { x: 2.15, z: 2.8 }]) {
    const { props, run, look, room, at, world } = await reserve({ from }); const n = world.children[0].children.length; run(0.5, false); assert.equal(props.storedSheet.drape.moving, false, 'il dort tant qu’on n’y touche pas');
    run(FRAME, true); const { drape } = props.storedSheet; assert.equal(drape.covered, false); assert.equal(drape.moving, true); run(7, true);
    assert.equal(drape.moving, false, 'endormi'); const { pos } = drape.cloth; let on = 0;
    for (let i = 0; i < pos.length; i += 3) {
      const x = at.x + pos[i]; const z = at.z - pos[i + 2]; if (pos[i + 1] > 0.35 && z > at.z - 0.33) on += 1;
      assert.ok(x > room.x0 - 0.02 && x < room.x1 + 0.02 && z > room.z0 - 0.02 && z < room.z1 + 0.02, `dans la réserve (${x.toFixed(2)} ; ${z.toFixed(2)})`);
    }
    assert.equal(on, 0, `banc découvert depuis (${from.x} ; ${from.z})`);
    look(2.8, 2.6); run(0.2, true); assert.ok(props.storedSheet, 'vu depuis le passage : il reste');
    look(5, 5, { x: 9, y: 1, z: 8 }); run(0.2, true); assert.equal(props.storedSheet, null); assert.equal(world.children[0].children.length, n - 1, 'plus rien dans la scène');
    run(0.2, true); assert.equal(props.storedSheet, null, 'pas recréé');
  }
});

test('réserve : endormi, le drap ne coûte rien hors de la vue et peu de loin ; de près, il est affiché en entier', async () => {
  const { props, run, look } = await reserve(); const { drape, root } = props.storedSheet; const [mesh] = root.children[0].children; const geo = mesh.geometry;
  const near = geo.drawRange.count; run(FRAME, false); assert.equal(mesh.frustumCulled, false, 'dessiné une première fois, où qu’on regarde');
  mesh.onAfterRender(); run(FRAME, false); assert.equal(mesh.frustumCulled, true, 'endormi : écarté hors du champ'); assert.ok(geo.boundingSphere.radius > 0.4 && geo.boundingSphere.radius < 2);
  look(8, 8); run(FRAME, false); assert.equal(geo.drawRange.count * 4, near, 'de loin'); assert.equal(drape.moving, false);
  look(1.4, 2.7); run(FRAME, false); assert.equal(geo.drawRange.count, near, 'de près');
  run(FRAME, true); run(FRAME, true); assert.equal(mesh.frustumCulled, false, 'en mouvement : toujours affiché');
});

test('réserve : partie où le châssis est déjà sorti, aucun tissu n’est créé ; mouvement réduit, le drap s’efface puis reparaît en tas', async () => {
  const { props } = await reserve({ flags: { chassisOut: true } }); assert.equal(props.storedSheet, null);
  const mm = globalThis.matchMedia; globalThis.matchMedia = () => ({ matches: true });
  try {
    const r = await reserve(); r.run(FRAME, true); const { drape, root } = r.props.storedSheet; r.run(0.3, true); let hidden = 0;
    for (let k = 0; k < 120 && drape.moving; k += 1) { r.run(FRAME, true); if (!root.children[0].visible) hidden += 1; }
    assert.ok(hidden > 0 && hidden < 90); assert.equal(drape.moving, false);
  } finally { if (mm === undefined) delete globalThis.matchMedia; else globalThis.matchMedia = mm; }
});

test('shapesOf : une boîte par morceau, trois pour un disque, aux cotes du modèle', async () => {
  const THREE = await import(THREE_URL); const { shapesOf } = await S('ui/storedsheet.js'); const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 20)); disc.rotation.z = Math.PI / 2; const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1, 8)); bar.rotation.z = Math.PI / 2;
  g.add(disc, bar, new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.6))); const shapes = shapesOf(g);
  assert.equal(shapes.length, 5); assert.ok(shapes.every((s) => s.type === 'box' && s.margin >= 0.029), 'aucune barre ne passe entre deux points du tissu');
  assert.ok(shapes.slice(0, 3).every((s) => Math.hypot(s.hy, s.hz) <= 0.201), 'les trois boîtes tiennent dans le disque');
});
