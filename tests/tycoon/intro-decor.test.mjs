// Décor de l'intro et de la première nuit (contrat docs/jeux/J3B-HISTOIRE.md, H13, H20 à H25, H28, encadré « Décisions prises » pour H14) : bonnet,
// immeubles de notre côté, fenêtre de Marc, treuil, carnet, salle de nuit, nuit gardée, tas de draps, deux garçons sans visage. Three.js sous Node.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { S } from './helpers.mjs';
import { readGlb, values } from '../../tools/gens-check.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..'); const JEU = join(RACINE, 'static/jeux/gym-tycoon'); const THREE = await import('three'); const plan = async () => (await S('game.js')).Game.fresh().plan(); const DT = 1 / 60;
const reseau = globalThis.fetch; globalThis.fetch = async (q, o) => (String(q).startsWith('file:') ? new Response(readFileSync(fileURLToPath(String(q)))) : reseau(q, o)); test.after(() => { globalThis.fetch = reseau; });
const pose = []; const crayon = new Proxy({ measureText: (x) => ({ width: String(x).length * Number(/(\d+)px/.exec(crayon.font)?.[1] ?? 10) * 0.62 }), fillText: (x) => { pose.push([x, crayon.font]); }, font: '' }, { get: (o, k) => o[k] ?? (() => ({ addColorStop() {} })), set: (o, k, v) => { if (k === 'font') o.font = v; return true; } });
const toile = (t) => { const avant = globalThis.document; globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => crayon }) }; t.after(() => { if (avant === undefined) delete globalThis.document; else globalThis.document = avant; }); };
const fauxPbr = () => ({ get: (name, o = {}) => new THREE.MeshStandardMaterial({ name, color: o.color ?? 0xffffff }), common: () => null });
// La vraie rue, sans ses images : de quoi y découper des morceaux.
async function rue() {
  const { loadShapes } = await S('ui/street-load.js'); const { head, geometries } = await loadShapes(`${pathToFileURL(join(JEU, 'assets/rue')).href}/`); const group = new THREE.Group(); for (const [n, g] of Object.entries(geometries)) { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); m.name = `rue-${n}`; group.add(m); }
  return { group, track: (o) => o, solid: new THREE.ShaderMaterial(), leaves: new THREE.ShaderMaterial(), shared: {}, ground: -0.02, lamps: head.lampes };
}

test('bonnet : 600 triangles au plus, posé à plat, la taille d’un vrai ; le même dans la rue et dans la salle', async (t) => {
  toile(t); const { capGeometry, createIndoorCap, createStreetCap } = await S('ui/intro/cap.js'); const g = capGeometry(); assert.ok(g.index.count / 3 <= 600, `${g.index.count / 3} triangles`); g.computeBoundingBox(); const { min, max } = g.boundingBox; assert.ok(min.y >= 0 && max.y > 0.04 && max.y < 0.1); assert.ok(max.x - min.x > 0.2 && max.x - min.x < 0.27 && max.z - min.z > 0.2 && max.z - min.z < 0.3); assert.ok([...g.attributes.normal.array].every(Number.isFinite));
  const dedans = createIndoorCap().mesh.geometry; assert.deepEqual([...dedans.attributes.position.array], [...g.attributes.position.array]); const { sceneAt } = await S('fp/intro.js'); const c = createStreetCap({ track: (o) => o, shared: {}, lamps: [[0, 4, 2]], ground: -0.02 }); c.place(sceneAt(33).cap); assert.equal(c.mesh.visible, true); const haut = c.mesh.scale.y; c.place(sceneAt(37).cap); assert.ok(c.mesh.scale.y < haut * 0.7, 'écrasé'); assert.ok(c.spot.visible); c.place(sceneAt(50).cap); assert.ok(!c.mesh.visible && !c.spot.visible);
});

