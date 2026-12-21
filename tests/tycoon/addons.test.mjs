// Addons Three.js vendus : mêmes octets que le paquet npm, imports complets, version du cœur, importmap du jeu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const THREE = join(RACINE, 'static/jeu/vendor/three');
const ADDONS = join(THREE, 'addons');
const PAGE = join(RACINE, 'static/jeux/gym-tycoon/index.html');
const REVISION_ATTENDUE = '187';
const DEMANDES = [
  'environments/RoomEnvironment.js', 'libs/meshopt_decoder.module.js', 'loaders/GLTFLoader.js',
  'objects/Reflector.js', 'utils/BufferGeometryUtils.js', 'utils/SkeletonUtils.js',
];

const lire = (chemin) => readFileSync(chemin, 'utf8');
const sha256 = (chemin) => createHash('sha256').update(readFileSync(chemin)).digest('hex');
const cheminWeb = (chemin) => relative(ADDONS, chemin).split(sep).join('/');

function fichiersPresents() {
  return readdirSync(ADDONS, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile()).map((e) => cheminWeb(join(e.parentPath, e.name))).sort();
}

// Lignes « <sha256>  <chemin> » de SOURCES.txt.
function empreintes() {
  return new Map([...lire(join(ADDONS, 'SOURCES.txt')).matchAll(/^([0-9a-f]{64}) {2}(\S+)$/gm)].map((m) => [m[2], m[1]]));
}

// Imports et réexports statiques d'un module, sans les commentaires : [{ noms, source }].
function importsDe(fichier) {
  const code = lire(join(ADDONS, fichier)).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  return [...code.matchAll(/^\s*(?:import|export)\s+(?:([^'";]*?)\s+from\s+)?['"]([^'"]+)['"]/gm)].map((m) => ({
    source: m[2],
    noms: (m[1]?.match(/\{([\s\S]*)\}/)?.[1] ?? '').split(',').map((n) => n.trim().split(/\s+as\s+/)[0]).filter(Boolean),
  }));
}

function importmap() {
  const bloc = lire(PAGE).match(/<script type="importmap">([\s\S]*?)<\/script>/);
  assert.ok(bloc, 'importmap absente de index.html');
  return JSON.parse(bloc[1]).imports;
}

const modules = () => fichiersPresents().filter((f) => f.endsWith('.js'));

test('addons : chaque fichier a le sha256 noté dans SOURCES.txt, sans fichier en trop ni manquant', () => {
  const attendues = empreintes();
  assert.deepEqual(fichiersPresents().filter((f) => f !== 'SOURCES.txt'), [...attendues.keys()].sort());
  for (const [fichier, attendu] of attendues) assert.equal(sha256(join(ADDONS, fichier)), attendu, `${fichier} a été modifié`);
});

test('addons : les modules demandés, la licence MIT et la provenance sont là', () => {
  for (const f of DEMANDES) assert.ok(existsSync(join(ADDONS, f)), `${f} manque`);
  assert.match(lire(join(ADDONS, 'LICENSE.txt')), /MIT License/);
  const sources = lire(join(ADDONS, 'SOURCES.txt'));
  assert.ok(sources.includes(`three@0.${REVISION_ATTENDUE}.0`), 'version absente de SOURCES.txt');
  assert.ok(sources.includes(`https://registry.npmjs.org/three/-/three-0.${REVISION_ATTENDUE}.0.tgz`), 'adresse absente de SOURCES.txt');
  assert.match(sources, /sha512-[A-Za-z0-9+/]{86}==/);
});

test('addons : tous les imports relatifs existent, et le seul import externe est « three »', () => {
  assert.ok(modules().some((f) => importsDe(f).some((i) => i.source.startsWith('.'))), 'aucun import relatif lu : analyse cassée ?');
  for (const f of modules()) {
    for (const { source } of importsDe(f)) {
      if (!source.startsWith('.')) { assert.equal(source, 'three', `${f} importe « ${source} »`); continue; }
      const cible = resolve(dirname(join(ADDONS, f)), source);
      assert.ok(cible.startsWith(ADDONS + sep), `${f} sort du dossier addons : ${source}`);
      assert.ok(existsSync(cible), `${f} importe ${source}, introuvable`);
    }
  }
});

test('addons : tout nom importé de « three » est exporté par le three.module.js vendu, en révision 187', async () => {
  const three = await import(join(THREE, 'three.module.js'));
  assert.equal(three.REVISION, REVISION_ATTENDUE);
  assert.match(lire(join(THREE, 'three.core.js')), new RegExp(`const REVISION = '${REVISION_ATTENDUE}';`));
  for (const f of modules()) {
    const noms = importsDe(f).filter((i) => i.source === 'three').flatMap((i) => i.noms);
    assert.deepEqual(noms.filter((n) => !(n in three)), [], `${f} demande des noms absents de three`);
  }
});

test('importmap : « three » et « three/addons/ » mènent aux fichiers vendus', () => {
  const imports = importmap();
  assert.equal(imports.three, '/jeu/vendor/three/three.module.js');
  assert.equal(imports['three/addons/'], '/jeu/vendor/three/addons/');
  for (const cible of Object.values(imports)) assert.ok(existsSync(join(RACINE, 'static', cible)), `${cible} introuvable`);
});
