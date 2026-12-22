// Salle habitée : apparence stable des clients, pièces mobiles, lots de dessin, disques, écrans, trajets et points de vue du labo.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S } from './helpers.mjs';
import { lisGlb } from '../../tools/assets-check.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const JEU = join(RACINE, 'static/jeux/gym-tycoon');
const THREE = await import('three');
const proche = (a, b, eps = 1e-6, texte = '') => assert.ok(Math.abs(a - b) <= eps, `${texte} ${a} ≈ ${b}`);
const noeuds = (nom) => new Set(lisGlb(join(JEU, 'assets/models', `${nom}.glb`)).doc.nodes.map((n) => n.name));

test('apparence : la même à chaque appel, dans les bornes, variée sur beaucoup de clients', async () => {
  const { lookOf, hashOf } = await S('ui/people-look.js'); const { CLIENTS, PEOPLE } = await S('ui/people-data.js'); const vus = new Set(); const hauts = new Set();
  for (let i = 0; i < 400; i += 1) {
    const a = lookOf(`p${i}`); assert.deepEqual(a, lookOf(`p${i}`)); assert.ok(CLIENTS.includes(a.id) && a.sexe === PEOPLE[a.id].sexe); vus.add(a.id); hauts.add(a.haut);
    assert.ok(a.taille >= 0.95 && a.taille <= 1.05 && a.carrure >= -0.6 && a.carrure <= 1 && a.tempo > 0.9 && a.tempo < 1.1 && a.phase >= 0 && a.phase < 1, JSON.stringify(a)); assert.ok(a.loads.swing >= 4 && a.loads.swing <= 48);
  }
  assert.equal(vus.size, CLIENTS.length, 'tous les corps servent'); assert.ok(hauts.size >= 10); assert.ok(Object.isFrozen(lookOf('p1')) && Object.isFrozen(lookOf('p1').loads)); assert.notEqual(hashOf('p1'), hashOf('p2'));
});

test('apparence : accordée au prénom du jeu, héros seulement sur demande, identifiants étranges acceptés', async () => {
  const { lookOf, sexOfName } = await S('ui/people-look.js'); const { FIRST_NAMES, SCRIPTED } = await S('data/people.js'); const { CLIENTS, HERO } = await S('ui/people-data.js');
  const libres = [...FIRST_NAMES, ...SCRIPTED.map((p) => p.name)].filter((n) => !sexOfName(n)); assert.deepEqual(libres, ['Camille', 'Alix'], 'prénom oublié dans la table');
  for (let i = 0; i < 60; i += 1) { assert.equal(lookOf(`x${i}`, { name: 'Nora' }).sexe, 'f'); assert.equal(lookOf(`x${i}`, { name: 'Malik' }).sexe, 'h'); assert.ok(CLIENTS.includes(lookOf(`x${i}`).id)); }
  assert.equal(lookOf('joueur', { model: HERO }).id, HERO); assert.ok(CLIENTS.includes(lookOf('joueur', { model: 'constructor' }).id)); for (const id of [undefined, null, '', 12, 'é🙂']) assert.ok(CLIENTS.includes(lookOf(id).id));
});

test('disques : même fonte, donc volume proportionnel au poids ; empilés sans se toucher ni sortir du manchon', async () => {
  const { plateSize, stackPlates, PLATE_KG } = await S('ui/assets-machines.js'); const volume = (kg) => { const s = plateSize(kg); return s.d ** 2 * s.e / kg; };
  for (const kg of PLATE_KG) { proche(volume(kg), volume(20), 1e-9, String(kg)); assert.ok(plateSize(kg).e > 0.012 && plateSize(kg).e < 0.06, String(kg)); } assert.deepEqual([...plateSize(20).scale], [1, 1, 1]); assert.equal(plateSize(21).kg, 20); assert.equal(plateSize(NaN).kg, 20);
  const pile = stackPlates([20, 20, 10, 5]); pile.slice(1).forEach((p, i) => assert.ok(p.x - p.e / 2 >= pile[i].x + pile[i].e / 2, 'chevauchement')); const bout = pile.at(-1); assert.ok(bout.x + bout.e / 2 < 0.445, 'dépasse du manchon'); assert.deepEqual(stackPlates([]), []);
});

test('pièces mobiles : chaque nœud de la table existe dans son modèle et reste à part de la fusion', async () => {
  const { RIGS } = await S('ui/rigs-data.js'); const { MODELS } = await S('ui/assets-data.js');
  for (const [nom, rig] of Object.entries(RIGS)) {
    const presents = noeuds(nom); const ids = [...(rig.belt ? [rig.belt.node, rig.belt.roller] : []), ...Object.entries(rig).filter(([k]) => k !== 'belt').flatMap(([, p]) => p.moves.map((m) => m[0]))];
    for (const id of new Set(ids)) { assert.ok(presents.has(id), `${nom} : ${id}`); if (nom !== 'bench') assert.ok(MODELS[nom].moving.includes(id), `${nom} : ${id} serait fusionné`); }
  }
});

