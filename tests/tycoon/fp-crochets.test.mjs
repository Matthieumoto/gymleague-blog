// Crochets de test (window.__tycoon) : jamais en production. Seuls les hôtes de développement les reçoivent
// (l'e2e du compte tourne sur 127.0.0.1 ; les crochets de la première personne exigent en plus ?local=1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

test('isDevHost : localhost et 127.0.0.1 seulement, jamais le site public ni un hôte qui les imite', async () => {
  const { isDevHost } = await S('ui/fphooks.js');
  assert.equal(isDevHost('localhost'), true);
  assert.equal(isDevHost('127.0.0.1'), true);
  for (const h of ['gymleague.fr', 'www.gymleague.fr', 'app.gymleague.fr', 'localhost.evil.example', '127.0.0.1.nip.io', '', undefined, null]) assert.equal(isDevHost(h), false, String(h));
});

// Faux contexte : corps du joueur, automate des entrées, écrans, fenêtre qui reçoit les touches.
function hooksEnv({ view = 'fp', sheetOpen = false } = {}) {
  const log = { keys: [], looks: [], emulated: 0, teleports: [] };
  const input = { state: { mode: 'menu', sheetOpen }, emulateLock() { log.emulated += 1; this.state = { ...this.state, mode: 'play' }; } };
  const fp = { body: { x: 5.1, z: 1, yaw: 0.5, pitch: 0 }, prompt: { text: 'Lever le rideau à moitié' },
    teleport: (p) => { log.teleports.push(p); fp.body = { ...fp.body, ...p }; return true; }, aim: () => ({ id: 'curtain', kind: 'action' }), look: (dx, dy) => log.looks.push([dx, dy]) };
  const win = { dispatchEvent: (e) => log.keys.push([e.type, e.code]) };
  const doc = { querySelector: () => ({ textContent: 'Lever le rideau à moitié' }) };
  return { log, input, fp, win, doc, screens: () => ({ view, sheet: null, placing: false, card: false }) };
}

test('createFpHooks : mêmes chemins que le joueur (capture simulée seulement en première personne sans écran), entrées gardées', async () => {
  const { createFpHooks } = await S('ui/fphooks.js');
  const before = globalThis.KeyboardEvent;
  globalThis.KeyboardEvent = class { constructor(type, init) { this.type = type; Object.assign(this, init); } };
  try {
    const env = hooksEnv();
    const hooks = createFpHooks({ fp: env.fp, input: env.input, interact: () => ({ target: { id: 'curtain' }, result: { ok: true } }), screens: env.screens, paused: () => false, win: env.win, doc: env.doc });
    assert.ok(Object.isFrozen(hooks));
    assert.deepEqual(hooks.teleport('x', 1), { ok: false, message: 'Position invalide.' });
    assert.equal(env.log.emulated, 0, 'entrée refusée : rien simulé');
    const t = hooks.teleport(9, 0.65, Math.PI, 0);
    assert.equal(t.ok, true); assert.deepEqual([t.pos.x, t.pos.z], [9, 0.65]);
    assert.equal(env.log.emulated, 1, 'capture simulée pour jouer');
    assert.deepEqual(hooks.aim(), { id: 'curtain', kind: 'action', prompt: 'Lever le rideau à moitié' });
    assert.equal(hooks.interact().result.ok, true);
    assert.equal(hooks.keyDown('KeyW'), 'play'); assert.equal(hooks.keyUp('KeyW'), 'play');
    assert.deepEqual(env.log.keys, [['keydown', 'KeyW'], ['keyup', 'KeyW']]);
    hooks.look('3', 'oops');
    assert.deepEqual(env.log.looks, [[3, 0]], 'valeurs converties, jamais NaN');
    const m = hooks.mode();
    assert.deepEqual([m.view, m.input, m.paused, m.prompt], ['fp', 'play', false, 'Lever le rideau à moitié']);
    const plan = hooksEnv({ view: 'plan' });
    createFpHooks({ fp: plan.fp, input: plan.input, interact: () => null, screens: plan.screens, paused: () => true, win: plan.win, doc: plan.doc }).aim();
    assert.equal(plan.log.emulated, 0, 'vue plan : aucune capture simulée');
  } finally {
    if (before === undefined) delete globalThis.KeyboardEvent; else globalThis.KeyboardEvent = before;
  }
});