test('notre côté de la rue : rien devant la vitrine, rien sur le trottoir, sans fichier de plus', async () => {
  const { createOurSide } = await S('ui/intro/our-side.js'); const parts = await rue(); const { group, triangles } = createOurSide(parts); assert.equal(group.visible, false, 'caché tant que l’intro ne joue pas'); assert.ok(triangles > 5000 && triangles < 16000, `${triangles}`); group.updateMatrixWorld(true); const v = new THREE.Vector3();
  let bas = 0; for (const m of group.children) { const p = m.geometry.attributes.position; for (const i of m.geometry.index.array) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (Math.abs(v.x) < 5.9 && v.y < 3.3) bas += 1; assert.ok(v.z < (v.y < 2.2 ? 0.65 : 1.6), `avance de ${v.z.toFixed(2)} m à ${v.y.toFixed(2)} m de haut`); } assert.equal(p, parts.group.getObjectByName(m.name.replace('notre-', '')).geometry.attributes.position, 'mêmes sommets en mémoire'); } assert.equal(bas, 0, 'la salle n’est pas bouchée');
});

test('fenêtre de Marc : une seule vitre, au premier étage d’en face, allumée une seconde après le courant ; éteinte le lendemain', async (t) => {
  toile(t); const { createStoryProps } = await S('ui/story-props.js'); const parts = await rue(); const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); const batch = { add() {}, remove() {} }; const story = createStoryProps(new THREE.Group(), { stage: { pbr: fauxPbr(), batch }, room: { streetOk: true, street: { parts } } }); story.prepare(); const w = story.window; assert.ok(w); assert.equal(w.visible, false); const b = new THREE.Box3(); const v = new THREE.Vector3(); for (const i of w.geometry.index.array) b.expandByPoint(v.fromBufferAttribute(w.geometry.attributes.position, i)); assert.equal(w.geometry.index.count / 3, 2, 'deux triangles');
  assert.ok(b.min.x + 6 > 3.4 && b.max.x + 6 < 4.9 && b.min.y > 3.9 && b.max.y < 6.7 && b.min.z > 11.9, 'à la place relevée dans le contrat'); const passe = (s) => { for (let i = 0; i < s * 60; i += 1) story.update(g.state, DT); }; passe(3); assert.equal(w.visible, false); g.interact('curtain'); g.interact('breaker'); passe(0.8); assert.equal(w.visible, false, 'pas tout de suite'); passe(0.4); assert.equal(w.visible, true); story.setView('plan'); assert.equal(w.visible, false);
  const { streetLight } = await S('ui/street-time.js'); const id = w.geometry.attributes.mat.getW(w.geometry.index.array[0]) / 255; assert.ok(id > streetLight(20).lit, 'la rue la laisse éteinte'); const repris = createStoryProps(new THREE.Group(), { stage: { pbr: fauxPbr(), batch }, room: { streetOk: true, street: { parts } } }); repris.update(g.state, DT); assert.equal(repris.window.visible, true, 'partie rechargée : allumée tout de suite'); story.dispose();
});

test('carnet et bonnet : dans leur boîte de visée ; le bonnet caché tant qu’on ne le demande pas', async (t) => {
  toile(t); const { createStoryProps } = await S('ui/story-props.js'); const { CAP, NOTEBOOK } = await S('sim/plan.js'); const world = new THREE.Group(); const story = createStoryProps(world, { stage: { pbr: fauxPbr(), batch: { add() {}, remove() {} } }, room: { streetOk: false } }); world.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(world.getObjectByName('carnet')); const tol = 0.02; assert.ok(b.min.x > NOTEBOOK.x0 - tol && b.max.x < NOTEBOOK.x1 + tol && -b.max.z > NOTEBOOK.z0 - 0.05 && -b.min.z < NOTEBOOK.z1 + tol, 'posé à sa place'); assert.ok(b.min.y >= NOTEBOOK.y0 - 0.001 && b.max.y < NOTEBOOK.y1);
  const c = world.getObjectByName('bonnet-revenu'); assert.equal(c.visible, false); story.cap(true); assert.equal(c.visible, true); const k = new THREE.Box3().setFromObject(c); assert.ok(Math.hypot((k.min.x + k.max.x) / 2 - CAP.x, -(k.min.z + k.max.z) / 2 - CAP.z) < CAP.r); story.cap(false); assert.equal(c.visible, false); assert.equal(story.window, null, 'sans la rue, pas de fenêtre'); story.dispose(); assert.equal(world.children.length, 0);
});

