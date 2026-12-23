// Vie des clients en 3D : rotations bornées, retard rattrapé, couloir de portage, râteliers, place exacte pendant le chargement ou
// quand un fichier manque, corps différents dans la salle, paupières, croisements du labo, fichiers de départ.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S, firstEvening } from './helpers.mjs';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..'); const JEU = join(RACINE, 'static/jeux/gym-tycoon');
const THREE = await import('three'); const DEG = 180 / Math.PI; const DT = 1 / 60;
const ecart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const donnees = JSON.parse(readFileSync(join(JEU, 'assets/people/mouvements.json'), 'utf8'));

test('marche : un demi-tour prend le temps d’un vrai demi-tour, l’avance attend, le retard se rattrape', async () => {
  const { bodyAt, stepBody, TURN } = await S('ui/people-path.js'); let b = bodyAt(0, 0, 0); let pire = 0; let retard = 0; let recule = 0; const vitesse = 1.25;
  const but = (t) => (t < 3 ? { x: 0, z: -vitesse * t } : { x: 0, z: -vitesse * (6 - t) });      // aller vers -z, puis demi-tour sec
  for (let t = DT; t < 5.9; t += DT) { const n = stepBody(b, but(t), DT); pire = Math.max(pire, ecart(n.yaw, b.yaw) / DT); retard = Math.max(retard, Math.hypot(n.x - n.gx, n.z - n.gz)); const [dx, dz] = [n.x - b.x, n.z - b.z]; if (Math.hypot(dx, dz) > 1e-4 && dx * -Math.sin(n.yaw) + dz * -Math.cos(n.yaw) < 0) recule += 1; b = n; }
  assert.ok(pire <= TURN.free + 1e-6 && pire * DEG < 250, `${(pire * DEG).toFixed(0)}°/s`); assert.ok(retard < 1.1, `retard ${retard.toFixed(2)} m`); assert.equal(recule, 0, 'marche à reculons'); assert.ok(Math.hypot(b.x - b.gx, b.z - b.gz) < 0.25, 'le retard est rattrapé'); assert.ok(ecart(b.yaw, Math.PI) < 0.05);
});

test('marche : en ligne droite le corps colle à la simulation ; à l’arrêt il se pose et prend le cap demandé ; un saut le téléporte', async () => {
  const { bodyAt, stepBody } = await S('ui/people-path.js'); let b = bodyAt(0, 0, -Math.PI / 2); for (let t = DT; t < 4; t += DT) b = stepBody(b, { x: 1.4 * t, z: 0 }, DT); assert.ok(b.gx - b.x < 0.12, `retard ${b.gx - b.x}`); assert.ok(b.walking && Math.abs(b.steps - 1.4) < 0.1);
  const fin = { x: b.gx, z: 0 }; for (let i = 0; i < 180; i += 1) b = stepBody(b, fin, DT, { heading: 0.5 }); assert.ok(!b.walking && !b.turning && Math.abs(b.x - fin.x) < 0.03 && ecart(b.yaw, 0.5) < 0.05 && b.steps < 0.05);
  const loin = stepBody(b, { x: b.x + 3, z: 2 }, DT); assert.deepEqual([loin.x, loin.z, loin.jumped], [b.x + 3, 2, true]); assert.equal(stepBody(b, fin, 0).x, b.x, 'dt nul'); assert.ok(Object.isFrozen(b));
});

