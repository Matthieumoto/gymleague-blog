// Platanes de la rue (ui/street-tree*.js) et habillage du comptoir (tools/blender/mobilier_accueil.py) : formes, budget, fichiers. Ce qui se voit se juge sur captures.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { S } from './helpers.mjs';
import { fromGlb } from '../../tools/rue-glb.mjs';
import { withoutTrees } from '../../tools/rue-sans-arbres.mjs';

const JEU = resolve(dirname(fileURLToPath(import.meta.url)), '../../static/jeux/gym-tycoon'); const RUE = join(JEU, 'assets/rue/rue.glb'); const code = (f) => readFileSync(join(JEU, 'js', f), 'utf8');
const LAMPES = [[-3.35, 4.59, 2.72], [16.8, 4.59, 2.72], [-22.5, 4.59, 2.72]]; const F = () => S('ui/street-tree-shape.js');

test('platanes : toujours les mêmes, nombres sains, moins de 26 000 triangles pour les cinq', async () => {
  const { growTrees, TREES } = await F(); const a = growTrees({ lamps: LAMPES }); const b = growTrees({ lamps: LAMPES }); assert.equal(TREES.length, 5);
  for (const [nom, [t]] of Object.entries(a.arrays)) { assert.deepEqual(t, b.arrays[nom][0], nom); assert.ok(t.every(Number.isFinite), nom); }
  assert.ok(a.total / 3 < 26000, String(a.total / 3)); assert.equal(a.total % 3, 0); assert.equal((a.total - a.solid) / 12, a.sprigs, 'un rameau : quatre triangles'); const n = a.arrays.position[0].length / 3; assert.ok(a.arrays.index[0].every((i) => i < n));
});

test('platanes : le feuillage n’entre jamais dans la salle, ne touche pas les passants, et le bois ne bouge pas au vent', async () => {
  const { growTrees } = await F(); const { arrays: { position: [p], mat: [m] } } = growTrees({ lamps: LAMPES }); let bois = 0; let feuilles = 0;
  for (let i = 0; i < p.length / 3; i += 1) {
    assert.ok(p[i * 3 + 2] > 0.12, `sommet à ${p[i * 3 + 2].toFixed(2)} m de la vitrine`); if (m[i * 4 + 2]) { feuilles += 1; assert.ok(p[i * 3 + 1] > 1.95, `feuille à ${p[i * 3 + 1].toFixed(2)} m du sol`); } else bois += 1;
  }
  assert.ok(bois > 1000 && feuilles > 10000);
});

test('platanes : la nuit, un tronc est éclairé comme l’ancien ; vers la salle, sa vitrine compte plus', async () => {
  const { growTrees } = await F(); const { arrays: { position: [p], normal: [n], lumiere: [l], mat: [m] } } = growTrees({ lamps: LAMPES });
  const tronc = (x, face, canal) => { const v = []; for (let i = 0; i < p.length / 3; i += 1) if (!m[i * 4 + 2] && Math.hypot(p[i * 3] - x, p[i * 3 + 2] - 2.48) < 0.3 && p[i * 3 + 1] < 1.5 && p[i * 3 + 1] > 0.1 && n[i * 3 + 2] * face > 0.3) v.push(l[i * 4 + canal] ** 2); return v.reduce((s, x2) => s + x2, 0) / v.length; };
  for (const x of [3.6, -12.4, 12.6]) for (const face of [-1, 1]) { const lampes = tronc(x, face, 2); assert.ok(lampes > 0.05 && lampes < 0.3, `${x} ${face} : ${lampes.toFixed(3)}`); } assert.ok(tronc(3.6, -1, 3) > 2 * tronc(3.6, 1, 3));
});

