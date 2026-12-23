// Corps du héros qui change (ui/people-shape.js, people-outfits.js, people-hair.js, people-hero.js), son ombre, la photo d'étape au miroir et
// le choix de tenue dans Style. Vrais fichiers de personnages, vrai Three.js, sans carte graphique.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';
import { readGlb, values } from '../../tools/gens-check.mjs';

const THREE = await import('three'); const JEU = resolve(dirname(fileURLToPath(import.meta.url)), '../../static/jeux/gym-tycoon'); const GENS = join(JEU, 'assets/people');
const { createShape, amounts, LOOK_PARTS, weldOf } = await S('ui/people-shape.js'); const { lookOf, freshBody, START_LOOK } = await S('sim/body.js');
const look = (m, plus = {}) => lookOf({ ...freshBody(), force: m * 100, endurance: m * 100, mobilite: m * 100, ...plus });

// Fichier .glb lu en vrais maillages Three.js.
function lire(chemin) {
  const g = readGlb(join(GENS, chemin)); const attr = (i, size, k = 1) => new THREE.BufferAttribute(Float32Array.from(values(g, i), (v) => v / k), size); const out = {};
  for (const { name, primitives: [p], extras } of g.json.meshes) {
    const b = new THREE.BufferGeometry(); b.setIndex(Array.from(values(g, p.indices))); const a = p.attributes; b.setAttribute('position', attr(a.POSITION, 3)); if (a._RANG !== undefined) { out[name] = { rank: Array.from(values(g, a._RANG)), delta: b.attributes.position.array }; continue; }
    b.setAttribute('normal', attr(a.NORMAL, 3, 127)); b.setAttribute('uv', attr(a.TEXCOORD_0, 2, 65535)); b.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(values(g, a.JOINTS_0)), 4)); b.setAttribute('skinWeight', attr(a.WEIGHTS_0, 4, 255)); b.name = name; b.userData.shapes = extras?.targetNames ?? []; out[name] = b;
  }
  return { out, g };
}
const { out: MODELE, g: brut } = lire('heros/modele.glb'); const { out: PIECES, g: brutTenues } = lire('heros-tenues/tenues.glb'); const infos = brut.json.asset.extras;
const noms = brut.json.skins[0].joints.map((i) => brut.json.nodes[i].name); const inverses = values(brut, brut.json.skins[0].inverseBindMatrices);
function squelette() { const os = noms.map((n) => { const b = new THREE.Bone(); b.name = n; return b; }); return new THREE.Skeleton(os, noms.map((_, i) => new THREE.Matrix4().fromArray(inverses.slice(i * 16, i * 16 + 16)))); }
const { restOf, createHeroBody } = await S('ui/people-hero.js'); const { outfitParts, mirrorPart, OUTFITS } = await S('ui/people-outfits.js'); const repos = restOf(squelette());
const brute = (b) => ({ index: Array.from(b.index.array), position: b.attributes.position.array, normal: b.attributes.normal.array, uv: b.attributes.uv.array, skinIndex: Float32Array.from(b.attributes.skinIndex.array), skinWeight: b.attributes.skinWeight.array });
const forme = (p) => createShape({ position: p.position, normal: p.normal, index: p.index, joints: p.skinIndex, weights: p.skinWeight, names: noms, rest: repos });
const pieces = Object.fromEntries(['torse', 'epaule', 'bras', 'manche'].map((n) => [n, brute(PIECES[n])])); const corps = brute(MODELE.corps); const modele = forme(corps);
function modeler(p, f, l) { const position = new Float32Array(p.position.length); const normal = new Float32Array(p.position.length); f.shape(l, position, normal); return { position, normal }; }
// Demi-largeur (axe 0) ou avancée (axe 2) du corps entre deux hauteurs, bras exclus.
const BRAS = noms.map((n) => /^[LR](UpperArm|Forearm|Hand|Finger)/.test(n));
function etendue(p, position, axe, y0, y1) { let m = 0; for (let i = 0; i < position.length / 3; i += 1) { if (position[i * 3 + 1] < y0 || position[i * 3 + 1] > y1) continue; let b = 0; for (let k = 0; k < 4; k += 1) if (BRAS[p.skinIndex[i * 4 + k]]) b += p.skinWeight[i * 4 + k]; if (b < 0.2) m = Math.max(m, axe ? -position[i * 3 + axe] : Math.abs(position[i * 3])); } return m; }

