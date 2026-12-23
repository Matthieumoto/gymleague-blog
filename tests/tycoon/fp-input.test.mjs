import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { FakeTarget, createFakeDocument } from './helpers/fake-dom.mjs';

const I = () => S('fp/input.js');
const run = (next, state, ...types) => types.reduce((s, t) => next(s, typeof t === 'string' ? { type: t } : t), state);

test('automate : menu → clic demande la capture, la capture obtenue passe en jeu', async () => {
  const { next, INITIAL_INPUT, MODES } = await I();
  assert.equal(INITIAL_INPUT.mode, MODES.MENU);
  const a = next(INITIAL_INPUT, { type: 'click' });
  assert.equal(a.mode, MODES.MENU);
  assert.deepEqual([...a.effects], ['requestLock']);
  const b = next(a, { type: 'lockAcquired' });
  assert.equal(b.mode, MODES.PLAY);
  assert.deepEqual([...b.effects], []);
  assert.ok(Object.isFrozen(b));
});

test('automate : Échap du navigateur (capture perdue) en jeu ouvre la pause ; Reprendre redemande la capture', async () => {
  const { next, INITIAL_INPUT, MODES } = await I();
  const play = run(next, INITIAL_INPUT, 'click', 'lockAcquired');
  const paused = next(play, { type: 'lockLost' });
  assert.equal(paused.mode, MODES.PAUSE);
  const resume = next(paused, { type: 'resume' });
  assert.deepEqual([...resume.effects], ['requestLock']);
  assert.equal(resume.mode, MODES.PAUSE, 'reste en pause tant que la capture n’est pas obtenue');
  assert.equal(next(resume, { type: 'lockAcquired' }).mode, MODES.PLAY);
  assert.deepEqual([...next(paused, { type: 'click' }).effects], [], 'un clic hors du bouton ne reprend pas');
});

test('automate : touche pause en jeu libère la souris ; en pause, elle ferme le menu vers « Clique pour reprendre »', async () => {
  const { next, INITIAL_INPUT, MODES, describeMode } = await I();
  const play = run(next, INITIAL_INPUT, 'click', 'lockAcquired');
  const p = next(play, { type: 'pauseKey' });
  assert.equal(p.mode, MODES.PAUSE);
  assert.deepEqual([...p.effects], ['releaseLock']);
  const lost = next(p, { type: 'lockLost' });
  assert.equal(lost.mode, MODES.PAUSE, 'la perte attendue de la capture ne change rien');
  const veil = next(lost, { type: 'pauseKey' });
  assert.equal(veil.mode, MODES.CURSOR);
  assert.equal(describeMode(veil).veil, 'resume');
  assert.deepEqual([...veil.effects], [], 'jamais de capture demandée hors d’un clic');
  assert.equal(next(veil, { type: 'pauseKey' }).mode, MODES.PAUSE);
  assert.deepEqual([...next(INITIAL_INPUT, { type: 'pauseKey' }).effects], []);
});

test('automate : une feuille ouverte libère la souris, sa fermeture affiche « Clique pour reprendre »', async () => {
  const { next, INITIAL_INPUT, MODES, describeMode } = await I();
  const play = run(next, INITIAL_INPUT, 'click', 'lockAcquired');
  const sheet = next(play, { type: 'openSheet' });
  assert.equal(sheet.mode, MODES.CURSOR);
  assert.equal(sheet.sheetOpen, true);
  assert.deepEqual([...sheet.effects], ['releaseLock']);
  assert.equal(next(sheet, { type: 'lockLost' }).mode, MODES.CURSOR, 'perte attendue : pas de pause');
  assert.deepEqual([...next(sheet, { type: 'click' }).effects], [], 'clic dans la feuille : rien');
  assert.equal(describeMode(sheet).veil, null);
  const closed = next(sheet, { type: 'closeSheet' });
  assert.equal(closed.sheetOpen, false);
  assert.equal(describeMode(closed).veil, 'resume');
  assert.deepEqual([...next(closed, { type: 'click' }).effects], ['requestLock']);
  const escClose = next(sheet, { type: 'pauseKey' });
  assert.equal(escClose.sheetOpen, false, 'Échap ferme la feuille');
  const fromPause = next(next(play, { type: 'lockLost' }), { type: 'openSheet' });
  assert.deepEqual([...fromPause.effects], [], 'rien à libérer hors du jeu');
  assert.equal(next(play, { type: 'closeSheet' }), play, 'fermer sans feuille : rien');
});

