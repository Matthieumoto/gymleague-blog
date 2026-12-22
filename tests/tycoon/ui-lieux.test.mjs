// J1b, intégration de l'interface (ui/) : s'asseoir au PC, choix en cercle d'une décision, liste « En attente » et
// indicateurs, écrans (PC, comptoir, décision), bulles ramenées dans le champ, signaux sonores, crochets locaux.
// Faux DOM et faux rendu : aucune règle ici, tout passe par la façade Game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03 } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const visiteur = (id, personId, extra) => ({ id, personId, x: 5, z: 5, state: 'use', steps: [], stepIdx: -1, counterWait: 0, timeline: [], ...extra });
async function avecDecision({ canRotate = true, timer = 90 } = {}) {
  const g = await etatApresQ03();
  const v = visiteur('v1', 'nora', { state: 'wait_decision', askPlayer: true, timer, decisionInfo: { need: 'bench', wait: 300, canRotate }, x: 3, z: 6.5 });
  g.state.visitors.v1 = v; g.state.visits.v1 = v;
  return g;
}

// --- S'asseoir au PC (D6) ---------------------------------------------------------------
test('seatctl : E sur le PC glisse la caméra vers l’écran, « seated » une fois ; se lever revient à la pose debout', async () => {
  const { createSeatControl } = await S('ui/seatctl.js');
  const { PC } = await S('sim/geometry.js');
  const seat = createSeatControl({ pc: PC, eyeHeight: 1.65 });
  assert.deepEqual([seat.phase, seat.busy, seat.seated, seat.camera()], ['standing', false, false, null]);
  const body = { x: 1.6, z: 1.1, yaw: 0.3, pitch: -0.1, bob: 0.01 };
  assert.equal(seat.sit(body, { fov: 75, aspect: 16 / 9 }), true);
  assert.equal(seat.sit(body, { fov: 75, aspect: 16 / 9 }), false, 'déjà en train de s’asseoir');
  assert.equal(seat.busy, true);
  const start = seat.camera();
  assert.deepEqual([start.x, start.z, start.y], [1.6, 1.1, 1.66], 'part de l’œil du joueur');
  let event = null; let n = 0;
  while (!event && n++ < 20) event = seat.tick(0.05);
  assert.equal(event, 'seated');
  assert.ok(n >= 11 && n <= 13, `glissement d’environ 0,6 s (${n} images de 50 ms)`);
  assert.equal(seat.seated, true);
  const cam = seat.camera();
  assert.ok(cam.z < PC.z0 && cam.z > PC.z0 - 1, 'devant l’écran');
  assert.ok(Math.abs(cam.x - (PC.x0 + PC.x1) / 2) < 1e-9 && Math.abs(cam.yaw) < 1e-9, 'face au PC (cap 0 = +z)');
  assert.equal(seat.tick(0.05), null, 'évènement donné une seule fois');
  assert.equal(seat.stand(), true);
  assert.equal(seat.seated, false);
  event = null; n = 0;
  while (!event && n++ < 20) event = seat.tick(0.05);
  assert.equal(event, 'stood');
  assert.deepEqual([seat.phase, seat.camera()], ['standing', null]);
  assert.equal(seat.stand(), false, 'debout : rien à faire');
  seat.sit(body, { fov: 75, aspect: 1.6 }); seat.reset();
  assert.equal(seat.phase, 'standing', 'reset : debout tout de suite (pose lancée depuis le PC)');
});

// --- Choix en cercle (D7) ----------------------------------------------------------------
function radialEnv(g) {
  const log = { radial: [], results: [] };
  const hud = { setRadial: (s) => log.radial.push(s ? s.visitId : null) };
  return { log, hud };
}

test('radialctl : E sur la main levée ouvre le cercle ; souris vers le haut + clic → Alterner (game.intervene)', async () => {
  const g = await avecDecision();
  const { createRadialControl } = await S('ui/radialctl.js');
  const env = radialEnv(g);
  const r = createRadialControl({ game: g, hud: env.hud, onResult: (res, o) => env.log.results.push([o.type, o.choice ?? null, res.ok]) });
  assert.equal(r.start('v9'), false, 'client inconnu : rien');
  assert.equal(r.start('v1'), true);
  assert.deepEqual([r.open, r.visitId, [...r.state.options]], [true, 'v1', ['rotate', 'wait', 'defer']]);
  assert.equal(r.confirm(), false, 'sans secteur choisi, le clic ne valide rien');
  r.move(0, -40);
  assert.equal(r.state.selected, 'rotate');
  assert.equal(r.confirm(), true);
  assert.equal(r.open, false);
  assert.deepEqual(env.log.results, [['choose', 'rotate', true]]);
  assert.notEqual(g.state.visitors.v1.state, 'wait_decision', 'la simulation a reçu le choix');
  assert.deepEqual(env.log.radial, ['v1', 'v1', null]);
});

