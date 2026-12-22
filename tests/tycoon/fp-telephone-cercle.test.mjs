// J1b, intégration : touche T du téléphone (réaffectable, menu pause), capture des touches par un écran modal en jeu
// (choix en cercle) et invites selon le lieu (téléphone, main levée, côté du comptoir).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { FakeTarget, createFakeDocument, installFakeDocument, fakeTimers } from './helpers/fake-dom.mjs';

test('touches : T décroche le téléphone par défaut, action réaffectable et nommée', async () => {
  const { DEFAULT_KEYS, ACTIONS, ACTION_LABELS, rebindKey, sanitizeKeys } = await S('fp/keys.js');
  assert.equal(DEFAULT_KEYS.phone, 'KeyT');
  assert.ok(ACTIONS.includes('phone'));
  assert.equal(ACTION_LABELS.phone, 'Décrocher le téléphone');
  const r = rebindKey(DEFAULT_KEYS, 'phone', 'KeyG');
  assert.equal(r.ok, true); assert.equal(r.keys.phone, 'KeyG');
  assert.equal(sanitizeKeys({ ...DEFAULT_KEYS, phone: undefined }).phone, 'KeyT', 'ancienne sauvegarde sans T : défaut');
  assert.equal(rebindKey(DEFAULT_KEYS, 'phone', 'Escape').ok, false, 'Échap reste à la pause');
});

test('menu pause : une ligne « Décrocher le téléphone » pour réaffecter T', async () => {
  const env = installFakeDocument();
  try {
    const { createHud } = await S('fp/hud.js');
    const { DEFAULT_SETTINGS } = await S('fp/settings.js');
    const root = env.doc.createElement('div');
    const hud = createHud({ root, settings: DEFAULT_SETTINGS, keyLabel: (c) => c.replace(/^Key/, ''), timers: fakeTimers(), onRebind: () => ({ ok: true, message: '' }) });
    const btn = root.querySelector('.fp-rebind[data-action="phone"]');
    assert.ok(btn, 'bouton de réaffectation présent');
    assert.equal(btn.textContent, 'T');
    hud.dispose();
  } finally { env.restore(); }
});

function bind(extra = {}) {
  const doc = createFakeDocument(); const win = new FakeTarget(); const target = new FakeTarget();
  target.requestPointerLock = () => {};
  const log = { actions: [], modes: [] };
  return { doc, win, target, log, make: async () => {
    const { bindInput } = await S('fp/input.js');
    const { DEFAULT_SETTINGS } = await S('fp/settings.js');
    const input = bindInput({ target, doc, win, getSettings: () => DEFAULT_SETTINGS, onAction: (a, p) => log.actions.push(`${a}:${p}`), onChange: (v, s) => log.modes.push(s.mode), ...extra });
    return input;
  } };
}
const lock = (env) => { env.doc.pointerLockElement = env.target; env.doc.fire('pointerlockchange'); };

test('liant : T en jeu → action « phone » une fois par appui ; rien hors du jeu', async () => {
  const env = bind(); const input = await env.make();
  env.win.fire('keydown', { code: 'KeyT' });
  assert.deepEqual(env.log.actions, [], 'avant la capture : rien');
  input.click(); lock(env);
  const ev = env.win.fire('keydown', { code: 'KeyT' });
  env.win.fire('keydown', { code: 'KeyT', repeat: true });
  env.win.fire('keyup', { code: 'KeyT' });
  assert.deepEqual(env.log.actions, ['phone:press']);
  assert.equal(ev.defaultPrevented, true);
  assert.deepEqual([...input.held], [], 'T ne compte pas comme une touche de marche');
});

test('liant : un écran modal en jeu prend ses touches (Échap compris) avant tout le reste', async () => {
  const seen = [];
  let modal = true;
  const env = bind({ captureKey: (e) => { seen.push(e.code); return modal && ['Digit1', 'Escape'].includes(e.code); } });
  const input = await env.make();
  env.win.fire('keydown', { code: 'Digit1' });
  assert.deepEqual(seen, [], 'hors du jeu : jamais consulté');
  input.click(); lock(env);
  const ev = env.win.fire('keydown', { code: 'Escape' });
  assert.equal(input.state.mode, 'play', 'Échap pris par le cercle : pas de pause');
  assert.equal(ev.defaultPrevented, true);
  env.win.fire('keydown', { code: 'Digit1' });
  env.win.fire('keydown', { code: 'KeyW' });
  assert.deepEqual([...input.held], ['KeyW'], 'touche non prise : lue comme d’habitude');
  modal = false;
  env.win.fire('keydown', { code: 'Escape' });
  assert.equal(input.state.mode, 'pause', 'sans écran modal, Échap ouvre la pause');
  assert.deepEqual(seen, ['Escape', 'Digit1', 'KeyW', 'Escape']);
});