test('automate : erreur de capture signalée sans changer de mode ; capture obtenue sous une feuille relâchée', async () => {
  const { next, INITIAL_INPUT, MODES } = await I();
  const err = next(INITIAL_INPUT, { type: 'lockError' });
  assert.equal(err.mode, MODES.MENU);
  assert.deepEqual([...err.effects], ['lockFailed']);
  const sheet = next(INITIAL_INPUT, { type: 'openSheet' });
  const odd = next(sheet, { type: 'lockAcquired' });
  assert.equal(odd.mode, MODES.CURSOR);
  assert.deepEqual([...odd.effects], ['releaseLock']);
  assert.equal(next(INITIAL_INPUT, { type: 'inconnu' }), INITIAL_INPUT);
  assert.deepEqual([...next(INITIAL_INPUT, { type: 'blur' }).effects], ['releaseKeys']);
});

test('describeMode : réticule et déplacement seulement en jeu ; voile de départ au menu ; menu en pause', async () => {
  const { describeMode, MODES } = await I();
  assert.deepEqual({ ...describeMode({ mode: MODES.MENU, sheetOpen: false }) }, { reticle: false, veil: 'start', pause: false, movement: false });
  assert.deepEqual({ ...describeMode({ mode: MODES.PLAY, sheetOpen: false }) }, { reticle: true, veil: null, pause: false, movement: true });
  assert.deepEqual({ ...describeMode({ mode: MODES.PAUSE, sheetOpen: false }) }, { reticle: false, veil: null, pause: true, movement: false });
  assert.deepEqual({ ...describeMode({ mode: MODES.CURSOR, sheetOpen: true }) }, { reticle: false, veil: null, pause: false, movement: false });
});

test('touches tenues : appui et relâche par e.code, copies figées, actions de déplacement', async () => {
  const { keyDown, keyUp, heldActions } = await I();
  const { DEFAULT_KEYS } = await S('fp/keys.js');
  const a = keyDown([], 'KeyW');
  const b = keyDown(a, 'ShiftLeft');
  assert.equal(keyDown(b, 'KeyW'), b, 'déjà tenue');
  assert.deepEqual([...a], ['KeyW']);
  assert.ok(Object.isFrozen(b));
  assert.deepEqual({ ...heldActions(b, DEFAULT_KEYS) }, { forward: true, back: false, left: false, right: false, run: true });
  const c = keyUp(b, 'KeyW');
  assert.deepEqual([...c], ['ShiftLeft']);
  assert.equal(keyUp(c, 'KeyZ'), c);
});

test('nextHold : maintenir suit la touche ; basculer change à chaque appui', async () => {
  const { nextHold } = await I();
  assert.equal(nextHold(false, 'down', 'hold'), true);
  assert.equal(nextHold(true, 'up', 'hold'), false);
  assert.equal(nextHold(false, 'down', 'toggle'), true);
  assert.equal(nextHold(true, 'up', 'toggle'), true);
  assert.equal(nextHold(true, 'down', 'toggle'), false);
  assert.equal(nextHold(true, 'release', 'toggle'), false, 'perte du focus : tout relâché');
});

function setup(overrides = {}) {
  const doc = createFakeDocument(); const win = new FakeTarget();
  const target = new FakeTarget();
  target.lockRequests = 0;
  target.requestPointerLock = () => { target.lockRequests += 1; };
  const log = { modes: [], looks: [], actions: [], seen: [] };
  let settings = null;
  return { doc, win, target, log, setSettings: (s) => { settings = s; }, make: async () => {
    const { bindInput } = await I();
    const { DEFAULT_SETTINGS } = await S('fp/settings.js');
    settings ??= DEFAULT_SETTINGS;
    return bindInput({ target, doc, win, getSettings: () => settings, onChange: (view, st) => log.modes.push(st.mode), onLook: (dx, dy) => log.looks.push([dx, dy]), onAction: (a, p) => log.actions.push(`${a}:${p}`), onKeySeen: (e) => log.seen.push(e.code), ...overrides });
  } };
}
const lock = (env) => { env.doc.pointerLockElement = env.target; env.doc.fire('pointerlockchange'); };

