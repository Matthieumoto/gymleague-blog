// Contrôle de la page labo dans un vrai navigateur (hors « node --test » : il lui faut Chromium et une carte graphique).
// Usage : node tests/tycoon/labo-navigateur.mjs [dossier de captures]     Port : 8181 (variable LABO_PORT).
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../static');
const PORT = Number(process.env.LABO_PORT ?? 8181); const PAGE = '/jeux/gym-tycoon/labo.html'; const CAPTURES = process.argv[2];
const TYPES = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.webp': 'image/webp', '.glb': 'model/gltf-binary' };
const dire = (texte) => process.stdout.write(`${texte}\n`);
let absents = [];                    // morceaux d'adresse servis en 404, pour essayer les replis

const serveur = http.createServer(async (q, r) => {
  const chemin = path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); const fichier = path.join(RACINE, chemin);
  try { if (!fichier.startsWith(RACINE + path.sep) || absents.some((a) => chemin.includes(a))) throw new Error('absent'); const d = await readFile(fichier); r.writeHead(200, { 'content-type': TYPES[path.extname(fichier)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); } catch { r.writeHead(404); r.end(); }
});
await new Promise((ok, ko) => { serveur.on('error', ko); serveur.listen(PORT, '127.0.0.1', ok); });
const navigateur = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--host-resolver-rules=MAP ailleurs.test 127.0.0.1'] });

async function ouvre(requete = '', hote = '127.0.0.1') {
  const page = await navigateur.newPage({ viewport: { width: 1280, height: 720 } }); const erreurs = []; const demandes = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) erreurs.push(m.text()); }); page.on('pageerror', (e) => erreurs.push(String(e))); page.on('request', (r) => demandes.push(new URL(r.url()).pathname));
  await page.goto(`http://${hote}:${PORT}${PAGE}${requete}`); return { page, erreurs, demandes };
}
const pret = (page) => page.waitForFunction(() => document.documentElement.dataset.etat === 'pret', null, { timeout: 60000 });
const pose = (page) => page.evaluate(() => { const { position: p, rotation: r } = window.labo.camera; return [p.x, p.y, p.z, r.y, r.x]; });
const couleurs = (page) => page.evaluate(() => { const l = window.labo; l.draw(); const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(l.renderer.domElement, 0, 0, 64, 36); return new Set(new Uint32Array(g.getImageData(0, 0, 64, 36).data.buffer)).size; });