test('radialctl : touches 1/2/3 et Entrée choisissent, Échap annule, les autres touches ne sont pas prises', async () => {
  const { createRadialControl } = await S('ui/radialctl.js');
  const g = await avecDecision({ canRotate: false });
  const env = radialEnv(g);
  const r = createRadialControl({ game: g, hud: env.hud, onResult: (res, o) => env.log.results.push([o.type, o.choice ?? null]) });
  assert.equal(r.key('Digit2'), false, 'fermé : aucune touche prise');
  r.start('v1');
  assert.deepEqual([...r.state.options], ['wait', 'defer']);
  assert.equal(r.key('KeyW'), false, 'marche : non prise');
  assert.equal(r.key('Digit1'), true, 'touche du cercle prise même sans effet (Alterner absent)');
  assert.equal(r.open, true);
  assert.equal(r.key('Escape'), true);
  assert.equal(r.open, false);
  assert.deepEqual(env.log.results, [['cancel', null]]);
  assert.equal(g.state.visitors.v1.state, 'wait_decision', 'annuler ne décide rien');
  r.start('v1');
  assert.equal(r.key('Backspace'), true, 'Retour arrière annule aussi (la souris reste capturée)');
  assert.equal(r.open, false);
  assert.deepEqual(env.log.results.at(-1), ['cancel', null]);
  r.start('v1');
  assert.equal(r.key('Digit3'), true);
  assert.deepEqual(env.log.results.at(-1), ['choose', 'defer']);
});

test('radialctl : fermeture d’office quand le client n’attend plus, avec un mot pour le joueur', async () => {
  const { createRadialControl } = await S('ui/radialctl.js');
  const g = await avecDecision();
  const env = radialEnv(g);
  const r = createRadialControl({ game: g, hud: env.hud, onResult: (res, o) => env.log.results.push([o.type, res.message]) });
  r.start('v1'); r.sync();
  assert.equal(r.open, true, 'toujours en attente : ouvert');
  g.state.visitors.v1.state = 'use';
  r.sync();
  assert.equal(r.open, false);
  assert.deepEqual(env.log.results, [['gone', 'Nora n’attend plus ta réponse.']]);
  r.sync(); r.move(5, 5); r.cancel();
  assert.equal(env.log.results.length, 1, 'fermé : plus rien');
});

// --- En attente et indicateurs (D8) ------------------------------------------------------
test('signalsview : liste « En attente » et indicateurs hors champ, rafraîchis au plus toutes les 150 ms ; T loin du bureau fait clignoter l’appel', async () => {
  const { createSignalsView, SIGNALS_REFRESH_MS } = await S('ui/signalsview.js');
  const log = { waiting: [], edges: [] };
  const hud = { setWaiting: (s) => log.waiting.push(s.length), setIndicators: (l) => log.edges.push(l) };
  const view = createSignalsView({ hud });
  const signals = [{ kind: 'call', id: 'c1', name: 'Marc', label: 'le téléphone du bureau', minutes: 0.5, x: 1.33, z: 3.82 },
    { kind: 'counter', id: 'v3', name: 'Lucie', label: 'attend au comptoir', minutes: 1, x: 2.8, z: 1 }];
  const camera = { x: 6, y: 1.65, z: 2, yaw: Math.PI / 2, pitch: 0, fov: 75 };   // regarde vers +x : le bureau et le comptoir sont derrière
  const viewport = { width: 1280, height: 720 };
  assert.equal(view.update({ signals, camera, viewport, now: 0 }), true);
  assert.deepEqual(log.waiting, [2]);
  assert.deepEqual(log.edges[0].map((i) => i.key).sort(), ['call:c1', 'counter:v3']);
  assert.ok(log.edges[0].every((i) => i.behind), 'derrière le joueur');
  assert.equal(view.update({ signals, camera, viewport, now: SIGNALS_REFRESH_MS - 1 }), false, 'trop tôt : rien');
  view.nudge('call', 200);
  assert.equal(view.update({ signals, camera, viewport, now: 201 }), true, 'un signal mis en avant rafraîchit tout de suite');
  assert.equal(log.edges[1].find((i) => i.kind === 'call').urgent, true);
  assert.equal(log.edges[1].find((i) => i.kind === 'counter').urgent, false);
  view.update({ signals, camera, viewport, now: 201 + 3000 });
  assert.equal(log.edges[2].find((i) => i.kind === 'call').urgent, false, 'mise en avant finie');
  view.update({ signals: [], camera: null, viewport, now: 9000 });
  assert.deepEqual([log.waiting.at(-1), log.edges.at(-1)], [0, []], 'sans caméra (vue plan) : aucun indicateur');
});