const piece = (nom, ...enfants) => { const g = new THREE.Group(); g.name = nom; for (const e of enfants) g.add(e); return g; };
test('commande : set borne la course, relax rend la pose du fichier par le plus court chemin, follow suit la personne', async () => {
  const { createRig } = await S('ui/rigs.js'); const bras = [piece('bras_d'), piece('bras_g')]; const pile = piece('pile_mobile'); pile.position.y = 0.347; const cable = piece('cable'); const g = piece('pec_fly', ...bras, pile, cable); const rig = createRig(g, 'pec_fly');
  rig.set('bras', 0.5); proche(bras[0].rotation.y, 0.625); proche(bras[1].rotation.y, -0.625); proche(pile.position.y, 0.497); assert.ok(cable.scale.y < 1); rig.set('bras', 9); proche(bras[0].rotation.y, 1.25); assert.equal(rig.get('bras'), 1); rig.set('bras', NaN); rig.set('constructor', 1); proche(bras[0].rotation.y, 1.25);
  for (let i = 0; i < 400 && rig.relax(1 / 60); i += 1); assert.deepEqual([bras[0].rotation.y, pile.position.y, cable.scale.y], [0, 0.347, 1]); assert.equal(rig.relax(1 / 60), false);
  const personne = { move: 'pecs', sex: 'h', moves: { info: () => null }, part: (n) => ({ bras: 0.8, pile: 0.2 })[n] }; rig.follow(personne, 0.1, 1); proche(bras[0].rotation.y, 0.8); proche(pile.position.y, 0.547); rig.follow(personne, 0.1, 0.25); proche(bras[0].rotation.y, 0.2, 1e-6, 'prise en main progressive');
  const pedalier = piece('pedalier'); const velo = createRig(piece('bike', pedalier, piece('pedale_d'), piece('pedale_g'), piece('volant')), 'bike_upright'); velo.set('pedalier', -6); let chemin = 0; let avant = -6; const ecart = (a) => Math.abs(a - 2 * Math.PI * Math.round(a / (2 * Math.PI))); for (let i = 0; i < 400 && velo.relax(1 / 60); i += 1) { chemin += ecart(pedalier.rotation.x - avant); avant = pedalier.rotation.x; } assert.ok(chemin < 0.3, `le pédalier refait un tour entier : ${chemin}`);
  const vide = createRig(piece('rien'), 'inconnu'); vide.set('bras', 1); vide.belt(1); assert.equal(vide.relax(1), false); assert.deepEqual(vide.parts, []);
});

test('horloge : trois heures, midi et demi, heure folle', async () => {
  const { clockHands } = await S('ui/rigs-data.js'); proche(clockHands(15).heures, Math.PI / 2); proche(clockHands(12.5).minutes, Math.PI); proche(clockHands(12.5).heures, Math.PI / 12); assert.deepEqual({ ...clockHands(NaN) }, { heures: 0, minutes: 0, secondes: 0 });
});

function faussePbr() { const blanche = new THREE.MeshStandardMaterial({ name: 'metal' }); return { blanche, common: (m) => (m.userData.pbr ? { material: blanche, color: m.color } : null) }; }
const peinte = (couleur) => { const m = new THREE.MeshStandardMaterial({ color: couleur }); m.userData.pbr = true; return m; };
test('lots : teintes différentes réunies, pièces répétées, miroir retourné, mouvement et visibilité suivis, retrait propre', async () => {
  const { createBatch } = await S('ui/batch.js'); const pbr = faussePbr(); const batch = createBatch(pbr); const boite = new THREE.BoxGeometry(1, 1, 1); const scene = new THREE.Scene(); scene.add(batch.group);
  const machine = new THREE.Group(); const fixe = new THREE.Mesh(boite, peinte(0xff0000)); fixe.castShadow = true; const bras = piece('bras', new THREE.Mesh(boite, peinte(0x00ff00))); const verre = new THREE.Mesh(boite, new THREE.MeshStandardMaterial({ transparent: true })); bras.scale.x = -1; const serie = new THREE.InstancedMesh(boite, peinte(0x0000ff), 3); machine.add(fixe, bras, verre, serie); scene.add(machine);
  batch.add(machine); scene.updateMatrixWorld(); batch.update(); assert.deepEqual(batch.stats, { lots: 1, pieces: 5 }); const lot = batch.group.children.find((o) => o.name.startsWith('lot:') && o.name !== 'lot:ombre'); assert.equal(lot.instanceCount, 5); assert.equal(lot.geometry.index.count, 72, 'la boîte et sa version retournée');
  assert.equal(fixe.layers.mask, 0, 'dessinée par le lot'); assert.notEqual(verre.layers.mask, 0, 'le transparent reste à part'); const ombre = batch.group.children.find((o) => o.name === 'lot:ombre'); assert.equal(ombre.instanceCount, 1, 'seules les pièces qui portent une ombre'); assert.equal(ombre.castShadow, true); assert.equal(lot.castShadow, false);
  const couleurs = new Set(Array.from({ length: 5 }, (_, i) => lot.getColorAt(i, new THREE.Color()).getHex())); assert.equal(couleurs.size, 3);
  const x = () => Array.from({ length: 5 }, (_, i) => lot.getMatrixAt(i, new THREE.Matrix4()).elements[13]); bras.position.y = 2; scene.updateMatrixWorld(); batch.update(); assert.deepEqual(x().filter((v) => v === 2).length, 1); fixe.visible = false; batch.update(); assert.equal(Array.from({ length: 5 }, (_, i) => lot.getVisibleAt(i)).filter(Boolean).length, 4);
  batch.remove(machine); batch.update(); assert.equal(batch.group.children.length, 0, 'plus rien à dessiner'); assert.notEqual(fixe.layers.mask, 0); assert.equal(batch.has(machine), false); assert.doesNotThrow(() => { batch.remove(machine); batch.dispose(); });
});

