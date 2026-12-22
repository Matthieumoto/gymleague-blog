// Vie des matières, du miroir et des formes, avec le vrai Three.js mais sans carte graphique : copies suivies, reprises après une
// coupure, miroir coupé, sens des surfaces tournées, décor de la rue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './three-node.mjs';
import { S } from './helpers.mjs';

const THREE = await import('three');
let broken = [];                     // morceaux d'adresse illisibles
let asked = [];
globalThis.Image = class { naturalWidth = 64; set src(u) { this.url = u; } get src() { return this.url; } async decode() { asked.push(this.url); if (broken.some((b) => this.url.includes(b))) throw new Error('illisible'); } };

// Moteur factice : compte les textures vivantes, comme renderer.info.memory.textures.
function fakeRenderer() {
  const alive = new Set();
  return { alive, capabilities: { getMaxAnisotropy: () => 8 }, initTexture(t) { alive.add(t); t.addEventListener('dispose', () => alive.delete(t)); } };
}
async function library(options) {
  const { createPbr } = await S('ui/pbr.js'); const renderer = fakeRenderer(); const errors = []; broken = []; asked = [];
  return { renderer, errors, pbr: createPbr(renderer, { onError: (m) => errors.push(m), ...options }) };
}

test('qualité par défaut : moyenne, pour les matières et le miroir', async () => {
  const { createMirror } = await S('ui/mirror.js'); const { pbr } = await library();
  assert.equal(pbr.quality, 'moyen'); const m = createMirror({ width: 2, height: 1 }); m.resize(1000, 500); assert.deepEqual(m.size, [500, 250]);
});

test('copie d’une matière : elle s’habille quand les images arrivent, change de qualité, et sa libération ne laisse aucune texture', async () => {
  const { renderer, pbr } = await library(); const shared = pbr.get('metal-peint.bleu'); const copy = pbr.own(shared);
  assert.notEqual(copy.material, shared); assert.equal(copy.material.map, null, 'images pas encore là');
  await pbr.ready(); assert.ok(copy.material.map, 'copie habillée'); assert.equal(copy.material.map, shared.map, 'même image, partagée');
  assert.equal(copy.material.customProgramCacheKey(), shared.customProgramCacheKey(), 'même programme, usure comprise');
  const start = renderer.alive.size; copy.material.transparent = true; copy.material.opacity = 0.4;
  for (const id of ['haut', 'bas', 'moyen', 'haut']) { await pbr.setQuality(id); assert.equal(copy.material.map, shared.map, id); assert.equal(copy.material.opacity, 0.4); }
  copy.release(); copy.release(); assert.equal(renderer.alive.size, start, 'aucune texture perdue'); assert.equal(shared.transparent, false);
});

test('copies : le verre garde son reflet, une matière étrangère est simplement clonée', async () => {
  const { pbr } = await library(); const glass = pbr.get('verre'); const g = pbr.own(glass); assert.notEqual(g.material, glass); assert.equal(g.material.customProgramCacheKey(), 'gl-verre'); g.release();
  const other = new THREE.MeshBasicMaterial({ color: 0x123456 }); const o = pbr.own(other); assert.equal(o.material.color.getHex(), 0x123456); assert.notEqual(o.material, other); o.release();
});

test('objet rendu transparent : ownMaterials copie une fois par matière et annule tout', async () => {
  const { ownMaterials } = await S('ui/assets.js'); const { pbr } = await library(); const steel = pbr.get('acier-brosse'); const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(), steel), new THREE.Mesh(new THREE.BoxGeometry(), steel), new THREE.Mesh(new THREE.BoxGeometry(), pbr.get('fonte')));
  const undo = ownMaterials(pbr, g); assert.equal(g.children[0].material, g.children[1].material); assert.notEqual(g.children[0].material, steel);
  undo(); assert.equal(g.children[0].material, steel); assert.equal(g.children[2].material, pbr.get('fonte')); undo();
});

test('coupure réseau : load() redemande les images, une seule alerte, get() recharge une surface libérée', async () => {
  const { errors, pbr } = await library(); broken = ['fonte/']; const m = pbr.get('fonte'); await pbr.ready();
  assert.equal(m.map, null); assert.equal(errors.length, 3); assert.equal(pbr.errors().length, 3);
  const before = asked.length; pbr.get('fonte'); assert.equal(asked.length, before, 'get() ne martèle pas le serveur');
  await pbr.load(['fonte']); assert.equal(errors.length, 3, 'pas de seconde alerte');
  broken = []; await pbr.load(['fonte']); assert.ok(m.map && m.normalMap && m.aoMap); assert.deepEqual(pbr.errors(), []);
  pbr.release('fonte'); assert.equal(m.map, null); assert.equal(pbr.get('fonte'), m); await pbr.ready(); assert.ok(m.map, 'rechargée');
});

test('miroir : coupé, il le reste après un changement de qualité ; la qualité basse garde un vrai reflet', async () => {
  const { createMirror } = await S('ui/mirror.js'); const m = createMirror({ width: 3, height: 2, quality: 'haut' }); const glass = () => m.group.getObjectByName('glace'); const still = m.group.children[0];
  m.resize(1280, 720); assert.ok(glass() && !still.visible); assert.ok(m.memory > 40e6);
  m.setEnabled(false); assert.ok(!glass() && still.visible); assert.equal(m.memory, 0, 'image du reflet libérée');
  m.setQuality('moyen'); assert.ok(!glass() && still.visible, 'toujours coupé'); assert.equal(m.enabled, false);
  m.setEnabled(true); assert.ok(glass() && !still.visible); assert.deepEqual(m.size, [640, 360]);
  m.setQuality('bas'); assert.ok(glass()); assert.ok(m.size[0] >= 256 && m.memory < 12e6); m.dispose();
});