test('treuil : à la place de la commande, aucun bouton ; sa manivelle tourne avec le rideau', async () => {
  const { WINCH, buildCurtainReal } = await S('ui/furniture.js'); const { HOTSPOTS } = await S('data/hotspots.js'); const { facadePiers } = await S('fp/layout.js'); const p = await plan(); const g = buildCurtainReal(fauxPbr(), p); g.updateMatrixWorld(true); const c = HOTSPOTS.curtain; const pilier = facadePiers(p).find((x) => c.x > x.x0 && c.x < x.x1); const m = g.getObjectByName('manivelle'); assert.ok(Math.abs(m.position.x - c.x) < 1e-9 && Math.abs(m.position.y - c.y) < 1e-9);
  for (let k = 0; k <= 8; k += 1) { m.rotation.z = (k / 8) * Math.PI * 2; g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(g); assert.ok(b.min.x > pilier.x0 && b.max.x < pilier.x1, 'elle tourne devant son pilier'); assert.ok(-b.min.z < 0.22, 'elle ne barre pas le passage'); } assert.ok(WINCH.turns >= 3); const noms = []; g.traverse((o) => { if (o.isMesh) noms.push(o.material.name); }); assert.ok(!noms.includes('metal-peint.jaune'));
});

async function salle(t) {
  toile(t); const { buildRoom } = await S('ui/room.js'); const { createBatch } = await S('ui/batch.js'); const p = await plan(); const scene = new THREE.Scene(); const world = new THREE.Group(); scene.add(world); const pbr = fauxPbr(); const renderer = { toneMappingExposure: 1, capabilities: { getMaxAnisotropy: () => 1 } }; const room = buildRoom(world, p, { renderer, scene, pbr, batch: createBatch(pbr), quality: 'moyen', onError() {} }); const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); const avance = (s) => { for (let i = 0; i < s * 60; i += 1) room.update(g.state, DT); }; const lampes = () => { let [n, o] = [0, 0]; scene.traverse((x) => { if (x.isLight) { n += 1; if (x.castShadow) o += 1; } }); return [n, o]; };
  return { room, g, avance, lampes, renderer, scene, world };
}

test('première nuit : la lampe du jour devient le lampadaire ; ciel, crasse et horloges ; porte ouverte sans courant ; aucune lampe de plus', async (t) => {
  const { ROOM_NIGHT } = await S('ui/room-night.js'); const { room, g, avance, lampes, renderer, world } = await salle(t); const avant = lampes(); const { sun } = room.lights; avance(0.1); assert.equal(room.night, true); assert.equal(room.sky, 20); assert.equal(room.hour, 17.5); assert.equal(room.clock, 18.2, 'l’horloge du mur est arrêtée à 18 h 12'); assert.ok(Math.abs(sun.position.y - 3.3) < 1e-9); assert.equal(sun.color.getHex(), 0xffb87c); assert.equal(sun.intensity, ROOM_NIGHT.lamp); assert.equal(renderer.toneMappingExposure, ROOM_NIGHT.exposure);
  const [gauche, droite] = world.getObjectByName('vantaux').children; assert.ok(gauche.position.x < -0.9 && droite.position.x > 0.9, 'dès la première image'); g.state.quests.flags.hours = true; avance(2); assert.equal(room.clock, 18.2, 'horaires déjà posés (partie d’avant) : rien ne bouge'); g.interact('curtain'); g.interact('breaker'); avance(3); assert.equal(room.night, true); assert.ok(Math.abs(renderer.toneMappingExposure - 1) < 0.01, 'néons allumés : l’œil revient à la normale'); assert.ok(gauche.position.x > -0.01, 'le courant revient : la porte se referme'); assert.deepEqual(lampes(), avant); assert.equal(room.street.mesh.getObjectByName('passants')?.visible ?? false, false);
});