test('planche des feuilles : les réductions gardent autant de feuillage qu’en grand', async () => {
  const { pyramid, coverage } = await S('ui/street-tree-paint.js'); const { SHEET, CELLS } = await F(); const [width, height] = [SHEET.w / 4, SHEET.h / 4]; const data = new Uint8Array(width * height * 4); let s = 7; const hasard = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let k = 0; k < 420; k += 1) { const [cx, cy, r] = [hasard() * width, hasard() * height, 2 + hasard() * 5]; for (let y = Math.max(0, cy - r | 0); y < Math.min(height, cy + r); y += 1) for (let x = Math.max(0, cx - r | 0); x < Math.min(width, cx + r); x += 1) if (Math.hypot(x - cx, y - cy) < r) data.set([70, 110, 40, 255], (y * width + x) * 4); }
  const l = pyramid({ data, width, height }); const plein = coverage(l[0]); assert.ok(plein > 0.2 && plein < 0.9); assert.deepEqual([l.at(-1).width, l.at(-1).height], [1, 1]); for (const m of l.filter((x) => x.width >= 16)) assert.ok(Math.abs(coverage(m) - plein) < 0.08, `${m.width} : ${coverage(m).toFixed(2)} au lieu de ${plein.toFixed(2)}`);
  for (const [x, y, w, h] of [...CELLS.sprigs, CELLS.bark, CELLS.grate]) assert.ok(x > 0 && y > 0 && x + w < 1 && y + h < 1);
});

test('rue.glb : plus aucun ancien arbre, la terre à leur pied est restée ; l’outil ne touche pas un fichier déjà passé', () => {
  const fichier = readFileSync(RUE); assert.equal(withoutTrees(fichier).gone, 0); const b = gunzipSync(fromGlb(fichier)); const n = b.readUInt32LE(0); const { maillages: { fixe, decoupes } } = JSON.parse(b.toString('utf8', 4, 4 + n)); const c = b.subarray(4 + n);
  const lit = (m, nom, col, i) => c[m.tableaux[nom].a + col * m.sommets + i]; let terre = 0; for (let i = 0; i < fixe.sommets; i += 1) if (lit(fixe, 'mat', 0, i) === 8) { terre += 1; assert.ok(fixe.bas[1] + c.readUInt16LE(fixe.tableaux.position.a + (fixe.sommets + i) * 2) * fixe.pas[1] < 0.05); } assert.equal(terre, 12, 'trois carrés de terre'); for (let i = 0; i < decoupes.sommets; i += 1) assert.ok(lit(decoupes, 'mat', 2, i) < 60);
});

test('vent : coupé en animations réduites ; deux appels de dessin, matières créées avec la rue, donc avant la compilation', () => {
  assert.match(code('ui/street-shader.js'), /vMat\.z \* uWind/); assert.match(code('ui/street.js'), /uWind\.value = calm\(\) \? 0 : 1/); assert.match(code('ui/room.js'), /createStreet\(renderer, \{[^}]*calm: still/); assert.match(code('ui/street-trees.js'), /meshes: \[shade, trees\]/); assert.match(code('ui/street.js'), /function assemble[\s\S]*createTrees\(/);
});

test('comptoir : bandeau, filet et plateau se touchent, le bois passe derrière le bandeau : plus de jour ni d’arête claire à voir en pointillé', () => {
  const f = readFileSync(join(JEU, 'assets/models/counter.glb')); const j = JSON.parse(f.subarray(20, 20 + f.readUInt32LE(12))); const boite = (nom) => { const p = j.meshes[0].primitives.find((x) => j.materials[x.material].name === nom); const a = j.accessors[p.attributes.POSITION]; return { min: a.min, max: a.max }; };
  const [bois, orange, acier, plateau] = ['bois-comptoir', 'metal-peint.orange', 'acier-brosse', 'metal-peint.stratifie'].map(boite); const DESSOUS = 1.05 - 0.036; assert.ok(acier.max[1] > DESSOUS && bois.max[1] > DESSOUS, 'jusque dans le plateau'); assert.ok(acier.min[1] <= orange.max[1] + 1e-6, 'filet posé sur le bandeau');
  assert.ok(orange.min[2] < bois.min[2] && bois.min[2] - orange.min[2] < 0.004, 'bandeau 2 mm devant le bois'); assert.ok(plateau.min[2] < orange.min[2] && plateau.max[0] > orange.max[0], 'sous le débord du plateau'); assert.ok(Math.abs(plateau.max[0] - 1) < 1e-3 && Math.abs(plateau.max[1] - 1.05) < 1e-3, 'mêmes cotes que le plan');
});