test('liant : la capture n’est demandée que dans un clic, jamais par une touche', async () => {
  const env = setup(); const input = await env.make();
  env.win.fire('keydown', { code: 'KeyW', key: 'z' });
  assert.equal(env.target.lockRequests, 0);
  env.target.fire('click');
  assert.equal(env.target.lockRequests, 1);
  lock(env);
  assert.equal(input.state.mode, 'play');
  env.target.fire('click');
  assert.equal(env.target.lockRequests, 1, 'déjà capturée');
  assert.deepEqual(env.log.modes, ['play']);
  assert.deepEqual(env.log.seen, ['KeyW']);
});

test('liant : mouvements de souris transmis seulement en jeu, touches lues par e.code', async () => {
  const env = setup(); const input = await env.make();
  env.doc.fire('mousemove', { movementX: 5, movementY: 2 });
  assert.equal(env.log.looks.length, 0);
  input.click(); lock(env);
  env.doc.fire('mousemove', { movementX: 5, movementY: 2 });
  assert.deepEqual(env.log.looks, [[5, 2]]);
  env.win.fire('keydown', { code: 'KeyW', key: 'z' });
  env.win.fire('keydown', { code: 'KeyD', key: 'd' });
  assert.deepEqual({ ...input.actions }, { forward: true, back: false, left: false, right: true, run: false });
  env.win.fire('keyup', { code: 'KeyW', key: 'z' });
  assert.equal(input.actions.forward, false);
});

test('liant : Échap du navigateur → pause ; perte du focus relâche touches et gestes maintenus', async () => {
  const env = setup(); const input = await env.make();
  input.click(); lock(env);
  env.win.fire('keydown', { code: 'KeyW' });
  env.win.fire('keydown', { code: 'KeyE' });
  env.doc.fire('mousedown', { button: 0 });
  assert.deepEqual(env.log.actions, ['interact:start', 'use:start']);
  env.win.fire('blur');
  assert.deepEqual([...input.held], []);
  assert.deepEqual(env.log.actions.slice(2).sort(), ['interact:end', 'use:end']);
  env.doc.pointerLockElement = null; env.doc.fire('pointerlockchange');
  assert.equal(input.state.mode, 'pause');
  env.win.fire('keydown', { code: 'KeyW' });
  assert.deepEqual([...input.held], [], 'hors jeu, les touches ne déplacent pas');
});

test('liant : maintenir ou basculer pour E et le clic, répétition automatique ignorée', async () => {
  const env = setup(); const input = await env.make();
  const { DEFAULT_SETTINGS } = await S('fp/settings.js');
  env.setSettings({ ...DEFAULT_SETTINGS, holdMode: 'toggle' });
  input.click(); lock(env);
  env.win.fire('keydown', { code: 'KeyE' });
  env.win.fire('keydown', { code: 'KeyE', repeat: true });
  env.win.fire('keyup', { code: 'KeyE' });
  assert.deepEqual(env.log.actions, ['interact:start']);
  env.win.fire('keydown', { code: 'KeyE' });
  assert.deepEqual(env.log.actions, ['interact:start', 'interact:end']);
  env.doc.fire('mousedown', { button: 0 }); env.doc.fire('mouseup', { button: 0 });
  env.doc.fire('mousedown', { button: 2 });
  assert.deepEqual(env.log.actions.slice(2), ['use:start'], 'clic droit ignoré');
});

test('liant : Tab (vue plan) empêche le changement de focus en jeu, mais pas dans les menus', async () => {
  const env = setup(); const input = await env.make();
  const menuTab = env.win.fire('keydown', { code: 'Tab' });
  assert.equal(menuTab.defaultPrevented, false, 'navigation clavier intacte hors jeu');
  input.click(); lock(env);
  const tab = env.win.fire('keydown', { code: 'Tab' });
  assert.equal(tab.defaultPrevented, true);
  assert.deepEqual(env.log.actions, ['plan:press']);
  const p = env.win.fire('keydown', { code: 'Escape' });
  assert.equal(input.state.mode, 'pause');
  assert.equal(p.defaultPrevented, true);
  assert.equal(env.doc.exitCalls, 1, 'la souris est libérée');
});

test('liant : feuille ouverte puis fermée, puis reprise au clic du voile', async () => {
  const env = setup(); const input = await env.make();
  input.click(); lock(env);
  input.openSheet();
  assert.equal(input.state.mode, 'cursor');
  assert.equal(env.doc.exitCalls, 1);
  input.closeSheet();
  assert.equal(input.state.sheetOpen, false);
  input.click();
  assert.equal(env.target.lockRequests, 2);
  input.pause();
  assert.equal(input.state.mode, 'pause');
});