const essais = {
  async 'hors de la machine locale : le message seul, Three.js jamais demandé'() {
    const { page, demandes } = await ouvre('', 'ailleurs.test'); await page.waitForTimeout(800);
    assert.equal((await page.innerText('body')).trim(), 'Page de développement'); assert.ok(!demandes.some((d) => d.includes('three') || d.includes('assets/')), demandes.join(' ')); await page.close();
  },
  async 'chargement propre, commandes, comparaison, qualité, marche'() {
    const { page, erreurs } = await ouvre(); const debut = Date.now(); await pret(page); dire(`   prêt en ${Date.now() - debut} ms`);
    assert.ok(await couleurs(page) > 200, 'image vide'); assert.deepEqual(await page.evaluate(() => window.labo.problems), []);
    const depart = await pose(page); await page.keyboard.press('Digit4'); await page.waitForTimeout(150); assert.notDeepEqual(await pose(page), depart, 'touche 4'); await page.keyboard.press('KeyM'); await page.waitForTimeout(150); assert.equal(await page.innerText('.machine'), 'Banc bleu'); await page.keyboard.press('Shift+KeyM'); await page.waitForTimeout(100); assert.equal(await page.innerText('.machine'), 'Vélo droit', 'Maj M revient en arrière'); await page.keyboard.press('Digit4'); await page.waitForTimeout(150);
    await page.keyboard.down('KeyS'); await page.waitForTimeout(400); await page.keyboard.up('KeyS'); const recul = await pose(page); await page.waitForTimeout(100); assert.deepEqual(await pose(page), recul, 'arrêt au relâchement');
    await page.mouse.move(640, 300); await page.mouse.down(); await page.mouse.move(700, 320, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(100); assert.notEqual((await pose(page))[3], recul[3], 'regard à la souris');
    await page.keyboard.press('Escape'); await page.evaluate(() => document.exitPointerLock()); await page.waitForTimeout(200);
    await page.getByRole('button', { name: 'Avant' }).click(); await page.waitForTimeout(400); assert.ok(await page.evaluate(() => window.labo.scene.getObjectByName('avant').visible && !window.labo.scene.getObjectByName('meubles').parent.visible));
    await page.getByRole('button', { name: 'Après' }).click(); const rendus = await page.evaluate(() => { const l = window.labo; l.goTo('miroir'); l.draw(); const a = l.mirror.renders; l.goTo('vitrine'); l.draw(); const b = l.mirror.renders; l.goTo('miroir'); l.draw(); return [b - a, l.mirror.renders - b]; }); assert.deepEqual(rendus, [0, 1], 'le miroir ne se dessine que dans le champ');
    for (const [nom, id] of [['Basse', 'bas'], ['Moyenne', 'moyen'], ['Haute', 'haut']]) { await page.getByRole('button', { name: nom }).click(); await page.waitForFunction((x) => window.labo.pbr.quality === x, id); await page.evaluate(() => window.labo.pbr.ready()); await page.waitForTimeout(300); assert.ok(await couleurs(page) > 200, nom); }
    const textures = () => page.evaluate(() => { window.labo.draw(); return window.labo.renderer.info.memory.textures; }); const avant = await textures(); for (const id of ['bas', 'haut', 'bas', 'haut']) await page.evaluate((x) => window.labo.setQuality(x), id); assert.ok(await textures() <= avant, 'textures non libérées');
    await page.setViewportSize({ width: 900, height: 700 }); await page.waitForTimeout(300); assert.deepEqual(await page.evaluate(() => { const c = document.getElementById('scene'); return [c.clientWidth, c.clientHeight]; }), [900, 700]); assert.deepEqual(erreurs, []); await page.close();
  },
  async 'fichiers absents : couleur unie, silhouette simple, message, la page vit'() {
    absents = ['caoutchouc/color', 'fonte/', 'env/', 'models/kettlebell.glb', 'models/treadmill', 'assets/rue/', 'people/femme-tshirt/'];
    const { page, erreurs } = await ouvre(); await pret(page); const problemes = await page.evaluate(() => window.labo.problems); for (const mot of ['caoutchouc', 'fonte', 'kettlebell', 'treadmill', 'rue', 'femme-tshirt']) assert.ok(problemes.some((p) => p.includes(mot)), `${mot} : ${problemes.join(' | ')}`); assert.ok(await couleurs(page) > 150);
    const gens = await page.evaluate(() => window.labo.crowd.cast.map((p) => [p.group.userData.look.id, Boolean(p.group.userData.person), Boolean(p.group.userData.simple)])); assert.ok(gens.filter((g) => g[0] === 'femme-tshirt').every((g) => !g[1] && g[2]), 'silhouette de remplacement'); assert.ok(gens.filter((g) => g[0] !== 'femme-tshirt').every((g) => g[1] && !g[2]));
    const places = await page.evaluate(() => { const l = window.labo; l.freeze(true); for (let i = 0; i < 90; i += 1) l.step(1 / 60); return l.crowd.cast.filter((p) => p.group.userData.simple).map((p) => { const { x, y, z } = p.group.position; return [Math.hypot(x, z) > 1, p.group.userData.simple.position.length()]; }); }); assert.ok(places.every(([loin, decale]) => loin && decale === 0), `le repli est visé à sa place : ${JSON.stringify(places)}`);
    assert.ok(await page.locator('.message').isVisible()); assert.deepEqual(erreurs.filter((e) => !e.includes('404')), []); if (CAPTURES) await page.screenshot({ path: path.join(CAPTURES, 'essai-fichiers-absents.png') }); absents = []; await page.close();
  },
  async 'copie de matières : aucune texture perdue après changement de qualité ; miroir coupé, il le reste'() {
    const { page, erreurs } = await ouvre('?qualite=haut'); await pret(page);
    const r = await page.evaluate(async () => {
      const l = window.labo; const banc = l.room.stations.get('banc-2').group; l.batch.remove(banc); l.batch.update(); l.draw(); const vivantes = () => { l.draw(); return l.renderer.info.memory.textures; }; const debut = vivantes(); const suite = [];
      for (const id of ['moyen', 'haut', 'moyen', 'haut']) { const annule = l.assets.ownMaterials(banc); banc.traverse((o) => { if (o.isMesh) { o.material.transparent = true; o.material.opacity = 0.45; } }); await l.setQuality(id); l.draw(); annule(); suite.push(vivantes()); }
      l.mirror.setEnabled(false); await l.setQuality('moyen'); l.draw(); const coupe = [Boolean(l.scene.getObjectByName('glace')), l.mirror.memory]; l.mirror.setEnabled(true); l.batch.add(banc); l.batch.update(); l.draw();
      return { debut, suite, coupe, remis: Boolean(l.scene.getObjectByName('glace')) };
    });
    assert.ok(r.suite.every((n) => n <= r.debut), JSON.stringify(r)); assert.deepEqual(r.coupe, [false, 0]); assert.equal(r.remis, true); assert.deepEqual(erreurs, []); dire(`   textures : ${r.debut} au départ, puis ${r.suite.join(', ')}`); await page.close();
  },
  async 'râtelier : un second stock remplace le premier, poids gravés, tampons libérés'() {
    const { page, erreurs } = await ouvre(); await pret(page);
    const r = await page.evaluate(() => {
      const l = window.labo; const rack = l.assets.create('dumbbell_rack'); const groupes = () => rack.children.filter((o) => o.name === 'halteres'); const un = l.assets.stockRack(rack); let liberes = 0; for (const o of un.children) if (o.isInstancedMesh) o.addEventListener('dispose', () => { liberes += 1; });
      const plein = un.children.filter((o) => o.isInstancedMesh).reduce((s, o) => s + o.count, 0); const chiffres = Boolean(un.getObjectByName('poids')); const deux = l.assets.stockRack(rack, (f) => f.kg >= 10); const seul = groupes().length; const reste = deux.children.filter((o) => o.isInstancedMesh).reduce((s, o) => s + o.count, 0); l.assets.clearStock(rack);
      return { plein, chiffres, seul, reste, liberes, vide: groupes().length };
    });
    assert.deepEqual(r, { plein: 40, chiffres: true, seul: 1, reste: 20, liberes: 3, vide: 0 }); assert.deepEqual(erreurs, []); await page.close();
  },
  async 'coupure passagère : les fichiers sont redemandés une fois le serveur revenu'() {
    absents = ['fonte/', 'models/kettlebell.glb']; const { page } = await ouvre(); await pret(page); absents = [];
    const r = await page.evaluate(async () => { const l = window.labo; const avant = Boolean(l.pbr.get('fonte').map); await l.pbr.load(['fonte']); const modele = await l.assets.load('kettlebell'); return [avant, Boolean(l.pbr.get('fonte').map), modele?.name, l.pbr.errors().length]; });
    assert.deepEqual(r, [false, true, 'kettlebell', 0]); await page.close();
  },
  async 'écrans : un appareil vendu rend sa case, au-delà la case est partagée'() {
    const { page, erreurs } = await ouvre('?clients=0'); await pret(page);
    const r = await page.evaluate(async () => {
      const { createScreens } = await import('/jeux/gym-tycoon/js/ui/screens.js'); const ecrans = createScreens(); const l = window.labo; const tapis = () => l.assets.create('treadmill'); const uv = (g) => { let v = null; g.getObjectByName('ecran').traverse((o) => { if (o.isMesh) v = o.geometry.attributes.uv.getX(0); }); return v; };
      const [a, b, c, d] = [tapis(), tapis(), tapis(), tapis()]; const [ea, eb, ec] = [a, b, c].map((g) => ecrans.attach(g, 'tapis')); let liberes = 0; b.getObjectByName('ecran').traverse((o) => { if (o.isMesh) o.geometry.addEventListener('dispose', () => { liberes += 1; }); });
      const avant = [uv(a), uv(b), uv(c)]; eb.release(); eb.release(); const ed = ecrans.attach(d, 'tapis'); const apres = uv(d); ea.set({ speed: 9 }); ecrans.update(1); const nul = ecrans.attach(d, 'tapis', 'absent'); ecrans.dispose(); return { avant, apres, liberes, tous: Boolean(ea && eb && ec && ed), nul };
    });
    assert.equal(r.tous, true); assert.notEqual(r.avant[0], r.avant[1]); assert.equal(r.avant[2], r.avant[1], 'troisième tapis : case partagée'); assert.equal(r.liberes, 1); assert.equal(r.nul, null); assert.deepEqual(erreurs, []); await page.close();
  },
  async 'reflet de la vitrine : pris sans les gens, et le miroir du joueur ne saute pas, même en qualité basse'() {
    for (const qualite of ['bas', 'haut']) {
      const { page, erreurs } = await ouvre(`?clients=13&vue=miroir&qualite=${qualite}&heure=19.8`); await pret(page);
      const r = await page.evaluate(() => {
        const l = window.labo; l.freeze(true); const c = document.createElement('canvas'); c.width = 160; c.height = 90; const g = c.getContext('2d', { willReadFrequently: true }); const image = () => { l.draw(); g.drawImage(l.renderer.domElement, 0, 0, 160, 90); return g.getImageData(0, 0, 160, 90).data; }; const ecart = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 1) s += Math.abs(a[i] - b[i]); return s / a.length; };
        let vus = -1; const { group } = l.crowd.cast[0]; const cube = l.THREE.CubeCamera.prototype.update; l.THREE.CubeCamera.prototype.update = function update(...a) { vus = l.crowd.cast.filter((p) => p.group.visible).length; return cube.apply(this, a); };
        const pire = []; for (const decalage of [0, 1]) { for (let i = 0; i < 6 + decalage; i += 1) { l.step(0); image(); } let avant = image(); l.street.renewReflection(); let max = 0; for (let i = 0; i < 4; i += 1) { l.step(0); const n = image(); max = Math.max(max, ecart(avant, n)); avant = n; } pire.push(max); }
        l.THREE.CubeCamera.prototype.update = cube; return { pire, vus, visible: group.visible };
      });
      assert.ok(Math.max(...r.pire) < 4, `${qualite} : saut de ${r.pire.map((v) => v.toFixed(1))}`); assert.equal(r.vus, 0, 'personne sur la photo de la salle'); assert.equal(r.visible, true); assert.deepEqual(erreurs, []); await page.close();
    }
  },
  async 'rue : de vrais corps devant, les silhouettes au fond, jamais les deux au même endroit ; rien en qualité basse'() {
    const { page, erreurs } = await ouvre('?clients=0'); await pret(page);
    const r = await page.evaluate(async () => {
      const l = window.labo; l.freeze(true); const { Matrix4, Vector3 } = l.THREE; const m = new Matrix4(); let corps = 0; let doubles = 0; let vues = 0; const foule = l.scene.getObjectByName('passants');
      for (let i = 0; i < 60 * 60; i += 1) { l.step(1 / 60); if (i % 30) continue; vues += 1; const vrais = l.street.mesh.children.filter((o) => o.visible && o.getObjectByName('corps-leger')); corps = Math.max(corps, vrais.length); for (let k = 0; k < foule.count; k += 1) { foule.getMatrixAt(k, m); const e = m.elements; if (Math.hypot(e[0], e[2]) < 1e-3) continue; const p = new Vector3().setFromMatrixPosition(m); if (vrais.some((o) => o.position.distanceTo(p) < 0.35)) doubles += 1; } }
      const haut = l.street.closeWalkers; await l.setQuality('bas'); l.step(1 / 60); const caches = l.street.mesh.children.filter((o) => o.visible && o.getObjectByName('corps-leger')).length; return { corps, doubles, vues, haut, caches };
    });
    assert.ok(r.corps >= 1 && r.corps <= 3, JSON.stringify(r)); assert.equal(r.doubles, 0); assert.equal(r.caches, 0, 'qualité basse'); assert.deepEqual(erreurs, []); await page.close();
  },
  async 'gens : couloir de portage à place fixe, rotations bornées, marcheurs jamais emmêlés, le joueur absent n’apparaît pas dans sa vue'() {
    const { page, erreurs } = await ouvre('?clients=30'); await pret(page);
    const r = await page.evaluate(() => {
      const l = window.labo; l.freeze(true); const { cast } = l.crowd; const debout = cast.filter((p) => ['walk', 'stand', 'pose', 'badge'].includes(p.role) || p.station === 'couloir'); const cap = new Map(debout.map((p) => [p, p.group.rotation.y])); let tour = 0; let pres = { d: 9 }; const porteur = cast.find((p) => p.station === 'couloir'); const xs = []; const joue = new Set();
      for (let i = 0; i < 60 * 45; i += 1) { l.step(1 / 60); xs.push(porteur.group.position.x); joue.add(porteur.group.userData.person.move); for (const p of debout) { const y = p.group.rotation.y; const d = Math.abs(Math.atan2(Math.sin(y - cap.get(p)), Math.cos(y - cap.get(p)))) * 60; if (i > 30) tour = Math.max(tour, d); cap.set(p, y); } if (i % 6 === 0) for (let a = 0; a < debout.length; a += 1) for (let b = a + 1; b < debout.length; b += 1) { const d = Math.hypot(debout[a].group.position.x - debout[b].group.position.x, debout[a].group.position.z - debout[b].group.position.z); if (d < pres.d) pres = { d, qui: [debout[a].name, debout[b].name] }; } }
      return { tour: tour * 180 / Math.PI, pres, parcours: Math.max(...xs) - Math.min(...xs), joue: [...joue].sort() };
    });
    assert.ok(r.tour < 250, `${r.tour.toFixed(0)}°/s`); assert.ok(r.pres.d > 0.5, JSON.stringify(r.pres)); assert.ok(r.parcours > 2.8, String(r.parcours)); assert.deepEqual(r.joue, ['portage', 'portage-arret']); assert.deepEqual(erreurs, []); dire(`   rotation ${r.tour.toFixed(0)}°/s, plus proche ${r.pres.d.toFixed(2)} m (${r.pres.qui.join(' et ')})`); await page.close();
    absents = ['people/heros/']; const sans = await ouvre('?clients=0'); await pret(sans.page); const masques = await sans.page.evaluate(() => { const m = new Set(); window.labo.player.group.traverse((o) => { if (o.isMesh) m.add(o.layers.mask); }); return [...m]; }); assert.deepEqual(masques, [2], 'silhouette du joueur : reflet seulement'); absents = []; await sans.page.close();
  },
  async 'heure, nombre de clients et appels de dessin : moins de 250 avec 13 clients et le miroir'() {
    const { page, erreurs } = await ouvre('?clients=13&vue=ensemble'); await pret(page); const appels = await page.evaluate(() => { const l = window.labo; l.freeze(true); const max = {}; for (const v of ['ensemble', 'miroir', 'force', 'accueil', 'charges']) { l.goTo(v); max[v] = 0; for (let i = 0; i < 6; i += 1) { l.step(1 / 60); l.draw(); max[v] = Math.max(max[v], l.renderer.info.render.calls); } } return max; }); dire(`   appels : ${JSON.stringify(appels)}`); assert.ok(Math.max(...Object.values(appels)) < 250, JSON.stringify(appels));
    await page.getByLabel('Heure de la rue').fill('19.5'); await page.waitForTimeout(200); assert.equal(await page.evaluate(() => window.labo.street.hour), 19.5); assert.equal(await page.innerText('.heure'), '19 h 30');
    const nombre = () => page.evaluate(() => window.labo.crowd.size); await page.getByRole('button', { name: '30', exact: true }).click(); await page.waitForFunction(() => window.labo.crowd.cast.length === 30 && window.labo.crowd.cast.every((p) => p.group.userData.person)); await page.getByRole('button', { name: '0', exact: true }).click(); await page.waitForTimeout(200); assert.equal(await nombre(), 0); assert.deepEqual(erreurs, []); await page.close();
  },
  async 'personne : apparence stable, installation sans saut, machine rendue au repos, tout est libéré'() {
    const { page, erreurs } = await ouvre('?clients=0'); await pret(page);
    const r = await page.evaluate(async () => {
      const l = window.labo; l.freeze(true); const compte = () => { l.step(1 / 60); l.draw(); return { ...l.renderer.info.memory }; }; const poste = l.room.stations.get('banc-2'); const barre = poste.group.getObjectByName('barre'); const repos = barre.position.toArray(); l.goTo('force'); compte();
      const vie = async (id) => {
        const m = l.people.createPerson(id, { name: 'Malik' }); l.scene.getObjectByName('meubles').add(m); await l.people.ready(); const s = m.userData; const pas = (v, station, n) => { let saut = 0; for (let i = 0; i < n; i += 1) { const a = m.position.clone(); l.people.updatePerson(m, typeof v === 'function' ? v(i) : v, 1 / 60, 0, station); l.step(1 / 60); if (i) saut = Math.max(saut, a.distanceTo(m.position)); } return saut; };
        const marche = pas((i) => ({ x: 9.6 - i * 0.02, z: 6.3, state: 'walk' }), null, 60); const enMarche = s.person.move; const cap = Math.round(m.rotation.y * 100) / 100; const assis = pas({ x: 8.4, z: 6.3, state: 'use' }, poste, 90); const couche = s.person.move; const place = m.position.toArray().map((v) => Math.round(v * 1000) / 1000); const bouge = barre.position.toArray();
        const debout = pas({ x: 8.4, z: 6.3, state: 'idle' }, null, 30); pas({ x: 8.4, z: 6.3, state: 'idle' }, null, 200); const rendu = barre.position.toArray(); const look = JSON.stringify(s.look); l.people.disposePerson(m); return { marche, enMarche, cap, assis, couche, place, bouge, debout, rendu, look, parent: Boolean(m.parent) };
      };
      const un = await vie('client-7'); const apres = compte(); const deux = await vie('client-7'); const fin = compte(); return { un, deux, repos, apres, fin, reste: l.people.count };
    });
    assert.equal(r.un.look, r.deux.look); assert.equal(r.un.enMarche, 'marche'); assert.equal(r.un.couche, 'developpe'); assert.ok(Math.abs(r.un.cap - Math.PI / 2) < 0.05, `cap ${r.un.cap}`); assert.ok(r.un.assis < 0.12 && r.un.debout < 0.12, `saut ${r.un.assis} ${r.un.debout}`); assert.deepEqual(r.un.place, [7.5, 0, -7.5]);
    assert.notDeepEqual(r.un.bouge, r.repos, 'la barre a bougé'); assert.ok(r.un.rendu.every((v, i) => Math.abs(v - r.repos[i]) < 1e-3), 'barre revenue sur ses crochets'); assert.equal(r.un.parent, false); assert.equal(r.reste, 1, 'le joueur seul'); assert.ok(r.fin.textures <= r.apres.textures && r.fin.geometries <= r.apres.geometries, JSON.stringify([r.apres, r.fin])); assert.deepEqual(erreurs, []); await page.close();
  },
};

let echecs = 0;
for (const [nom, essai] of Object.entries(essais)) { try { await essai(); dire(`OK     ${nom}`); } catch (e) { echecs += 1; dire(`ERREUR ${nom}\n${e.stack}`); } }
await navigateur.close(); serveur.close(); process.exitCode = echecs ? 1 : 0;
