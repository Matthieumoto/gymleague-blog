// Les deux garçons de l'intro, avec leurs vrais fichiers (sans les images), et la mise en scène : mains dans les poches, poussée, pied sur le bonnet,
// ombres, corps en retard, répétition cachée, salle rendue. Three.js sous Node, aucune image dessinée.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { S } from './helpers.mjs';

const THREE = await import('three'); globalThis.ProgressEvent ??= class { constructor(type, o) { Object.assign(this, { type }, o); } }; globalThis.self ??= globalThis; const reseau = globalThis.fetch; globalThis.fetch = async (q, o) => { const url = String(q?.url ?? q); return url.startsWith('file:') ? new Response(readFileSync(fileURLToPath(url))) : reseau(q, o); }; globalThis.Image = class { naturalWidth = 64; naturalHeight = 64; set src(u) { this.url = u; } async decode() {} }; test.after(() => { globalThis.fetch = reseau; });
const DT = 1 / 60; const LAMPES = [[-3.35, 4.59, 2.72], [16.8, 4.59, 2.72], [-22.5, 4.59, 2.72], [8.55, 4.48, 11.38], [-15.8, 4.43, 11.38]];
async function scene() {
  const { createPeople } = await S('ui/people-model.js'); const { createSilhouettes } = await S('ui/intro/silhouettes.js'); const { sceneAt } = await S('fp/intro.js'); const people = createPeople(); const group = new THREE.Group(); const vus = []; const two = await createSilhouettes(people, { group, track: (o) => { vus.push(o); return o; }, shared: { uSky: { value: new THREE.Vector3() } }, ground: -0.02, lamps: LAMPES });
  const va = (t, de = t - 1.5) => { for (let k = Math.max(0, de); k < t; k += DT) two.update(sceneAt(k), DT); two.update(sceneAt(t), DT); group.updateMatrixWorld(true); }; const os = (i, n) => two.people[i].bones[n].getWorldPosition(new THREE.Vector3()); return { two, va, os, group, people, vus };
}

test('mains dans les poches : contre la hanche, bras souples, tant que rien ne se passe ; L’autre ne les sort jamais', async () => {
  const { va, os } = await scene(); for (const t of [16.5, 20, 26, 29, 36, 39, 48, 65]) { va(t); for (const i of [0, 1]) for (const c of ['L', 'R']) { const [main, hanche, coude, epaule] = [os(i, `${c}Hand`), os(i, `${c}Thigh`), os(i, `${c}Forearm`), os(i, `${c}UpperArm`)]; assert.ok(Math.abs(main.y - hanche.y) < 0.11 && Math.hypot(main.x - hanche.x, main.z - hanche.z) < 0.2, `${t} s, ${i} ${c}`); assert.ok(coude.y > main.y + 0.1 && epaule.y > coude.y + 0.12, 'le coude est entre les deux'); } } va(31.3); for (const c of ['L', 'R']) assert.ok(Math.abs(os(1, `${c}Hand`).y - os(1, `${c}Thigh`).y) < 0.11);
});

test('poussée : les deux mains partent devant, à hauteur du torse, puis reviennent', async () => {
  const { va, os } = await scene(); va(31.32); const bassin = os(0, 'Pelvis'); for (const c of ['L', 'R']) { const m = os(0, `${c}Hand`); assert.ok(m.x - bassin.x > 0.42, `${(m.x - bassin.x).toFixed(2)} m devant`); assert.ok(m.y > 1.05 && m.y < 1.4); } assert.ok(os(0, 'Neck').x > bassin.x + 0.03, 'le buste accompagne'); va(33.2); for (const c of ['L', 'R']) assert.ok(Math.abs(os(0, `${c}Hand`).y - os(0, `${c}Thigh`).y) < 0.11, 'rangées');
});

test('le pied se pose sur le bonnet et y reste ; les deux garçons ne traversent pas le sol', async () => {
  const { va, os } = await scene(); const { sceneAt } = await S('fp/intro.js'); va(36.5); const c = sceneAt(36.5).cap; const [pied, orteils] = [os(0, 'RFoot'), os(0, 'RToe0')]; assert.ok(Math.hypot(orteils.x - (c.x - 6), orteils.z + c.z) < 0.12, 'la pointe est au-dessus'); assert.ok(pied.y > 0.07 && pied.y < 0.16); for (const t of [18, 31, 36.5, 41.1, 60]) { va(t); for (const i of [0, 1]) for (const n of ['LFoot', 'RFoot']) assert.ok(os(i, n).y > 0.03, `${t} s ${n}`); }
});