test('liant : refus de capture (pointerlockerror ou promesse rejetée) signalé par onLockError', async () => {
  const errors = [];
  const env = setup({ onLockError: (m) => errors.push(m) }); const input = await env.make();
  env.doc.fire('pointerlockerror');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /souris/);
  env.target.requestPointerLock = () => Promise.reject(new Error('NotAllowedError'));
  input.click();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(errors.length, 2);
  env.target.requestPointerLock = undefined;
  input.click();
  assert.equal(errors.length, 3, 'capture indisponible');
  assert.equal(input.state.mode, 'menu');
});

test('liant : dispose retire tous les écouteurs', async () => {
  const env = setup(); const input = await env.make();
  input.dispose();
  for (const t of ['keydown', 'keyup', 'blur']) assert.equal(env.win.count(t), 0, t);
  for (const t of ['mousemove', 'mousedown', 'mouseup', 'pointerlockchange', 'pointerlockerror', 'visibilitychange']) assert.equal(env.doc.count(t), 0, t);
  assert.equal(env.target.count('click'), 0);
});

test('liant : onGesture est appelé dans le clic lui-même (déblocage du son), jamais par une touche', async () => {
  const order = [];
  const env = setup({ onGesture: () => order.push('geste') }); const input = await env.make();
  env.target.requestPointerLock = () => { order.push('capture'); };
  env.win.fire('keydown', { code: 'KeyE' });
  assert.deepEqual(order, []);
  env.target.fire('click');
  assert.deepEqual(order, ['geste', 'capture'], 'le son est débloqué avant la demande de capture, dans le même clic');
  input.resume();
  input.click();
  assert.equal(order.filter((x) => x === 'geste').length, 3);
});

test('liant : raccourcis Cmd ignorés, relâcher Cmd libère les touches (keyup avalé par macOS), Ctrl reste utilisable', async () => {
  const env = setup(); const input = await env.make();
  const { DEFAULT_SETTINGS } = await S('fp/settings.js');
  env.setSettings({ ...DEFAULT_SETTINGS, keys: { ...DEFAULT_SETTINGS.keys, run: 'ControlLeft' } });
  input.click(); lock(env);
  env.win.fire('keydown', { code: 'KeyW', metaKey: true });
  assert.deepEqual([...input.held], []);
  env.win.fire('keydown', { code: 'ControlLeft', ctrlKey: true });
  env.win.fire('keydown', { code: 'KeyS', ctrlKey: true });
  assert.deepEqual({ ...input.actions }, { forward: false, back: true, left: false, right: false, run: true }, 'Ctrl liée à Courir fonctionne avec une autre touche');
  env.win.fire('keyup', { code: 'ControlLeft' }); env.win.fire('keyup', { code: 'KeyS' });
  env.win.fire('keydown', { code: 'KeyD' });
  env.win.fire('keydown', { code: 'MetaLeft', metaKey: true });
  env.win.fire('keyup', { code: 'MetaLeft' });
  assert.deepEqual([...input.held], [], 'touche D libérée avec Cmd');
});

test('liant : capture simulée (crochets de test du mode local) — jeu sans souris réelle, jamais sous une feuille', async () => {
  const env = setup(); const input = await env.make();
  input.emulateLock();
  assert.equal(input.state.mode, 'play');
  assert.equal(env.target.lockRequests, 0, 'aucune vraie demande de capture');
  env.win.fire('keydown', { code: 'KeyW', key: 'z' });
  assert.equal(input.actions.forward, true, 'les touches sont lues comme en jeu');
  input.openSheet();
  assert.equal(input.state.mode, 'cursor');
  input.emulateLock();
  assert.equal(input.state.mode, 'cursor', 'une feuille ouverte garde le curseur');
  input.closeSheet(); input.emulateLock();
  assert.equal(input.state.mode, 'play');
});