// JOU-02 : dans un vrai navigateur, Échap fait toujours sortir de la capture de la souris. Pendant un écran modal sans curseur
// (choix en cercle, pose en main), la perte de capture mène au voile « Clique pour reprendre », jamais au menu pause ; le clic
// droit annule en gardant la souris capturée.
test('automate : capture perdue pendant un écran modal → voile « Clique pour reprendre », pas la pause', async () => {
  const { next, INITIAL_INPUT, MODES, describeMode } = await S('fp/input.js');
  const play = next(next(INITIAL_INPUT, { type: 'click' }), { type: 'lockAcquired' });
  const veil = next(play, { type: 'lockLost', modal: true });
  assert.equal(veil.mode, MODES.CURSOR);
  assert.equal(veil.sheetOpen, false);
  assert.equal(describeMode(veil).veil, 'resume');
  assert.equal(describeMode(veil).pause, false);
  assert.equal(next(play, { type: 'lockLost' }).mode, MODES.PAUSE, 'sans écran modal : la pause, comme avant');
  assert.equal(next(play, { type: 'lockLost', modal: false }).mode, MODES.PAUSE);
  const sheet = next(play, { type: 'openSheet' });
  assert.deepEqual(next(sheet, { type: 'lockLost', modal: true }), next(sheet, { type: 'lockLost' }), 'hors du jeu : rien de neuf');
});

test('liant : perte de capture pendant le cercle (Échap avalé ou non par le navigateur) → voile, jamais la pause', async () => {
  // Navigateur qui avale Échap : seule la perte de capture arrive, l'écran modal est encore ouvert.
  let modal = true;
  const a = bind({ isModal: () => modal });
  const ia = await a.make();
  ia.click(); lock(a);
  a.doc.pointerLockElement = null; a.doc.fire('pointerlockchange');
  assert.equal(ia.state.mode, 'cursor', 'voile « Clique pour reprendre »');
  assert.deepEqual(a.log.modes, ['play', 'cursor']);
  // Navigateur qui livre Échap avant de sortir de la capture : le cercle prend la touche et se ferme, puis la capture se perd.
  const b = bind({ isModal: () => modal, captureKey: (e) => { if (modal && e.code === 'Escape') { modal = false; return true; } return false; } });
  const ib = await b.make();
  ib.click(); lock(b);
  b.win.fire('keydown', { code: 'Escape' });
  assert.equal(ib.state.mode, 'play', 'Échap pris par le cercle');
  b.doc.pointerLockElement = null; b.doc.fire('pointerlockchange');
  assert.equal(ib.state.mode, 'cursor', 'la perte de capture qui suit mène au voile');
  // Reprise, puis une perte de capture ordinaire (sans écran modal) : la pause.
  ib.click(); lock(b);
  assert.equal(ib.state.mode, 'play');
  b.doc.pointerLockElement = null; b.doc.fire('pointerlockchange');
  assert.equal(ib.state.mode, 'pause', 'hors écran modal : la pause, comme avant');
});

test('liant : clic droit pendant un écran modal → action « cancel » (souris gardée) ; menu contextuel bloqué en jeu', async () => {
  let modal = true;
  const env = bind({ isModal: () => modal });
  const input = await env.make();
  env.doc.fire('mousedown', { button: 2 });
  assert.deepEqual(env.log.actions, [], 'hors du jeu : rien');
  input.click(); lock(env);
  env.doc.fire('mousedown', { button: 2 });
  assert.deepEqual(env.log.actions, ['cancel:press']);
  assert.equal(input.state.mode, 'play', 'la souris reste capturée');
  assert.equal(env.doc.fire('contextmenu').defaultPrevented, true, 'pas de menu contextuel en jeu');
  modal = false;
  env.doc.fire('mousedown', { button: 2 });
  assert.deepEqual(env.log.actions, ['cancel:press'], 'sans écran modal : clic droit ignoré');
  input.pause();
  assert.equal(env.doc.fire('contextmenu').defaultPrevented, false, 'hors du jeu : menu contextuel normal');
});

test('invites : téléphone (sonne ou non), client qui lève la main, comptoir du mauvais côté', async () => {
  const { promptFor } = await S('fp/prompts.js');
  assert.equal(promptFor({ kind: 'phone', id: 'phone' }, { ringing: true }).text, 'Décrocher le téléphone');
  assert.equal(promptFor({ kind: 'phone', id: 'phone' }).text, 'Le téléphone ne sonne pas');
  assert.equal(promptFor({ kind: 'person', id: 'v3', label: 'Nora' }, { decisionIds: ['v3'] }).text, 'Répondre à Nora', 'J1c : la main levée se voit, elle ne s’écrit plus');
  assert.equal(promptFor({ kind: 'person', id: 'v3' }, { decisionIds: ['v3'] }).text, 'Répondre au client');
  assert.equal(promptFor({ kind: 'person', id: 'v4', label: 'Malik' }, { counterIds: ['v4'], behindCounter: true }).text, 'Servir Malik au comptoir');
  assert.equal(promptFor({ kind: 'person', id: 'v4', label: 'Malik' }, { counterIds: ['v4'], behindCounter: false }).text, 'Passe derrière le comptoir pour servir');
  assert.equal(promptFor({ kind: 'counter' }, { counterBusy: true, behindCounter: false }).text, 'Passe derrière le comptoir pour servir');
  assert.equal(promptFor({ kind: 'counter' }, { counterBusy: true, behindCounter: true }).text, 'Servir le client au comptoir');
  assert.equal(promptFor({ kind: 'person', id: 'v9', label: 'Inès' }, { decisionIds: ['v3'], counterIds: ['v4'] }).text, 'Voir la fiche de Inès', 'autre client : sa fiche');
});
