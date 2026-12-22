// Drap complet (ui/cloth/drape.js) sous Node : vrai Three.js (sans WebGL), canvas factices. On suit le geste du début à la
// fin : prise sous le réticule, maintien, retrait, tas, sommeil ; lâché trop tôt ; retrait sans geste ; mouvement réduit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { S } from './helpers.mjs';
import { deepest, crossedShare } from './helpers/cloth-check.mjs';

const THREE_URL = new URL('../../static/jeu/vendor/three/three.module.js', import.meta.url).href;
registerHooks({ resolve: (spec, ctx, next) => (spec === 'three' ? { url: THREE_URL, format: 'module', shortCircuit: true } : next(spec, ctx)) });
const ctx2d = { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
const before = globalThis.document;
globalThis.document = { ...before, createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };
test.after(() => { if (before === undefined) delete globalThis.document; else globalThis.document = before; });

const FRAME = 1 / 60;
const SIZE = Object.freeze({ w: 1.2, d: 0.45, h: 0.48 });
const HOLD = 1.6;

async function setup({ reduced = false, tune = { spacing: 0.06 } } = {}) {
  const THREE = await import(THREE_URL); const { createDrape } = await S('ui/cloth/drape.js'); const { boxShape } = await S('ui/cloth/shapes.js');
  const root = new THREE.Group(); root.position.set(10.6, 0, -8.9);
  const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.05, 100); camera.rotation.order = 'YXZ';
  // Joueur à 1,5 m devant le banc, un peu à gauche, regard sur le milieu du dessus.
  const look = (x, z, yaw = null) => { camera.position.set(10.6 + x, 1.65, -8.9 + z); camera.rotation.set(Math.atan2(SIZE.h - 1.65, Math.hypot(x, z)), yaw ?? Math.atan2(x, z), 0); camera.updateMatrixWorld(true); };
  look(-0.4, 1.5); root.updateMatrixWorld(true);
  const top = boxShape({ x: 0, y: SIZE.h - 0.075, z: 0, hx: SIZE.w / 2, hy: 0.075, hz: SIZE.d / 2, margin: 0.03, friction: 0.45 });
  const drape = createDrape(root, { size: SIZE, shapes: [top], bounds: { x0: -10.6, x1: 1.4, z0: -1.1, z1: 8.9 }, reduced: () => reduced, tune });
  const run = (sec, fn = null) => { for (let k = 1; k <= Math.round(sec / FRAME); k += 1) { fn?.(k * FRAME); drape.update(FRAME, camera); } };
  const { pos } = drape.cloth;
  const over = () => { let n = 0; for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i]) < 0.6 && Math.abs(pos[i + 2]) < 0.225 && pos[i + 1] > 0.45) n += 1; return n; };
  const center = () => { let x = 0; let z = 0; for (let i = 0; i < pos.length; i += 3) { x += pos[i]; z += pos[i + 2]; } return { x: (3 * x) / pos.length, z: (3 * z) / pos.length }; };
  return { drape, camera, look, run, over, center, root, top };
}

test('drap : posé par la simulation avant l’affichage, endormi, poussiéreux dessus, propre sur les côtés', async () => {
  const { drape, over, root } = await setup();
  assert.equal(drape.covered, true); assert.equal(drape.moving, false); assert.equal(drape.speed, 0);
  assert.ok(over() > 80, 'le dessus est couvert');
  const steps = drape.cloth.steps; drape.update(FRAME, null); assert.equal(drape.cloth.steps, steps, 'il dort : aucun calcul');
  const front = root.children[0].children[0]; const { color, normal } = front.geometry.attributes;
  let dusty = 0; let nTop = 0; let clean = 0; let nSide = 0;
  for (let i = 0; i < color.count; i += 1) { if (normal.getY(i) > 0.95) { dusty += color.getX(i); nTop += 1; } else if (Math.abs(normal.getY(i)) < 0.2) { clean += color.getX(i); nSide += 1; } }
  assert.ok(dusty / nTop < clean / nSide - 0.08, `le dessus a pris la poussière (${dusty / nTop} contre ${clean / nSide})`);
});