// JOU-05 : quand le joueur peut décrocher (bureau ou 2,5 m), la ligne de l'appel montre la touche ; sinon rien de plus.
test('signalsview : phoneKey ajoute la touche de décroché à l’appel seulement', async () => {
  const { createSignalsView } = await S('ui/signalsview.js');
  const { formatSignal } = await S('fp/indicators.js');
  const log = { waiting: [] };
  const view = createSignalsView({ hud: { setWaiting: (s) => log.waiting.push(s), setIndicators: () => {} } });
  const signals = [{ kind: 'call', id: 'c1', name: 'Marc', x: 1.33, z: 3.82 }, { kind: 'counter', id: 'v3', name: 'Lucie', label: 'attend au comptoir', minutes: 1, x: 2.8, z: 1 }];
  view.update({ signals, camera: null, viewport: { width: 1280, height: 720 }, now: 0, phoneKey: 'T' });
  assert.deepEqual(log.waiting[0].map((s) => formatSignal(s).text), ['Appel de Marc au bureau · T pour décrocher', 'Lucie attend au comptoir · 1\u00a0min']);
  assert.equal(signals[0].pickUpKey, undefined, 'signaux d’origine intacts');
  view.update({ signals, camera: null, viewport: { width: 1280, height: 720 }, now: 1000 });
  assert.equal(formatSignal(log.waiting[1][0]).text, 'Appel de Marc au bureau', 'hors de portée : sans touche');
});

// --- Écrans : le PC est un bureau à part (ui/pc/), la décision ne met pas le temps en pause -----
async function sheetsEnv(game) {
  const env = installFakeDocument();
  const { createSheets } = await S('ui/sheets.js');
  const root = env.doc.createElement('div'); root.hidden = true;
  const log = { said: [], changes: 0, pc: [] };
  const pc = { open: () => log.pc.push('open'), close: (o) => log.pc.push(o.instant ? 'close!' : 'close'), draw: () => log.pc.push('draw') };
  const sheets = createSheets({ game, root, pc, say: (r) => { log.said.push(r?.message); return r; }, onChange: () => { log.changes += 1; } });
  return { env, root, sheets, log };
}

// Le bureau du PC (J1c) remplace les onglets : la feuille #sheet reste vide et cachée, le temps s'arrête, tout revient à la fermeture.
test('sheets : le PC ouvre son bureau, sans panneau par-dessus, temps en pause ; fermer le referme et rend le temps', async () => {
  const { Game } = await S('game.js');
  const g = Game.fresh({ dev: true });
  const t = await sheetsEnv(g);
  try {
    t.sheets.open('pc');
    assert.deepEqual([t.sheets.kind, t.sheets.closable, t.root.hidden, t.root.children.length, g.paused], ['pc', true, true, 0, true]);
    t.sheets.draw();
    t.sheets.close();
    assert.deepEqual([t.sheets.kind, t.root.hidden, g.paused], [null, true, false]);
    t.sheets.open('pc'); t.sheets.close({ instant: true });
    assert.deepEqual(t.log.pc, ['open', 'draw', 'close', 'open', 'close!'], 'une pose ferme le PC d’un coup');
    assert.equal(t.log.changes, 4, 'la souris suit chaque ouverture et chaque fermeture');
    t.sheets.open('counter'); t.sheets.close();
    assert.equal(t.log.pc.length, 5, 'le comptoir ne touche pas au PC');
  } finally { t.env.restore(); }
});