test('au départ : la personne d’aujourd’hui, au tiers de millimètre près', () => {
  // Points relevés dans le corps livré avant ce chantier : [rang, x, y, z].
  const AVANT = [[60, -0.0099, 1.5331, -0.0891], [337, -0.0959, 1.7124, 0.0035], [614, 0.0496, 1.6211, -0.1142], [891, 0.043, 1.6981, -0.102], [1168, -0.0102, 1.6367, -0.1284], [1445, 0.1046, 0.8872, -0.2037], [1722, 0.0375, 1.5508, 0.0798], [1999, -0.311, 1.3893, -0.0345], [2276, 0.6674, 0.9029, -0.1135], [2553, 0.5508, 1.0488, -0.0793], [2830, -0.6424, 0.9256, -0.0716], [3107, -0.6481, 0.9575, -0.1309], [3384, 0, 0.8157, -0.1388], [3661, -0.1027, 0.0006, -0.0861], [3938, 0, 1.0396, 0.1378]];
  const { position } = modeler(corps, modele, START_LOOK); for (const [i, ...p] of AVANT) assert.ok(Math.hypot(...p.map((v, k) => v - position[i * 3 + k])) < 3.3e-4, `point ${i}`); assert.deepEqual([START_LOOK.tenue, START_LOOK.coupe], ['sweat', 'origine']);
});

test('silhouette continue : un petit pas bouge peu, la taille s’affine et le dos s’élargit sans jamais revenir en arrière', () => {
  let avant = null; let ventre = 9; let depart = 0; let epaules = 0; const debout = outfitParts('debardeur', pieces, { names: noms, rest: repos }); const f = forme(debout); let rapport = 0;
  for (let m = 5; m <= 100; m += 2.5) {
    const { position } = modeler(debout, f, look(m)); if (avant && m > 12) { let pas = 0; for (let i = 0; i < position.length; i += 3) pas = Math.max(pas, Math.hypot(position[i] - avant[i], position[i + 1] - avant[i + 1], position[i + 2] - avant[i + 2])); assert.ok(pas < 0.012, `à ${m} : ${(pas * 1000).toFixed(1)} mm d’un coup`); }
    const v = etendue(debout, position, 2, 1.0, 1.12); assert.ok(v <= ventre + 1e-6, `ventre à ${m}`); ventre = v; depart ||= v; const taille = etendue(debout, position, 0, 1.08, 1.16); const dos = etendue(debout, position, 0, 1.30, 1.40); assert.ok(dos / taille >= rapport - 1e-6, `carrure à ${m}`); rapport = dos / taille; epaules = Math.max(epaules, dos); avant = position;
  }
  assert.ok(rapport > 1.15 && rapport < 1.6, `un athlète, pas un culturiste : ${rapport.toFixed(2)}`); assert.ok(depart - ventre > 0.1, `${((depart - ventre) * 100).toFixed(1)} cm de profil`);
  for (const part of LOOK_PARTS) { const a = amounts({ [part]: 1 }); const z = amounts({}); assert.ok(Object.keys(a).some((k) => a[k] !== z[k]), part); } assert.deepEqual(amounts({ ventre: 7 }), amounts({ ventre: 1 }), 'borné');
});

test('rien ne craque : points confondus toujours ensemble, aucun triangle retourné, normales unitaires', () => {
  const liste = [['corps', corps], ...OUTFITS.map((id) => [id, outfitParts(id, pieces, { names: noms, rest: repos })])];
  for (const [nom, p] of liste) for (const m of [5, 16, 40, 65]) {
    const { position, normal } = modeler(p, forme(p), look(m)); const soude = weldOf(p.position); let ecart = 0; soude.forEach((j, i) => { for (let k = 0; k < 3; k += 1) ecart = Math.max(ecart, Math.abs(position[i * 3 + k] - position[j * 3 + k])); }); assert.ok(ecart < 0.0025, `${nom} à ${m} : couture ouverte de ${(ecart * 1000).toFixed(1)} mm`);
    let retournes = 0; const [a, b, c, u, v] = Array.from({ length: 5 }, () => new THREE.Vector3()); const face = (t, i, o) => { a.fromArray(t, p.index[i] * 3); b.fromArray(t, p.index[i + 1] * 3); c.fromArray(t, p.index[i + 2] * 3); return o.subVectors(b, a).cross(c.sub(a)); }; for (let i = 0; i < p.index.length; i += 3) { face(p.position, i, u); face(position, i, v); if (u.lengthSq() > 1e-10 && u.dot(v) < 0) retournes += 1; } assert.ok(retournes / (p.index.length / 3) < 0.004, `${nom} à ${m} : ${retournes} triangles retournés`);
    for (let i = 0; i < normal.length; i += 3) assert.ok(Math.abs(Math.hypot(normal[i], normal[i + 1], normal[i + 2]) - 1) < 1e-4);
  }
});