test('simRuns : le temps de jeu ne court qu’en jeu ou sous un écran de jeu ouvert, jamais sous un voile ni en pause', async () => {
  const { simRuns, next, INITIAL_INPUT, MODES } = await I();
  assert.equal(simRuns(INITIAL_INPUT), false, 'voile « Clique pour jouer »');
  const play = run(next, INITIAL_INPUT, 'click', 'lockAcquired');
  assert.equal(simRuns(play), true);
  assert.equal(simRuns(next(play, { type: 'lockLost' })), false, 'menu pause');
  const sheet = next(play, { type: 'openSheet' });
  assert.equal(simRuns(sheet), true, 'feuille, vue plan ou fiche ouverte : la salle vit (la feuille met elle-même le jeu en pause si besoin)');
  assert.equal(simRuns(next(sheet, { type: 'closeSheet' })), false, 'voile « Clique pour reprendre »');
  assert.equal(simRuns(run(next, play, 'pauseKey', 'pauseKey')), false, 'Échap puis Échap : voile');
  assert.equal(simRuns({ mode: MODES.CURSOR, sheetOpen: true }), true);
});

// Menu pause réel (HUD) relié au liant réel : le bouton « Reprendre » doit demander la capture (constat F1 de la relecture J1a).
async function pauseMenuWith(wire) {
  const { installFakeDocument } = await import('./helpers/fake-dom.mjs');
  const env = setup(); const fake = installFakeDocument();
  const { createHud } = await S('fp/hud.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js');
  let input = null;
  const root = fake.doc.createElement('div');
  const hud = createHud({ root, settings: DEFAULT_SETTINGS, onResume: () => wire(input) });
  input = await env.make();
  return { env, hud, input, resumeBtn: root.querySelector('.fp-resume'), done: () => { hud.dispose(); fake.restore(); } };
}

test('liant + menu pause : « Reprendre » relié à input.resume() redemande la capture (perte de capture ou touche pause)', async () => {
  for (const enterPause of [(t) => { t.env.doc.pointerLockElement = null; t.env.doc.fire('pointerlockchange'); }, (t) => t.env.win.fire('keydown', { code: 'Escape' })]) {
    const t = await pauseMenuWith((input) => input.resume());
    t.input.click(); lock(t.env);
    enterPause(t);
    assert.equal(t.input.state.mode, 'pause');
    const before = t.env.target.lockRequests;
    t.resumeBtn.click();
    assert.equal(t.env.target.lockRequests, before + 1, 'capture demandée dans le clic sur Reprendre');
    lock(t.env);
    assert.equal(t.input.state.mode, 'play');
    t.done();
  }
});

test('liant + menu pause : input.click() ne suffit pas en pause (câblage fautif du constat F1)', async () => {
  const t = await pauseMenuWith((input) => input.click());
  t.input.click(); lock(t.env);
  t.env.doc.pointerLockElement = null; t.env.doc.fire('pointerlockchange');
  const before = t.env.target.lockRequests;
  t.resumeBtn.click();
  assert.equal(t.env.target.lockRequests, before, 'click() en pause ne demande rien : il faut resume()');
  t.done();
});

test('liant : Échap ferme la feuille ouverte et le menu pause même si la pause est reliée à une autre touche', async () => {
  const env = setup(); const input = await env.make();
  const { DEFAULT_SETTINGS } = await S('fp/settings.js');
  env.setSettings({ ...DEFAULT_SETTINGS, keys: { ...DEFAULT_SETTINGS.keys, pause: 'KeyP' } });
  input.click(); lock(env);
  env.win.fire('keydown', { code: 'Escape' });
  assert.equal(input.state.mode, 'play', 'en jeu, Échap est laissé au navigateur (il libère la souris lui-même)');
  input.openSheet();
  env.win.fire('keydown', { code: 'Escape' });
  assert.equal(input.state.sheetOpen, false, 'Échap ferme la feuille');
  env.win.fire('keydown', { code: 'KeyP' });
  assert.equal(input.state.mode, 'pause', 'la touche reliée ouvre la pause');
  env.win.fire('keydown', { code: 'Escape' });
  assert.equal(input.state.mode, 'cursor', 'Échap ferme le menu pause vers « Clique pour reprendre »');
});

test('liant : reprise tentée après coup (écran fermé par Échap) : refusée, aucun message, le voile suffit ; un vrai clic refusé, lui, le dit', async () => {
  const errors = []; const env = setup({ onLockError: (m) => errors.push(m) }); const input = await env.make(); env.target.requestPointerLock = () => { env.target.lockRequests += 1; return Promise.reject(new Error('refus')); };
  input.click({ quiet: true }); assert.equal(env.target.lockRequests, 1); env.doc.fire('pointerlockerror'); await new Promise((ok) => setImmediate(ok)); assert.deepEqual(errors, []); input.click(); await new Promise((ok) => setImmediate(ok)); assert.equal(errors.length, 1);
});