test('sheets : la décision (secours en vue plan) vise un client précis et ne gèle pas le temps', async () => {
  const g = await avecDecision();
  const t = await sheetsEnv(g);
  try {
    t.sheets.open('decision', { visitId: 'v1' });
    assert.deepEqual([t.sheets.kind, t.sheets.visitId, g.paused], ['decision', 'v1', false]);
    assert.match(t.root.textContent, /Nora attend le banc/);
    t.root.querySelectorAll('button').find((b) => /attendre/.test(b.textContent)).click();
    assert.equal(t.sheets.kind, null);
    assert.notEqual(g.state.visitors.v1.state, 'wait_decision');
    t.sheets.open('decision', { visitId: 'v1' });
    assert.equal(t.sheets.kind, null, 'plus de décision : la feuille ne s’ouvre pas');
  } finally { t.env.restore(); }
});

// JOU-03 : ouvert d'un simple E sur le comptoir, l'écran doit pouvoir se refermer sans servir (le client reste au comptoir).
test('sheets : l’écran du comptoir se ferme sans servir (Fermer ou Échap) ; caisse et client inchangés, signal toujours là', async () => {
  const g = await etatApresQ03();
  for (let i = 0; i < 6 * 3600 && !g.atCounter().length; i += 1) g.advance(1 / 6);
  const v = g.atCounter()[0];
  assert.ok(v, 'un client attend au comptoir');
  const cash = g.state.cashCents; const sales = g.state.dayStats?.[g.state.day]?.sales ?? null;
  const t = await sheetsEnv(g);
  try {
    t.sheets.open('counter');
    assert.deepEqual([t.sheets.kind, t.sheets.closable, g.paused], ['counter', true, true]);
    const close = t.root.querySelectorAll('button').find((b) => b.textContent === 'Fermer');
    assert.ok(close, 'bouton Fermer dans l’en-tête');
    close.click();
    assert.deepEqual([t.sheets.kind, g.paused], [null, false]);
    assert.equal(g.state.cashCents, cash, 'caisse inchangée');
    assert.equal(g.state.dayStats?.[g.state.day]?.sales ?? null, sales);
    assert.equal(g.atCounter()[0]?.id, v.id, 'le client attend toujours au comptoir');
    assert.ok(g.signals().some((s) => s.kind === 'counter' && s.id === v.id), 'toujours dans « En attente »');
    // Échap : escapeTarget voit un écran refermable.
    const { escapeTarget } = await S('fp/view.js');
    t.sheets.open('counter');
    assert.equal(escapeTarget({ view: 'fp', sheet: t.sheets.kind, sheetClosable: t.sheets.closable }), 'sheet');
    t.sheets.close();
  } finally { t.env.restore(); }
});

// --- Bulles de pensée ramenées dans le champ (D8) -----------------------------------------
test('overlay : bulleSpot garde la bulle d’un client proche dans l’écran (bord ou derrière)', async () => {
  const { bubbleSpot, NEAR_BUBBLE } = await S('ui/overlay.js');
  assert.equal(NEAR_BUBBLE, 2);
  const vp = { width: 1280, height: 720 };
  assert.deepEqual(bubbleSpot({ onScreen: true, x: 640, y: 300 }, vp), { x: 640, y: 300 });
  assert.deepEqual(bubbleSpot({ onScreen: true, x: 640, y: 10 }, vp), { x: 640, y: 96 }, 'tête au-dessus de l’écran : bulle sous le bord');
  assert.deepEqual(bubbleSpot({ onScreen: false, x: 1300, y: -40 }, vp), { x: 1150, y: 96 });
  assert.deepEqual(bubbleSpot({ onScreen: false, x: -5, y: 900 }, vp), { x: 130, y: 676 });
  assert.equal(bubbleSpot(null, vp), null);
});

// --- Signaux sonores et invites dans fpview -------------------------------------------------
async function fpEnv(game) {
  const { createFpView } = await S('ui/fpview.js');
  const { DEFAULT_SETTINGS } = await S('fp/settings.js');
  const log = { plays: [], prompts: [], fp: [] };
  const renderer = { setFp: (c) => log.fp.push(c), anchorOf: () => null };
  const hud = { setPrompt: (p) => log.prompts.push(p?.text ?? null) };
  const audio = { play: (n, o) => log.plays.push([n, o?.at ?? null]), ring: () => ({ stop() {} }), setListener() {} };
  const fp = createFpView({ game, renderer, hud, audio, getSettings: () => DEFAULT_SETTINGS });
  return { fp, log };
}