test('tenues : deux côtés symétriques, le tissu passe par-dessus le pantalon à chaque étape', () => {
  const b = pieces.bras; const g = mirrorPart(b, noms); assert.equal(g.position[0], -b.position[0]); assert.equal(noms[g.skinIndex[0]], noms[b.skinIndex[0]].replace(/^R/, 'L')); assert.deepEqual([g.index[1], g.index[2]], [b.index[2], b.index[1]]); assert.deepEqual(OUTFITS, ['tshirt', 'debardeur']);
  const sous = infos.sans_haut * 3; assert.ok(sous > 9000 && sous < corps.index.length);
  for (const id of OUTFITS) { const p = outfitParts(id, pieces, { names: noms, rest: repos }); const f = forme(p); for (const m of [9, 20, 65]) {
    const tissu = modeler(p, f, look(m)).position; const nu = modeler(corps, modele, look(m)).position; const jambes = [...new Set(corps.index.slice(0, sous))].filter((i) => nu[i * 3 + 1] > 1.0 && nu[i * 3 + 1] < 1.1 && corps.uv[i * 2] > 0.5); let dehors = 0;
    for (const i of jambes) { const a = Math.atan2(nu[i * 3], nu[i * 3 + 2]); const r = Math.hypot(nu[i * 3], nu[i * 3 + 2]); let plus = 0; for (let j = 0; j < tissu.length / 3; j += 1) { const e = Math.atan2(tissu[j * 3], tissu[j * 3 + 2]) - a; const d = Math.hypot(tissu[j * 3], tissu[j * 3 + 2]); if (d < 0.35 && Math.abs(tissu[j * 3 + 1] - nu[i * 3 + 1]) < 0.05 && Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) < 0.35) plus = Math.max(plus, d); } if (plus && r > plus + 0.002) dehors += 1; } assert.ok(jambes.length > 10); assert.equal(dehors, 0, `${id} à ${m} : le pantalon perce`);
  } }
});

// Un corps de héros complet, avec une garde-robe factice.
function heros({ echec = false } = {}) {
  const skeleton = squelette(); const parent = new THREE.Group(); parent.add(...skeleton.bones); const parts = {}; for (const n of ['corps', 'corps-leger', 'cheveux']) { const g = MODELE[n].clone(); g.setAttribute('paupiere', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4), 4)); const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial()); m.bind(skeleton, new THREE.Matrix4()); parent.add(m); parts[n] = m; }
  const maps = { color: new THREE.Texture(), normal: new THREE.Texture(), orm: new THREE.Texture() }; const peinte = new THREE.Texture(); const n = { charges: 0 }; const skin = parts.corps.material; skin.map = new THREE.Texture();
  const wardrobe = { load: () => { n.charges += 1; return echec ? Promise.reject(new Error('404')) : Promise.resolve({ pieces, maps, info: brutTenues.json.asset.extras }); }, cut: (id) => (echec ? Promise.reject(new Error('404')) : Promise.resolve({ map: peinte, move: PIECES[`coupe-${id}`] })) };
  return { h: createHeroBody({ parts, skeleton, info: infos, wardrobe, skin }), parts, n, maps, peinte, skin };
}

