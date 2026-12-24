// Matières réalistes : table, échelle en mètres, qualité, mémoire vidéo, décodage de l'environnement, projection d'UV, fichiers présents.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S } from './helpers.mjs';
import { LIMITS } from '../../tools/gens-check.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const ASSETS = join(RACINE, 'static/jeux/gym-tycoon/assets');
const D = () => S('ui/pbr-data.js');
const U = () => S('ui/pbr-uv.js');
const near = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≈ ${b}`);

// Largeur en pixels d'un WebP (VP8, VP8L ou VP8X).
function largeurWebp(chemin) {
  const b = readFileSync(chemin); const type = b.toString('latin1', 12, 16);
  if (type === 'VP8 ') return b.readUInt16LE(26) & 0x3fff;
  if (type === 'VP8L') return (b.readUInt32LE(21) & 0x3fff) + 1;
  return b.readUIntLE(24, 3) + 1;
}
function glb(nom) { const b = readFileSync(join(ASSETS, 'models', `${nom}.glb`)); return JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))); }

test('table : une ligne par dossier de textures, trois cartes chacune, tailles en pixels exactes', async () => {
  const { SURFACES, MAPS } = await D();
  assert.deepEqual(Object.keys(SURFACES).sort(), readdirSync(join(ASSETS, 'textures')).sort());
  for (const [nom, s] of Object.entries(SURFACES)) {
    for (const carte of MAPS) {
      const f = join(ASSETS, 'textures', nom, `${carte}.webp`);
      assert.ok(existsSync(f), `${nom}/${carte}.webp manque`);
      assert.equal(largeurWebp(f), s.px[carte], `${nom}/${carte}`);
    }
    assert.ok(s.tile > 0 && s.label.length > 2 && s.rough > 0 && s.rough <= 1 && s.metal >= 0 && s.metal <= 1, nom);
  }
});

test('noms : « surface.variante », teinte connue, nom inconnu refusé sans erreur', async () => {
  const { parseName, tintOf, isKnown } = await D();
  assert.deepEqual({ ...parseName('metal-peint.bleu') }, { surface: 'metal-peint', variant: 'bleu' });
  assert.deepEqual({ ...parseName('cuir-noir') }, { surface: 'cuir-noir', variant: '' });
  assert.equal(tintOf('metal-peint.orange'), 0xff6a13);
  assert.equal(tintOf('cuir-noir'), 0xffffff);
  assert.equal(tintOf('metal-peint.inconnue'), 0xffffff);
  const { variantUse } = await D(); assert.equal(variantUse('metal-peint.gomme').wear, false, 'une pièce en gomme ne montre pas de métal'); assert.deepEqual({ ...variantUse('constructor') }, {});
  assert.equal(isKnown('fonte'), true);
  for (const nom of ['', 'constructor', 'toString', '__proto__', 'plastique', null, 12]) assert.equal(isKnown(nom), false, String(nom));
});

test('modèles : chaque matière des glb est dans la table, avec la même teinte', async () => {
  const { isKnown, tintOf } = await D();
  const srgb = (x) => Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055));
  for (const nom of ['bench', 'dumbbell', 'dumbbell_rack', 'kettlebell']) {
    for (const m of glb(nom).materials) {
      assert.ok(isKnown(m.name), `${nom} : ${m.name}`);
      const [r, g, b] = (m.pbrMetallicRoughness.baseColorFactor ?? [1, 1, 1]).map(srgb);
      const t = tintOf(m.name);
      [r - (t >> 16), g - ((t >> 8) & 255), b - (t & 255)].forEach((e) => assert.ok(Math.abs(e) <= 1, `${nom} : teinte de ${m.name}`));
    }
  }
});

test('répétition : dimension réelle divisée par le carreau, tours entiers autour d’un cylindre', async () => {
  const { repeatFor, turnsAround, retile, SURFACES } = await D();
  assert.deepEqual([...repeatFor('caoutchouc', 12, 10)], [12, 10]);
  near(repeatFor('beton', 6, 4.5)[0], 2); near(repeatFor('beton', 6, 4.5)[1], 1.5);
  assert.equal(turnsAround('chrome-molete', 0.016), 4);
  assert.equal(turnsAround('acier-brosse', 0.005), 1, 'jamais moins d’un tour');
  near(retile('cuir-noir', 'cuir-use'), 0.6);
  assert.throws(() => repeatFor('plastique', 1, 1), /inconnue/);
  assert.throws(() => repeatFor('fonte', -1, 1), /dimension/);
  assert.ok(Object.isFrozen(SURFACES) && Object.isFrozen(SURFACES.fonte));
});

test('qualité : basse sans relief et en demi-taille, haute complète ; valeur inconnue → moyenne', async () => {
  const { qualityOf, mapsFor, QUALITIES } = await D();
  assert.deepEqual(Object.keys(QUALITIES), ['bas', 'moyen', 'haut']);
  assert.equal(qualityOf('ultra'), QUALITIES.moyen);
  assert.equal(qualityOf('constructor'), QUALITIES.moyen);
  assert.deepEqual(mapsFor('caoutchouc', 'bas').map((m) => [m.map, m.px]), [['color', 512], ['orm', 256]]);
  assert.deepEqual(mapsFor('caoutchouc', 'haut').map((m) => [m.map, m.px]), [['color', 1024], ['normal', 1024], ['orm', 512]]);
  assert.ok(QUALITIES.bas.mirror > 0 && QUALITIES.bas.mirror < QUALITIES.moyen.mirror && QUALITIES.moyen.mirror < QUALITIES.haut.mirror, 'un vrai reflet partout');
  assert.ok(QUALITIES.bas.mirrorEvery > 1);
});

test('mémoire vidéo : 4 octets par pixel, mipmaps compris, surfaces comptées une fois ; tout tient dans 100 Mo', async () => {
  const { textureBytes, memoryOf, SURFACES, ROOM_SURFACES } = await D();
  near(textureBytes(512), 512 * 512 * 4 * 4 / 3, 1);
  near(textureBytes(512, 2), textureBytes(512) / 2, 1);
  near(memoryOf(['fonte', 'fonte', 'metal-peint.bleu', 'metal-peint.noir'], 'haut'), 4.5 * textureBytes(512), 1, 'fonte : 4 + 2 + 4 canaux ; peinture : 4 + 2 + 2');
  assert.ok(memoryOf(Object.keys(SURFACES), 'bas') < memoryOf(Object.keys(SURFACES), 'haut') / 5);
  assert.ok(ROOM_SURFACES.every((n) => n in SURFACES));
  assert.ok(memoryOf(ROOM_SURFACES, 'haut') < memoryOf(Object.keys(SURFACES), 'haut')); assert.ok(memoryOf(Object.keys(SURFACES), 'haut') < 100 * 1024 * 1024);
});

test('environnement : le décodage inverse t = x / (1 + x) sur 8 bits sRGB, sans infini', async () => {
  const { decodeEnvByte } = await D();
  assert.equal(decodeEnvByte(0), 0);
  for (const x of [0.02, 0.2, 0.8, 1, 5, 20]) {
    const t = x / (1 + x); const v = t <= 0.0031308 ? t * 12.92 : 1.055 * t ** (1 / 2.4) - 0.055;
    near(decodeEnvByte(Math.round(v * 255)) / x, 1, 0.12, `x = ${x}`);
  }
  assert.ok(Number.isFinite(decodeEnvByte(255))); assert.equal(decodeEnvByte(255), decodeEnvByte(254));
});

test('UV en carreaux : une boîte de 1 × 0,5 × 2 m garde la même échelle sur ses faces', async () => {
  const { projectUv } = await U();
  // Triangle au sol (normale +y), triangle de face (+z), triangle de côté (+x) : 1 m = 2 carreaux de 0,5 m.
  const pos = [0, 0, 0, 1, 0, 0, 0, 0, -2, /**/ 0, 0, 0, 1, 0, 0, 0, 0.5, 0, /**/ 0, 0, 0, 0, 0, -2, 0, 0.5, 0];
  const uv = projectUv(pos, 0.5);
  const cote = (t, a, b) => Math.hypot(uv[(t * 3 + a) * 2] - uv[(t * 3 + b) * 2], uv[(t * 3 + a) * 2 + 1] - uv[(t * 3 + b) * 2 + 1]);
  near(cote(0, 0, 1), 2); near(cote(0, 0, 2), 4); near(cote(1, 0, 1), 2); near(cote(1, 0, 2), 1); near(cote(2, 0, 1), 4); near(cote(2, 0, 2), 1);
  assert.equal(uv.length, 18);
  const tourne = projectUv(pos, 0.5, { turn: true });
  near(tourne[2], uv[3], 1e-9); near(Math.abs(tourne[3]), Math.abs(uv[2]), 1e-9);
});

test('occlusion des angles : sombre au bord, neutre à un mètre, jamais noire', async () => {
  const { cornerShade } = await U();
  assert.equal(cornerShade([]), 1);
  const bord = cornerShade([0]); const loin = cornerShade([1]); const coin = cornerShade([0, 0]);
  assert.ok(bord < 0.8 && bord > 0.4, `bord ${bord}`); assert.ok(loin > 0.94, `loin ${loin}`);
  assert.ok(coin < bord && coin > 0.25);
});

test('LICENCES.txt : chaque surface, l’environnement et chaque modèle ont leur ligne, avec adresse et licence', async () => {
  const { SURFACES } = await D(); const texte = readFileSync(join(ASSETS, 'LICENCES.txt'), 'utf8');
  for (const nom of Object.keys(SURFACES)) assert.match(texte, new RegExp(`^textures/${nom}/`, 'm'), nom);
  for (const f of readdirSync(join(ASSETS, 'models'))) assert.ok(texte.includes(`models/${f}`), f);
  for (const f of readdirSync(join(ASSETS, 'env'))) assert.ok(texte.includes(`env/${f}`), f); assert.match(texte, /CC0 1\.0/); assert.match(texte, /faits par Gym League/i);
  assert.ok((texte.match(/https:\/\/(ambientcg\.com\/a|polyhaven\.com\/a)\//g) ?? []).length >= 20);
});

// Ce que le dépôt contient. Ce que le joueur télécharge avant d'ouvrir la partie est borné à 15 Mo dans gens-vie.test.mjs. Le plafond des
// personnages n'est écrit qu'à un endroit : tools/gens-check.mjs.
// Les machines du lot 1 ne sont jamais au départ (assets-start.js) : elles se comptent à part, 300 Ko au plus chacune.
const LOT1 = new Set(['cable_station', 'rower', 'pullup_bar', 'incline_bench'].map((d) => `${d}.glb`));
test('budget : matières, modèles et rue sous 14 Mo, personnages sous leur plafond, aucun fichier au-dessus de 5 Mo', () => {
  const fichiers = readdirSync(ASSETS, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => { const chemin = join(e.parentPath, e.name); return { gens: chemin.includes('/people/'), lot1: LOT1.has(e.name), taille: statSync(chemin).size }; }); const somme = (gens) => fichiers.filter((f) => f.gens === gens && !f.lot1).reduce((a, f) => a + f.taille, 0) / 1048576;
  assert.ok(somme(false) < 14, `${somme(false).toFixed(1)} Mo sans les personnages`); assert.ok(somme(true) * 1048576 <= LIMITS.total, `${somme(true).toFixed(1)} Mo de personnages`); assert.ok(Math.max(...fichiers.map((f) => f.taille)) < 5 * 1024 * 1024); for (const f of fichiers) if (f.lot1) assert.ok(f.taille <= 300 * 1024, `machine du lot 1 : ${f.taille}`);
});