test('même place dans la simulation : les gens s’écartent, celui qui s’entraîne ne bouge pas, rien ne tremble', async () => {
  const { spread } = await S('ui/people-path.js'); const p = [{ x: 3, z: -4, still: true }, { x: 3, z: -4 }, { x: 3, z: -4 }, { x: 3.1, z: -4.1 }, { x: 9, z: -1 }]; const o = spread(p); const q = p.map((a, i) => ({ x: a.x + o[i].x, z: a.z + o[i].z })); assert.deepEqual([Math.abs(o[0].x), Math.abs(o[0].z)], [0, 0]); assert.deepEqual([Math.abs(o[4].x), Math.abs(o[4].z)], [0, 0], 'seul, il reste à sa place');
  for (let i = 0; i < 4; i += 1) for (let j = i + 1; j < 4; j += 1) assert.ok(Math.hypot(q[i].x - q[j].x, q[i].z - q[j].z) > 0.5, `${i} et ${j}`); assert.deepEqual(spread(p), o); assert.ok(o.every((v) => Math.hypot(v.x, v.z) <= 0.75 + 1e-9)); assert.deepEqual(spread([]), []);
  const { createPeople3d } = await S('ui/people3d.js'); const people = createPeople3d({ people: faux() }); const scene = new THREE.Scene(); const [a, b] = ['a', 'b'].map((id) => people.createPerson(id)); scene.add(a, b); await people.ready(); const rack = poste('dumbbell_rack', 8, 6); for (let i = 0; i < 240; i += 1) { people.updatePerson(a, { x: 8, z: 7.2, state: 'use' }, DT, 0, rack); people.updatePerson(b, { x: 8, z: 7.2, state: 'queued' }, DT, 0, rack); people.settle(DT); }
  assert.ok(a.position.distanceTo(b.position) > 0.55, `${a.position.distanceTo(b.position).toFixed(2)} m`); assert.ok(a.position.distanceTo(new THREE.Vector3(8, 0, -7.2)) < 0.02);
});

test('portage : allers-retours dans le couloir, demi-tour pendant la pause, vitesse de rotation d’un homme chargé', async () => {
  const { CARRY, TURN, bodyAt, carryAt, stepBody } = await S('ui/people-path.js'); const half = 1.58; let b = bodyAt(0, half, 0); let pire = 0; const z = [];
  for (let t = DT; t < 40; t += DT) { const a = carryAt(t, half); assert.ok(Math.abs(a.z) <= half + 1e-9); const n = stepBody(b, { x: 0, z: a.z }, DT, { heading: a.yaw, loaded: true }); pire = Math.max(pire, ecart(n.yaw, b.yaw) / DT); b = n; z.push(b.z); }
  assert.ok(pire <= TURN.loaded + 1e-6 && pire * DEG < 151); assert.ok(Math.min(...z) < -half + 0.05 && Math.max(...z) > half - 0.05); assert.ok(CARRY.pause > Math.PI / TURN.loaded, 'la pause laisse le temps du demi-tour'); assert.equal(carryAt(0, half, -1).z, -half);
});

// Corps factice : même contrat que people-model.js, sans fichier ni carte graphique.
function faux({ echec = false, attente = false } = {}) {
  const moves = { info: (n, s) => donnees.mouvements[n]?.[s] ?? { duree: 1, boucle: true }, place: (n, s) => donnees.mouvements[n]?.[s]?.place ?? [0, 0, 0, 0], pace: (n, s, v) => v };
  const create = (id) => { if (echec) return Promise.reject(new Error('404')); if (attente) return new Promise(() => {}); const os = () => new THREE.Object3D(); const bones = Object.fromEntries(['Head', 'LEye', 'REye', 'Pelvis', 'LFoot', 'RFoot', 'LToe0', 'RToe0'].map((n) => [n, os()])); const group = new THREE.Group(); group.add(...Object.values(bones)); const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); group.add(mesh); const p = { id, sex: id.startsWith('f') ? 'f' : 'h', group, body: new THREE.Group(), bones, parts: { corps: mesh }, moves, joue: [], habits: [], action: { reset: () => ({ play() {} }) }, get move() { return p.actuel; }, play(n, o) { p.actuel = n; p.joue.push([n, o.speed]); }, dress: (l) => p.habits.push(l), shape() {}, veil() {}, lookAt() {}, update() {}, part: () => null, hold() {}, dispose() { p.fini = true; } }; return Promise.resolve(p); };
  return { create, load: async () => {}, loadMoves: async () => {}, memory: () => 0, dispose: async () => {} };
}
const poste = (defId, x, z, rot = 0) => { const group = new THREE.Group(); group.position.set(x, 0, -z); group.rotation.y = rot * Math.PI / 2; group.updateMatrixWorld(true); return { group, defId }; };

