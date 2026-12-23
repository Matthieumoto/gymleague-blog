// Salle réaliste dans le jeu : pans et leurs deux lumières, façade, rideau, cloisons, courant, chargement qui ne bloque jamais, écran
// d'attente, réglage de qualité. Three.js tourne sous Node, sans carte graphique : aucun rendu ici.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const JEU = resolve(dirname(fileURLToPath(import.meta.url)), '../../static/jeux/gym-tycoon');
const THREE = await import('three');
const plan = async () => (await S('game.js')).Game.fresh().plan();
const near = (a, b, eps = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≈ ${b}`);
// Bibliothèque de matières sans image : une matière par nom et par réglage, comme la vraie.
function fauxPbr() {
  const all = new Map(); const asked = new Set();
  return { asked, all, get(name, o = {}) { asked.add(name); const k = JSON.stringify([name, o]); if (!all.has(k)) all.set(k, new THREE.MeshStandardMaterial({ name, color: o.color ?? 0xffffff, vertexColors: Boolean(o.shade) })); return all.get(k); } };
}
const toile = new Proxy({ createLinearGradient: () => ({ addColorStop() {} }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
function avecToile(t) { const avant = globalThis.document; globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => toile }) }; t.after(() => { if (avant === undefined) delete globalThis.document; else globalThis.document = avant; }); }
const meshes = (root) => { const l = []; root.traverse((o) => { if (o.isMesh) l.push(o); }); return l; };

test('pans : trois lumières par sommet, courant partagé, une seule matière compilée par surface', async () => {
  const { createSurfaces, mergePanels, rise, RISE } = await S('ui/room-surfaces.js'); const { outerFaces } = await S('fp/room-plan.js'); const p = await plan(); const pbr = fauxPbr(); const power = { value: 0 }; const surfaces = createSurfaces(pbr, p, power);
  const faces = outerFaces(p); const g = new THREE.Group(); const list = faces.map((f) => surfaces.wall(f, 'mur-peint', { glow: rise(RISE.side, p.room.h) })); const n = list.reduce((s, x) => s + x.geometry.attributes.position.count, 0); const [wall, ...more] = mergePanels(g, list);
  assert.equal(more.length, 0, 'un appel de dessin'); const a = wall.geometry.attributes; for (const k of ['color', 'lueur', 'jour', 'uv', 'normal']) assert.equal(a[k].count, n, k);
  // Le mur du fond, face à la vitrine, reçoit plus de jour que le bas d'un mur loin d'elle ; en haut, la lumière rebondie monte.
  let haut = 0; let bas = 9; for (let i = 0; i < n; i += 1) { assert.ok(a.jour.getX(i) > 0.3 && a.jour.getX(i) < 4, 'noirs non bouchés'); assert.ok(a.color.getX(i) > 0.2 && a.color.getX(i) <= 1); if (a.position.getY(i) > 3.7) haut = Math.max(haut, a.lueur.getX(i)); if (a.position.getY(i) < 0.1) bas = Math.min(bas, a.lueur.getX(i)); } near(bas, 1); assert.ok(haut > 2);
  const shader = { uniforms: {}, vertexShader: 'void main() {\n#include <color_vertex>\n}', fragmentShader: 'void main() {\n#include <aomap_fragment>\n}' }; wall.material.onBeforeCompile(shader); assert.equal(shader.uniforms.uCourant, power, 'le même nombre pour toute la salle'); assert.match(shader.vertexShader, /mix\( jour, lueur, uCourant \)/); assert.doesNotMatch(shader.vertexShader, /vColor/, 'jamais dans la couleur : au-dessus de 1, Three.js divise par zéro et un pixel noir apparaît'); assert.match(shader.fragmentShader, /indirectDiffuse \*= vRebond/); assert.match(shader.vertexShader, /attribute float jour/);
  assert.equal(wall.material.customProgramCacheKey(), 'gl-salle'); assert.equal(surfaces.panelMaterial('mur-peint', {}), wall.material); assert.notEqual(surfaces.panelMaterial('mur-peint', { color: 0x112233 }), wall.material);
});

test('faces : chaque pan regarde la pièce, et son image n’est pas en miroir', async () => {
  const { createSurfaces } = await S('ui/room-surfaces.js'); const { outerFaces, innerFaces } = await S('fp/room-plan.js'); const p = await plan(); const surfaces = createSurfaces(fauxPbr(), p, { value: 1 });
  for (const f of [...outerFaces(p), ...innerFaces(p)]) {
    const { geometry: g } = surfaces.wall(f, 'mur-peint'); g.computeBoundingBox(); const b = g.boundingBox; const n = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, 0); near(n.x, f.n.x, 1e-9, f.id); near(n.z, -f.n.z, 1e-9, f.id); near(b.min.y, f.y0, 1e-6, f.id); near(b.max.y, f.y0 + f.h, 1e-6, f.id);
    const [i, j, k] = [0, 1, 2].map((v) => g.index.getX(v)); const v = (q) => new THREE.Vector3().fromBufferAttribute(g.attributes.position, q); const turn = v(j).sub(v(i)).cross(v(k).sub(v(i))); assert.ok(turn.dot(n) > 0, `${f.id} vu de dos`);
  }
});

test('coque : sols, murs, plafond et néons à leur place, rien au-dessus du plafond ni hors des murs', async () => {
  const { buildFloors, buildOuterWalls, buildCeiling, buildNeons, BAND } = await S('ui/room-shell.js'); const { createSurfaces } = await S('ui/room-surfaces.js'); const p = await plan(); const pbr = fauxPbr(); const surfaces = createSurfaces(pbr, p, { value: 0 }); const o = { pbr, plan: p, surfaces }; const g = new THREE.Group(); const trims = new THREE.Group();
  buildFloors(g, trims, o); assert.deepEqual(g.children.map((m) => m.material.name).sort(), ['beton', 'caoutchouc', 'parquet']); assert.ok(trims.children.some((m) => m.material.name === 'tapis-entree')); assert.ok(trims.children.filter((m) => m.material.name === 'acier-brosse').length >= 3, 'barres de seuil');
  const walls = buildOuterWalls(g, { ...o, color: '#ff6a13' }); assert.deepEqual(walls.map((w) => w.id), ['wall_left', 'wall_right', 'wall_back']); for (const w of walls) { const b = new THREE.Box3().setFromObject(w.stripe); near(b.min.y, BAND.y0); near(b.max.y, BAND.y1); assert.ok(w.solid && w.trims.children.length === 1); }
  const left = new THREE.Box3().setFromObject(walls[0].stripe); assert.ok(-left.max.z >= 4.2, 'pas de bandeau dans la réserve'); const inside = new THREE.Group(); const ceiling = buildCeiling(inside, o); near(ceiling.geometry.attributes.normal.getY(0), -1);
  const neons = buildNeons(inside, p); const [body, tube] = [inside.getObjectByName('reglettes'), inside.getObjectByName('tubes')]; const box = new THREE.Box3().setFromObject(inside); assert.ok(box.max.y <= p.room.h + 1e-6 && box.min.x >= -1e-6 && box.max.x <= p.room.w + 1e-6);
  neons.setLevel(0); assert.equal(body.material.emissiveIntensity, 0); assert.ok(tube.material.color.r < 0.4); neons.setLevel(1); assert.ok(tube.material.color.r > 4 && body.material.emissiveIntensity > 0.4);
});

test('aile du personnel : cloisons, murets, deux portes ; la porte de la réserve est grise', async () => {
  const { buildWing } = await S('ui/room-wing.js'); const { createSurfaces } = await S('ui/room-surfaces.js'); const p = await plan(); const pbr = fauxPbr(); const w = buildWing(new THREE.Group(), { pbr, plan: p, surfaces: createSurfaces(pbr, p, { value: 0 }) });
  const low = new THREE.Box3().setFromObject(w.low); near(low.max.y, p.counter.y1); const inner = new THREE.Box3().setFromObject(w.inner); near(inner.max.y, p.room.h); assert.ok(w.openings.children.some((m) => m.material.name === 'bois-comptoir') && w.openings.children.some((m) => m.material.name === 'metal-peint' && m.material.color.getHexString() === 'a3a7ac')); assert.equal(w.trims.length, 3);
  for (const o of p.openings.filter((x) => x.y1 > 2)) for (const m of w.openings.children) { const b = new THREE.Box3().setFromObject(m); const c = { x: (o.x0 + o.x1) / 2, z: (o.z0 + o.z1) / 2 }; assert.ok(!(c.x > b.min.x && c.x < b.max.x && -c.z > b.min.z && -c.z < b.max.z && b.min.y < 1.6), `passage ${o.id} bouché`); }
});

test('façade : la vitre reste libre, les vantaux coulissent côté salle, l’enseigne prend la couleur du club', async (t) => {
  avecToile(t); const { buildFacade, buildSign } = await S('ui/room-facade.js'); const { createSurfaces } = await S('ui/room-surfaces.js'); const p = await plan(); const pbr = fauxPbr(); const o = { pbr, plan: p, surfaces: createSurfaces(pbr, p, { value: 0 }) }; const world = new THREE.Group(); const f = buildFacade(world, o);
  const { leaves } = f; const at = () => leaves.group.children.map((l) => new THREE.Box3().setFromObject(l)); const [l0, r0] = at(); near(l0.min.x, p.door.x0); near(r0.max.x, p.door.x1, 1e-6); assert.ok(l0.max.z < -0.015, 'devant les montants'); for (let i = 0; i < 200; i += 1) leaves.update(1, true, 1 / 60); const [l1, r1] = at(); assert.equal(leaves.open, 1); assert.ok(l1.max.x < p.door.x0 + 0.06 && r1.min.x > p.door.x1 - 0.06, 'porte ouverte'); assert.ok(l1.min.x > 0 && r1.max.x < p.room.w);
  leaves.update(1, false, 0); const notice = leaves.group.children[1].children.at(-1); assert.equal(notice.visible, false); f.setDaylight(1); const film = meshes(f.group).find((m) => m.material.name === 'film'); const jour = film.material.emissiveIntensity; f.setDaylight(0); assert.ok(film.material.emissiveIntensity < jour / 10, 'le film s’éteint le soir'); assert.equal(film.castShadow, true);
  const sign = buildSign(f.group, new THREE.Group(), o); assert.equal(sign.paint('Les Forges', '#2255aa'), true); assert.equal(sign.paint('Les Forges', '#2255aa'), false, 'repeinte seulement si ça change'); assert.ok(sign.front.children.some((m) => m.material.color.getHexString() === '2255aa')); sign.setPower(0); sign.setPower(1);
});

test('rideau : baissé, à moitié, ouvert ; les lames rentrent dans le coffre ; placé d’un coup au chargement', async () => {
  const { buildShutter, SHUTTER } = await S('ui/room-shutter.js'); const p = await plan(); const pbr = fauxPbr(); const s = buildShutter(new THREE.Group(), { pbr, plan: p }); const vues = () => s.group.children.filter((m) => m.visible && m.geometry === s.group.children[0].geometry); s.update(SHUTTER.down, 0); const toutes = vues().length; near(new THREE.Box3().setFromObject(vues()[0]).min.y, 0); assert.ok(toutes >= 23);
  for (let i = 0; i < 600; i += 1) s.update(SHUTTER.half, 1 / 60); near(s.open, SHUTTER.half); near(Math.min(...vues().map((m) => m.position.y)), SHUTTER.half); assert.ok(vues().length < toutes); for (let i = 0; i < 900; i += 1) s.update(SHUTTER.up, 1 / 60); assert.equal(vues().length, 0, 'ouvert : plus une lame');
  const deja = buildShutter(new THREE.Group(), { pbr, plan: p }); deja.update(SHUTTER.up, 1 / 60); assert.equal(deja.open, SHUTTER.up, 'partie reprise : pas d’animation');
});

test('lumières : même nombre de lampes allumées ou non, jamais masquées ; courant coupé, pénombre sans noir', async () => {
  const { createRoomLights } = await S('ui/room-lights.js'); const p = await plan(); const scene = new THREE.Scene(); const renderer = { toneMappingExposure: 0 }; const power = { value: 0 }; const l = createRoomLights(renderer, scene, p, { quality: 'moyen', power }); const count = () => { let n = 0; let s = 0; l.group.traverse((o) => { if (o.isLight && o.visible) { n += 1; if (o.castShadow) s += 1; } }); return [n, s]; };
  l.setPower(0); const avant = count(); assert.equal(l.lamps.every((x) => x.intensity === 0), true); assert.ok(scene.environmentIntensity > 0.05 && scene.environmentIntensity < 0.3); assert.ok(renderer.toneMappingExposure > 1, 'l’œil s’habitue'); l.setPower(1); assert.deepEqual(count(), avant); assert.equal(renderer.toneMappingExposure, 1); assert.equal(power.value, 1); assert.deepEqual(avant, [11, 2]);
  const midi = l.setHour(17); const nuit = l.setHour(20); assert.ok(midi > 0.5 && nuit === 0); assert.equal(l.sun.intensity, 0); for (const c of [l.sun, l.overhead]) c.shadow.needsUpdate = false; for (let i = 0; i < 4; i += 1) l.tick(); assert.equal(l.sun.shadow.needsUpdate, false, 'la nuit, l’ombre du soleil ne coûte rien'); assert.equal(l.overhead.shadow.needsUpdate, true); l.setPower(0); l.tick();
  l.setQuality('haut'); assert.equal(l.sun.shadow.mapSize.x, 2048); l.setQuality('bas'); assert.equal(l.sun.shadow.mapSize.x, 1024);
});

test('écran invisible : murs, cloisons et plafond arrêtent la lumière, la vitrine et la porte la laissent passer', async () => {
  const { shadowScreen } = await S('ui/room-lights.js'); const { facadePiers } = await S('fp/layout.js'); const p = await plan(); const parts = shadowScreen(p, facadePiers(p)); const ray = (x, y, z, to) => { const from = new THREE.Vector3(x, y, -z); const d = to.clone().sub(from); const r = new THREE.Raycaster(from, d.clone().normalize(), 0, d.length()); return parts.some((g) => r.intersectObject(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))).length > 0); };
  assert.equal(ray(6, 1, 2, new THREE.Vector3(6, 2, 3)), false, 'par la porte'); assert.equal(ray(11, 1, 2, new THREE.Vector3(11, 2, 3)), false, 'par la vitrine'); assert.equal(ray(6, 1, 5, new THREE.Vector3(6, 9, -5)), true, 'plafond'); assert.equal(ray(1, 1, 3, new THREE.Vector3(1, 1.2, 2)), true, 'la réserve n’a pas de fenêtre');
});

// Salle entière, sans carte graphique : la rue ne peut pas être lue ici, on vérifie donc aussi son remplacement.
async function salle(t, options = {}) {
  avecToile(t); const { buildRoom } = await S('ui/room.js'); const { createBatch } = await S('ui/batch.js'); const p = await plan(); const pbr = { ...fauxPbr(), common: (m) => (m.vertexColors ? null : { material: m, color: new THREE.Color(1, 1, 1) }) }; const scene = new THREE.Scene(); const world = new THREE.Group(); scene.add(world); const batch = createBatch(pbr); const erreurs = [];
  const room = buildRoom(world, p, { renderer: { toneMappingExposure: 1, capabilities: { getMaxAnisotropy: () => 1 } }, scene, pbr, batch, quality: 'moyen', onError: (m) => erreurs.push(m), ...options }); const state = { day: 1, t: 63000, quests: { flags: {} } }; const avance = (sec, o) => { for (let i = 0; i < sec * 60; i += 1) room.update(state, 1 / 60, o); };
  return { room, world, scene, p, state, avance, batch, pbr, erreurs, nom: (n) => world.getObjectByName(n) };
}

test('salle : trois états du début, deux battements, puis une partie reprise s’ouvre éclairée', async (t) => {
  const { room, state, avance, scene } = await salle(t); const { SHUTTER } = await S('ui/room-shutter.js'); avance(0.1); assert.equal(room.power, 0); assert.equal(room.shutter.open, SHUTTER.down); assert.equal(room.hour, 17.5); const sombre = scene.environmentIntensity;
  state.quests.flags.curtain = true; avance(8); assert.equal(room.shutter.open, SHUTTER.half); assert.equal(room.power, 0, 'rideau levé, toujours sans courant'); state.quests.flags.power = true; const vus = []; for (let i = 0; i < 120; i += 1) { room.update(state, 1 / 60); vus.push(room.power); } assert.ok(vus.includes(0.7) && vus.includes(0.85), 'il bat'); assert.equal(room.power, 1); assert.ok(scene.environmentIntensity > sombre * 2);
  state.quests.flags.clockRunning = true; avance(9); assert.equal(room.shutter.open, SHUTTER.up); const reprise = await salle(t); reprise.state.quests.flags.power = true; reprise.state.day = 3; reprise.room.update(reprise.state, 1 / 60); assert.equal(reprise.room.power, 1, 'aucun battement au chargement'); assert.equal(reprise.room.shutter.open, SHUTTER.up);
  const doux = await salle(t, { still: () => true }); doux.avance(0.1); doux.state.quests.flags.power = true; let avant = 0; for (let i = 0; i < 120; i += 1) { doux.room.update(doux.state, 1 / 60); assert.ok(doux.room.power >= avant); avant = doux.room.power; }
});

test('salle, fin de soirée : le rideau descend, la nuit tombe, la salle baisse ses néons ; l’horloge et le bureau n’en savent rien, tout revient au matin', async (t) => {
  const { room, state, avance, scene } = await salle(t); const { SHUTTER } = await S('ui/room-shutter.js'); const { lampSpots } = await S('fp/room-plan.js'); const spots = lampSpots(await plan());
  const lampe = (piece) => room.lights.lamps[spots.findIndex((x) => x.room === piece)].intensity;
  Object.assign(state, { day: 2, t: 66600, phase: 'open' }); state.quests.flags.power = true; avance(2); const [hall, bureau, ambiance, jour] = [lampe('hall'), lampe('office'), scene.environmentIntensity, room.lights.sun.intensity]; assert.equal(room.shutter.open, SHUTTER.up); assert.ok(jour > 0.1);
  state.phase = 'closed'; avance(12); assert.equal(room.shutter.open, SHUTTER.down); near(room.hour, 18.5, 0.005); near(room.lights.sun.intensity, 0, 0.004); near(lampe('hall'), hall * 0.55, 0.01); near(lampe('office'), bureau, 0.001); assert.ok(scene.environmentIntensity < ambiance * 0.8); assert.equal(room.power, 1, 'les écrans restent allumés');
  Object.assign(state, { day: 3, t: 63000, phase: 'open' }); avance(12); assert.equal(room.shutter.open, SHUTTER.up); near(lampe('hall'), hall, 0.01); assert.ok(room.lights.sun.intensity > jour);
  const reprise = await salle(t); Object.assign(reprise.state, { day: 2, t: 67000, phase: 'closed' }); reprise.state.quests.flags.power = true; reprise.room.update(reprise.state, 1 / 60); assert.equal(reprise.room.shutter.open, SHUTTER.down, 'partie rouverte rideau baissé : aucune animation'); near(reprise.room.lights.lamps[spots.findIndex((x) => x.room === 'hall')].intensity, hall * 0.55, 0.01);
});

test('salle : l’heure du jeu règle le dehors, la porte s’ouvre, l’enseigne et le bandeau prennent la couleur du club', async (t) => {
  const { room, state, avance, nom } = await salle(t); avance(0.1); const jour = room.lights.sun.intensity; state.t = 72000; avance(3); near(room.hour, 20, 0.005); near(room.lights.sun.intensity, 0, 0.004); assert.ok(jour > 0.5); state.t = 61200; avance(0.5); assert.ok(room.hour > 18, 'le jour revient en douceur'); avance(3); near(room.hour, 17, 0.005);
  avance(3, { doorOpen: true }); const [g, d] = nom('vantaux').children; assert.ok(g.position.x < -0.9 && d.position.x > 0.9); const avant = nom('bandeau').material; room.paintSign('Fonte', '#224488'); assert.notEqual(nom('bandeau').material, avant); assert.equal(nom('bandeau').material.color.getHexString(), '224488'); const meme = nom('bandeau').material; room.paintSign('Craie', '#224488'); assert.equal(nom('bandeau').material, meme);
});

test('façade vue de la rue (intro) : le trumeau du treuil a une face dehors, sans trou ni matière de plus', async (t) => {
  const { nom, world } = await salle(t); const { facadePiers } = await S('fp/layout.js'); const pl = await plan(); world.updateMatrixWorld(true); const boite = new THREE.Box3(); const piers = facadePiers(pl); assert.ok(piers.length);
  for (const p of piers) assert.ok(nom('ossature').children.some((o) => { boite.setFromObject(o); return boite.min.x <= p.x0 + 0.01 && boite.max.x >= p.x1 - 0.01 && boite.max.y > pl.room.h - 0.05 && boite.max.z > 0.1 && boite.min.z > 0.1; }), p.id);
});

test('salle : vue plan sans miroir, sans rue ni plafond, mur de face abaissé ; tout revient en première personne', async (t) => {
  const { room, state, avance, nom, erreurs, batch, world } = await salle(t); await room.ready; assert.equal(room.streetOk, false); assert.equal(erreurs.length, 1, 'signalée une fois'); assert.ok(nom('dehors-simple').visible && !nom('rue').visible, 'repli : le dehors en formes simples'); avance(0.1); const commande = new THREE.Group(); room.addDeco('facade', [commande]); room.addDeco('inconnu', [commande]);
  room.setView('plan'); for (let i = 0; i < 120; i += 1) room.planWalls(0, 1 / 60); for (const n of ['plafond', 'rue']) assert.equal(nom(n).visible, false, n); assert.ok(nom('miroir').parent.visible === false); assert.ok(nom('vitrages-plan').visible && nom('coupe').visible); assert.ok(nom('facade').scale.y < 0.2 && nom('wall_back').scale.y > 0.6); assert.equal(commande.visible, false); assert.ok(nom('cloisons').scale.y < 0.4); room.live(1 / 60); assert.equal(room.update(state, 1 / 60).getHexString(), 'eceef2');
  room.setView('fp'); room.planWalls(0, 1); assert.equal(nom('facade').scale.y, 1); assert.equal(nom('cloisons').scale.y, 1); assert.ok(commande.visible && nom('plafond').visible && !nom('vitrages-plan').visible); world.updateMatrixWorld(true); batch.update(); assert.ok(batch.stats.lots <= 9, `${batch.stats.lots} lots`); room.setQuality('bas'); room.dispose(); assert.equal(batch.stats.pieces, 0);
  const sans = await salle(t, { reflections: false }); assert.equal(sans.nom('miroir').visible, false, 'sans carte graphique : une plaque claire'); sans.room.watch(() => () => {});
});

test('moteur : rendu logiciel reconnu à son nom, avec ou sans l’extension', async () => {
  const { isSoftware } = await S('ui/stage.js'); const gl = (nom, ext) => ({ RENDERER: 1, getExtension: () => (ext ? { UNMASKED_RENDERER_WEBGL: 2 } : null), getParameter: (k) => (k === (ext ? 2 : 1) ? nom : 'WebKit WebGL') });
  assert.equal(isSoftware(gl('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0)), SwiftShader driver)', true)), true); assert.equal(isSoftware(gl('llvmpipe (LLVM 15)', false)), true); assert.equal(isSoftware(gl('ANGLE (Apple, ANGLE Metal Renderer: Apple M2)', true)), false); assert.equal(isSoftware(gl(null, true)), false);
});

// --- Chargement ------------------------------------------------------------------------------------------------------------------
const horloge = () => { let id = 0; const list = new Map(); return { setTimeout: (f, ms) => { id += 1; list.set(id, { f, ms }); return id; }, clearTimeout: (k) => list.delete(k), sonne() { const [k, v] = [...list][0]; list.delete(k); v.f(); return v.ms; }, get attente() { return list.size; } }; };
const tour = () => new Promise((ok) => setImmediate(ok));

test('chargement : progression réelle et pondérée, un échec compte comme arrivé, un fichier muet ne bloque pas', async () => {
  const { track, STALL_SEC } = await S('ui/stage-load.js'); const timers = horloge(); const vu = []; const fins = []; const job = (weight) => { let ok; let ko; const promise = new Promise((a, b) => { ok = a; ko = b; }); fins.push({ ok, ko }); return { weight, promise }; };
  let fini = null; track([job(1), job(3), job(4)], (k) => vu.push(k), { timers }).then((v) => { fini = v; }); assert.deepEqual(vu, [0]); fins[0].ok(); await tour(); fins[1].ko(new Error('404')); await tour(); assert.deepEqual(vu, [0, 0.125, 0.5]); assert.equal(fini, null); assert.equal(timers.attente, 1); assert.equal(timers.sonne(), STALL_SEC * 1000); await tour(); assert.equal(fini, false, 'on ouvre sans le dernier');
  assert.equal(await track([], (k) => vu.push(k), { timers }), true); const tout = []; assert.equal(await track([{ weight: 1, promise: Promise.resolve() }, { weight: 1, promise: null }], (k) => tout.push(k), { timers: horloge() }), true); assert.deepEqual(tout, [0, 0.5, 1]);
});

test('chargement : la liste vient de la partie, puis les programmes de rendu, et la barre finit à 100 %', async () => {
  const { loadStage } = await S('ui/stage-load.js'); const { Game } = await S('game.js'); const demandes = []; const note = (n) => { demandes.push(n); return Promise.resolve(); }; const vu = [];
  const stage = { loadEnvironment: () => note('env'), pbr: { load: ([s]) => note(`m:${s}`) }, assets: { load: (m) => (m === 'counter' ? Promise.reject(new Error('404')) : note(`g:${m}`)) }, people3d: { people: { load: (p) => note(`p:${p}`), loadMoves: () => note('gestes') } } };
  const ok = await loadStage({ stage, state: Game.fresh().state, street: Promise.resolve(), prepare: async () => { assert.ok(vu.at(-1) < 1, 'pas encore prêt'); demandes.push('rendu'); } }, (k) => vu.push(k));
  assert.equal(ok, true); assert.equal(vu.at(-1), 1); assert.ok(vu.every((v, i) => !i || v >= vu[i - 1])); for (const d of ['env', 'm:parquet', 'g:bench', 'p:heros', 'gestes']) assert.ok(demandes.includes(d), d); assert.equal(demandes.at(-1), 'rendu'); assert.ok(!demandes.includes('m:brique'), 'rien d’inutile');
});

test('écran de chargement : barre accessible qui ne recule jamais, fondu puis retrait ; sans fondu si animations réduites', async () => {
  const env = installFakeDocument(); try {
    const { createLoadingScreen } = await S('ui/loading.js'); const root = env.doc.createElement('div'); const timers = horloge(); const s = createLoadingScreen({ root, timers }); const bar = root.querySelector('[role="progressbar"]'); assert.equal(bar.getAttribute('aria-valuenow'), '0'); s.set(0.42); assert.equal(bar.getAttribute('aria-valuenow'), '42'); assert.match(root.textContent, /42/); s.set(0.1); s.set(NaN); assert.equal(bar.getAttribute('aria-valuenow'), '42'); s.set(7); assert.equal(bar.getAttribute('aria-valuenow'), '100');
    s.finish(); assert.equal(s.el.dataset.done, 'true'); assert.equal(root.children.length, 1); timers.sonne(); assert.equal(root.children.length, 0); createLoadingScreen({ root, still: () => true, timers }).finish(); assert.equal(root.children.length, 0);
  } finally { env.restore(); }
});

test('qualité : bornée, moyenne par défaut, dans le menu Affichage ; imposée par l’adresse en mode local seulement', async () => {
  const { DEFAULT_SETTINGS, sanitizeSettings, updateSetting, QUALITY_LEVELS } = await S('fp/settings.js'); assert.equal(DEFAULT_SETTINGS.quality, 'moyen'); assert.deepEqual([...QUALITY_LEVELS], ['bas', 'moyen', 'haut']); for (const v of ['ultra', 3, null, 'constructor', '__proto__']) assert.equal(sanitizeSettings({ quality: v }).quality, 'moyen'); assert.equal(updateSetting(DEFAULT_SETTINGS, 'quality', 'haut').quality, 'haut');
  const { testQuality } = await S('ui/opening.js'); const p = (s) => new URLSearchParams(s); assert.equal(testQuality(p('qualite=bas'), true), 'bas'); assert.equal(testQuality(p('qualite=bas'), false), null, 'jamais sur le vrai site'); assert.equal(testQuality(p('qualite=toString'), true), null); assert.equal(testQuality(p(''), true), null);
  const env = installFakeDocument(); try { const { createSettingsForm } = await S('fp/pause-menu.js'); const vu = []; const f = createSettingsForm({ settings: DEFAULT_SETTINGS, onSettingChange: (n, v) => vu.push([n, v]) }); const s = f.el.querySelector('#fp-set-quality'); assert.equal(s.value, 'moyen'); assert.deepEqual(s.querySelectorAll('option').map((o) => o.textContent), ['Basse', 'Moyenne', 'Haute']); s.value = 'bas'; s.fire('change'); assert.deepEqual(vu, [['quality', 'bas']]); } finally { env.restore(); }
});

test('règles du projet : modules de la salle sans innerHTML, eval ni console.log, 400 lignes au plus', () => {
  const files = [...readdirSync(join(JEU, 'js/ui')).filter((f) => /^(room|stage|loading|opening|shapes|render)/.test(f)).map((f) => `ui/${f}`), 'fp/room-plan.js', 'fp/evening.js', 'fp/pavement.js', 'fp/fps-watch.js']; assert.ok(files.length >= 15);
  for (const f of files) { const code = readFileSync(join(JEU, 'js', f), 'utf8'); assert.doesNotMatch(code, /innerHTML|\beval\(|console\.log|insertAdjacentHTML/, f); assert.ok(code.split('\n').length <= 400, f); }
});