test('geste : E prend, le maintien tire, le banc se découvre avec la règle, puis un tas à côté du joueur et le sommeil', async () => {
  const { drape, camera, run, over, center } = await setup(); const full = over();
  assert.equal(drape.grab(camera), true); assert.equal(drape.holding, true); assert.equal(drape.grab(camera), false, 'déjà en main');
  run(HOLD * 0.5, (t) => drape.pull(t / HOLD));
  assert.ok(over() > full * 0.5, `à mi-geste, il couvre encore le banc (${over()} sur ${full})`);
  assert.ok(drape.speed > 0.05, 'le tissu bouge');
  run(HOLD * 0.5, (t) => drape.pull(0.5 + t / HOLD));
  assert.equal(over(), 0, 'banc découvert quand la règle conclut'); assert.equal(drape.covered, true, 'la règle seule décide');
  drape.finish(HOLD); assert.equal(drape.covered, false); assert.equal(drape.moving, true);
  run(5);
  assert.equal(drape.moving, false, 'il s’endort'); assert.equal(drape.speed, 0); assert.equal(over(), 0);
  const c = center(); assert.ok(Math.hypot(c.x + 0.4, c.z - 1.5) < 1.3 && c.x > -0.4, `en tas à droite du joueur (${JSON.stringify(c)})`);
  assert.equal(drape.grab(camera), false, 'plus rien à prendre'); drape.finish(HOLD); drape.drop();
});

test('lâché trop tôt : il retombe et s’endort sur le banc ; repris, le geste se termine', async () => {
  const { drape, camera, run, over } = await setup();
  drape.grab(camera); run(HOLD * 0.35, (t) => drape.pull(t / HOLD)); drape.drop();
  assert.equal(drape.holding, false); run(4);
  assert.equal(drape.moving, false); assert.ok(over() > 20, `encore sur le banc (${over()})`); assert.equal(drape.covered, true);
  assert.equal(drape.grab(camera), true); run(HOLD, (t) => drape.pull(t / HOLD)); drape.finish(HOLD); run(5);
  assert.equal(over(), 0);
});

test('lâché à 60, 75 ou 95 % : la main finit le geste sans saut, il ne reste rien sur le banc ; à 40 %, il reste couvert', async () => {
  for (const part of [0.6, 0.75, 0.95]) {
    const { drape, camera, run, over, center } = await setup(); const held = await setup();
    for (const d of [{ drape, camera, run }, held]) { d.drape.grab(d.camera); d.run(HOLD * part, (t) => d.drape.pull(t / HOLD)); }
    drape.finish(HOLD); assert.deepEqual([drape.covered, drape.holding], [false, false]);
    run(4 * FRAME); held.run(4 * FRAME, (t) => held.drape.pull(part + t / HOLD)); const a = center(); const b = held.center();
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.01, `${part} : le drap suit la même main que si E était resté enfoncé`);
    run(6); assert.equal(drape.moving, false); assert.equal(over(), 0, `${part} : banc nu`); assert.equal(drape.bare, true);
  }
  const { drape, camera, run, over } = await setup(); const full = over(); drape.grab(camera); run(HOLD * 0.4, (t) => drape.pull(t / HOLD)); drape.drop(); run(5);
  assert.ok(over() > full * 0.6, `encore couvert (${over()} sur ${full})`); assert.equal(drape.bare, false);
});

test('drap lâché puis tombé tout seul : il est « bare » et finish() ne le reprend pas', async () => {
  const { drape, camera, look, run, over, center } = await setup(); assert.equal(drape.bare, false, 'posé sur le banc');
  drape.grab(camera); run(HOLD * 0.5, (t) => { look(-0.4, 1.5 + t * 2); drape.pull(t / HOLD); }); assert.equal(drape.bare, false, 'en main : pas encore');
  drape.drop(); run(5); assert.equal(over(), 0); assert.equal(drape.bare, true);
  const c = center(); drape.finish(HOLD); assert.equal(drape.covered, false); run(1); assert.deepEqual(center(), c, 'le tas ne bouge plus');
});

test('prise : pendant tout le geste, la surface affichée n’entre jamais dans le banc (près, de face, au bord)', async () => {
  const { createSurface } = await S('ui/cloth/surface.js'); const { distanceTo } = await S('ui/cloth/shapes.js');
  for (const [x, z] of [[0, 0.62], [-0.4, 1.5], [0.5, 0.75]]) {
    const { drape, camera, look, run, top } = await setup({ tune: {} }); look(x, z); const { cloth } = drape; const surface = createSurface(cloth.nx, cloth.nz, 2); let worst = Infinity;
    drape.grab(camera); run(HOLD, (t) => { drape.pull(t / HOLD); surface.update(cloth.pos); worst = Math.min(worst, deepest(surface, [top], distanceTo)); });
    assert.ok(worst > -0.004, `depuis (${x} ; ${z}) : ${Math.round(worst * 1000)} mm`);
  }
});