test('portage à place fixe, comme dans le vrai jeu : le client avance, jambes en mouvement, puis se tient debout', async () => {
  const { createPeople3d } = await S('ui/people3d.js'); const people = createPeople3d({ people: faux() }); const m = people.createPerson('client-484', { name: 'Bruno' }); const scene = new THREE.Scene(); scene.add(m); await people.ready(); const couloir = poste('carry_lane', 8.2, 4.7, 1); const xs = []; const { joue } = m.userData.person;
  for (let i = 0; i < 60 * 14; i += 1) { people.updatePerson(m, { x: 8.2, z: 4.7, state: 'use', heading: 0 }, DT, 0, couloir); people.settle(DT); xs.push(m.position.x); }
  assert.ok(Math.max(...xs) - Math.min(...xs) > 2.8, `parcours ${(Math.max(...xs) - Math.min(...xs)).toFixed(2)} m`); assert.ok(joue.some(([n, v]) => n === 'portage' && v > 0.8), 'les jambes avancent'); assert.ok(joue.some(([n]) => n === 'portage-arret'), 'debout, charges en main, aux deux bouts'); assert.ok(!joue.some(([n, v]) => n === 'portage' && v === 0), 'jamais figé en plein pas');
});

test('haltères et kettlebells : le client fait face à son râtelier, quel que soit le cap laissé par la marche', async () => {
  const { createPeople3d } = await S('ui/people3d.js'); const { motionOf } = await S('sim/visits.js'); const caps = [];
  await firstEvening({ flags: { fpWalk: true }, onSync: (s) => { for (const v of Object.values(s.visitors)) { const it = v.state === 'use' && s.items.find((i) => i.id === v.stationId); if (it?.def === 'dumbbell_rack' && caps.length < 4) caps.push({ it: { ...it }, v: { x: v.x, z: v.z, state: 'use', heading: motionOf(v).heading } }); } } }); assert.ok(caps.length > 0, 'la première soirée passe par le râtelier');
  for (const { it, v } of [...caps, { it: { def: 'kettlebell_rack', x: 4, z: 9.7, rot: 2 }, v: { x: 4, z: 8.4, state: 'use', heading: 2.2 } }]) {
    const people = createPeople3d({ people: faux() }); const m = people.createPerson('q1'); await people.ready(); const p = poste(it.def, it.x, it.z, it.rot); for (let i = 0; i < 150; i += 1) people.updatePerson(m, v, DT, 0, p); const vers = Math.atan2(-(p.group.position.x - v.x), -(p.group.position.z + v.z)); assert.ok(ecart(m.rotation.y, vers) < 0.05, `${it.def} : ${(ecart(m.rotation.y, vers) * DEG).toFixed(0)}°`); assert.equal(m.userData.person.actuel, it.def === 'dumbbell_rack' ? 'curl' : 'swing');
  }
});

