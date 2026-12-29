// Poser des murs en vue plan (ui/buildctl.js) et les voir (ui/walls.js) : outil, glissé, refus écrit, temps arrêté, pans réunis, rien d'orphelin.
import './three-node.mjs';
import test from 'node:test'; import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
const THREE = await import('three');
const [{ runsOf, createPlacedWalls }, { siteOf }, { shadowScreen }, { facadePiers }, { Game }] = await Promise.all(['ui/walls.js', 'sim/terrain.js', 'ui/room-lights.js', 'fp/layout.js', 'game.js'].map(S));
const plan = Game.fresh().plan(); const etat = (murs, lots = ['d1']) => ({ terrain: { v: 1, lots, murs } });

test('pans : les murs bout à bout n’en font qu’un, un angle se ferme, une porte coupe', () => {
  assert.deepEqual(runsOf([[0, 13, 5, 0], [0, 14, 5, 0], [0, 16, 5, 0]]), [{ axis: 0, at: 5, from: 13, to: 15 }, { axis: 0, at: 5, from: 16, to: 17 }]);
  assert.deepEqual(runsOf([[0, 13, 5, 0], [0, 14, 5, 1], [0, 15, 5, 0]]).length, 2); const [a, b] = runsOf([[0, 13, 5, 0], [1, 14, 5, 0]]); assert.ok(a.to > 14.04 && a.to < 14.05); assert.ok(b.from < 5 && b.from > 4.95);
});
test('décor : posé puis retiré sans reste ; chaque mur arrête la lumière', () => {
  const mats = new Map(); const pbr = { get(name, o = {}) { const k = JSON.stringify([name, o]); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ name, vertexColors: Boolean(o.shade) })); return mats.get(k); } }; const world = new THREE.Group(); const lots = new Set();
  const w = createPlacedWalls({ plan, pbr, power: { value: 1 }, dust: null, batch: { add: (o) => lots.add(o), remove: (o) => lots.delete(o) }, world, plain: new THREE.MeshStandardMaterial(), flat: 1.1 }); const vide = world.children.length;
  const s = etat([[0, 13, 5, 0], [0, 14, 5, 1]]); w.set(siteOf(s), s.terrain.murs); assert.equal(world.children.length, vide + 1); assert.equal(lots.size, 1); w.set(siteOf(s), s.terrain.murs); assert.equal(world.children.length, vide + 1); assert.equal(lots.size, 1);
  w.preview([0, 13, 6], true); assert.equal(world.getObjectByName('mur-vise').visible, false, 'jamais en première personne'); w.setView('plan'); w.preview([0, 13, 6], true); assert.equal(world.getObjectByName('mur-vise').visible, true); assert.ok(world.getObjectByName('murs-poses').scale.y < 0.5);
  w.set(siteOf(etat([])), []); assert.equal(world.children.length, vide); assert.equal(lots.size, 0); assert.equal(shadowScreen(plan, facadePiers(plan), siteOf(s)).length, shadowScreen(plan, facadePiers(plan), siteOf(etat([]))).length + 2);
});
async function atelier() {
  const { createBuildControl } = await S('ui/buildctl.js'); const mk = () => { const el = { children: [], dataset: {}, attrs: {}, hidden: false, textContent: '', append(...c) { el.children.push(...c); }, setAttribute(k, v) { el.attrs[k] = v; }, addEventListener(k, f) { el[k] = f; }, style: {}, classList: { add() {} } }; return el; };
  const avant = globalThis.document; globalThis.document = { createElement: mk, createTextNode: (t) => t }; const ids = {}; const $ = (id) => { ids[id] ??= mk(); return ids[id]; }; const vus = []; const murs = new Map(); const suite = [];
  const game = { site: () => ({ w: 24, d: 10 }), pause: (r) => suite.push(`pause:${r}`), resume: (r) => suite.push(`resume:${r}`), walls: { open: () => true, at: (s) => murs.get(s.join()) ?? null, check: (s) => (s[1] > 20 ? { ok: false, code: 'outside', message: 'Dehors.' } : murs.has(s.slice(0, 3).join()) ? { ok: false, code: 'same', message: 'Déjà.' } : { ok: true }), set: (s) => { murs.set(s.slice(0, 3).join(), s); return { ok: true }; }, remove: (s) => { murs.delete(s.join()); return { ok: true }; } } };
  const b = createBuildControl({ game, renderer: { previewWall: (...o) => vus.push(o) }, $, body: () => ({ x: 6, z: 3 }), onStart() {}, onStop() {} }); globalThis.document = avant; return { b, ids, murs, vus, suite };
}
test('outil : un glissé garde sa ligne, un refus s’écrit, enlever efface, le temps reprend', async () => {
  const { b, ids, murs, suite } = await atelier(); assert.equal(b.active, false); b.press({ x: 13.5, z: 5.05 }); assert.equal(murs.size, 0, 'sans outil, rien'); b.start(); assert.deepEqual(suite, ['pause:build']); assert.equal(ids['build-bar'].hidden, false); b.pick('wall');
  b.press({ x: 13.5, z: 5.05 }); b.move({ x: 14.5, z: 5.4 }, true); b.move({ x: 15.5, z: 4.7 }, true); b.release(); assert.deepEqual([...murs.keys()], ['0,13,5', '0,14,5', '0,15,5']); b.move({ x: 16.5, z: 5 }, false); assert.equal(murs.size, 3, 'viser ne pose pas');
  b.move({ x: 25.5, z: 5 }, false); assert.equal(ids['build-msg'].textContent, 'Dehors.'); assert.equal(ids['build-bar'].dataset.tone, 'refused'); b.leave(); assert.equal(ids['build-bar'].dataset.tone, 'ok');
  b.pick('remove'); b.press({ x: 14.5, z: 5 }); b.release(); assert.equal(murs.size, 2); b.press({ x: 14.5, z: 5 }); assert.equal(murs.size, 2); b.stop(); assert.equal(b.active, false); assert.equal(suite.at(-1), 'resume:build'); assert.equal(ids.bar.hidden, false); b.stop(); assert.equal(suite.length, 2);
});