test('tas : les couches ne se traversent presque plus, et l’endroit a la teinte de l’envers une fois la poussière tombée', async () => {
  const { createSurface } = await S('ui/cloth/surface.js'); const { drape, camera, run, root } = await setup({ tune: {} }); const { cloth } = drape;
  const { material } = root.children[0].children[0]; const { dust } = material.userData;
  assert.equal(root.children[0].children.length, 1); assert.equal(material.side, 2, 'une seule matière : même coton des deux côtés'); assert.equal(dust.value, 1, 'poussiéreux au départ');
  drape.grab(camera); run(HOLD, (t) => drape.pull(t / HOLD)); assert.ok(dust.value < 1, 'le geste secoue la poussière'); drape.finish(HOLD); run(6);
  assert.equal(drape.moving, false); assert.ok(dust.value > 0 && dust.value < 0.3, `il en reste un peu (${dust.value})`);
  const surface = createSurface(cloth.nx, cloth.nz, 2); surface.update(cloth.pos); const share = crossedShare(surface);
  assert.ok(share < 0.09, `${(share * 100).toFixed(1)} % de triangles traversés (30 % avec un écart de 22 mm)`);
});

test('dispose : plus rien du drap dans la scène, géométries, matières et textures rendues à la carte', async () => {
  const { drape, camera, root } = await setup(); const freed = new Set(); const all = new Set();
  root.traverse((o) => { for (const r of [o.geometry, o.material, o.material?.map, o.material?.bumpMap]) if (r) { all.add(r); r.addEventListener('dispose', () => freed.add(r)); } });
  assert.ok(all.size >= 7); drape.dispose();
  assert.equal(root.children.length, 0); assert.equal(freed.size, all.size, `${all.size - freed.size} ressource(s) oubliée(s)`);
  drape.update(FRAME, camera); assert.equal(drape.grab(camera), false); drape.dispose(); assert.equal(drape.moving, false);
});

test('reculer en tenant E tire vraiment sur le drap', async () => {
  const still = await setup(); const moving = await setup();
  for (const s of [still, moving]) { s.drape.grab(s.camera); s.run(0.8, (t) => { if (s === moving) s.look(-0.4, 1.5 + t * 1.2); s.drape.pull(t / HOLD); }); }
  assert.ok(moving.center().z > still.center().z + 0.1, `le drap suit le joueur (${moving.center().z} contre ${still.center().z})`);
});

test('retrait sans geste (état changé ailleurs) : le drap part quand même, même vers le plafond', async () => {
  const { drape, camera, run, over } = await setup();
  camera.rotation.x = 1.2; camera.updateMatrixWorld(true); drape.update(FRAME, camera);
  drape.finish(); assert.equal(drape.covered, false); run(6);
  assert.equal(over(), 0); assert.equal(drape.moving, false);
});

test('mouvement réduit : rien ne bouge pendant le maintien, le drap s’efface puis reparaît en tas, vite', async () => {
  const { drape, camera, run, over, root } = await setup({ reduced: true }); const group = root.children[0]; const steps = drape.cloth.steps;
  assert.equal(drape.grab(camera), true); assert.equal(drape.holding, false);
  run(HOLD, (t) => drape.pull(t / HOLD)); assert.equal(drape.cloth.steps, steps, 'immobile');
  const mat = group.children[0].material; const v0 = mat.version; const reste = mat.userData.fade;
  drape.finish(HOLD); run(0.1); assert.ok(reste.value < 1, 'il s’efface'); assert.equal(mat.version, v0, 'même programme : rien ne se compile en pleine partie'); assert.equal(mat.transparent, false); assert.equal(drape.speed, 0, 'sans bruit de glissement continu');
  let seen = null; for (let k = 0; k < 120 && drape.moving; k += 1) { drape.update(FRAME, camera); if (!group.visible) seen = k; }
  assert.ok(seen !== null && seen < 90, `caché un court instant (${seen} images)`);
  assert.equal(mat.version, v0, 'ni à la fin'); assert.equal(group.visible, true); assert.equal(reste.value, 1); assert.equal(over(), 0);
});