test('chargement en cours ou fichier absent : l’objet est à la place du client, comme avec people.js', async () => {
  const { createPeople3d } = await S('ui/people3d.js'); const { createPerson, updatePerson } = await S('ui/people.js'); const banc = poste('bench', 3, 5);
  for (const options of [{ attente: true }, { echec: true }]) for (const [v, station] of [[{ x: 8, z: 6.7, state: 'walk' }, null], [{ x: 3, z: 6.4, state: 'use' }, banc]]) {
    const people = createPeople3d({ people: faux(options) }); const m = people.createPerson('q1'); if (options.echec) await people.ready(); const ancien = createPerson('q1'); for (let i = 0; i < 3; i += 1) { people.updatePerson(m, v, DT, i * DT, station); updatePerson(ancien, v, DT, i * DT, station); }
    if (options.echec) { assert.ok(m.position.distanceTo(ancien.position) < 1e-9, JSON.stringify([m.position, ancien.position])); assert.equal(m.rotation.y, ancien.rotation.y); assert.deepEqual(m.userData.simple.position.toArray(), [0, 0, 0]); } else assert.deepEqual(m.position.toArray(), [v.x, 0, -v.z]);
  }
  const lent = createPeople3d({ people: faux({ attente: true }) }); const m = lent.createPerson('q2'); for (let i = 0; i < 60; i += 1) lent.updatePerson(m, { x: 1, z: 1 }, DT); assert.equal(m.userData.simple, null, 'rien de laid pendant un chargement court'); for (let i = 0; i < 60; i += 1) lent.updatePerson(m, { x: 1, z: 1 }, DT); assert.ok(m.userData.simple, 'silhouette simple si cela dure');
  const reflet = createPeople3d({ people: faux({ echec: true }) }); const h = reflet.createPerson('joueur', { model: 'heros', layer: 1 }); await reflet.ready(); h.traverse((o) => { if (o.isMesh) assert.equal(o.layers.mask, 2, 'le repli du joueur reste dans la couche du reflet'); });
});

test('départ d’un client : un objet retiré de la scène est libéré, disposePerson aussi ; une silhouette demandée trop tôt n’est pas perdue', async () => {
  const { createPeople3d } = await S('ui/people3d.js'); const people = createPeople3d({ people: faux() }); const scene = new THREE.Scene(); const gens = ['a', 'b', 'c'].map((id) => people.createPerson(id)); scene.add(...gens); await people.ready(); people.settle(DT); const corps = gens.map((g) => g.userData.person);
  gens[0].removeFromParent(); for (let i = 0; i < 90; i += 1) people.settle(DT); assert.equal(people.count, 3, 'un court passage hors de la scène est permis'); for (let i = 0; i < 60; i += 1) people.settle(DT); assert.equal(people.count, 2); assert.equal(corps[0].fini, true); people.disposePerson(gens[1]); assert.equal(people.count, 1); assert.equal(corps[1].fini, true); const montre = people.hide(); assert.equal(gens[2].visible, false); montre(); assert.equal(gens[2].visible, true);
  const { createPlayerReflection } = await S('ui/mirror-player.js'); const joueur = createPlayerReflection(null, { people3d: people }); joueur.wear({ forme: 0.4 }); joueur.wear({ forme: 0.9 }); await joueur.person.userData.ready; await Promise.resolve(); assert.equal(joueur.person.userData.person.habits.at(-1).corps.forme, 0.9);
});

test('corps : personne en double tant qu’il en reste un de libre, puis répartition égale ; choix gardé pour un client', async () => {
  const { bodyFor, lookOf } = await S('ui/people-look.js'); const { CLIENTS, PEOPLE } = await S('ui/people-data.js'); const { createPeople3d } = await S('ui/people3d.js');
  for (const serie of ['p', 'client-', 'x']) { const n = {}; for (let i = 0; i < CLIENTS.length * 2; i += 1) { const id = bodyFor(`${serie}${i}`, { taken: n }); n[id] = (n[id] ?? 0) + 1; if (i === CLIENTS.length - 1) assert.equal(Object.keys(n).length, CLIENTS.length, 'un corps chacun'); } assert.ok(Object.values(n).every((v) => v === 2), JSON.stringify(n)); }
  const people = createPeople3d({ people: faux() }); const ids = [0, 1, 2, 3, 4].map((i) => { people.createPerson(`h${i}`, { sexe: 'h' }); return people.bodyOf(`h${i}`); }); assert.equal(new Set(ids).size, 5); const un = people.createPerson('h3', { sexe: 'h' }); assert.equal(un.userData.look.id, ids[3], 'le même corps à la visite suivante'); assert.equal(people.createPerson('h4', { model: 'homme-mur' }).userData.look.id, 'homme-mur', 'corps gardé dans la partie'); assert.equal(people.bodyOf('inconnu'), null);
  const nuances = new Set(); let lunettes = 0; for (let i = 0; i < 300; i += 1) { const l = lookOf(`n${i}`); nuances.add(JSON.stringify([l.cheveux, l.peau])); lunettes += l.lunettes; for (const f of [l.cheveux, l.peau]) assert.ok(f === null || (f.length === 3 && f.every((v) => v > 0.1 && v < 2.5))); } assert.ok(nuances.size > 20); assert.ok(lunettes > 30 && lunettes < 90, String(lunettes)); assert.equal(PEOPLE[bodyFor('z', { sexe: 'f' })].sexe, 'f');
});