test('nuit gardée puis relâchée : elle tient après Q01, le jour revient d’un coup ; sans elle, en deux secondes', async (t) => {
  const finit = (g) => { g.interact('curtain'); g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); g.devCleanAll(); }; const a = await salle(t); a.avance(0.1); a.room.holdNight(true); finit(a.g); a.avance(2); assert.deepEqual([a.room.night, a.room.sky], [true, 20]); a.room.holdNight(false); a.room.update(a.g.state, DT); assert.deepEqual([a.room.night, a.room.sky], [false, 17.5]); assert.ok(Math.abs(a.room.lights.sun.position.y - 7) < 1e-9 && a.room.lights.sun.intensity > 1); assert.notEqual(a.room.lights.sun.color.getHex(), 0xffb87c);
  const b = await salle(t); b.avance(0.1); finit(b.g); b.avance(0.5); assert.equal(b.room.night, false); assert.ok(b.room.sky < 20 && b.room.sky > 18); b.avance(2); assert.equal(b.room.sky, 17.5);
});

test('intro : la salle prend ses réglages, garde le rideau demandé, puis revient à la partie ; revue plus tard, elle dort', async (t) => {
  const { ROOM_ASLEEP, ROOM_NIGHT } = await S('ui/room-night.js'); const { room, g, avance, lampes } = await salle(t); const n = lampes(); avance(0.1); room.setScene(ROOM_NIGHT, 1.1); avance(1); assert.ok(Math.abs(room.shutter.open - 1.1) < 0.01); room.setScene(null); room.update(g.state, DT); assert.equal(room.shutter.open, 0, 'rendue d’un coup'); g.interact('curtain'); g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); g.devCleanAll(); g.state.day = 3; g.state.t = 66000; avance(8); const jour = [room.sky, room.lights.sun.intensity, room.power]; room.setScene(ROOM_ASLEEP, 1.1); avance(0.1); assert.deepEqual([room.power, room.sky, room.night], [0, 20, true], 'éteinte et de nuit');
  room.setScene(null); avance(0.1); assert.deepEqual([room.sky, room.lights.sun.intensity, room.power], jour, 'rendue telle quelle, sans battement de néon'); assert.deepEqual(lampes(), n);
});

test('enseigne : un nom de 28 lettres s’écrit en entier, plus petit ; un nom court ne change pas', async (t) => {
  toile(t); const { buildSign } = await S('ui/room-facade.js'); const s = buildSign(new THREE.Group(), new THREE.Group(), { pbr: fauxPbr(), plan: await plan() }); const taille = (nom) => { pose.length = 0; s.paint(nom, '#112233'); const [x, f] = pose.at(-1); return [x, Number(/(\d+)px/.exec(f)[1])]; }; assert.deepEqual(taille('Les Forges'), ['LES FORGES', 92]); const long = 'Atelier de force des Forgess'; assert.equal([...long].length, 28); const [ecrit, px] = taille(long); assert.equal(ecrit, long.toUpperCase()); assert.ok(px < 70 && px >= 40);
});

test('lendemain : les tas de draps disparaissent, un drap encore en place reste', async () => {
  const avant = globalThis.document; globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) }, { get: (o, k) => o[k] ?? (() => ({ addColorStop() {} })), set: () => true }) }) };
  try { const { createRoomDrapes } = await S('ui/room-drapes.js'); const { createDust } = await S('ui/cloth/dust.js'); const w = new THREE.Group(); const d = createRoomDrapes(w, await plan(), { camera: new THREE.PerspectiveCamera(), dust: createDust(w), still: () => true }); await d.create(['sheet_counter', 'sheet_kiosk']); d.handle('sheet_kiosk').finish(); assert.equal(d.size, 2); d.clear(); assert.deepEqual(d.ids(), ['sheet_counter']); d.dispose(); } finally { if (avant === undefined) delete globalThis.document; else globalThis.document = avant; }
});

