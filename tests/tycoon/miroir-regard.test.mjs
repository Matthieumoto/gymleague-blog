// Face au grand miroir, le reflet du héros se regarde dans les yeux : il vise l'image de l'œil du joueur, son symétrique dans la glace.
// Et trois précautions du rendu : couleur des chevrons prête avant la première image, cheveux de Lucie d'une seule teinte.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const THREE = await import('three');

const DT = 1 / 60;
const glace = async () => { const { mirrorGlass } = await S('ui/room.js'); return mirrorGlass((await S('game.js')).Game.fresh().plan()); };

test('regard : symétrique de l’œil par rapport à la glace, seulement de face et à moins de 3 m', async () => {
  const { mirrorGaze } = await S('fp/mirror-gaze.js'); const g = await glace(); const oeil = { x: 7.5, y: 1.65, z: 8.5, yaw: 0 };
  assert.deepEqual([g.z, g.x0 < 7.5, g.x1 > 7.5, g.y0 < 1.65, g.y1 > 1.65], [10, true, true, true, true], 'la glace est au mur du fond');
  assert.deepEqual(mirrorGaze(oeil, g), { x: 7.5, y: 1.65, z: 11.5 });
  assert.ok(mirrorGaze({ ...oeil, yaw: 0.6 }, g) && mirrorGaze({ ...oeil, yaw: 2 * Math.PI - 0.6 }, g), 'un peu de biais : il se voit encore');
  for (const ailleurs of [{ yaw: Math.PI }, { yaw: 1.4 }, { z: 6.5 }, { x: 2 }, { x: 11.5 }, { y: 2.6 }, { z: 10.2 }]) assert.equal(mirrorGaze({ ...oeil, ...ailleurs }, g), null, JSON.stringify(ailleurs));
  assert.equal(mirrorGaze(oeil, null), null, 'aucun miroir');
});

test('héros : son regard suit la glace, les clients gardent le leur', async () => {
  const vises = {}; const donnees = { info: () => ({ duree: 1, boucle: true }), place: () => [0, 0, 0, 0], pace: () => 1 };
  const create = (id) => { const bones = Object.fromEntries(['Head', 'LEye', 'REye', 'Pelvis', 'LFoot', 'RFoot', 'LToe0', 'RToe0'].map((n) => [n, new THREE.Object3D()])); const group = new THREE.Group(); group.add(...Object.values(bones)); return Promise.resolve({ id, sex: 'h', group, body: new THREE.Group(), bones, parts: {}, moves: donnees, action: { time: 0 }, play() {}, dress() {}, shape() {}, veil() {}, lookAt(p) { vises[id] = p && p.toArray().map((v) => Number(v.toFixed(3))); }, update() {}, part: () => null, hold() {}, dispose() {} }); };
  const { createPeople3d } = await S('ui/people3d.js'); const { createPlayerReflection } = await S('ui/mirror-player.js'); const people = createPeople3d({ people: { create, load: async () => {}, loadMoves: async () => {}, memory: () => 0, dispose: async () => {} } });
  const joueur = createPlayerReflection(null, { people3d: people, glass: await glace() }); const client = people.createPerson('q1', { model: 'femme-tshirt' }); await people.ready();
  const image = (pose) => { people.setEye(new THREE.Vector3(pose.x, 1.65, -pose.z)); joueur.update({ y: 1.65, yaw: 0, ...pose }, DT); people.updatePerson(client, { x: 7.5, z: 7, state: 'queued' }, DT); };
  image({ x: 7.5, z: 8.5 }); assert.deepEqual(vises.heros, [7.5, 1.65, -11.5]); assert.deepEqual(vises['femme-tshirt'], [7.5, 1.65, -8.5], 'la cliente regarde le joueur');
  image({ x: 7.5, z: 8.5, yaw: Math.PI }); assert.equal(vises.heros, null, 'dos au miroir : son animation seulement'); image({ x: 7.5, z: 5 }); assert.equal(vises.heros, null, 'trop loin');
});

test('chevrons au sol : la couleur par exemplaire existe dès la création, rien à compiler en jeu', async () => {
  const env = installFakeDocument(); const creer = env.doc.createElement.bind(env.doc); const pinceau = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  env.doc.createElement = (n) => (n === 'canvas' ? { width: 0, height: 0, getContext: () => pinceau } : creer(n));
  try {
    const { createGuideView } = await S('ui/guideview.js'); const monde = new THREE.Group(); const vue = createGuideView(monde, { layer: 2 }); const teintes = () => { const l = []; monde.traverse((o) => { if (o.isInstancedMesh) l.push(Boolean(o.instanceColor)); }); return l; };
    const avant = teintes(); assert.deepEqual(avant, [false, false, true]); vue.setTarget({ point: { x: 6, y: 1, z: 5 }, stand: { x: 6, z: 4.4 } }); vue.draw([{ x: 6, z: 2, ux: 0, uz: 1, k: 0, size: 1 }], 0); assert.deepEqual(teintes(), avant, 'même matière, même programme après la première file');
  } finally { env.restore(); }
});

test('corps au crâne blond peint : jamais de nuance, ni pour Lucie ni pour une inconnue', async () => {
  const { lookOf } = await S('ui/people-look.js'); assert.equal(lookOf('lucie', { model: 'femme-tshirt' }).cheveux, null);
  for (let i = 0; i < 60; i += 1) assert.equal(lookOf(`p${i}`, { model: 'femme-tshirt' }).cheveux, null); const autres = new Set(); for (let i = 0; i < 60; i += 1) autres.add(String(lookOf(`p${i}`, { model: 'femme-capuche' }).cheveux)); assert.ok(autres.size >= 5, 'les autres corps gardent leurs nuances');
});
