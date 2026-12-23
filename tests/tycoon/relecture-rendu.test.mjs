// J3a, relecture finale : rendu et sons du ménage. Plusieurs machines entamées à la fois, draps de la photo jamais montrés dans le jeu, salle propre qui ne
// coûte rien, mémoire rendue, murs et plafond qui pâlissent, balai du reflet, cadrage de la photo, partage refusé, niveaux des sons.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const THREE = await import('three'); const near = (a, b, e = 1e-6, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} ≈ ${b}`);
const crayon = new Proxy({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
const avecCanevas = async (f) => { const avant = globalThis.document; globalThis.document = { ...avant, createElement: () => ({ width: 0, height: 0, getContext: () => crayon }) }; try { return await f(); } finally { if (avant === undefined) delete globalThis.document; else globalThis.document = avant; } };
const plan = async () => (await S('game.js')).Game.fresh().plan(); const zones = async (k) => (await S('data/renov.js')).ZONES.filter((z) => !k || z.kind === k); const masque = async (z, p = 0) => (await S('fp/dustmask.js')).createZoneMask(z, p);

// Une case du volume d'une machine, au milieu d'une pièce : propre ?
async function lecteur() {
  const { createItemDirt, volumeOf } = await S('ui/dirt-items.js'); const { PIECES } = await S('data/pieces.js'); const { WIPE } = await S('ui/batch-cut.js'); const d = createItemDirt();
  const place = (it) => WIPE.uEssuieDe.value.findIndex((m) => { const p = new THREE.Vector3(it.x, 0.5, -it.z).applyMatrix4(m); return p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1 && p.z > 0 && p.z < 1; });
  const propre = (it, id) => { const k = place(it); if (k < 0) return null; const b = volumeOf(it.def); const c = PIECES[it.def].pieces.find((p) => p.id === id).boxes[0]; const [i, j, l] = [['x', c.x0, c.x1], ['y', c.y0, c.y1], ['z', c.z0, c.z1]].map(([a, lo, hi]) => Math.min(31, Math.floor((((lo + hi) / 2 - b[`${a}0`]) / (b[`${a}1`] - b[`${a}0`])) * 32))); return d.data[((k * 32 + l) * 1024 + j * 32 + i) * 2]; };
  const banc = (id, x) => ({ id, def: 'bench', x, z: 6, rot: 0, dirt: 0.9 }); const vue = (it, ...finies) => ({ shown: 0.9, pieces: PIECES[it.def].pieces.map((p) => ({ id: p.id, done: finies.includes(p.id) })) }); const o = { x: 0, y: 1.65, z: 7 }; const regard = (it) => { const v = [0, 0.45 - 1.65, -1]; const n = Math.hypot(...v); return { eye: { ...o, x: it.x }, dir: { x: 0, y: v[1] / n, z: v[2] / n } }; };
  return { d, propre, banc, vue, regard };
}

test('deux machines entamées : la pièce finie de la première reste propre à l’écran pendant qu’on essuie la seconde', async () => {
  const { d, propre, banc, vue, regard } = await lecteur(); const [a, b] = [banc('a', 4), banc('b', 8)]; d.wipeAt(a, vue(a), regard(a), 0.13); a.dirt = 0.63; d.wipeDone(a, 'seat'); assert.equal(propre(a, 'seat'), 255); assert.ok(propre(a, 'plates') < 255);
  d.wipeAt(b, vue(b), regard(b), 0.13); for (let i = 0; i < 90; i += 1) d.update(1 / 60, [a, b]); assert.equal(d.started, 2); assert.equal(propre(a, 'seat'), 255, 'acquise (D5)'); near(d.dirtOf(a), 0.9, 1e-6, 'ses autres pièces gardent leur saleté'); assert.ok(propre(b, 'seat') > 0); assert.equal(d.item, 'b');
  // Reprise : rien ne se perd ; une machine utilisée, vendue ou déplacée rend sa place.
  d.wipeAt(a, vue(a, 'seat'), regard(a), 0.13); assert.equal(propre(a, 'seat'), 255); assert.equal(d.started, 2); b.dirt = 0.95; d.update(1 / 60, [a, b]); assert.equal(d.started, 1); near(d.dirtOf(b), 0.9375); d.update(1 / 60, []); assert.equal(d.started, 0); d.dispose();
});

test('plus de machines entamées que de places : la plus ancienne cède la sienne, et la retrouve avec ses pièces finies', async () => {
  const { WIPE_SLOTS } = await S('ui/batch-cut.js'); const { d, propre, banc, vue, regard } = await lecteur(); const l = Array.from({ length: WIPE_SLOTS + 1 }, (_, i) => banc(`m${i}`, 2 + i * 2.2)); for (const it of l) { d.wipeAt(it, vue(it), regard(it), 0.13); d.wipeDone(it, 'seat'); }
  assert.equal(d.started, WIPE_SLOTS); assert.equal(propre(l[0], 'seat'), null); assert.equal(propre(l[1], 'seat'), 255); d.wipeAt(l[0], vue(l[0], 'seat'), regard(l[0]), 0.13); assert.equal(propre(l[0], 'seat'), 255); assert.equal(propre(l[1], 'seat'), null); d.dispose();
});

test('le chiffon gagne toute sa pièce à mesure que le pourcentage monte, sans déborder sur les autres', async () => {
  const { d, propre, banc, vue, regard } = await lecteur(); const part = (it) => { let n = 0; for (let k = 0; k < d.data.length; k += 2) if (d.data[k] > 127) n += 1; return n; };
  const a = banc('a', 4); d.wipeAt(a, vue(a), regard(a), 0.13, { piece: 'seat', spread: 0 }); const peu = part(a); d.wipeAt(a, vue(a), regard(a), 0.13, { piece: 'seat', spread: 0.62 }); assert.ok(part(a) > peu * 2, `${part(a)} contre ${peu}`); assert.ok(propre(a, 'seat') > 127); for (const id of ['plates', 'posts']) assert.equal(propre(a, id), 0, id); d.dispose();
});

test('photo : ses draps ne se montrent jamais dans l’image du jeu, seulement pendant la prise', async () => {
  await avecCanevas(async () => {
    const { createDirtView } = await S('ui/dirtview.js'); const { createFloorDust } = await S('ui/dirt-floor.js'); const p = await plan(); const monde = new THREE.Group(); const v = createDirtView(monde, p, { stage: { level: 'moyen' }, camera: new THREE.PerspectiveCamera(75, 1.7, 0.05, 60), dust: createFloorDust(p) }); await v.prepare({ renov: { v: 1, zones: Object.fromEntries((await zones()).map((z) => [z.id, 100])) }, quests: { flags: {} } });
    const draps = () => v.group.children.filter((o) => /^sheet_/.test(o.name)); assert.equal(draps().length, 0); let vus = 0; const image = globalThis.requestAnimationFrame; globalThis.requestAnimationFrame = (f) => setTimeout(() => { vus += draps().filter((o) => o.visible).length; f(0); }, 0);
    try { const extra = await v.stageSheets(); assert.equal(draps().length, 3); assert.equal(vus, 0, 'une image dessinée entre deux draps n’en montre aucun'); assert.ok(draps().every((o) => !o.visible)); const rend = v.pose('before', extra); assert.ok(draps().every((o) => o.visible), 'montrés pour la moitié « Avant »'); rend(); assert.ok(draps().every((o) => !o.visible)); extra.dispose(); assert.equal(draps().length, 0); } finally { if (image) globalThis.requestAnimationFrame = image; else delete globalThis.requestAnimationFrame; }
    v.dispose();
  });
});

test('salle propre : savoir s’il reste de la poussière ne relit jamais la planche ; le dessin des traces est rendu à la carte graphique', async () => {
  await avecCanevas(async () => {
    const { createFloorDust } = await S('ui/dirt-floor.js'); const d = createFloorDust(await plan(), { still: () => true }); const sols = await zones('floor'); let lectures = 0; const some = d.board.some.bind(d.board); d.board.some = (f) => { lectures += 1; return some(f); };
    for (const z of sols) d.paint(z.id, await masque(z)); assert.equal(d.dirty, true); let rendues = 0; const traces = d.uniforms.uTraces.value; traces.addEventListener('dispose', () => { rendues += 1; });
    for (const z of sols) d.finish(z.id); for (let i = 0; i < 60; i += 1) d.update(1 / 60); assert.equal(d.dirty, false); assert.equal(rendues, 1, '1 536 × 1 280 points'); assert.notEqual(d.uniforms.uTraces.value, traces); lectures = 0; for (let i = 0; i < 1000; i += 1) assert.equal(d.dirty, false); assert.equal(lectures, 0);
    // Photo : la planche salie pour la prise rend, elle aussi, ses traces.
    const rend = d.swap(Object.fromEntries(await Promise.all(sols.map(async (z) => [z.id, await masque(z)])))); assert.equal(d.dirty, true); let photo = 0; d.uniforms.uTraces.value.addEventListener('dispose', () => { photo += 1; }); rend(); assert.equal(photo, 1); assert.equal(d.dirty, false); d.dispose();
  });
});

test('murs et plafond : ternis dans une partie neuve, ils pâlissent avec le ménage et redeviennent neufs à la dernière zone ; bureau et réserve intacts', async () => {
  const { createWallGrime } = await S('ui/dirt-walls.js'); const p = await plan(); const g = createWallGrime(p); const u = g.uniforms.uCrasse; assert.equal(u.value, 0, 'partie d’avant : rien'); g.aim(1, { now: true }); assert.equal(u.value, 1); g.aim(1 / 15); for (let i = 0; i < 600; i += 1) g.update(1 / 60); assert.ok(u.value > 0.35 && u.value < 0.5, `${u.value} : la dernière zone se voit`); g.aim(0); for (let i = 0; i < 600; i += 1) g.update(1 / 60); assert.equal(u.value, 0, 'plus rien n’est calculé');
  const rend = g.hold(1); assert.equal(u.value, 1); rend(); assert.equal(u.value, 0); const reserve = p.rooms.find((r) => r.id === 'reserve'); assert.ok(g.uniforms.uPans.value.x >= reserve.x1 && g.uniforms.uPans.value.x < reserve.x1 + 0.1 && g.uniforms.uPans.value.y >= reserve.z1);
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>' }; g.dress(shader); assert.equal(shader.uniforms.uCrasse, u); assert.match(shader.fragmentShader, /if \( uCrasse > 0\.0 \)/); assert.match(shader.vertexShader, /vPan = position/);
  const { createSurfaces } = await S('ui/room-surfaces.js'); const { createFloorDust } = await S('ui/dirt-floor.js'); const mat = new THREE.MeshStandardMaterial(); const s = createSurfaces({ get: () => mat }, p, { value: 0 }, await avecCanevas(async () => createFloorDust(p))); const mur = { uniforms: {}, vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}', fragmentShader: '#include <common>\nvoid main() {\n#include <color_fragment>\n}' }; s.panelMaterial('mur-peint').onBeforeCompile(mur); assert.ok(mur.uniforms.uCrasse && !mur.uniforms.uSale);
});

test('dans le miroir : le bras du double atteint son balai, qui garde sa vraie longueur et touche le sol devant ses pieds', async () => {
  const { reachHand } = await S('ui/people-reach.js'); const os = (n, y) => { const b = new THREE.Bone(); b.name = n; b.position.set(0, y, 0); return b; }; const corps = new THREE.Group(); const [bras, avant, main] = [os('RUpperArm', 1.4), os('RForearm', -0.28), os('RHand', -0.26)]; corps.add(bras); bras.add(avant); avant.add(main); corps.rotation.y = 0.7; corps.updateMatrixWorld(true); const bones = { RUpperArm: bras, RForearm: avant, RHand: main };
  const but = new THREE.Vector3(0.1, 1.15, -0.3); reachHand(bones, 'R', but, new THREE.Vector3(0.6, -0.8, 0)); const poignet = main.getWorldPosition(new THREE.Vector3()); near(poignet.distanceTo(but), 0.085, 0.01, 'la paume sur le manche'); near(avant.getWorldPosition(new THREE.Vector3()).distanceTo(poignet), 0.26, 1e-6, 'aucun os ne s’étire'); reachHand({}, 'R', but, new THREE.Vector3(0, -1, 0));
  const { createMirrorTool } = await S('ui/mirror-tool.js'); const { VIEWER_LAYER } = await S('ui/mirror.js'); const t = createMirrorTool({ get: () => new THREE.MeshStandardMaterial() }); t.group.traverse((o) => assert.equal(o.layers.mask, 1 << VIEWER_LAYER, 'dans le reflet seulement')); assert.equal(t.group.visible, false);
  const grip = new THREE.Vector3(8.2, 1.15, -7.4); const held = { name: 'broom', grip, goal: new THREE.Vector3(8, 0, -9.9) }; for (let i = 0; i < 60; i += 1) t.update(held, bones, 0, 1 / 60); assert.equal(t.group.visible, true); near(t.group.position.y, 0); const loin = Math.hypot(t.group.position.x - grip.x, t.group.position.z - grip.z); assert.ok(loin > 0.1 && loin < 0.9, `brosse à ${loin.toFixed(2)} m, jamais au bout de la salle`); t.update({ ...held, name: 'cloth' }, bones, 0, 1 / 60); assert.equal(t.group.visible, false); for (let i = 0; i < 200; i += 1) t.update(null, bones, 0, 1 / 60); t.dispose();
});

test('photo : l’enseigne et le comptoir tiennent en entier dans la moitié gauche ; le miroir est dans la droite', async () => {
  const { VIEW, PHOTO } = await S('fp/photo-layout.js'); const { COUNTER, ROOMS } = await S('sim/plan.js'); const c = new THREE.PerspectiveCamera(VIEW.fov, PHOTO.w / PHOTO.h, 0.05, 60); c.position.set(VIEW.eye.x, VIEW.eye.y, -VIEW.eye.z); c.lookAt(VIEW.look.x, VIEW.look.y, -VIEW.look.z); c.updateMatrixWorld(); const x = (p) => { const v = new THREE.Vector3(p[0], p[1], -p[2]).project(c); return [(v.x * 0.5 + 0.5) * PHOTO.w, (-v.y * 0.5 + 0.5) * PHOTO.h]; };
  const mur = ROOMS.find((r) => r.id === 'passage').x0; const z = (COUNTER.z0 + COUNTER.z1) / 2; for (const dz of [-1.45, 1.45]) for (const y of [2.72, 3.32]) { const [px, py] = x([mur, y, z + dz]); assert.ok(px > 20 && px < PHOTO.w / 2 - 10 && py > 110 && py < PHOTO.h - PHOTO.foot, `enseigne à ${px.toFixed(0)} ; ${py.toFixed(0)}`); }
  for (const p of [[COUNTER.x1, 1.05, COUNTER.z0], [COUNTER.x1, 1.05, COUNTER.z1]]) { const [px] = x(p); assert.ok(px > 0 && px < PHOTO.w / 2, 'comptoir'); } const [mx] = x([6, 1.3, 10]); assert.ok(mx > PHOTO.w / 2 && mx < PHOTO.w, 'miroir');
});

test('carte photo : le jeu dit ce qu’il sait (téléchargement lancé), un partage refusé est dit, un partage annulé ne dit rien', async () => {
  const { doc, restore } = installFakeDocument(); try {
    const { createPhotoCard } = await S('ui/photocard.js'); const { PHOTO_TEXT } = await S('data/renov-text.js'); const fichier = new File(['x'], 'avant-apres-jour-1.jpg', { type: 'image/jpeg' }); let erreur = 'NotAllowedError'; const nav = { canShare: () => true, share: async () => { throw Object.assign(new Error('non'), { name: erreur }); } };
    const c = createPhotoCard({ root: doc.body, photo: { take: async () => ({ file: fichier }) }, urls: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, nav }); await c.open({ club: 'Zen', day: 1 }); const etat = c.el.querySelector('.photo-status'); const clic = async (nom) => { const b = [...c.el.querySelectorAll('button')].find((x) => x.textContent === nom); for (const f of b.listeners.click ?? []) await f({}); await new Promise((ok) => setTimeout(ok, 0)); };
    erreur = 'AbortError'; await clic('Partager'); assert.equal(etat.textContent, '', 'annulé par le joueur : silence'); erreur = 'NotAllowedError'; await clic('Partager'); assert.equal(etat.textContent, PHOTO_TEXT.refused); await clic('Enregistrer l’image'); assert.equal(etat.textContent, PHOTO_TEXT.sent); assert.doesNotMatch(PHOTO_TEXT.sent, /enregistrée/, 'il ne sait pas si le fichier est arrivé'); c.dispose();
  } finally { restore(); }
});

test('sons : les pas s’effacent sous l’outil ; la rue puis les néons font un fond, coupé en pause, sans légende', async () => {
  const { createAmbience } = await S('ui/ambience.js'); const { LOOPS, CAPTIONS } = await S('fp/audio.js'); const boucles = {}; let coupe = false; const audio = { unlocked: true, get volume() { return coupe ? 0 : 0.8; }, loop: (n, { intensity }) => { const b = { active: true, i: intensity, set(v) { this.i = v; }, stop() { this.active = false; } }; boucles[n] = b; return b; } }; const a = createAmbience({ audio });
  const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); const image = (o = {}) => a.update(g.state, { running: true, screen: false, ...o }); image({ running: false }); assert.deepEqual(boucles, {}, 'sous le voile de départ : rien'); image(); assert.deepEqual(Object.keys(boucles), [LOOPS.STREET]); const ferme = boucles.street.i; g.interact('curtain'); image(); assert.ok(boucles.street.i > ferme, 'rideau levé : la rue s’entend mieux'); g.interact('breaker'); image(); assert.equal(boucles.neon.i, 1); image({ screen: true }); assert.ok(boucles.neon.i < 1); image({ running: false }); assert.deepEqual([boucles.street.i, boucles.neon.i], [0, 0]); a.dispose(); assert.equal(boucles.street.active, false); coupe = true; const b = createAmbience({ audio: { ...audio, volume: 0, loop: () => assert.fail('volume à zéro') } }); b.update(g.state, { running: true, screen: false });
  assert.equal(CAPTIONS[LOOPS.STREET], undefined); assert.equal(CAPTIONS[LOOPS.NEON], undefined);
  // Pas pendant un geste : même son, plus bas.
  const { createFpView } = await S('ui/fpview.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const pas = []; const fp = createFpView({ game: g, renderer: { setFp() {}, anchorOf: () => null }, hud: { setPrompt() {} }, audio: { play: (n, o) => { if (/^step_/.test(n)) pas.push(o.gain); }, ring: () => ({ stop() {} }), setListener() {} }, getSettings: () => DEFAULT_SETTINGS }); fp.teleport({ x: 7, z: 5, yaw: 0, pitch: 0 }); const marche = (gesture) => { for (let i = 0; i < 90; i += 1) fp.frame(1 / 60, { actions: { forward: true }, playing: true, visible: true, gesture }); }; marche(false); const n = pas.length; assert.ok(n > 1 && pas.every((x) => x === 1)); marche(true); assert.ok(pas.length > n && pas.slice(n).every((x) => x > 0 && x < 0.6));
});
