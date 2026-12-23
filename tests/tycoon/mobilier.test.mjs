// Mobilier et décor : fiches du jeu, matières et teintes des .glb, pièces mobiles gardées par la fusion, écrans prêts à recevoir une image.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S } from './helpers.mjs';
import { lisGlb } from '../../tools/assets-check.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const fichier = (nom) => join(RACINE, 'static/jeux/gym-tycoon/assets/models', `${nom}.glb`);
const fiches = async () => (await S('ui/assets-mobilier.js')).FURNITURE_MODELS;
const srgb = (x) => Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055));

test('chaque matière du mobilier est connue du jeu, avec la même teinte', async () => {
  const { isKnown, tintOf } = await S('ui/pbr-data.js');
  for (const nom of Object.keys(await fiches())) {
    for (const m of lisGlb(fichier(nom)).doc.materials) {
      assert.ok(isKnown(m.name), `${nom} : ${m.name}`);
      const [r, g, b] = (m.pbrMetallicRoughness.baseColorFactor ?? [1, 1, 1]).map(srgb); const t = tintOf(m.name);
      [r - (t >> 16), g - ((t >> 8) & 255), b - (t & 255)].forEach((e) => assert.ok(Math.abs(e) <= 1, `${nom} : teinte de ${m.name}`));
    }
  }
});

// GLTFLoader fait d'un nœud à une seule matière un maillage, que la fusion par matière retirerait avec son pivot.
test('une pièce mobile est un nœud vide ou porte plusieurs matières', async () => {
  for (const [nom, fiche] of Object.entries(await fiches())) {
    const { doc } = lisGlb(fichier(nom));
    for (const piece of fiche.moving) {
      const n = doc.nodes.find((e) => e.name === piece); assert.ok(n, `${nom} : ${piece} absent`);
      assert.ok(n.mesh === undefined || doc.meshes[n.mesh].primitives.length > 1, `${nom} : ${piece} serait perdu à la fusion`);
    }
  }
});

test('les écrans couvrent toute l’image : UV0 de 0 à 1, haut de l’image en haut', async () => {
  let vus = 0;
  for (const nom of Object.keys(await fiches())) {
    const { doc, bin } = lisGlb(fichier(nom));
    for (const n of doc.nodes.filter((e) => /^ecran/.test(e.name) && e.mesh !== undefined)) {
      const lit = (cle, l) => { const a = doc.accessors[doc.meshes[n.mesh].primitives[0].attributes[cle]]; const v = doc.bufferViews[a.bufferView]; return Array.from({ length: a.count }, (_, i) => Array.from({ length: l }, (__, k) => bin.readFloatLE(v.byteOffset + (a.byteOffset ?? 0) + (i * l + k) * 4))); };
      const uv = lit('TEXCOORD_0', 2); const y = lit('POSITION', 3).map((p) => p[1]); vus += 1;
      for (const k of [0, 1]) { assert.ok(Math.abs(Math.min(...uv.map((e) => e[k]))) < 1e-4, `${nom} ${n.name}`); assert.ok(Math.abs(Math.max(...uv.map((e) => e[k])) - 1) < 1e-4, `${nom} ${n.name}`); }
      if (Math.max(...y) - Math.min(...y) > 0.01) assert.ok(uv[y.indexOf(Math.max(...y))][1] < 0.01, `${nom} : image à l'envers`);   // glTF : v = 0 en haut
    }
  }
  assert.equal(vus, 6);
});

test('finitions : bornes saines, aucune ne vise une surface inconnue', async () => {
  const { FURNITURE_USE, FURNITURE_TINTS } = await S('ui/pbr-mobilier.js'); const { isKnown, variantUse, SURFACES } = await S('ui/pbr-data.js');
  for (const [nom, f] of Object.entries(FURNITURE_USE)) {
    assert.ok(isKnown(nom), nom); assert.deepEqual(variantUse(nom), f); assert.ok(f.rough > 0 && f.rough <= 3 && f.relief >= 0 && f.relief <= 1.5, nom); assert.ok(f.metal === undefined || (f.metal >= 0 && f.metal <= 1), nom);
  }
  for (const s of Object.keys(FURNITURE_TINTS)) assert.ok(Object.hasOwn(SURFACES, s), s);
  assert.ok(readFileSync(join(RACINE, 'static/jeux/gym-tycoon/js/ui/pbr.js'), 'utf8').includes('use.metal'), 'la bibliothèque lit la part de métal des finitions');
});
