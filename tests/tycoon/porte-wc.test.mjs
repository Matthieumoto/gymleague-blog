// La porte de la cabine s'ouvre pendant qu'on nettoie la cuvette (geste tenu), et seulement là : le chiffon passe sur la cuvette, pas sur la porte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

async function geste(id) {
  const { createCleanControl } = await S('ui/cleanctl.js'); const { HELD_ACTIONS } = await S('data/renov.js'); const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); const F = g.state.quests.flags; const wc = { id: 'wc', def: 'wc', x: 6, z: 6, rot: 0, stored: false, status: 'ok', dirt: 0.85, water: true }; g.state.items.push(wc);
  Object.assign(F, { water: true, cleanWc: id !== 'clean_wc', leakClosed: id === 'leak_clean' }); const porte = []; const points = []; const sons = []; const oeil = { x: 5.6, y: 1.65, z: 7.5 };
  const c = createCleanControl({ game: g, hud: { setHold() {}, setClean() {}, setTool() {} }, audio: { play: (n) => sons.push(n), loop: () => ({ set() {}, stop() {} }) }, view: {}, tool: { name: null, set() {}, point: (p) => points.push(p) }, getSettings: () => ({ assist: false }), openCabin: (on) => porte.push(on) });
  const image = (target = { id }) => c.tick(1 / 60, { playing: true, target, eye: oeil, dir: { x: 0, y: 0, z: -1 } }); return { c, porte, points, sons, image, sec: HELD_ACTIONS[id].sec, wc };
}

test('cuvette : la porte s’ouvre au début du geste et se referme à la fin, ou si l’on lâche', async () => {
  const { SOUNDS } = await S('fp/audio.js'); const t = await geste('clean_wc'); assert.equal(t.c.begin('action', 'clean_wc'), true); assert.deepEqual(t.porte, [true]); assert.equal(t.sons[0], SOUNDS.DOOR); t.image();
  const p = t.points.findLast(Boolean); assert.ok(p.z < t.wc.z + 0.2 && p.y < 0.6, `le chiffon va à la cuvette, derrière la porte : ${JSON.stringify(p)}`);
  t.c.end(); assert.deepEqual(t.porte, [true, false], 'lâché'); t.c.begin('action', 'clean_wc'); for (let k = 0; k < t.sec * 60 + 5; k += 1) t.image(); assert.equal(t.c.holding, false); assert.deepEqual(t.porte, [true, false, true, false]);
  t.c.begin('action', 'clean_wc'); t.image(null); assert.deepEqual(t.porte.slice(-2), [true, false], 'regard ailleurs');
});

test('lavabo et fuite : la porte ne bouge pas', async () => { for (const id of ['clean_sink', 'leak_clean']) { const t = await geste(id); assert.equal(t.c.begin('action', id), true, id); t.image(); t.c.end(); assert.deepEqual(t.porte, [], id); } });
