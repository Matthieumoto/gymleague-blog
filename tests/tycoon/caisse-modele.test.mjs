// Caisse du comptoir : modèle (pièces, cotes, poids, tiroir qui sort sans rien heurter) et mouvement à l'encaissement (tiroir, ticket, écrans).
// Tout se déduit du registre de la partie : aucune règle ici.
import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { S } from './helpers.mjs';
import { lisGlb } from '../../tools/assets-check.mjs';
import { sommets } from './helpers/glb-points.mjs';

const MODELE = new URL('../../static/jeux/gym-tycoon/assets/models/till.glb', import.meta.url);
const boite = (pts) => [0, 1, 2].map((k) => { const v = pts.map((p) => p[k]); return [Math.min(...v), Math.max(...v)]; });

test('modèle : tiroir, ticket et deux écrans sont des pièces nommées ; quatre coupures, trois métaux de pièces ; 200 Ko au plus', () => {
  const { doc } = lisGlb(MODELE.pathname); const noms = doc.nodes.map((n) => n.name); for (const n of ['corps', 'tiroir', 'ticket', 'ecran', 'ecran_client']) assert.ok(noms.includes(n), n);
  const tiroir = doc.meshes[doc.nodes.find((n) => n.name === 'tiroir').mesh].primitives.map((p) => doc.materials[p.material].name); for (const m of ['billet-5', 'billet-10', 'billet-20', 'billet-50', 'cuivre', 'laiton', 'chrome', 'inox']) assert.ok(tiroir.includes(`metal-peint.${m}`), m);
  assert.ok(statSync(MODELE).size <= 200 * 1024, `${statSync(MODELE).size} octets`);
});
test('modèle : ouvert, le tiroir avance de 27 cm vers celui qui encaisse, sans descendre sous le plateau ; fermé, rien ne dépasse', async () => {
  const { RIGS } = await S('ui/rigs-data.js'); assert.ok(RIGS.till.tiroir && RIGS.till.ticket);
  const [, yf, zf] = boite(sommets('till')); const [, yo, zo] = boite(sommets('till', [['tiroir', 'position', 'z', -0.27]])); assert.ok(Math.abs(zf[0] - zo[0] - 0.27) < 0.005, `${zf[0] - zo[0]}`); assert.ok(yf[0] > -0.002 && yo[0] > -0.002); assert.ok(zf[1] - zf[0] < 0.42, 'tient sur le comptoir');
});

