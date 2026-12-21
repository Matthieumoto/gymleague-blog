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
    const depart = await pose(page); await page.keyboard.press('Digit4'); await page.waitForTimeout(150); assert.notDeepEqual(await pose(page), depart, 'touche 4');
    await page.keyboard.down('KeyS'); await page.waitForTimeout(400); await page.keyboard.up('KeyS'); const recul = await pose(page); await page.waitForTimeout(100); assert.deepEqual(await pose(page), recul, 'arrêt au relâchement');
    await page.mouse.move(640, 300); await page.mouse.down(); await page.mouse.move(700, 320, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(100); assert.notEqual((await pose(page))[3], recul[3], 'regard à la souris');
    await page.keyboard.press('Escape'); await page.evaluate(() => document.exitPointerLock()); await page.waitForTimeout(200);
    await page.getByRole('button', { name: 'Avant' }).click(); await page.waitForTimeout(400); assert.ok(await page.evaluate(() => window.labo.scene.getObjectByName('avant').visible && !window.labo.scene.getObjectByName('machines').parent.visible));
    await page.getByRole('button', { name: 'Après' }).click(); const rendus = await page.evaluate(() => { const l = window.labo; l.goTo('miroir'); l.draw(); const a = l.mirror.renders; l.goTo('vitrine'); l.draw(); const b = l.mirror.renders; l.goTo('miroir'); l.draw(); return [b - a, l.mirror.renders - b]; }); assert.deepEqual(rendus, [0, 1], 'le miroir ne se dessine que dans le champ');
    for (const [nom, id] of [['Basse', 'bas'], ['Moyenne', 'moyen'], ['Haute', 'haut']]) { await page.getByRole('button', { name: nom }).click(); await page.waitForFunction((x) => window.labo.pbr.quality === x, id); await page.evaluate(() => window.labo.pbr.ready()); await page.waitForTimeout(300); assert.ok(await couleurs(page) > 200, nom); }
    const textures = () => page.evaluate(() => { window.labo.draw(); return window.labo.renderer.info.memory.textures; }); const avant = await textures(); for (const id of ['bas', 'haut', 'bas', 'haut']) await page.evaluate((x) => window.labo.setQuality(x), id); assert.ok(await textures() <= avant, 'textures non libérées');
    await page.setViewportSize({ width: 900, height: 700 }); await page.waitForTimeout(300); assert.deepEqual(await page.evaluate(() => { const c = document.getElementById('scene'); return [c.clientWidth, c.clientHeight]; }), [900, 700]); assert.deepEqual(erreurs, []); await page.close();
  },
  async 'fichiers absents : couleur unie, message, la page vit'() {
    absents = ['caoutchouc/color', 'fonte/', 'env/', 'models/kettlebell'];
    const { page, erreurs } = await ouvre(); await pret(page); const problemes = await page.evaluate(() => window.labo.problems); assert.equal(problemes.length, 7, problemes.join(' | ')); assert.ok(await couleurs(page) > 150);
    assert.ok(await page.locator('.message').isVisible()); assert.deepEqual(erreurs.filter((e) => !e.includes('404')), []); if (CAPTURES) await page.screenshot({ path: path.join(CAPTURES, 'essai-fichiers-absents.png') }); absents = []; await page.close();
  },
  async 'copie de matières : aucune texture perdue après changement de qualité ; miroir coupé, il le reste'() {
    const { page, erreurs } = await ouvre('?qualite=haut'); await pret(page);
    const r = await page.evaluate(async () => {
      const l = window.labo; const banc = l.scene.getObjectByName('bench'); l.draw(); const vivantes = () => { l.draw(); return l.renderer.info.memory.textures; }; const debut = vivantes(); const suite = [];
      for (const id of ['moyen', 'haut', 'moyen', 'haut']) { const annule = l.assets.ownMaterials(banc); banc.traverse((o) => { if (o.isMesh) { o.material.transparent = true; o.material.opacity = 0.45; } }); await l.setQuality(id); l.draw(); annule(); suite.push(vivantes()); }
      l.mirror.setEnabled(false); await l.setQuality('moyen'); l.draw(); const coupe = [Boolean(l.scene.getObjectByName('glace')), l.mirror.memory]; l.mirror.setEnabled(true); l.draw();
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
    absents = ['fonte/', 'models/kettlebell']; const { page } = await ouvre(); await pret(page); absents = [];
    const r = await page.evaluate(async () => { const l = window.labo; const avant = Boolean(l.pbr.get('fonte').map); await l.pbr.load(['fonte']); const modele = await l.assets.load('kettlebell'); return [avant, Boolean(l.pbr.get('fonte').map), modele?.name, l.pbr.errors().length]; });
    assert.deepEqual(r, [false, true, 'kettlebell', 0]); await page.close();
  },
};

let echecs = 0;
for (const [nom, essai] of Object.entries(essais)) { try { await essai(); dire(`OK     ${nom}`); } catch (e) { echecs += 1; dire(`ERREUR ${nom}\n${e.stack}`); } }
await navigateur.close(); serveur.close(); process.exitCode = echecs ? 1 : 0;