test('écrans : une case par dalle, dans la planche, sans chevauchement ; temps et heures à la française', async () => {
  const { SCREENS, KINDS, cellOf, minutes, clockText } = await S('ui/screens-data.js'); const cases = KINDS.flatMap((k) => [0, 1].map((n) => cellOf(k, n)).filter(Boolean));
  cases.forEach((a, i) => { assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= SCREENS.width && a.y + a.h <= SCREENS.height); for (const b of cases.slice(i + 1)) assert.ok(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h, 'chevauchement'); });
  assert.equal(cellOf('constructor'), null); assert.equal(cellOf('borne', 5), null); assert.equal(minutes(754), '12:34'); assert.equal(minutes(NaN), '00:00'); assert.equal(clockText(18.5), '18 h 30'); assert.equal(clockText(18.9999), '19 h 00');
});

test('distribution : les postes existent, chaque machine est occupée, personne dans un mur ni sur le trajet d’un obstacle', async () => {
  const { CAST, COUNTS, onRoute, badgeAt } = await S('labo/cast.js'); const { MACHINES, isFree } = await S('labo/plan.js'); const { sexOfName } = await S('ui/people-look.js'); assert.equal(CAST.length, COUNTS.at(-1)); assert.equal(new Set(CAST.map((p) => p.id)).size, CAST.length);
  const premiers = CAST.slice(0, COUNTS[1]); const modeles = new Set(premiers.filter((p) => p.station).map((p) => MACHINES.find((m) => m.id === p.station)?.model)); assert.deepEqual([...modeles].sort(), [...new Set(MACHINES.map((m) => m.model))].sort());
  for (const p of CAST) { assert.ok(sexOfName(p.name) , p.name); if (p.x !== undefined) assert.ok(isFree(p.x, p.z, 0.2), `${p.name} dans un meuble`); if (!p.route) continue; for (let t = 0; t < 90; t += 0.1) { const r = onRoute(p.route, t); assert.ok(isFree(r.x, r.z, 0.2), `${p.name} à ${r.x.toFixed(2)}, ${r.z.toFixed(2)}`); } }
  const r = { speed: 1, pause: 1, points: [{ x: 0, z: 0 }, { x: 0, z: 2 }] }; assert.deepEqual([onRoute(r, 1).z, onRoute(r, 2.5).z, onRoute(r, 4).z, onRoute(r, 5.5).z], [1, 2, 1, 0]); proche(onRoute(r, 1).heading, 0); proche(Math.abs(onRoute(r, 4).heading), Math.PI); assert.equal(onRoute(r, 2.5).resting, true);
  assert.equal(badgeAt(1.5).ok, true); assert.equal(badgeAt(0.2).ok, false); assert.equal(badgeAt(8).again, 1);
});

test('règles du projet : modules de la salle habitée sans innerHTML, eval ni console.log, 400 lignes au plus', () => {
  for (const f of ['assets', 'assets-machines', 'batch', 'rigs', 'rigs-data', 'screens', 'screens-data', 'people3d', 'people-look', 'people-props', 'people-shade', 'mirror-player']) { const code = readFileSync(join(JEU, 'js/ui', `${f}.js`), 'utf8'); assert.doesNotMatch(code, /innerHTML|\beval\(|console\.log|insertAdjacentHTML/, f); assert.ok(code.split('\n').length <= 400, f); }
});