test('la tête et la peau ne montrent rien ; chaque corps fait une ombre ; tout est rendu à la fin', async () => {
  const { two, group, vus, people } = await scene(); const matieres = new Set(); group.traverse((o) => { if (o.isMesh) matieres.add(o.material.name); }); assert.deepEqual([...matieres].sort(), ['casquette', 'silhouette', 'silhouette-ombre'], 'aucune matière de client'); assert.ok(vus.filter((o) => o.isSkinnedMesh).every((o) => o.castShadow)); const m = vus.find((o) => o.isSkinnedMesh).material; assert.match(m.fragmentShader, /mix\( tint, mix\( uGloves/); for (const p of two.people) assert.ok(p.bones.Head.quaternion.lengthSq() > 0.99); assert.equal(people.count(), 2); two.dispose(); assert.equal(people.count(), 0); assert.equal(group.children.length, 0);
});

// Mise en scène avec de faux objets : ce qui compte, c'est l'ordre et ce qui est rendu.
async function regie({ retard = false } = {}) {
  const { createScenery } = await S('ui/intro/scenery.js'); let arrive; const la = new Promise((ok) => { arrive = ok; }); const vrai = await scene(); const j = { salle: [], poses: 0, dessins: 0, compiles: 0, main: [] }; const parts = { group: vrai.group, track: (o) => o, shared: { uSky: { value: new THREE.Vector3() } }, solid: new THREE.ShaderMaterial(), leaves: new THREE.ShaderMaterial(), ground: -0.02, lamps: LAMPES };
  const people = { ...vrai.people, load: async (id) => { if (retard) await la; return vrai.people.load(id); } }; const room = { ready: Promise.resolve(), streetOk: true, street: { parts }, setScene: (n, h) => j.salle.push([n, h]), lights: { refresh: () => j.salle.push('lumière') } }; const stage = { people3d: { people }, soft: true, level: 'bas', renderer: { toneMappingExposure: 1 }, compile: async () => { j.compiles += 1; } };
  const toile = { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({}), set: () => true }) }) }; globalThis.document = toile; return { scenery: createScenery({ stage, room, camera: null, pose: () => { j.poses += 1; }, hand: () => ({ set: (n) => j.main.push(n), point() {} }) }), j, stage, arrive, dessine: () => { j.dessins += 1; }, group: vrai.group };
}

test('décor : prêt avant la compilation, répété une fois en cachette, puis caché ; la salle est rendue à la fin', async (t) => {
  t.after(() => { delete globalThis.document; }); const { sceneAt } = await S('fp/intro.js'); const { scenery, j, stage, dessine, group } = await regie(); assert.equal(await scenery.prepare(), true); assert.equal(scenery.ready, false); scenery.rehearse(dessine); assert.equal(scenery.ready, true); assert.ok(j.dessins >= 1 && j.poses === j.dessins); assert.equal(j.salle.at(-1), 'lumière'); assert.equal(j.salle.at(-2)[0], null); const vu = (n) => group.children.filter((o) => o.name === n && o.visible).length; assert.equal(vu('silhouettes') + vu('notre-cote'), 0);
  assert.equal(await scenery.start(dessine), true); assert.equal(j.compiles, 0, 'rien à compiler de plus'); scenery.set(sceneAt(24), DT); assert.ok(vu('silhouettes') && vu('notre-cote')); scenery.before(); assert.ok(Math.abs(stage.renderer.toneMappingExposure - 1.05) < 1e-9); scenery.set(sceneAt(57), DT); assert.equal(vu('notre-cote'), 0, 'vu du dedans, il ne sert plus'); assert.equal(j.main.at(-1), 'hand', 'la main tient le rideau'); scenery.set(sceneAt(65, { replay: true }), DT); assert.equal(vu('silhouettes'), 0, 'noir : rien à dessiner'); scenery.stop(); assert.equal(j.main.at(-1), null); assert.equal(scenery.active, false); const n = j.salle.length; scenery.stop(); assert.equal(j.salle.length, n);
});

test('corps en retard : l’ouverture n’attend qu’un peu ; arrivés derrière le noir, l’intro se prépare et joue', { timeout: 9000 }, async (t) => {
  t.after(() => { delete globalThis.document; }); const { scenery, j, arrive, dessine } = await regie({ retard: true }); const debut = performance.now(); assert.equal(await scenery.prepare(), false); assert.ok(performance.now() - debut < 2500); scenery.rehearse(dessine); assert.equal(scenery.ready, false); const joue = scenery.start(dessine); setTimeout(arrive, 100); assert.equal(await joue, true); assert.equal(j.compiles, 1, 'programmes préparés derrière le noir'); assert.ok(j.dessins >= 1);
});

test('panne en répétant l’intro (corps inattendu, refus de la carte graphique) : l’ouverture continue, la salle est rendue, l’intro ne se jouera pas', async (t) => {
  t.after(() => { delete globalThis.document; }); const ecrit = []; t.mock.method(console, 'error', (...a) => ecrit.push(a[0])); const { scenery, j, dessine, group } = await regie(); await scenery.prepare(); let essais = 0; const refuse = () => { essais += 1; throw new Error('contexte refusé'); };
  assert.doesNotThrow(() => scenery.rehearse(refuse)); assert.equal(essais, 1); assert.equal(scenery.ready, false); assert.equal(scenery.active, false); assert.equal(j.salle.at(-2)[0], null, 'la salle est rendue au jeu'); assert.equal(group.children.some((o) => o.name === 'silhouettes' && o.visible), false);
  assert.equal(await scenery.start(dessine), false, '« Commencer » et « Revoir » passent à la suite'); assert.deepEqual(ecrit, ['Gym Tycoon : décor de l’intro en panne']);
});