test('habiller : le sweat laisse la place à la tenue, l’image et le volume des cheveux suivent la coupe, et tout revient', async () => {
  const { h, parts, n, maps, peinte, skin } = heros(); const origine = skin.map; assert.equal(parts.haut.visible, false); assert.equal(n.charges, 0, 'au départ, rien de plus à charger'); const dits = []; h.watch((s) => dits.push(s));
  await h.wear(look(8)); assert.equal(n.charges, 1, 'premier palier : les tenues arrivent d’avance'); assert.equal(parts.haut.visible, false); assert.ok(dits.includes(true));
  await h.wear(look(16)); assert.deepEqual([h.worn, parts.haut.visible, parts.corps.geometry.drawRange.count], ['tshirt', true, h.under]); assert.equal(parts.haut.material.map, maps.color); assert.ok(parts.haut.geometry.attributes.paupiere && parts.haut.geometry.morphAttributes.position.length === 1, 'même programme de rendu qu’un client au loin');
  const tempes = () => { const a = parts.corps.geometry.attributes.position.array; let m = 0; for (let i = 0; i < a.length; i += 3) if (a[i + 1] > 1.69 && a[i + 1] < 1.75) m = Math.max(m, Math.abs(a[i])); return m; }; const large = tempes(); await h.wear(look(30, { coupe: 'courte' })); assert.equal(skin.map, peinte); assert.equal(parts.cheveux.visible, false); assert.ok(tempes() < large - 0.003, 'les côtés rentrent'); await h.wear(look(30, { coupe: 'degrade', tenue: 'debardeur' })); assert.equal(h.worn, 'debardeur'); assert.ok(parts.cheveux.visible && parts.cheveux.geometry.index.count < MODELE.cheveux.index.count);
  await h.wear(look(30, { tenue: 'sweat' })); assert.deepEqual([h.worn, parts.haut.visible, skin.map === origine, parts.cheveux.geometry.index.count], [null, false, true, MODELE.cheveux.index.count]); assert.ok(h.wide.bras < infos.ecart.bras); h.dispose();
});
test('habiller : deux demandes de suite, la dernière gagne ; fichiers absents, il garde son sweat et sa coupe', async () => {
  const a = heros(); const un = a.h.wear(look(30, { tenue: 'debardeur' })); const deux = a.h.wear(look(30, { tenue: 'sweat' })); await Promise.all([un, deux]); assert.equal(a.h.worn, null); a.h.dispose(); const b = heros({ echec: true }); await b.h.wear(look(30, { coupe: 'courte' })); assert.deepEqual([b.h.worn, b.parts.haut.visible, b.parts.cheveux.visible], [null, false, true]); b.h.dispose();
});

test('ombre du joueur : son corps léger, dans les cartes d’ombre seulement ; outil en main, sans le bras droit', async () => {
  const { createHeroShadow, armLast } = await S('ui/hero-shadow.js'); const { h, parts } = heros(); const person = { userData: { ready: Promise.resolve(), person: { parts, hero: h } } }; const total = parts['corps-leger'].geometry.index.count; const o = createHeroShadow(person); await Promise.resolve(); await Promise.resolve(); const g = o.mesh.geometry; assert.equal(o.mesh, parts['corps-leger']); assert.deepEqual([o.mesh.layers.mask, o.mesh.castShadow, o.mesh.visible], [1, true, true]);
  o.mesh.onBeforeRender(); assert.equal(g.drawRange.count, -1, 'invisible à l’écran'); o.mesh.onBeforeShadow(); assert.equal(g.drawRange.count, total); o.update(true); o.mesh.onBeforeShadow(); assert.ok(g.drawRange.count < total && g.drawRange.count > total * 0.7); const lu = armLast(g.index.array, g.attributes.skinIndex, g.attributes.skinWeight, noms); assert.equal(lu.index.length, total); o.dispose(); h.dispose();
});

test('poids : les tenues ne se chargent pas au départ, et tiendraient quand même sous la limite', async () => {
  const taille = (d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).reduce((s, e) => s + statSync(join(e.parentPath, e.name)).size, 0); const { startFiles } = await S('ui/assets-start.js'); const { createState } = await S('sim/state.js'); assert.deepEqual([...startFiles(createState({ seed: 1 })).people], ['heros']); assert.ok(taille(join(GENS, 'heros-tenues')) < 220 * 1024); assert.ok(taille(join(GENS, 'heros')) < 640 * 1024, 'plus léger que ses anciens stades');
});

