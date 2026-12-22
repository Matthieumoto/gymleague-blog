// Constats de relecture du rendu réaliste, un par un : sosies, pastilles de nom, ombre du joueur, plinthes, silhouettes de repli, chargement
// lent ou muet, fichiers retrouvés, contexte graphique perdu, réglage de qualité. Three.js sous Node, sans carte graphique.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const THREE = await import('three'); const DT = 1 / 60;
const near = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≈ ${b}`);
const tour = () => new Promise((ok) => setImmediate(ok));

// --- Apparence ---------------------------------------------------------------------------------------------------------------------
test('sosies : à neuf clients, moins de 15 % des salles montrent deux fois le même corps et le même haut', async (t) => {
  const { lookOf, bodyOfClient } = await S('ui/people-look.js'); const { FIRST_NAMES } = await S('data/people.js'); let r = 7; const u = () => { r = (r * 16807) % 2147483647; return r / 2147483647; }; let jumeaux = 0; const salles = 3000;
  for (let k = 0; k < salles; k += 1) { const vus = new Set(); const ids = new Set(); while (ids.size < 9) ids.add(`p${1 + Math.floor(u() * 400)}`); for (const id of ids) { const name = FIRST_NAMES[Math.floor(u() * FIRST_NAMES.length)]; const l = lookOf(id, { name, model: bodyOfClient(id, name) }); vus.add(`${l.id}/${l.haut}`); } if (vus.size < 9) jumeaux += 1; }
  t.diagnostic(`${(100 * jumeaux / salles).toFixed(1)} % des salles`); assert.ok(jumeaux / salles < 0.15, `${(100 * jumeaux / salles).toFixed(1)} %`);
});

test('teintes : une seule fois la couleur d’origine, toutes bien distinctes à l’œil', async () => {
  const { TOPS, BOTTOMS } = await S('ui/people-look.js'); const lab = (hex) => { const c = new THREE.Color(hex); const f = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116); const [x, y, z] = [0.4124 * c.r + 0.3576 * c.g + 0.1805 * c.b, 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, 0.0193 * c.r + 0.1192 * c.g + 0.9505 * c.b].map((v, i) => f(v / [0.9505, 1, 1.089][i])); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
  for (const [liste, combien, ecart] of [[TOPS, 28, 13], [BOTTOMS, 11, 9]]) { assert.ok(liste.length >= combien, String(liste.length)); assert.equal(liste.filter((c) => c === null).length, 1); const teintes = liste.filter((c) => c !== null).map((c) => [c, lab(c)]); for (let i = 0; i < teintes.length; i += 1) for (let j = i + 1; j < teintes.length; j += 1) { const d = Math.hypot(...teintes[i][1].map((v, k) => v - teintes[j][1][k])); assert.ok(d > ecart, `${teintes[i][0].toString(16)} et ${teintes[j][0].toString(16)} : ${d.toFixed(1)}`); } }
});

test('personnes écrites à l’avance : Nora, Malik, Lucie, Sami et Marc gardent leur apparence', async () => {
  const { lookOf, bodyOfClient } = await S('ui/people-look.js'); const vu = (id, name) => { const l = lookOf(id, { name, model: bodyOfClient(id, name) }); return [l.id, l.haut, l.bas, l.cheveux]; };
  assert.deepEqual(vu('nora', 'Nora'), ['femme-afro', null, 0x44503f, [0.55, 0.5, 0.5]]); assert.deepEqual(vu('malik', 'Malik'), ['homme-veste', 0x8f7fb0, 0x26282c, null]); assert.deepEqual(vu('lucie', 'Lucie'), ['femme-tshirt', 0xc8c8c4, null, [0.85, 0.52, 0.36]]); assert.deepEqual(vu('sami', 'Sami'), ['homme-survetement', 0x2f5d48, null, [2.1, 1.7, 1.3]]); assert.deepEqual(vu('marc', 'Marc'), ['homme-mur', null, 0x5a4b5e, null]);
});

// --- Pastilles de nom --------------------------------------------------------------------------------------------------------------
test('pastille du nom : juste au-dessus de la tête d’un coureur, basse au-dessus d’une personne couchée', async (t) => {
  const { installFakeDocument } = await import('./helpers/fake-dom.mjs'); const env = installFakeDocument(); const creer = env.doc.createElement.bind(env.doc); env.doc.createElement = (n) => (n === 'canvas' ? { width: 0, height: 0, getContext: () => null } : creer(n)); t.after(() => env.restore());
  const { createCrowd } = await S('ui/crowd.js'); const p = (await S('game.js')).Game.fresh().plan(); let tete = 1.62; const os = new THREE.Object3D(); const people3d = { createPerson() { const m = new THREE.Group(); m.userData = { person: { bones: { Head: os } } }; return m; }, updatePerson(m, v) { m.position.set(v.x, 0, -v.z); os.matrixWorld.makeTranslation(v.x, tete, -v.z); }, disposePerson() {} };
  const foule = createCrowd(new THREE.Group(), p, { stage: { people3d }, items: { station: () => null, lend() {} } }); const v = { id: 'v', personId: 'q', x: 5, z: 5, state: 'choose' }; const image = (n = 1) => { for (let i = 0; i < n; i += 1) foule.update({ visitors: { v }, people: {}, queue: [], items: [] }, DT); return foule.anchorOf('v').y; };
  const debout = image(); assert.ok(debout > 1.78 && debout < 1.95, `debout ${debout}`); tete = 1.9; assert.ok(image() < 1.95, 'pas de saut'); const court = image(120); near(court - debout, 0.28, 0.02, 'elle suit la tête'); tete = 0.6; const couche = image(180); assert.ok(couche > 1 && couche < 1.3, `couché ${couche}`);
  const { createOverlay } = await S('ui/overlay.js');
  const vus = []; let an = { x: 6, z: 5, y: 2.2 }; const o = createOverlay({ game: { plan: () => p, objective: () => null, interactions: () => [], curtain: () => ({ ready: false }) }, renderer: { anchorOf: () => an, screenOf: (x, z, y) => { vus.push(y); return { x: 0, y: 0, visible: true }; } }, hotsEl: env.doc.createElement('div'), namesEl: env.doc.createElement('div'), onAction() {} }); const s = { visitors: { v }, people: { q: { name: 'Zoé' } }, thoughts: [], items: [] }; o.update(s); an = { x: 6, z: 5 }; o.update(s); assert.equal(vus[0], 2.2); assert.ok(vus[1] > 1.7, 'hauteur habituelle si la tête n’est pas connue');
});

// --- Joueur, plinthes, silhouettes ---------------------------------------------------------------------------------------------------
const donnees = { info: () => ({ duree: 1, boucle: true }), place: () => [0, 0, 0, 0], pace: () => 1 };
// attente : fichiers qui n'arrivent jamais ; echec : fichiers absents.
function gens({ echec = false, attente = false } = {}) {
  const create = (id) => { if (echec) return Promise.reject(new Error('404')); if (attente) return new Promise(() => {}); const bones = Object.fromEntries(['Head', 'LEye', 'REye', 'Pelvis', 'LFoot', 'RFoot', 'LToe0', 'RToe0'].map((n) => [n, new THREE.Object3D()])); const group = new THREE.Group(); group.add(...Object.values(bones)); return Promise.resolve({ id, sex: 'h', group, body: new THREE.Group(), bones, parts: {}, moves: donnees, action: { time: 0 }, play() {}, dress() {}, shape() {}, veil() {}, lookAt() {}, update() {}, part: () => null, hold() {}, dispose() {} }); };
  return { create, load: async () => {}, loadMoves: async () => {}, memory: () => 0, dispose: async () => {} };
}

test('joueur : son ombre de pieds ne se voit que dans le miroir, jamais au sol devant lui', async () => {
  const { createPeople3d } = await S('ui/people3d.js'); const { createPlayerReflection } = await S('ui/mirror-player.js'); const { VIEWER_LAYER } = await S('ui/mirror.js'); const people = createPeople3d({ people: gens() }); const scene = new THREE.Scene(); const joueur = createPlayerReflection(null, { people3d: people }); scene.add(joueur.group); await people.ready();
  for (let i = 0; i < 4; i += 1) { joueur.update({ x: 5, z: 4, yaw: 0 }, DT); people.settle(DT); scene.updateMatrixWorld(true); } assert.equal(people.shade.mesh.count, 0, 'rien dans le lot commun'); const ombre = joueur.group.getObjectByName('ombre-gens'); assert.ok(ombre && ombre.count > 0, 'son ombre à lui'); assert.equal(ombre.layers.mask, 1 << VIEWER_LAYER); joueur.dispose();
});

test('plinthes : aucune dans l’épaisseur d’une porte, les autres cloisons gardent la leur', async () => {
  const { buildWing } = await S('ui/room-wing.js'); const { createSurfaces } = await S('ui/room-surfaces.js'); const { innerFaces } = await S('fp/room-plan.js'); const p = (await S('game.js')).Game.fresh().plan(); const pbr = { get: (name, o = {}) => new THREE.MeshStandardMaterial({ name, color: o.color ?? 0xffffff, vertexColors: Boolean(o.shade) }) }; const w = buildWing(new THREE.Group(), { pbr, plan: p, surfaces: createSurfaces(pbr, p, { value: 0 }) });
  const plinthes = w.trims[0].children.map((m) => new THREE.Box3().setFromObject(m)); assert.ok(plinthes.length >= 8 && plinthes.length < innerFaces(p).filter((f) => f.y0 === 0).length);
  for (const o of p.openings.filter((x) => x.y1 > 2)) { const passage = new THREE.Box3(new THREE.Vector3(o.x0 - 0.02, 0, -o.z1 - 0.02), new THREE.Vector3(o.x1 + 0.02, 1, -o.z0 + 0.02)); for (const b of plinthes) { const c = b.clone().intersect(passage); assert.ok(c.isEmpty() || (c.max.z - c.min.z) < 0.03 || (c.max.x - c.min.x) < 0.02, `${o.id} : une plinthe dans le passage`); } }
});

test('silhouettes de repli : hanches sur l’assise, pieds sur la bande du tapis', async () => {
  const { createPerson, updatePerson } = await S('ui/people.js'); const HANCHES = 0.9; const assises = { bike_upright: [0.85, 1.08], pec_fly: [0.45, 0.75], lat_pulldown: [0.45, 0.8], leg_curl: [0.4, 0.75] };
  const pose = (defId) => { const group = new THREE.Group(); group.position.set(6, 0, -5); group.updateMatrixWorld(true); const m = createPerson('q'); updatePerson(m, { x: 6, z: 6, state: 'use' }, DT, 0, { group, defId }); return m.position.y; };
  for (const [def, [bas, haut]] of Object.entries(assises)) { const y = pose(def) + HANCHES; assert.ok(y > bas && y < haut, `${def} : hanches à ${y.toFixed(2)} m`); } const bande = pose('treadmill'); assert.ok(bande > 0.1 && bande < 0.3, `bande à ${bande}`); near(pose('bench'), 0.6, 0.2);
  // Course : la semelle reste près de la bande, même les jambes ouvertes.
  const group = new THREE.Group(); group.updateMatrixWorld(true); const m = createPerson('q'); const boite = new THREE.Box3(); for (let t = 0; t < 1.2; t += 0.05) { updatePerson(m, { x: 0, z: 0, state: 'use' }, DT, t, { group, defId: 'treadmill' }); m.updateMatrixWorld(true); const bas = boite.setFromObject(m).min.y; assert.ok(bas > 0.18 && bas < 0.42, `semelle à ${bas.toFixed(2)} m`); }
});

test('sans courant : le sol garde ses joints et son grain, les murs restent dans la pénombre', async () => {
  const { createSurfaces } = await S('ui/room-surfaces.js'); const { floorZones, outerFaces } = await S('fp/room-plan.js'); const p = (await S('game.js')).Game.fresh().plan(); const s = createSurfaces({ get: (name) => new THREE.MeshStandardMaterial({ name }) }, p, { value: 0 }); const jour = ({ geometry }) => { const a = geometry.attributes.jour; const l = Array.from({ length: a.count }, (_, i) => a.getX(i)); return [Math.min(...l), Math.max(...l)]; };
  for (const f of floorZones(p)) { const [bas, haut] = jour(s.panel({ name: f.name, origin: new THREE.Vector3(f.x0, 0, -f.z0), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, -1), w: f.x1 - f.x0, h: f.z1 - f.z0, cell: 0.3 })); assert.ok(bas >= 1.1, `${f.name} : ${bas.toFixed(2)}`); assert.ok(haut <= 4); } assert.ok(Math.min(...outerFaces(p).map((f) => jour(s.wall(f, 'mur-peint'))[0])) < 0.8, 'murs inchangés');
});

test('enseigne vue de la salle : fixée aux montants, cadre et dos clair, câble ; le soir, un halo à la couleur du club', async (t) => {
  const crayon = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }); const avant = globalThis.document; globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => crayon }) }; t.after(() => { if (avant === undefined) delete globalThis.document; else globalThis.document = avant; });
  const { buildSign } = await S('ui/room-facade.js'); const p = (await S('game.js')).Game.fresh().plan(); const dehors = new THREE.Group(); const noms = []; const pbr = { get: (name, o = {}) => { noms.push(name); return new THREE.MeshStandardMaterial({ name, color: o.color ?? 0xffffff }); } }; const s = buildSign(dehors, new THREE.Group(), { pbr, plan: p }); const boites = s.back.children.map((m) => [m, new THREE.Box3().setFromObject(m)]); assert.equal(s.front.children.filter((m) => m.isMesh).length, 3, 'à part : la face, les lettres et le halo');
  const pattes = boites.filter(([m]) => m.name === 'patte'); for (const [, b] of pattes) assert.ok(b.min.z < 0.02 && b.max.z > 0.2, 'du montant au caisson'); assert.ok(pattes.length >= 2, `${pattes.length} pattes jusqu’à la façade`); for (const x of [p.door.x0, p.door.x1]) assert.ok(pattes.some(([, b]) => Math.abs((b.min.x + b.max.x) / 2 - x) < 0.06), 'sur les montants de la porte'); assert.ok(boites.some(([m]) => m.name === 'cable'));
  const halo = s.front.getObjectByName('halo'); s.paint('Les Forges', '#2255aa'); s.setPower(1); s.setDusk(1); const jour = halo.material.opacity; s.setDusk(0); assert.ok(jour === 0 && halo.material.opacity > 0.4, 'allumé le soir'); assert.equal(halo.material.color.getHexString(), '2255aa'); s.setPower(0); assert.equal(halo.material.opacity, 0, 'sans courant, éteint'); assert.equal(halo.material.toneMapped, true);
});

test('mèches en boule : éclairées comme le crâne, un peu en retrait, sans nouveau programme de rendu', async () => {
  const { hairMaterial, roundNormals } = await S('ui/people-material.js'); const { PEOPLE } = await S('ui/people-data.js'); const [a, b] = [hairMaterial(null), hairMaterial(null, PEOPLE['homme-veste'].meches)]; assert.equal(a.polygonOffset, false); assert.equal(b.polygonOffset, true); assert.ok(b.polygonOffsetUnits > 0 && b.color.r < 1 && b.roughness > a.roughness); assert.equal(a.customProgramCacheKey(), b.customProgramCacheKey()); for (const k of ['alphaTest', 'side', 'alphaToCoverage', 'transparent']) assert.equal(a[k], b[k], k);
  const g = new THREE.PlaneGeometry(1, 1, 2, 2).rotateX(-Math.PI / 2).translate(0, 2, 0); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(27), 3, true)); roundNormals(g); const n = g.attributes.normal; const v = new THREE.Vector3(); for (let i = 0; i < n.count; i += 1) near(v.fromBufferAttribute(n, i).length(), 1, 0.02); v.fromBufferAttribute(n, 0); assert.ok(v.x < -0.3 && v.z < -0.3, 'tournée vers l’extérieur');
});