test('fpview : clochette à chaque arrivée au comptoir, main levée pour une nouvelle décision ; caméra du PC assis', async () => {
  const g = await avecDecision();
  delete g.state.visitors.v1;
  const { fp, log } = await fpEnv(g);
  let signals = [];
  const frame = (extra = {}) => fp.frame(0.016, { actions: {}, playing: false, visible: true, signals, ...extra });
  frame();
  signals = [{ kind: 'counter', id: 'v3', x: 2.8, z: 1 }];
  frame();
  signals = [{ kind: 'counter', id: 'v3', x: 2.8, z: 1 }, { kind: 'decision', id: 'v1', x: 3, z: 6.5 }];
  frame(); frame();
  const names = log.plays.map(([n]) => n);
  assert.deepEqual(names, ['bell', 'hand_raise'], 'une clochette, une main levée, sans répétition');
  assert.deepEqual(log.plays[1][1], { x: 3, y: 1.9, z: 6.5 }, 'main levée positionnée sur le client');
  frame({ camera: { x: 0.9, y: 1.15, z: 3.3, yaw: 0, pitch: -0.2 } });
  const last = log.fp.at(-1);
  assert.deepEqual([last.x, last.y, last.z, last.yaw, last.pitch, last.fov], [0.9, 1.15, 3.3, 0, -0.2, 75], 'caméra imposée (assis au PC)');
  const cv = fp.cameraView();
  assert.deepEqual([cv.x, cv.z, cv.fov], [0.9, 3.3, 75]);
  frame();
  assert.deepEqual([fp.cameraView().x, fp.cameraView().z], [fp.body.x, fp.body.z], 'debout : caméra du corps');
});

test('fpview : invite « Décrocher le téléphone » quand il sonne, depuis le bureau', async () => {
  const g = await etatApresQ03(); const { ring } = await S('sim/quests.js');
  ring(g.state, 'marc_axial');
  const { fp, log } = await fpEnv(g);
  const { PHONE_POINT } = await S('sim/places.js');
  const eyeY = 1.65; const from = { x: 1.75, z: 1.1 };
  const dx = PHONE_POINT.x - from.x; const dz = PHONE_POINT.z - from.z;
  fp.teleport({ ...from, yaw: Math.atan2(dx, dz), pitch: Math.atan2(0.8 - eyeY, Math.hypot(dx, dz)) });
  fp.frame(0.016, { actions: {}, playing: true, visible: true });
  assert.equal(fp.target?.id, 'phone');
  assert.equal(log.prompts.at(-1), 'Décrocher le téléphone');
});

// J1B-3 : au portillon du personnel, collé au comptoir, l'invite propose de servir (plus « Passe derrière le comptoir »).
test('fpview : au portillon du personnel, viser le comptoir propose de servir', async () => {
  const g = await etatApresQ03();
  for (let i = 0; i < 6 * 3600 && !g.atCounter().length; i += 1) g.advance(1 / 6);
  assert.ok(g.atCounter().length, 'un client attend au comptoir');
  const { fp, log } = await fpEnv(g);
  const eyeY = 1.65; const from = { x: 3.6, z: 3.6 }; const to = { x: 3.6, y: 0.5, z: 2.6 };
  fp.teleport({ ...from, yaw: Math.atan2(to.x - from.x, to.z - from.z), pitch: Math.atan2(to.y - eyeY, Math.hypot(to.x - from.x, to.z - from.z)) });
  fp.frame(0.016, { actions: {}, playing: true, visible: true });
  assert.equal(fp.target?.id, 'counter');
  assert.equal(log.prompts.at(-1), 'Servir le client au comptoir');
  assert.equal(fp.interact().result.open, 'counter');
  fp.teleport({ x: 4.4, z: 3.3, yaw: Math.atan2(-0.7, -0.4), pitch: -0.9 });
  fp.frame(0.016, { actions: {}, playing: true, visible: true });
  assert.ok(['counter', g.atCounter()[0].id].includes(fp.target?.id), 'le comptoir ou le client qui y attend');
  assert.equal(log.prompts.at(-1), 'Passe derrière le comptoir pour servir', 'un pas devant : côté salle');
});

