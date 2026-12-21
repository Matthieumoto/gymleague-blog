// Modèles 3D et miroir : tailles des haltères et des kettlebells, fiches des fichiers, zone du miroir visible à l'écran.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S } from './helpers.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const JEU = join(RACINE, 'static/jeux/gym-tycoon');
const D = () => S('ui/assets-data.js');
const R = () => S('ui/mirror-rect.js');
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);
const coin = (x, y, w = 1) => ({ x: x * w, y: y * w, w });

test('fiches : un fichier par modèle, les pièces animées existent dans le fichier', async () => {
  const { MODELS, isModel, modelUrl } = await D();
  assert.deepEqual(Object.keys(MODELS).map((n) => `${n}.glb`).sort(), readdirSync(join(JEU, 'assets/models')).sort());
  for (const [nom, fiche] of Object.entries(MODELS)) {
    const b = readFileSync(join(JEU, 'assets/models', `${nom}.glb`)); const doc = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)));
    for (const piece of fiche.moving) assert.ok(doc.nodes.some((n) => n.name === piece), `${nom} : ${piece}`);
  }
  assert.equal(modelUrl('/a/', 'bench'), '/a/models/bench.glb');
  for (const n of ['constructor', '../bench', '', null]) assert.equal(isModel(n), false);
});

test('haltère : seules les têtes grossissent, valeurs folles ramenées dans les bornes', async () => {
  const { dumbbellSize } = await D();
  assert.deepEqual([...dumbbellSize({ diametre: 1.2, epaisseur: 1.1 }).head], [1.1, 1.2, 1.2]); near(dumbbellSize({ diametre: 1.2 }).y, 0.066);
  assert.deepEqual([...dumbbellSize().head], [1, 1, 1]); assert.deepEqual([...dumbbellSize({ diametre: 9, epaisseur: -4 }).head], [0.4, 1.3, 1.3]);
  assert.deepEqual([...dumbbellSize({ diametre: NaN, epaisseur: 'x' }).head], [1, 1, 1]);
});

test('kettlebell : volume proportionnel au poids', async () => {
  const { kettlebellScale } = await D();
  near(kettlebellScale(24), 1); near(kettlebellScale(8) ** 3, 8 / 24); near(kettlebellScale(undefined), 1); assert.ok(kettlebellScale(-3) > 0.5);
});

test('miroir : rectangle visible, borné à l’écran, nul hors champ', async () => {
  const { screenRect } = await R();
  const centre = screenRect([coin(-0.5, -0.5), coin(0.5, -0.5), coin(0.5, 0.5), coin(-0.5, 0.5)]);
  near(centre.x0, 0.24); near(centre.x1, 0.76); near(centre.y0, 0.24); near(centre.y1, 0.76);
  assert.deepEqual({ ...screenRect([coin(-4, -4), coin(4, -4), coin(4, 4), coin(-4, 4)]) }, { x0: 0, y0: 0, x1: 1, y1: 1 });
  assert.equal(screenRect([coin(1.5, -1), coin(3, -1), coin(3, 1), coin(1.5, 1)]), null, 'à droite de l’écran');
});

test('miroir : un coin derrière la caméra ne fausse pas le rectangle, tout derrière donne null', async () => {
  const { screenRect } = await R();
  const derriere = [{ x: 0.2, y: -0.2, w: 1 }, { x: 0.9, y: -0.2, w: -0.5 }, { x: 0.9, y: 0.2, w: -0.5 }, { x: 0.2, y: 0.2, w: 1 }];
  const r = screenRect(derriere); near(r.x0, 0.59); assert.equal(r.x1, 1); assert.ok(r.y0 === 0 && r.y1 === 1);
  assert.equal(screenRect(derriere.map((p) => ({ ...p, w: -1 }))), null);
});

test('poids gravés : une case par poids, dans la planche ; écriture française', async () => {
  const { ENGRAVING, cellOf, weightLabel } = await D(); const doc = JSON.parse(readFileSync(join(JEU, 'assets/models/dumbbell_rack.glb')).toString('utf8', 20, 20 + readFileSync(join(JEU, 'assets/models/dumbbell_rack.glb')).readUInt32LE(12)));
  const poids = doc.nodes.filter((n) => /^slot_/.test(n.name)).map((n) => n.extras.kg); assert.equal(new Set(poids).size, 10); assert.ok(poids.length <= ENGRAVING.columns ** 2);
  assert.deepEqual([...cellOf(5)], [1, 1]); assert.equal(weightLabel(17.5), '17,5'); assert.equal(weightLabel(20), '20'); assert.equal(weightLabel(3), '3');
});