test('photo d’étape : proposée devant la glace seulement, prise une fois, une phrase loin du miroir', async () => {
  const env = installFakeDocument(); try {
    const { createHeroSteps } = await S('ui/herosteps.js'); const { HERO_PHOTO_TEXT } = await S('data/hero-text.js'); const vus = []; const dits = []; const ouvertures = []; const pas = { palier: 2, id: 'photo_2', title: 'Tu te tiens plus droit', before: START_LOOK, now: look(10) }; const muet = console.error; console.error = () => {};
    const game = { state: { day: 6, clubName: 'Zen', hero: { name: 'Léa' } }, photoStep: () => (vus.includes('photo_2') ? null : pas), markSeen: (id) => vus.push(id), renov: () => ({ zones: [{ id: 'sheet_mirror', percent: drap }] }) }; let drap = 0;
    const s = createHeroSteps({ game, renderer: { glass: { x0: 5, x1: 10, y0: 0.5, y1: 2.4, z: 10 }, stage: {} }, hud: { flash: (t) => dits.push(t) }, still: () => true, root: env.doc.createElement('div'), onOpen: () => ouvertures.push('ouvre'), onClose: () => ouvertures.push('ferme') });
    const devant = { eye: { x: 7, y: 1.65, z: 8.4 }, dir: { x: 0, y: 0, z: 1 } }; const dos = { ...devant, dir: { x: 0, y: 0, z: -1 } }; const image = (sight, dt = 0.5) => s.frame(dt, { playing: true, sight, idle: true });
    image(devant); assert.equal(s.prompt(null), null, 'miroir encore sous son drap'); drap = 100; image(dos); assert.equal(s.prompt(null), null, 'dos au miroir'); for (let i = 0; i < 30; i += 1) image(dos); assert.deepEqual(dits, [HERO_PHOTO_TEXT.hint], 'dite une fois'); image({ ...devant, eye: { x: 7, y: 1.65, z: 5 } }); assert.equal(s.prompt(null), null, 'trop loin');
    image(devant); assert.deepEqual(s.prompt(null), { text: HERO_PHOTO_TEXT.prompt }); assert.equal(s.prompt({ kind: 'item', id: 'i1' }), null, 'une machine visée garde son invite'); assert.equal(s.begin({ kind: 'item', id: 'i1' }), false); assert.equal(s.begin(null), true); assert.deepEqual([vus, ouvertures, s.isOpen], [['photo_2'], ['ouvre'], true]); image(devant); assert.equal(s.prompt(null), null); await new Promise((ok) => { setTimeout(ok, 5); }); s.close(); assert.deepEqual(ouvertures, ['ouvre', 'ferme']); assert.equal(s.begin(null), false); s.dispose(); console.error = muet;
  } finally { env.restore(); }
});

test('Style : tenue et coupe ouvertes par l’entraînement ; ce qui ne l’est pas se voit et le dit ; un choix part tout de suite', async () => {
  const env = installFakeDocument(); try {
    const { createStyle } = await S('ui/pc/apps/style.js'); const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); const actions = []; const dessin = () => createStyle({ game: g, say: (r, a) => { actions.push([a, r.ok]); return r; }, stepApp: () => null }).draw().flatMap((e) => e?.querySelectorAll?.('button') ?? []).filter((b) => b.className === 'pc-look'); const de = (l, nom) => l.find((b) => b.textContent.startsWith(nom));
    let l = dessin(); assert.equal(l.length, 7); assert.ok(de(l, 'Débardeur').hasAttribute('disabled')); assert.match(de(l, 'Débardeur').textContent, /S’ouvre avec l’entraînement/); assert.equal(de(l, 'Suivre mes progrès').getAttribute('aria-pressed'), 'true');
    g.devProgress({ force: 25, endurance: 25, mobilite: 25 }); l = dessin(); assert.equal(de(l, 'Débardeur').hasAttribute('disabled'), false); for (const f of de(l, 'Débardeur').listeners.click ?? []) f({ detail: 1 }); for (const f of de(dessin(), 'Dégradé').listeners.click ?? []) f({ detail: 1 }); assert.deepEqual(actions, [['chooseStyle', true], ['chooseStyle', true]]); assert.deepEqual([g.body().look.tenue, g.body().look.coupe], ['debardeur', 'degrade']);
  } finally { env.restore(); }
});

test('mots : ni chiffre du corps, ni moquerie, ni avant dévalorisé', () => {
  const textes = readFileSync(join(JEU, 'js/data/hero-text.js'), 'utf8').split('\n').filter((l) => !l.startsWith('//')).join('\n'); assert.doesNotMatch(textes, /\d|\bkg\b|\bcm\b|poids|tour de|gros|gras|moche|maigre|mince|laid|honte|regarde-toi avant/i);
});