test('les deux garçons : des corps déjà comptés dans le poids du jeu ; le cadre s’arrête bien sous leur menton', async () => {
  const { CAST } = await S('ui/intro/silhouettes.js'); const passants = (await S('ui/street-people.js')).CAST.map((c) => c.model); const { CHINS } = await S('fp/intro.js'); assert.equal(CAST.length, 2); CAST.forEach((c, i) => {
    assert.ok(passants.includes(c.body), `${c.body} : aucun fichier de plus`); const g = readGlb(join(JEU, 'assets/people', c.body, 'modele.glb')); const a = g.json.meshes.find((m) => m.name === 'corps').primitives[0].attributes; const [p, os, w] = [a.POSITION, a.JOINTS_0, a.WEIGHTS_0].map((k) => values(g, k)); const noms = g.json.skins[0].joints.map((k) => g.json.nodes[k].name); let menton = 9; for (let v = 0; v < p.length / 3; v += 1) { let tete = 0; for (let k = 0; k < 4; k += 1) if (/^Head|Eye$/.test(noms[os[v * 4 + k]])) tete += w[v * 4 + k]; if (tete > 200 && p[v * 3 + 2] < -0.04) menton = Math.min(menton, p[v * 3 + 1]); } assert.ok(CHINS[i] < menton * c.look.taille - 0.03, `menton à ${(menton * c.look.taille).toFixed(2)} m, cadre à ${CHINS[i]} m`);
  });
  const haut = CAST.map((c) => c.look.haut); assert.notEqual(haut[0], haut[1]); assert.notEqual(CAST[0].look.taille, CAST[1].look.taille); const code = readFileSync(join(JEU, 'js/ui/intro/silhouettes.js'), 'utf8'); assert.match(code, /skin \* head/, 'la peau du visage est remplacée'); assert.doesNotMatch(code, /teintPeau|peau:/);
});

test('poids : l’intro n’ajoute que du code ; tout tient sous 14,98 Mo', async (t) => {
  const { CAST } = await S('ui/intro/silhouettes.js'); const { startFiles } = await S('ui/assets-start.js'); const { createState } = await S('sim/state.js'); const { BODIES } = await S('data/bodies.js'); const passants = (await S('ui/street-people.js')).CAST; const poids = (c) => (statSync(c).isDirectory() ? readdirSync(c).reduce((s, f) => s + poids(join(c, f)), 0) : statSync(c).size); const A = join(JEU, 'assets'); const f = startFiles(createState({ seed: 1 }));
  const corps = new Set([...f.people, BODIES.marc, ...passants.map((c) => c.model), ...CAST.map((c) => c.body)]); const total = ['js/data', 'js/fp', 'js/sim', 'js/ui', 'js/game.js', 'index.html', 'tycoon.css', 'assets/env', 'assets/rue', 'assets/people/animations.glb', 'assets/people/mouvements.json'].reduce((s, x) => s + poids(join(JEU, x)), 0) + poids(join(RACINE, 'static/jeu/vendor/three')) + f.models.reduce((s, m) => s + poids(join(A, 'models', `${m}.glb`)), 0) + f.surfaces.reduce((s, m) => s + poids(join(A, 'textures', m)), 0) + [...corps].reduce((s, p) => s + poids(join(A, 'people', p)), 0); t.diagnostic(`${(total / 1048576).toFixed(3)} Mo, ${corps.size} corps`); assert.equal(corps.size, 4); assert.ok(total / 1048576 <= 14.98, `${(total / 1048576).toFixed(2)} Mo`);
});

