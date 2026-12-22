// J3a : photo avant / après. Composition et textes (fp/photo-layout.js), prise de vue (ui/photo.js), carte (ui/photocard.js), bouton dans Style.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const L = () => S('fp/photo-layout.js');

test('composition : 1 200 × 1 500, deux moitiés du même cadre, nom de la salle et jour, aucune adresse', async () => {
  const { PHOTO, halves, layout, fileName, altText, clubLabel } = await L(); assert.deepEqual([PHOTO.w, PHOTO.h, PHOTO.type], [1200, 1500, 'image/jpeg']); const h = halves(); assert.deepEqual([h.before.x, h.before.w, h.after.x, h.after.w], [0, 600, 600, 600]);
  const { rects, texts } = layout({ club: 'Les Forges', day: 3 }); assert.deepEqual(texts.map((t) => t.text), ['Avant', 'Après', 'Les Forges', 'Jour 3']); for (const r of rects) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 1200 && r.y + r.h <= 1500); assert.ok(texts[0].x < 600 && texts[1].x > 600); assert.doesNotMatch(texts.map((t) => t.text).join(' '), /https?|www|\.fr|\.com|@/);
  assert.equal(fileName(12), 'avant-apres-jour-12.jpg'); assert.equal(fileName('../x'), 'avant-apres-jour-1.jpg'); assert.equal(altText('Les Forges'), 'La salle Les Forges avant et après le ménage.'); assert.equal(clubLabel('  A\n\tB '), 'A B'); assert.equal(clubLabel(''), 'Ma salle'); assert.equal(clubLabel('x'.repeat(80)).length, 28);
});
test('un nom long rapetisse pour laisser sa place au jour', async () => { const { layout } = await L(); const taille = (club) => layout({ club, day: 128 }).texts[2].font.size; assert.ok(taille('WWWWWWWWWWWWWWWWWWWWWWWWWWWW') < taille('Zen')); assert.ok(taille('W'.repeat(28)) >= 34); });

// Moteur factice : une couleur par prise, et l'état de la salle noté au moment du rendu.
async function atelier() {
  const THREE = await import('three'); const { createPhoto } = await S('ui/photo.js'); const scene = new THREE.Scene(); const heros = new THREE.Group(); heros.name = 'joueur-reflet'; scene.add(heros); const salle = { gens: true, machines: true, pose: null, lumiere: 0.3, ombres: 0 }; const prises = []; let cible = null; let auto = false; let fond = 0x123456;
  const gl = { shadowMap: { get autoUpdate() { return auto; }, set autoUpdate(v) { auto = v; } }, getRenderTarget: () => cible, setRenderTarget: (t) => { cible = t; }, getClearColor: (c) => c.set(fond), getClearAlpha: () => 1, setClearColor: (c) => { fond = new THREE.Color(c).getHex(); }, clear() {}, render(s, cam) { if (s === scene) prises.push({ ...salle, heros: heros.visible, vue: cam.view && { ...cam.view }, fov: cam.fov, calques: cam.layers.mask }); }, async readRenderTargetPixelsAsync(t, x, y, w, h, px) { px.fill(prises.length); await null; if (salle.pose || !salle.gens || !heros.visible) prises.deguisee = true; } };
  const defait = (k, v) => { const a = salle[k]; salle[k] = v; return () => { salle[k] = a; }; }; const draps = { show() {}, jetes: 0, dispose() { this.jetes += 1; } };
  const renderer = { stage: { renderer: gl, scene, people3d: { hide: () => defait('gens', false) }, batch: { update() {} }, compile: async () => {} }, room: { lights: { renew() { salle.ombres += 1; } }, fullLight: () => defait('lumiere', 1), renewReflection() {} }, items: { hideAll: () => defait('machines', false) } };
  return { photo: createPhoto({ renderer, dirt: { stageSheets: async () => draps, pose: (w) => defait('pose', w) } }), prises, salle, heros, draps, fond: () => fond, auto: () => auto };
}
function toile() { const ecrit = []; const crayon = new Proxy({ measureText: (t) => ({ width: String(t).length * 20 }), fillText: (t) => ecrit.push(String(t)), putImageData: (im, x) => ecrit.push(['image', im.data[0], x]) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true }); return { ecrit, crayon }; }