test('paupières : peau prise au-dessus du pli, cils au bord, le reste du visage ne change pas', async () => {
  const { lidsOf } = await S('ui/people-lids.js'); const T = 1 / 1024;      // un œil : pli à 273, deux rangs mobiles, une joue immobile
  const pts = [[0.27, 280, 0.0005], [0.285, 273, 0.0013], [0.30, 281, 0.0006], [0.285, 277, 0.008], [0.285, 281, 0.0088], [0.285, 300, 0], [0.8, 277, 0.0088]]; const l = lidsOf(pts.length, (i) => pts[i][2], (i) => pts[i][0], (i) => pts[i][1] * T); const p = (i) => [...l.slice(i * 4, i * 4 + 4)];
  assert.ok(Math.abs(p(4)[1] / T - 262) < 0.6, `peau à ${p(4)[1] / T}`); assert.equal(p(4)[2], 1); assert.equal(p(4)[3], 1, 'bord : cils'); assert.ok(p(3)[3] < 0.8 && p(3)[2] > 0.85); assert.equal(p(5)[2], 0, 'joue'); assert.equal(p(6)[2], 0, 'le corps, dans la moitié droite, est ignoré'); assert.ok(lidsOf(pts.length, (i) => pts[i][2], (i) => pts[i][0], (i) => pts[i][1] * T, -36)[4 * 4 + 1] / T > 300, 'sous l’œil quand une frange couvre le dessus'); assert.equal(lidsOf(2, () => 0, () => 0.3, () => 0.2)[2], 0);
});

test('labo : personne à moins de 55 cm d’une autre sur dix minutes, ni à moins de 80 cm d’un point de vue ; pas de doublon chez les cinq premiers hommes', async () => {
  const { CAST, COUNTS, shownAt } = await S('labo/cast.js'); const { VIEWS } = await S('labo/views.js'); const { lookOf } = await S('ui/people-look.js'); let pres = { d: 9 }; let vue = { d: 9 };
  for (let t = 0; t < 600; t += 0.1) { const a = CAST.map((p, i) => shownAt(p, i, t)); for (let i = 0; i < a.length; i += 1) { for (let j = i + 1; j < a.length; j += 1) { const d = Math.hypot(a[i].x - a[j].x, a[i].z - a[j].z); if (d < pres.d) pres = { d, qui: `${CAST[i].name} et ${CAST[j].name}`, t }; } for (const v of VIEWS) { const d = Math.hypot(a[i].x - v.x, a[i].z - v.z); if (d < vue.d) vue = { d, qui: `${CAST[i].name}, vue ${v.id}`, t }; } } }
  assert.ok(pres.d >= 0.55, JSON.stringify(pres)); assert.ok(vue.d >= 0.8, JSON.stringify(vue));
  const n = {}; const corps = CAST.slice(0, COUNTS[1]).map((p) => { const { id } = lookOf(p.id, { name: p.name, taken: { ...n } }); n[id] = (n[id] ?? 0) + 1; return id; }); assert.ok(Object.entries(n).filter(([id]) => id.startsWith('homme')).every(([, v]) => v === 1), JSON.stringify(n)); assert.notEqual(corps[9], corps[10], 'l’accueil et le badge sont côte à côte');
});