test('miroir : le joueur est sur une couche que seule la caméra du reflet voit', async () => {
  const { createMirror } = await S('ui/mirror.js'); const m = createMirror({ width: 3, height: 2 }); const body = new THREE.Group(); const mesh = new THREE.Mesh(); body.add(mesh); m.setViewer(body);
  const camera = new THREE.PerspectiveCamera(); assert.equal(mesh.layers.test(camera.layers), false);
  const seen = m.group.getObjectByName('glace').getReflectionCamera(camera); seen.layers.enable(1); assert.equal(mesh.layers.test(seen.layers), true);
});

// Volume signé : positif si les faces regardent vers l'extérieur.
function volume(g) {
  const p = g.attributes.position; const at = (i) => new THREE.Vector3().fromBufferAttribute(p, g.index ? g.index.getX(i) : i); let v = 0;
  for (let i = 0; i < (g.index?.count ?? p.count); i += 3) v += at(i).dot(at(i + 1).cross(at(i + 2))) / 6;
  return v;
}
test('vieux disques : pièce tournée à l’endroit, volume positif et plausible', async () => {
  const { oldPlateProfile } = await S('labo/plates.js');
  for (const r of [0.225, 0.19, 0.14]) { const v = volume(new THREE.LatheGeometry(oldPlateProfile(r).map(([x, y]) => new THREE.Vector2(x, y)), 56)); assert.ok(v > 0.5 * Math.PI * r * r * 0.036 && v < Math.PI * r * r * 0.036, `rayon ${r} : ${v}`); }
});

test('usure : le programme est complété aux bons endroits, valeurs lisibles par la carte graphique', async () => {
  const { addWear } = await S('ui/pbr-wear.js'); const { SURFACES } = await S('ui/pbr-data.js');
  for (const id of ['fonte', 'metal-peint']) {
    const shader = { vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; addWear(new THREE.MeshStandardMaterial(), SURFACES[id].wear, SURFACES[id].tile).onBeforeCompile(shader);
    assert.match(shader.vertexShader, /attribute float usure;/); assert.match(shader.fragmentShader, /float bend = /); assert.equal(shader.fragmentShader.match(/varying float vUsure;/g).length, 1); assert.doesNotMatch(shader.fragmentShader, /NaN|undefined/);
  }
});

test('rue : fichiers absents, un seul message et le ciel reste ; relue du disque, elle n’entre pas dans la salle', async () => {
  const { createStreet } = await S('ui/street.js'); const { loadShapes } = await S('ui/street-load.js'); const errors = []; const vrai = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: false, status: 404 }); const s = createStreet({ initTexture() {}, capabilities: { getMaxAnisotropy: () => 8 } }, { url: 'x:absent/', hour: 18.5, onError: (e) => errors.push(e) }); await s.ready;
    assert.equal(errors.length, 1); assert.match(errors[0], /Rue illisible/); assert.equal(s.mesh.children.filter((o) => o.isMesh).length, 1, 'le ciel'); assert.equal(s.hour, 18.5); s.setHour(30); assert.equal(s.hour, 20); s.update(0.02); s.setQuality('bas'); s.dispose();
    const fichier = readFileSync(new URL('../../static/jeux/gym-tycoon/assets/rue/rue.glb', import.meta.url)); globalThis.fetch = async () => ({ ok: true, status: 200, arrayBuffer: async () => fichier.buffer.slice(fichier.byteOffset, fichier.byteOffset + fichier.length) });
    const { head, geometries: g } = await loadShapes(''); const b = g.fixe.boundingBox; assert.ok(b.min.z >= -12 && b.max.y < 30, JSON.stringify(b)); assert.equal(head.maillages.fixe.sommets, g.fixe.attributes.position.count);
    // Devant la vitrine (6 m de part et d'autre), rien ne dépasse dans la salle, à part le seuil au ras du sol (au-dessus du plafond, une branche peut passer).
    for (const m of [g.fixe, g.decoupes]) { const p = m.attributes.position; for (let k = 0; k < p.count; k += 1) if (Math.abs(p.getX(k)) < 6 && p.getZ(k) < -0.01 && p.getY(k) < 3.6) assert.ok(p.getZ(k) > -0.31 && p.getY(k) < 0, `${p.getX(k)} ${p.getY(k)} ${p.getZ(k)}`); }
    // Le sol regarde le ciel : aucune face de trottoir ou de chaussée retournée.
    const n = g.fixe.attributes.normal; const p = g.fixe.attributes.position; const uv1 = g.fixe.attributes.uv1; for (let k = 0; k < p.count; k += 1) if (uv1.getX(k) >= 0 && p.getY(k) < 0.02 && Math.abs(n.getY(k)) > 0.9) assert.ok(n.getY(k) > 0, `face retournée en ${p.getX(k)} ${p.getZ(k)}`);
  } finally { globalThis.fetch = vrai; }
});