test('prise de vue : même angle deux fois, sans client ni héros ; la salle est rendue telle quelle', async () => {
  const avant = globalThis.document; const { ecrit, crayon } = toile(); globalThis.document = { createElement: () => ({ getContext: () => crayon, toBlob(f, type) { f(new Blob(['x'], { type })); } }) }; globalThis.ImageData ??= class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } };
  try {
    const a = await atelier(); const [un, deux] = await Promise.all([a.photo.take({ club: 'Les Forges', day: 2 }), a.photo.take({ club: 'Les Forges', day: 2 })]); assert.equal(un, deux, 'une seule prise à la fois'); assert.equal(a.prises.length, 2); assert.equal(a.prises.deguisee, undefined, 'la salle reprend son aspect avant d’attendre l’image'); const [p, q] = a.prises;
    assert.deepEqual([p.pose, q.pose], ['before', 'after']); assert.ok(!p.gens && !q.gens && !p.heros && !q.heros); assert.ok(!p.machines && q.machines, 'machines d’aujourd’hui à droite seulement'); assert.equal(p.fov, q.fov); assert.deepEqual([p.vue.fullWidth, p.vue.offsetX, q.vue.offsetX, p.vue.width], [1200, 0, 600, 600]); assert.equal(p.calques, 1, 'ni flèches ni outil'); assert.ok(p.lumiere === 1 && q.lumiere === 1);
    const { ombres, ...reste } = a.salle; assert.deepEqual(reste, { gens: true, machines: true, pose: null, lumiere: 0.3 }); assert.equal(a.heros.visible, true); assert.equal(a.fond(), 0x123456); assert.equal(a.auto(), false); assert.equal(a.draps.jetes, 1); assert.ok(ombres >= 2); assert.deepEqual(ecrit.filter(Array.isArray), [['image', 1, 0], ['image', 2, 600]]); assert.deepEqual(ecrit.filter((t) => typeof t === 'string'), ['Avant', 'Après', 'Les Forges', 'Jour 2']); assert.equal(un.file.name, 'avant-apres-jour-2.jpg'); a.photo.dispose();
  } finally { if (avant === undefined) delete globalThis.document; else globalThis.document = avant; }
});

async function carte({ nav = {}, photo = null } = {}) { const { doc, restore } = installFakeDocument(); const { createPhotoCard } = await S('ui/photocard.js'); const liens = { faits: 0, rendus: 0, createObjectURL() { this.faits += 1; return 'blob:x'; }, revokeObjectURL() { this.rendus += 1; } }; let fermee = 0; const fichier = new File(['x'], 'avant-apres-jour-1.jpg', { type: 'image/jpeg' }); const c = createPhotoCard({ root: doc.body, urls: liens, nav, photo: photo ?? { take: async () => ({ file: fichier }) }, onClose: () => { fermee += 1; } }); return { c, liens, restore, fichier, fermees: () => fermee, bouton: (t) => c.el.querySelectorAll('button').find((b) => b.textContent === t) }; }
test('carte : l’image, enregistrer, fermer ; « Partager » seulement si le navigateur l’accepte ; rien ne reste en mémoire', async () => {
  const a = await carte(); try { assert.equal(a.c.el.hidden, true); await a.c.open({ club: 'Les Forges', day: 1 }); assert.equal(a.c.isOpen, true); const img = a.c.el.querySelector('img'); assert.equal(img.alt, 'La salle Les Forges avant et après le ménage.'); assert.equal(a.bouton('Partager').hidden, true); assert.equal(a.bouton('Enregistrer l’image').disabled, false); a.c.close(); assert.deepEqual([a.liens.faits, a.liens.rendus, a.fermees(), a.c.isOpen], [1, 1, 1, false]); a.c.close(); assert.equal(a.fermees(), 1); } finally { a.restore(); }
  const envois = []; const b = await carte({ nav: { canShare: ({ files }) => files.length === 1, share: async (d) => { envois.push(d.files[0].name); } } }); try { await b.c.open({ club: 'Zen', day: 1 }); assert.equal(b.bouton('Partager').hidden, false); assert.equal(envois.length, 0, 'rien ne part tout seul'); b.c.close(); } finally { b.restore(); }
});
test('carte : photo impossible, c’est dit ; fermée pendant la prise, l’image arrivée trop tard est jetée', async () => {
  const muet = console.error; console.error = () => {}; const a = await carte({ photo: { take: async () => { throw new Error('perdu'); } } }); try { await a.c.open({ club: 'Zen', day: 1 }); assert.match(a.c.el.textContent, /n’a pas pu être prise/); } finally { console.error = muet; a.restore(); }
  let livre; const b = await carte({ photo: { take: () => new Promise((ok) => { livre = ok; }) } }); try { const o = b.c.open({ club: 'Zen', day: 1 }); b.c.close(); livre({ file: b.fichier }); await o; assert.equal(b.liens.faits, 0); assert.equal(b.c.isOpen, false); } finally { b.restore(); }
});
test('Style : bouton si la salle est propre, « Disponible quand… » sinon, rien pour une partie d’avant la rénovation', async () => {
  const { restore } = installFakeDocument(); try { const { createStyle } = await S('ui/pc/apps/style.js'); const dessine = (renov, pret) => { let vues = 0; const el = createStyle({ game: { state: { clubName: 'Zen', paint: { color: '#ff6a13' }, renov }, photoReady: () => pret }, say: () => ({ ok: true }), stepApp: () => null, openPhoto: () => { vues += 1; } }).draw(); const b = el.flatMap((e) => [e, ...(e.querySelectorAll?.('button') ?? [])]).find((x) => x?.textContent === 'Photo avant / après' && x.tagName === 'BUTTON'); return { b, texte: el.map((e) => e?.textContent ?? '').join(' '), vues: () => vues }; };
    assert.equal(dessine(null, false).b, undefined); const non = dessine({ v: 1, zones: {} }, false); assert.ok(non.b.hasAttribute('disabled')); assert.match(non.texte, /Disponible quand la salle est propre\./); const oui = dessine({ v: 1, zones: {} }, true); assert.equal(oui.b.hasAttribute('disabled'), false); (oui.b.listeners.click ?? []).forEach((f) => f({ detail: 1 })); assert.equal(oui.vues(), 1); assert.doesNotMatch(oui.texte, /Disponible quand/);
  } finally { restore(); }
});
