// Le corps du héros sur la machine, vu par ses yeux (ui/liftbody.js), avec Three.js et un corps de quelques os : la tête n'est pas dessinée pour le joueur,
// la caméra glisse de l'œil debout à l'œil installé, l'animation est à l'instant voulu, et tout est rendu en se relevant.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const THREE = await import('three');
import { S } from './helpers.mjs';

const { createLiftBody } = await S('ui/liftbody.js'); const { heroPose, LIFTS } = await S('fp/herolift.js'); const { DEFS } = await S('data/catalog.js');

// Un triangle à la tête, un à la main ; les yeux à 1,6 m.
function heros() {
  const names = ['Pelvis', 'Head', 'LEye', 'REye', 'RHand']; const bones = names.map((n) => Object.assign(new THREE.Bone(), { name: n })); const by = Object.fromEntries(bones.map((b) => [b.name, b])); for (const n of ['Head', 'RHand']) by.Pelvis.add(by[n]); by.Head.position.set(0, 1.5, 0); by.LEye.position.set(-0.03, 0.1, -0.08); by.REye.position.set(0.03, 0.1, -0.08); by.Head.add(by.LEye, by.REye);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Array(18).fill(0), 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([1, 1, 1, 4, 4, 4].flatMap((b) => [b, 0, 0, 0]), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(6).fill([1, 0, 0, 0]).flat(), 4)); g.setIndex([0, 1, 2, 3, 4, 5]);
  const corps = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()); const root = new THREE.Group(); root.add(by.Pelvis, corps); corps.bind(new THREE.Skeleton(bones)); const vu = { joue: [], instant: 0, tenu: [] };
  const person = { group: root, body: root, bones: by, parts: { corps }, sex: 'h', action: { time: 0 }, move: null, moves: { place: () => [0, 0, 0.3, 0], info: () => ({ duree: 2.8, vitesse: 2 }) }, lookAt() {}, play(n) { this.move = n; vu.joue.push(n); }, update() { vu.instant = this.action.time; } };
  const m = new THREE.Group(); m.add(root); m.userData = { person, ready: Promise.resolve(), props: { use: (x) => vu.tenu.push(x) }, look: { loads: { curl: 8, swing: 12 } } }; return { m, vu, corps };
}
function banc(def, { still = false } = {}) {
  const { m, vu, corps } = heros(); const group = new THREE.Group(); group.position.set(4, 0, -6); const suivi = []; const items = { station: () => ({ group, rig: { follow: (p, dt, k) => suivi.push(k), belt() {}, relax: () => false } }) }; const lift = createLiftBody({ player: { person: m }, items, layer: 2, still: () => still }); const item = { def, x: 4, z: 6, rot: 0 };
  return { lift, m, vu, corps, suivi, start: () => lift.start({ def, itemId: 'i1', item, from: { x: 4, y: 1.65, z: 3, yaw: 0, pitch: 0 } }) };
}

test('corps pendant la série : pas de tête pour le joueur, sur sa couche à lui ; la caméra glisse jusqu’aux yeux du héros, puis tout est rendu', async () => {
  const t = banc('bench'); await t.lift.prepare(); assert.equal(t.lift.ready, true); const moi = t.corps.parent.children.find((o) => o.name === 'corps-joueur'); assert.equal(moi.geometry.index.count, 3, 'le triangle de la tête est retiré'); assert.equal(moi.visible, false); assert.equal(moi.layers.mask, 1 << 2); assert.equal(moi.skeleton, t.corps.skeleton);
  assert.equal(t.start(), true); assert.equal(moi.visible, true); t.lift.set({ t: 0, k: 0 }); assert.deepEqual({ ...t.lift.update(1 / 60) }, { x: 4, y: 1.65, z: 3, yaw: 0, pitch: 0 }, 'encore debout');
  t.lift.set({ t: 1, k: 1 }); const v = t.lift.update(1 / 60); assert.ok(Math.abs(v.x - 4) < 0.1 && Math.abs(v.y - 1.6) < 0.2 && v.z > 5 && v.z < 6.5, JSON.stringify(v)); assert.ok(Math.abs(v.pitch - heroPose('bench', 1).gaze.pitch) < 1e-6); assert.equal(t.vu.joue.at(-1), 'developpe'); assert.ok(Math.abs(t.vu.instant - heroPose('bench', 1).time % 2.8) < 1e-6); assert.equal(t.suivi.at(-1), 1);
  t.lift.stop(); assert.equal(moi.visible, false); assert.equal(t.lift.view, null); assert.equal(t.vu.tenu.at(-1), null); assert.equal(t.lift.update(0.1), null);
});
test('corps pendant la série : chaque machine joue son mouvement ; haltères et kettlebell quittent leur râtelier ; aux haltères, un bras rejoint l’autre sans sauter', async () => {
  for (const def of Object.keys(LIFTS)) { const t = banc(def); await t.lift.prepare(); assert.equal(t.start(), true, def); t.lift.set({ t: 0.5, k: 1, rate: 1 }); const v = t.lift.update(1 / 60); assert.ok(['x', 'y', 'z', 'yaw', 'pitch'].every((k) => Number.isFinite(v[k])), def); assert.ok([LIFTS[def].move, 'portage-arret'].includes(t.vu.joue.at(-1)), def); assert.equal(Boolean(t.lift.borrowed), ['dumbbell_rack', 'kettlebell_rack'].includes(def), def); assert.ok(DEFS[def]); }
  const t = banc('dumbbell_rack'); await t.lift.prepare(); t.start(); t.lift.set({ t: 0, k: 1 }); t.lift.update(1 / 60); t.lift.set({ t: 1.5 }); t.lift.update(1 / 60); assert.ok(t.vu.instant < heroPose('dumbbell_rack', 0.1).time + 1e-6, 'il passe par le bas'); for (let i = 0; i < 30; i += 1) t.lift.update(1 / 60); assert.ok(Math.abs(t.vu.instant - heroPose('dumbbell_rack', 1.5).time) < 1e-6);
});
test('corps absent : la série se joue debout, rien ne casse', async () => {
  const lift = createLiftBody({ player: { person: { userData: { ready: Promise.reject(new Error('fichier absent')) } } }, items: { station: () => null }, layer: 2 }); await lift.prepare(); assert.equal(lift.ready, false); assert.equal(lift.start({ def: 'bench', itemId: 'i1', item: {}, from: {} }), false); assert.equal(lift.update(0.1), null); lift.stop(); lift.dispose();
});

test('gestes chargés à part : pas encore là, on les demande et la série attend debout ; arrivés, le corps s’installe', async () => {
  const { m } = heros(); await m.userData.ready; let la = false; let demandes = 0; m.userData.person.moves.info = () => (la ? { duree: 2.8 } : undefined); const group = new THREE.Group();
  const lift = createLiftBody({ player: { person: m }, items: { station: () => ({ group }) }, layer: 2, late: () => { demandes += 1; } }); await lift.prepare();
  const assis = () => lift.start({ def: 'rower', itemId: 'i1', item: { def: 'rower', x: 4, z: 6, rot: 0 }, from: { x: 4, y: 1.65, z: 3, yaw: 0, pitch: 0 } });
  assert.equal(assis(), false); assert.equal(demandes, 1); assert.equal(lift.active, false); la = true; assert.equal(assis(), true); assert.equal(demandes, 1); assert.equal(lift.active, true);
});