test('« le bonnet file sous une voiture » : il descend le trottoir, reste sur la chaussée et finit sous la caisse d’une vraie voiture garée', async () => {
  const { sceneAt } = await S('fp/intro.js'); const { group, ground } = await rue(); const g = group.getObjectByName('rue-fixe').geometry; const p = g.attributes.position; const ix = g.index.array;
  // Hauteurs (m) de tout ce qui se trouve à la verticale d'un point de la rue.
  const dessus = (x, z) => { const out = []; for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]]; const [x1, z1, x2, z2, x3, z3] = [a, b, c].flatMap((k) => [p.getX(k), p.getZ(k)]); const d = (z2 - z3) * (x1 - x3) + (x3 - x2) * (z1 - z3); if (Math.abs(d) < 1e-9) continue; const u = ((z2 - z3) * (x - x3) + (x3 - x2) * (z - z3)) / d; const v = ((z3 - z1) * (x - x3) + (x1 - x3) * (z - z3)) / d; if (u >= 0 && v >= 0 && u + v <= 1) out.push(u * p.getY(a) + v * p.getY(b) + (1 - u - v) * p.getY(c)); } return out; };
  const sol = (x, z) => Math.max(...dessus(x, z).filter((y) => y < 0.05)); let fin = null;
  for (let t = 40.9; t < 43.4; t += 0.1) { const { cap } = sceneAt(t); if (!cap.shown) continue; fin = cap; const y = sol(cap.x - 6, -cap.z); assert.ok(Math.abs(cap.y - 0.02 + ground - y) < 0.07 || t < 41.35, `à ${t.toFixed(1)} s, ${(cap.y - 0.02 + ground - y).toFixed(2)} m au-dessus du sol`); }
  assert.ok(fin && sceneAt(42.7).cap.shown === false, 'il disparaît avant le noir'); const bas = dessus(fin.x - 6, -fin.z - 0.12 + 0.24).filter((y) => y > 0.05 && y < 1.6); assert.ok(bas.length, 'une carrosserie au-dessus de lui'); assert.ok(Math.min(...bas) < 0.6, 'et tout près');
  const loin = sceneAt(60).cap; assert.ok(dessus(loin.x - 6, -loin.z).some((y) => y > 0.05 && y < 1.6)); const vue = sceneAt(42.4); assert.ok(vue.pose.yaw < -Math.PI / 2 - 0.25, 'son regard suit le bonnet');
});

test('vitrines de la salle fermée : blanchies plus haut que les yeux, dedans comme dehors ; le chiffon les découvre ; deux formes y passent pendant l’intro', async (t) => {
  toile(t); const { createGlassDirt } = await S('ui/dirt-glass.js'); const { PLAYER } = await S('sim/player.js'); const code = readFileSync(join(JEU, 'js/ui/dirt-glass.js'), 'utf8'); const haut = Number(/top: ([\d.]+)/.exec(code)[1]); assert.ok(haut > PLAYER.eyeHeight + 0.3 && haut < 2.25, 'au-dessus des têtes, dans la zone que le chiffon atteint');
  const g = createGlassDirt(); assert.match(g.mesh.material.fragmentShader, /blanc = [^;]*reste/, 'il part avec la crasse'); assert.match(g.mesh.material.fragmentShader, /gl_FrontFacing/); const formes = () => g.uniforms.uGens.value.map((v) => v.x); assert.ok(formes().every((x) => x < -50)); g.shade([{ x: 11.1, z: -0.95 }, { x: 7.4, z: -1.05 }]); assert.deepEqual(formes(), [11.1, 7.4]); assert.ok(g.uniforms.uGens.value[0].y > 0); g.shade(null); assert.ok(formes().every((x) => x < -50));
  g.update(1 / 60, { day: 0, power: 0 }); assert.equal(g.uniforms.uNuit.value, 1, 'la nuit, le lampadaire l’éclaire'); g.update(1 / 60, { day: 0.5, power: 0 }); assert.equal(g.uniforms.uNuit.value, 0); g.dispose();
  // Les deux s'arrêtent derrière des vitres, jamais derrière un montant ni la borne sous son drap.
  const { sceneAt } = await S('fp/intro.js'); const { two } = sceneAt(65); const { ZONES } = await S('data/renov.js'); const vitres = ZONES.filter((z) => z.kind === 'glass').flatMap((z) => z.areas); for (const [i, q] of two.entries()) assert.ok(vitres.some((v) => q.x > v.x0 + 0.2 && q.x < v.x1 - 0.2), `personne ${i}`);
});