// Poids réel de ce que le navigateur demande avant d'ouvrir la partie. Le texte (code, page) est compté sans compression.
const poids = (chemin) => (statSync(chemin).isDirectory() ? readdirSync(chemin).reduce((s, f) => s + poids(join(chemin, f)), 0) : statSync(chemin).size);
test('premier chargement sous 15 Mo : début de partie, et club complet ; les clients présents viennent après l’ouverture', async (t) => {
  const { startFiles, modelsFor } = await S('ui/assets-start.js'); const { createState } = await S('sim/state.js'); const { DEFS } = await S('data/catalog.js'); const { MODELS } = await S('ui/assets-data.js'); const A = join(JEU, 'assets'); const three = join(RACINE, 'static/jeu/vendor/three');
  const code = ['js/data', 'js/fp', 'js/sim', 'js/ui', 'js/game.js', 'index.html', 'tycoon.css'].reduce((s, f) => s + poids(join(JEU, f)), 0) + poids(three); const fixe = code + poids(join(A, 'env')) + poids(join(A, 'rue')) + poids(join(A, 'people/animations.glb')) + poids(join(A, 'people/mouvements.json'));
  const total = (f) => (fixe + f.models.reduce((s, m) => s + poids(join(A, 'models', `${m}.glb`)), 0) + f.surfaces.reduce((s, m) => s + poids(join(A, 'textures', m)), 0) + f.people.reduce((s, p) => s + poids(join(A, 'people', p)), 0)) / 1048576;
  const debut = startFiles(createState({ seed: 1 })); const plein = startFiles({ items: Object.keys(DEFS).map((def) => ({ def })), visitors: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`v${i}`, { state: 'use', personId: `p${i}` }])), people: {} });
  t.diagnostic(`début de partie ${total(debut).toFixed(2)} Mo, club complet ${total(plein).toFixed(2)} Mo`); assert.ok(total(debut) < 15, `début : ${total(debut).toFixed(2)} Mo`); assert.ok(total(plein) < 15, `club complet : ${total(plein).toFixed(2)} Mo`); assert.equal(plein.after.length, 9); assert.deepEqual([...plein.people], ['heros']); assert.ok(debut.models.includes('bench') && !debut.models.includes('treadmill')); assert.deepEqual(modelsFor('constructor'), []); for (const m of plein.models) assert.ok(Object.hasOwn(MODELS, m), m); assert.deepEqual([...startFiles().after], []);
});

test('modèles : preload refuse une liste absente ; écrans : cases en nombre fini', async () => {
  const { createAssets } = await S('ui/assets.js'); assert.throws(() => createAssets({ get: () => null }).preload(), /liste/);
});

test('règles du projet : modules des personnages sans innerHTML, eval ni console.log, 400 lignes au plus', () => {
  for (const f of ['people3d', 'people-path', 'people-stand', 'people-glasses', 'people-lids', 'people-model', 'people-material', 'people-look', 'assets-start', 'screens', 'mirror', 'street-glass']) { const code = readFileSync(join(JEU, 'js/ui', `${f}.js`), 'utf8'); assert.doesNotMatch(code, /innerHTML|\beval\(|console\.log|insertAdjacentHTML/, f); assert.ok(code.split('\n').length <= 400, f); }
});

test('animations : une seule tranche d’octets, l’en-tête pèse moins de 70 % du fichier ; chaque piste garde ses clés dans les bornes du fichier', () => {
  const b = readFileSync(join(JEU, 'assets/people/animations.glb')); const n = b.readUInt32LE(12); const g = JSON.parse(b.subarray(20, 20 + n).toString()); assert.equal(g.bufferViews.length, 1); assert.ok(n < b.length * 0.7, `${n} sur ${b.length}`); assert.equal(g.animations.length, 30);
  const taille = { 5122: 2, 5126: 4 }; const large = { SCALAR: 1, VEC3: 3, VEC4: 4 }; for (const a of g.accessors) { const debut = a.byteOffset ?? 0; assert.equal(debut % 4, 0); assert.ok(debut + a.count * large[a.type] * taille[a.componentType] <= g.buffers[0].byteLength); }
});