// --- Crochets locaux ------------------------------------------------------------------------
test('fphooks : vue imposée, souris et clic par les chemins du joueur, état du cercle et du siège', async () => {
  const { createFpHooks } = await S('ui/fphooks.js');
  const before = { K: globalThis.KeyboardEvent, M: globalThis.MouseEvent };
  globalThis.KeyboardEvent = class { constructor(type, init) { this.type = type; Object.assign(this, init); } };
  globalThis.MouseEvent = class { constructor(type, init) { this.type = type; Object.assign(this, init); } };
  try {
    const log = { views: [], looks: [], events: [] };
    let view = 'plan';
    const input = { state: { mode: 'cursor', sheetOpen: true }, emulateLock() { this.state = { mode: 'play', sheetOpen: false }; } };
    const fp = { body: { x: 1, z: 2, yaw: 0, pitch: 0 }, teleport: () => true, aim: () => null, look: () => log.looks.push('fp') };
    const doc = { querySelector: () => null, dispatchEvent: (e) => log.events.push([e.type, e.button]) };
    const hooks = createFpHooks({ fp, input, interact: () => null, paused: () => false, win: { dispatchEvent: () => {} }, doc,
      screens: () => ({ view, sheet: null, placing: false, card: false, radial: true, seat: 'seated' }),
      setView: (v) => { log.views.push(v); view = v; return true; }, onLook: (dx, dy) => log.looks.push([dx, dy]) });
    assert.deepEqual(hooks.view('salle'), { ok: false, message: 'Vue inconnue.' });
    assert.equal(hooks.view('fp').ok, true);
    assert.deepEqual(log.views, ['fp']);
    hooks.look(0, -40);
    assert.deepEqual(log.looks, [[0, -40]], 'la souris suit le même chemin que mousemove (cercle compris)');
    hooks.click();
    assert.deepEqual(log.events, [['mousedown', 0], ['mouseup', 0]]);
    const m = hooks.mode();
    assert.deepEqual([m.radial, m.seat], [true, 'seated']);
  } finally {
    for (const [k, v] of [['KeyboardEvent', before.K], ['MouseEvent', before.M]]) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
  }
});

test('overlay : en première personne, nom et bulle cachés derrière un mur, ramenés dans l’écran sous 2 m', async () => {
  const env = installFakeDocument();
  try {
    const { createOverlay } = await S('ui/overlay.js');
    const g = await etatApresQ03();
    const near = visiteur('v1', 'nora', { state: 'queued', x: 6, z: 6.5 });        // à gauche du joueur, 1,5 m
    const walled = visiteur('v2', 'malik', { state: 'use', x: 1, z: 2.9 });       // dans le bureau, mur entre les deux
    const far = visiteur('v3', 'lucie', { state: 'use', x: 11, z: 9 });           // trop loin pour un nom
    for (const v of [near, walled, far]) { g.state.visitors[v.id] = v; g.state.visits[v.id] = v; }
    const renderer = { anchorOf: () => null, screenOf: () => ({ x: -900, y: -900, visible: false }) };
    const namesEl = env.doc.createElement('div');
    const o = createOverlay({ game: g, renderer, hotsEl: env.doc.createElement('div'), namesEl, onAction: () => {} });
    const viewport = { width: 1280, height: 720 };
    const el = (id) => namesEl.children.find((c) => c.dataset.id === id);
    const cadre = { eye: { x: 6, z: 5 }, camera: { x: 6, y: 1.65, z: 5, yaw: Math.PI / 2, pitch: 0, fov: 75 }, viewport };
    o.update(g.state, cadre); assert.equal(el('v1').hidden, true, 'client tout proche hors du champ, muet : son nom ne flotte pas dans le vide');
    g.state.thoughts.push({ id: 'th1', day: g.state.day, t: g.state.t, personId: 'nora', visitId: 'v1', cause: 'FULL', text: 'Déjà du monde.' });
    o.update(g.state, cadre); assert.equal(el('v1').hidden, false, 'il parle : bulle ramenée au bord');
    assert.match(el('v1').style.transform, /^translate\(49px, /, 'au ras du bord, à la vraie largeur de l’étiquette');
    assert.equal(el('v3').hidden, true, 'trop loin');
    o.update(g.state, { eye: { x: 1, z: 1.6 }, camera: { x: 1, y: 1.65, z: 1.6, yaw: 0, pitch: 0, fov: 75 }, viewport });
    assert.equal(el('v2').hidden, true, 'à 1,3 m mais derrière le mur du bureau');
    o.update(g.state, {});
    assert.equal(el('v1').hidden, true, 'vue plan : projection du rendu (ici hors écran)');
  } finally { env.restore(); }
});