test('tiroir : il part de là où il est, reste ouvert, se referme, sans jamais sortir de sa course ; animations réduites : ouvert ou fermé', async () => {
  const { drawerAt, DRAWER } = await S('ui/till.js'); assert.equal(drawerAt(-1), 0); assert.equal(drawerAt(0), 0); assert.equal(drawerAt(0, { from: 0.4 }), 0.4); assert.ok(drawerAt(DRAWER.open / 2) > 0.5, 'il jaillit'); assert.equal(drawerAt(DRAWER.open + 1), 1); assert.ok(drawerAt(DRAWER.open + DRAWER.hold + DRAWER.shut) < 1e-9); assert.equal(drawerAt(99), 0);
  let avant = 0; for (let t = 0; t < 4; t += 1 / 60) { const o = drawerAt(t); assert.ok(o >= 0 && o <= 1); assert.ok(Math.abs(o - avant) < 0.25, `saut à ${t}`); avant = o; const calme = drawerAt(t, { still: true }); assert.ok(calme === 0 || calme === 1); }
});
test('ticket : imprimé ligne à ligne, puis entier ; animations réduites : tout de suite', async () => {
  const { paperAt } = await S('ui/till.js'); assert.equal(paperAt(-1), 0, 'au repos, le dernier ticket dépasse'); assert.equal(paperAt(0), 1); assert.equal(paperAt(5), 0); const vus = new Set(); let avant = 1; for (let t = 0; t < 2; t += 1 / 120) { const p = paperAt(t); assert.ok(p <= avant); avant = p; vus.add(p.toFixed(3)); assert.equal(paperAt(t, true), 0); } assert.equal(vus.size, 10);
});
test('encaissement : une vente ouvre le tiroir une fois, les trois écrans la montrent, puis tout revient ; ni achat, ni partie reprise ne l’ouvrent', async () => {
  const { createTill } = await S('ui/till.js'); const pieces = {}; const ecrans = {}; let bruits = 0; const ledger = [{ type: 'subscription', cents: 2990 }];
  const caisse = createTill({ rig: { set: (n, v) => { pieces[n] = v; } }, screen: (k) => ({ set: (d) => { ecrans[k] = d; } }), onOpen: () => { bruits += 1; } }); const image = (sec) => { for (let t = 0; t < sec; t += 1 / 60) caisse.update({ ledger, clubName: 'Les Forges' }, 1 / 60); };
  image(1); assert.deepEqual([bruits, caisse.open, ecrans.caisse, ecrans.terminal], [0, 0, { total: 0, name: 'Les Forges' }, { paid: false }], 'la vente d’avant ne rejoue pas'); ledger.push({ type: 'purchase', cents: -1000 }); image(0.5); assert.equal(bruits, 0);
  ledger.push({ type: 'subscription', cents: 3490 }); image(0.6); assert.deepEqual([bruits, pieces.tiroir > 0.95, ecrans.caisse.total, ecrans.client, ecrans.terminal], [1, true, 3490, { total: 3490 }, { paid: true }]); assert.ok(caisse.open > 0.95);
  ledger.push({ type: 'subscription', cents: 2990 }); image(0.3); assert.equal(bruits, 1, 'encore ouvert : pas de deuxième bruit'); assert.equal(ecrans.caisse.total, 2990); assert.ok(caisse.open > 0.95); image(6); assert.deepEqual([caisse.open, ecrans.caisse.total, ecrans.terminal.paid], [0, 0, false]);
});

test('écran de la caisse : le nom, « Encaisser », puis le montant et « Payé » ; un nom trop long est coupé, aucune marque', async () => {
  const { drawTill } = await S('ui/screen-till.js'); const dessine = (d) => { const mots = []; const g = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? (t) => ({ width: t.length * 24 }) : k === 'fillText' ? (t) => mots.push(t) : () => {}), set: (o, k, v) => { o[k] = v; return true; } }); drawTill(g, 1024, 640, d); return mots; };
  const attente = dessine({ name: 'Les Forges' }); for (const m of ['Les Forges', 'Encaisser', 'Prêt']) assert.ok(attente.includes(m), m); const vendu = dessine({ total: 2990, name: 'Une salle au nom vraiment très long' }); assert.ok(vendu.includes('Payé')); assert.ok(vendu.some((m) => /29,90/.test(m))); assert.ok(vendu.some((m) => m.endsWith('…'))); assert.ok(!vendu.includes('Encaisser'));
});
test('cloche : son bouton est une pièce à part, qui s’enfonce de 7 mm sans traverser le socle', async () => {
  const { RIGS } = await S('ui/rigs-data.js'); assert.ok(RIGS.bell.bouton); const { doc } = lisGlb(new URL('../../static/jeux/gym-tycoon/assets/models/bell.glb', import.meta.url).pathname); const bouton = doc.nodes.find((n) => n.name === 'bouton'); assert.equal(bouton.children.length, 1, 'le pivot porte sa forme');
  const haut = (moves) => boite(sommets('bell', moves))[1][1]; assert.ok(Math.abs(haut([]) - haut([['bouton', 'position', 'y', -0.007]]) - 0.007) < 1e-6, 'lui seul descend'); assert.ok(haut([['bouton', 'position', 'y', -0.007]]) > 0.0514, 'enfoncé, il dépasse encore du dôme');
});
