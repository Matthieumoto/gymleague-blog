// J3a : gestes et photo câblés pour le jeu (ui/renovation.js) : la photo se propose une seule fois, au bon moment, et le temps s'arrête derrière elle.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { fauxJeu } from './helpers/faux-menage.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const OEIL = { x: 7.6, y: 1.65, z: 8.6 }; const VERS = (c) => { const v = [c.x - OEIL.x, c.y - OEIL.y, c.z - OEIL.z]; const l = Math.hypot(...v); return { x: v[0] / l, y: v[1] / l, z: v[2] / l }; };
async function monde(zones, fn) {
  const env = installFakeDocument();
  try {
    const { createRenovation } = await S('ui/renovation.js'); const jeu = await fauxJeu({ zones }); const n = { pauses: new Set(), cartes: [], flashs: [], lus: [] }; Object.assign(jeu, { pause: (r) => n.pauses.add(r), resume: (r) => n.pauses.delete(r) }); Object.assign(jeu.state, { clubName: 'Les Forges', day: 1 });
    const poignee = { grab: () => true, pull() {}, drop() {}, holding: true, bare: false, moving: false, clothSpeed: 0 }; const dirt = { sheet: () => poignee, paint() {}, finish() {}, wipeAt() {}, wipeDone() {}, burst() {}, puff() {}, celebrate() {}, stageSheets: () => new Promise(() => {}) };      // la photo se développe : ici, on ne juge que la carte
    const tool = { name: null, set(x) { this.name = x; }, point() {} }; const root = env.doc.createElement('div');
    const shell = { hud: { setHold() {}, setClean() {}, setTool() {}, flash: (t) => n.flashs.push(t), announce: (t) => n.lus.push(t) }, audio: { play() {}, loop: () => ({ set() {}, move() {}, stop() {} }) }, settings: { assist: false } };
    const renov = createRenovation({ game: jeu, renderer: { dirt, tool, stage: {}, room: { renewReflection() {} } }, shell, still: () => true, root, onCard: (o) => n.cartes.push(o) });
    const images = (nb, o = {}) => { for (let k = 0; k < nb; k += 1) renov.frame(1 / 60, { playing: true, target: null, sight: { eye: OEIL, dir: VERS({ x: 7.6, y: 1.4, z: 10 }) }, idle: true, ...o }); };
    return await fn({ jeu, renov, n, images, root });
  } finally { env.restore(); }
}
const TOUT = async (...sauf) => { const { ZONES } = await S('data/renov.js'); return Object.fromEntries(ZONES.map((z) => [z.id, sauf.includes(z.id) ? 0 : 100])); };

test('dernière zone finie à la main : la photo attend la fin de la fête, s’ouvre une seule fois et arrête le temps', async () => {
  await monde(await TOUT('sheet_mirror'), async ({ jeu, renov, n, images, root }) => {
    renov.begin('renov', 'sheet_mirror'); assert.equal(renov.holding, true); images(110, { target: { id: 'sheet_mirror', kind: 'renov' } }); assert.deepEqual(jeu.appels, [['cleanZone', 'sheet_mirror', 100]]);
    assert.equal(renov.quiet, true); assert.ok(root.classList.contains('hushed'), 'l’affichage s’efface devant le miroir'); assert.equal(renov.photoOpen, false);
    images(200, { idle: false }); assert.deepEqual([renov.quiet, root.classList.contains('hushed'), renov.photoOpen], [false, false, false], 'une fête de mission est en cours');
    images(1); assert.deepEqual([renov.photoOpen, [...n.pauses], n.cartes], [true, ['photo'], [true]]); renov.closePhoto(); assert.deepEqual([renov.photoOpen, [...n.pauses], n.cartes], [false, [], [true, false]]);
    images(400); assert.deepEqual(n.cartes, [true, false], 'jamais redemandée'); renov.openPhoto(); assert.deepEqual(n.cartes, [true, false, true], 'mais disponible à la demande'); assert.deepEqual(n.flashs, [], 'aucun texte devant le miroir'); renov.dispose();
  });
});

test('salle encore sale, ou partie d’avant : aucune photo, ni seule ni à la demande', async () => {
  await monde({}, async ({ renov, n, images }) => { images(300); renov.openPhoto(); assert.deepEqual([renov.photoOpen, n.cartes, [...n.pauses]], [false, [], []]); });
  await monde(await TOUT(), async ({ renov, images }) => { images(300); assert.equal(renov.photoOpen, false, 'salle déjà propre au chargement : rien ne s’ouvre tout seul'); });
});
