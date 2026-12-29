// Rendu de la déco : teintes par matière, murs et sols, formes simples, ordre des cadeaux, ombre d'un meuble enlevé, applique en vue plan.
import './three-node.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { S } from './helpers.mjs'; import { lisGlb } from '../../tools/assets-check.mjs';
const THREE = await import('three'); const MODELES = fileURLToPath(new URL('../../static/jeux/gym-tycoon/assets/models/', import.meta.url)); const ROUGE = '#d62828'; const BLEU = '#2457c5'; const hexa = (c) => `#${c.getHexString()}`;
const crayon = new Proxy({ createRadialGradient: () => ({ addColorStop() {} }), measureText: () => ({ width: 40 }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
function toile(t) { const avant = globalThis.document; globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => crayon }) }; t.after(() => { if (avant === undefined) delete globalThis.document; else globalThis.document = avant; }); }
const moteur = { capabilities: { getMaxAnisotropy: () => 1 }, initTexture() {} };

test('colorsOf : structure et détails ont chacun un effet sur tous les modèles, sans se marcher dessus', async () => {
  const { colorsOf } = await S('ui/tints.js'); const { DEFS } = await S('data/catalog.js'); const { MODELS } = await S('ui/assets-data.js'); assert.equal(colorsOf([null, null], 'bench'), null); let vus = 0;
  for (const def of Object.keys(DEFS)) {
    const f = `${MODELES}${def}.glb`; if (!existsSync(f)) continue; vus += 1; const noms = [...new Set(lisGlb(f).doc.materials.map((m) => MODELS[def].dress?.[m.name] ?? m.name))]; const [a, b] = [colorsOf([ROUGE, null], def), colorsOf([null, BLEU], def)].map((t) => noms.filter((n) => t[n]));
    assert.ok(a.length, `${def} : structure sans effet`); assert.ok(b.length, `${def} : détails sans effet`); assert.deepEqual(a.filter((n) => b.includes(n)), [], def);
  }
  assert.ok(vus >= 15, String(vus)); for (const def of ['lat_pulldown', 'leg_curl']) assert.equal(hexa(colorsOf([null, BLEU], def)['metal-peint.rouge']), BLEU); assert.equal(colorsOf([ROUGE, null], 'wc')['metal-peint.stratifie-bleu'], undefined, 'la porte garde sa couleur');
});
test('createPans : une matière par pan, reposée si une image la remet d’origine, rendue quand le choix part', async () => {
  const { createPans } = await S('ui/tints.js'); const m = new Map(); const demande = []; const matiere = (n) => { demande.push(n); if (!m.has(n)) m.set(n, new THREE.MeshStandardMaterial()); return m.get(n); }; const pans = createPans(matiere); const rien = { murs: null, sol: null, accueil: null };
  assert.equal(pans(rien), false); assert.deepEqual(demande, [], 'sans choix, aucune matière touchée'); assert.equal(pans({ ...rien, murs: BLEU }), true); const mur = m.get('mur-peint'); const teinte = mur.color.clone(); assert.notEqual(mur.color.getHex(), 0xffffff); assert.equal(pans({ ...rien, murs: BLEU }), false);
  mur.color.setHex(0xffffff); assert.equal(pans({ ...rien, murs: BLEU }), false); assert.ok(mur.color.equals(teinte), 'reposée'); assert.equal(pans(rien), true); assert.equal(mur.color.getHex(), 0xffffff); assert.equal(pans(rien), false); assert.deepEqual([...m.keys()], ['mur-peint']);
});
test('paintSimple : structure, détails, retour d’origine, même pendant la fabrication', async () => {
  const { paintSimple } = await S('ui/tints.js'); const { buildMachine, startBuild } = await S('ui/machines.js'); const couleurs = (r) => { const l = []; r.traverse((o) => { if (o.isMesh) l.push((o.userData.realMat ?? o.material).color.getHexString()); }); return l; };
  for (const def of ['vending', 'bin', 'wait_bench', 'wall_mirror']) { const r = buildMachine(def); const avant = couleurs(r); paintSimple(r, [ROUGE, null]); const un = couleurs(r); assert.equal(un[0], 'd62828', def); assert.deepEqual(un.filter((c, i) => avant[i] !== avant[0]), avant.filter((c) => c !== avant[0]), def); paintSimple(r, [ROUGE, BLEU]); assert.ok(couleurs(r).includes('2457c5'), def); paintSimple(r, [null, null]); assert.deepEqual(couleurs(r), avant, def); }
  const r = buildMachine('bin'); const b = startBuild(r); paintSimple(r, [ROUGE, BLEU]); b.update(5); assert.deepEqual(couleurs(r).slice(0, 2), ['d62828', '2457c5'], 'la machine finie porte ses couleurs');
});
test('inOrder : seules les pièces montrées, rangées devant ; rien n’est renvoyé à la carte sans changement', async () => {
  const { inOrder } = await S('ui/gifts.js'); const plan = (x) => new THREE.PlaneGeometry(1, 1).translate(x, 0, 0); const { geometry, upTo } = inOrder(['a', 'b', 'c'].map((id, i) => ({ id, geometry: plan(i * 10) }))); const vus = (n) => [...new Set(Array.from(geometry.index.array.slice(0, n), (i) => Math.round(geometry.attributes.position.getX(i) / 10)))];
  for (const [ids, attendu] of [['abc', [0, 1, 2]], ['c', [2]], ['ac', [0, 2]], ['', []], ['abc', [0, 1, 2]]]) { const n = upTo((id) => ids.includes(id)); assert.equal(n, ids.length * 6); assert.deepEqual(vus(n), attendu, ids); }
  const { version } = geometry.index; assert.equal(upTo(() => true), 18); assert.equal(geometry.index.version, version);
});
test('applique du fond enlevée : elle reste cachée en vue plan, image après image ; remise, elle suit son mur', async (t) => {
  toile(t); const { createGifts } = await S('ui/gifts.js'); const { createPbr } = await S('ui/pbr.js'); const { createBatch } = await S('ui/batch.js'); const g = (await S('game.js')).Game.fresh(); globalThis.Image ??= class { async decode() {} }; const pbr = createPbr(moteur); const monde = new THREE.Group(); const mur = [];
  const c = createGifts(monde, g.plan(), { stage: { pbr, batch: createBatch(pbr), assets: { create: () => null } }, room: { addDeco: (id, o) => { if (id === 'wall_right') mur.push(...o); } }, still: () => true }); const lampe = monde.getObjectByName('lampe-fond'); const vue = () => { for (let o = lampe; o; o = o.parent) if (!o.visible) return false; return true; };
  const image = (on = true) => { mur.forEach((o) => { o.visible = on; }); }; const etat = (caches) => ({ items: [], ...(caches.length ? { decor: { caches } } : {}) }); const cache = etat(['lampe-fond']);
  c.setView('plan'); c.update(etat([]), 0.1); image(); assert.equal(vue(), false, 'pas encore reçue'); c.show({ objects: ['lampe-fond'] }); image(); assert.equal(vue(), true);
  for (let i = 0; i < 90; i += 1) { c.update(cache, 1 / 60); image(); assert.equal(vue(), false, `image ${i}`); } c.update(etat([]), 1 / 60); image(); assert.equal(vue(), true); image(false); assert.equal(vue(), false, 'mur abaissé'); c.dispose();
});
test('bandeau blanc : sa matière n’est pas celle des murs, qui se peignent sans lui', async () => {
  const { createPbr } = await S('ui/pbr.js'); const { createSurfaces } = await S('ui/room-surfaces.js'); const { createPans } = await S('ui/tints.js'); const s = createSurfaces(createPbr(moteur), (await S('game.js')).Game.fresh().plan(), { value: 1 }); const [mur, bandeau] = [s.panelMaterial('mur-peint'), s.panelMaterial('mur-peint', { color: '#ffffff' })];
  assert.notEqual(bandeau, mur); assert.equal(s.panelMaterial('mur-peint', { color: '#ffffff' }), bandeau); assert.equal(s.panelMaterial('mur-peint', {}), mur); assert.equal(bandeau.customProgramCacheKey(), mur.customProgramCacheKey(), 'même programme'); const avant = bandeau.color.getHex(); createPans((n) => s.panelMaterial(n))({ murs: BLEU }); assert.equal(bandeau.color.getHex(), avant); assert.notEqual(mur.color.getHex(), avant);
});
test('meuble enlevé : son ombre de contact part avec lui, et revient', async (t) => {
  toile(t); const { createItems } = await S('ui/items.js'); let liste = []; const items = createItems(new THREE.Group(), { stage: {}, floor: { set: (l) => { liste = l.map((x) => x.name); }, imprint() {} } }); const plante = new THREE.Group(); items.setFixed([{ name: 'desk', matrix: plante.matrixWorld }, { name: 'plant', matrix: plante.matrixWorld, shown: () => plante.visible }]); const etat = { items: [], inventory: [], visitors: {} }; const joue = () => items.sync(etat, 1 / 60);
  joue(); assert.deepEqual(liste, ['desk', 'plant']); plante.visible = false; joue(); assert.deepEqual(liste, ['desk']); items.hideAll(); assert.deepEqual(liste, ['desk'], 'photo'); plante.visible = true; joue(); assert.deepEqual(liste, ['desk', 'plant']);
});
