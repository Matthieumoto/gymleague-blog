// J1c, constats de relecture du HUD : départ face aux flèches, vue plan au clavier, regard aux flèches, fin de mission gardée tant
// qu'un écran la cache, chemin vers la zone de pose, invite sans touche quand rien n'est possible, panneaux qui ne se couvrent pas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { S, etatApresQ03, menage } from './helpers.mjs';
import { installFakeDocument, fakeTimers, FakeTarget } from './helpers/fake-dom.mjs';

const NB = '\u00a0';
const file = (p) => readFileSync(new URL(`../../static/jeux/gym-tycoon/js/${p}`, import.meta.url), 'utf8');
async function dom(fn) { const env = installFakeDocument(); try { return await fn(env); } finally { env.restore(); } }
const o = (quest, step, index, count, title) => ({ quest, step, index, count, title, text: 'Texte.' });

// --- départ (UX-B2) --------------------------------------------------------------------------------------------------------
async function depart(game) {
  const { startPose } = await S('fp/start.js'); const { stepTarget } = await S('fp/guide.js');
  return startPose({ spawn: game.spawn(), target: stepTarget(game.state, { plan: game.plan() }), path: (a, b) => game.playerPath(a, b) });
}
async function visibles(game, pose, fov, viewport) {
  const { stepTarget, smoothCorners, pathTrack, chevronSlots, CHEVRON_CLEAR } = await S('fp/guide.js'); const { projectPoint } = await S('fp/indicators.js'); const { circleHitsBox } = await S('sim/geometry.js');
  const cible = stepTarget(game.state, { plan: game.plan() }); const grid = game.playerGrid(); const clear = (p) => !grid.solids.some((b) => circleHitsBox(p, CHEVRON_CLEAR, b));
  const slots = chevronSlots(pathTrack(smoothCorners([pose, ...game.playerPath(pose, cible.stand)], clear))); const cam = { x: pose.x, y: game.plan().player.eyeHeight, z: pose.z, yaw: pose.yaw, pitch: pose.pitch, fov };
  return { chevrons: slots.filter((s) => projectPoint({ x: s.x, z: s.z, y: 0.02 }, cam, viewport)?.onScreen).length, balise: projectPoint({ ...cible.point, y: cible.point.y + 1.2 }, cam, viewport)?.onScreen };
}

test('départ : partie neuve, au moins trois chevrons et la balise du rideau dans le champ, en 16:9 et en 4:3', async () => {
  const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); const pose = await depart(g);
  for (const [width, height] of [[1280, 720], [1920, 1080], [1024, 768]]) for (const fov of [60, 75, 100]) { const v = await visibles(g, pose, fov, { width, height }); assert.ok(v.chevrons >= 3, `${v.chevrons} chevron(s) à ${width} × ${height}, champ ${fov}`); assert.equal(v.balise, true, `balise à ${width} × ${height}, champ ${fov}`); }
  const plan = g.plan(); assert.ok(plan.staffZones.every((z) => !(pose.x > z.x0 && pose.x < z.x1 && pose.z > z.z0 && pose.z < z.z1)), 'dans la salle'); assert.equal(g.stepPlayer(pose, { x: 0, z: 0 }).x, pose.x, 'place libre');
});

test('départ : cible lointaine, le joueur reste à l’entrée et regarde vers le chemin ; journée libre, rien ne change', async () => {
  const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); g.interact('curtain'); const sp = g.spawn(); const pose = await depart(g);
  assert.deepEqual([pose.x, pose.z], [sp.x, sp.z]); assert.ok(pose.pitch < 0); assert.ok((await visibles(g, pose, 75, { width: 1280, height: 720 })).chevrons >= 3);
  g.state.quests.active = []; const libre = await depart(g); assert.deepEqual([libre.x, libre.z, libre.yaw, libre.pitch], [sp.x, sp.z, sp.yaw, 0]);
  const { bodyAt } = await S('fp/frame.js'); assert.equal(bodyAt(pose).pitch, pose.pitch); assert.equal(bodyAt({ x: 1, z: 2, pitch: 9 }).pitch < 1.6, true, 'tangage borné');
  const { startPose } = await S('fp/start.js'); assert.equal(startPose({ spawn: sp, target: { point: { x: 9, z: 0 }, stand: { x: 9, z: 0.6 } }, path: () => null }).yaw, sp.yaw, 'aucun chemin : point d’apparition');
});

// --- clavier (UX-B3, CODE-CS-5) ----------------------------------------------------------------------------------------------
test('regard aux flèches du clavier : tourne et penche la tête, sauf si une flèche sert déjà à marcher', async () => {
  const { heldTurn } = await S('fp/input.js'); const { DEFAULT_KEYS } = await S('fp/keys.js'); const { turnBy, MAX_PITCH } = await S('fp/controls.js');
  assert.deepEqual({ ...heldTurn(['ArrowRight', 'ArrowUp'], DEFAULT_KEYS) }, { x: 1, y: 1 }); assert.deepEqual({ ...heldTurn(['ArrowLeft', 'ArrowRight', 'ArrowDown'], DEFAULT_KEYS) }, { x: 0, y: -1 }); assert.deepEqual({ ...heldTurn(['ArrowUp'], { ...DEFAULT_KEYS, forward: 'ArrowUp' }) }, { x: 0, y: 0 });
  const v = turnBy({ yaw: 0, pitch: 0 }, { x: 1, y: 0 }, 0.5); assert.ok(v.yaw > 0.5 && v.yaw < 1.6 && v.pitch === 0); let haut = { yaw: 0, pitch: 0 }; for (let i = 0; i < 99; i += 1) haut = turnBy(haut, { x: 0, y: 1 }, 0.1); assert.equal(haut.pitch, MAX_PITCH); const repos = { yaw: 1, pitch: 0 }; assert.equal(turnBy(repos, { x: 0, y: 0 }, 1), repos);
});

test('Échap : un écran qui attend une réponse ne cède pas sa place au voile, même un instant', async () => {
  const { staysOpen } = await S('fp/view.js'); assert.equal(staysOpen({ view: 'fp', sheet: 'call' }), true); assert.equal(staysOpen({ view: 'plan', sheet: 'decision' }), true);
  for (const x of [{ view: 'fp', sheet: 'pc', sheetClosable: true }, { view: 'fp', card: true }, { view: 'plan' }, { view: 'fp' }, { view: 'plan', placing: true }]) assert.equal(staysOpen(x), false, JSON.stringify(x));
  // Câblage : l'automate rouvre l'écran avant que le voile ne prenne le focus.
  await dom(async (env) => {
    const { bindInput } = await S('fp/input.js'); const vus = []; let input = null; const target = new FakeTarget(); const win = new FakeTarget();
    input = bindInput({ target, doc: env.doc, win, onChange: (v, s, prev) => { if (prev.sheetOpen && !s.sheetOpen) { input.openSheet(); return; } vus.push(v.veil); } });
    input.openSheet(); win.fire('keydown', { code: 'Escape' }); assert.deepEqual([input.state.sheetOpen, vus.filter(Boolean)], [true, []]);
  });
});

function planDom(env) {
  const ids = {}; const mk = (tag, id) => { const e = env.doc.createElement(tag); e.setAttribute('id', id); env.doc.body.append(e); ids[id] = e; return e; };
  for (const id of ['tip', 'speeds', 'hots', 'place-bar', 'bar', 'place-msg']) mk('div', id); for (const id of ['view-in', 'view-out', 'view-left', 'view-right', 'view-grid', 'quit', 'place-rot', 'place-snap', 'place-cancel', 'pc', 'back']) { const b = mk('button', id); b.prepend = (x) => b.append(x); }
  return (id) => ids[id];
}
test('vue plan au clavier : le focus va au premier point d’action, sinon à « Revenir en main » ; à la souris, il reste libre', () => dom(async (env) => {
  const { createPlanView } = await S('ui/planview.js'); const $ = planDom(env); const canvas = Object.assign(new FakeTarget(), { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }) });
  const v = createPlanView({ game: { speed: 'normal', state: { items: [] }, setSpeed() {} }, renderer: { setGrid() {} }, canvas, $, place: { step: 0.5, active: false }, isPlan: () => true, onPerson() {}, onCommit() {}, onCancelPlacing() {}, onPc() {}, onQuit() {}, onBack() {} });
  v.frame(); assert.equal(env.doc.activeElement, null, 'ouverte à la souris'); v.land(); v.frame(); assert.equal(env.doc.activeElement, $('back'));
  const hot = env.doc.createElement('button'); hot.className = 'hot'; $('hots').append(hot); v.frame(); assert.equal(env.doc.activeElement, $('back'), 'une fois, pas à chaque image'); v.land(); v.frame(); assert.equal(env.doc.activeElement, hot);
}));
test('Tab en vue plan : il fait revenir en main tant qu’on n’a pas commencé à naviguer au clavier', async () => {
  const { tabLeaves } = await S('fp/view.js');
  assert.equal(tabLeaves({ view: 'plan', shift: false, navigating: false }), true); assert.equal(tabLeaves({ view: 'plan', shift: false, navigating: true }), false); assert.equal(tabLeaves({ view: 'plan', shift: true, navigating: false }), false, 'Maj+Tab commence la navigation'); assert.equal(tabLeaves({ view: 'fp', shift: false, navigating: true }), true);
});

// --- fin de mission (UX-B4) ------------------------------------------------------------------------------------------------
test('mission finie pendant un écran : la fête attend que le joueur reprenne la main, visuel et son ensemble', () => dom(async (env) => {
  const { createObjectiveCard, CARD } = await S('fp/objective-card.js'); const el = env.doc.createElement('section'); const timers = fakeTimers(); const log = []; const c = createObjectiveCard({ el, timers, onStep: (x) => log.push(x.step), onQuest: (x) => log.push(x.title) });
  c.update(o('Q01', 'call', 3, 3, 'Les clés')); c.update(o('Q02', 'chassis', 1, 3, 'Le banc bleu'), { hold: true }); assert.deepEqual([c.banner.hidden, log], [true, []], 'l’appel est encore à l’écran');
  timers.run(9000); c.update(o('Q02', 'chassis', 1, 3, 'Le banc bleu'), { hold: true }); assert.equal(c.banner.hidden, true); c.update(o('Q02', 'chassis', 1, 3, 'Le banc bleu')); assert.deepEqual([c.banner.hidden, log, c.phase], [false, ['Les clés'], 'quest']);
  c.update(o('Q02', 'chassis', 1, 3, 'Le banc bleu'), { hold: true }); assert.deepEqual([c.banner.hidden, c.phase], [true, 'idle'], 'un nouvel écran s’ouvre : la fête s’arrête'); c.update(o('Q02', 'chassis', 1, 3, 'Le banc bleu')); assert.equal(c.banner.hidden, true, 'et ne revient pas'); assert.equal(log.length, 1);
  c.update(o('Q02', 'kit', 2, 3, 'Le banc bleu'), { hold: true }); c.update(o('Q02', 'kit', 2, 3, 'Le banc bleu')); assert.deepEqual([log.at(-1), c.phase], ['chassis', 'step'], 'une étape finie attend aussi'); timers.run(CARD.holdMs + 1);
  c.update(o('Q03', 'lot', 1, 8, 'Ouvrir à l’heure'), { hold: true }); c.update(o('Q03', 'lockers', 2, 8, 'Ouvrir à l’heure'), { hold: true }); c.update(o('Q03', 'lockers', 2, 8, 'Ouvrir à l’heure')); assert.equal(log.at(-1), 'Le banc bleu', 'la mission prime sur l’étape');
}));
test('mission finie au PC : le HUD ne la fête pas une seconde fois', () => dom(async (env) => {
  const { createObjectiveCard } = await S('fp/objective-card.js'); const el = env.doc.createElement('section'); const log = []; const c = createObjectiveCard({ el, timers: fakeTimers(), onStep: () => log.push('étape'), onQuest: () => log.push('mission') });
  c.update(o('Q07', 'buy', 3, 3, 'Le lendemain')); c.update(o('Q08', 'propose', 1, 2, 'La deuxième visite'), { skip: true }); c.update(o('Q08', 'propose', 1, 2, 'La deuxième visite')); assert.deepEqual([log, c.banner.hidden, el.querySelector('.goal-title-text').textContent], [[], true, 'Propose un nouvel essai gratuit']);
}));

// --- pose (UX-B5) -------------------------------------------------------------------------------------------------------------
test('machine en main : chevrons et distance à pied jusqu’à la salle, plus rien une fois dedans ; la carte dit quoi faire', async () => {
  const { guideShown, inTraining } = await S('fp/guide.js'); const { Game } = await S('game.js'); const { createGuideControl } = await S('ui/guidectl.js'); const { stepText } = await S('fp/steps.js');
  const g = Game.fresh({ dev: true }); const plan = g.plan(); const pc = plan.access.find((a) => a.id === 'pc'); assert.deepEqual([inTraining(plan, pc), inTraining(plan, { x: 6, z: 5 })], [false, true]);
  assert.deepEqual({ ...guideShown({ enabled: true, view: 'fp', busy: false, distance: 8 }) }, { arrows: true, beacon: true }); assert.deepEqual({ ...guideShown({ enabled: true, view: 'fp', busy: false, distance: 8, arrived: true }) }, { arrows: false, beacon: false });
  g.interact('curtain'); g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); menage(g); g.interact('trolley'); g.buy('bench_kit');
  const log = { slots: [], target: null, info: null }; const ctl = createGuideControl({ game: g, view3d: { top: { x: 6, z: 5, y: 1 }, setTarget: (t, x) => { log.target = [t.id, x.arrows]; }, draw: (s) => { log.slots = s; }, hide: () => { log.target = null; log.slots = []; } }, beacon: { update: (i) => { log.info = i; } }, still: () => true });
  const image = (pos, now, extra = {}) => ctl.frame(now, { enabled: true, view: 'fp', busy: false, placing: true, pos, camera: { x: pos.x, y: 1.65, z: pos.z, yaw: 0, pitch: 0, fov: 75 }, viewport: { width: 1280, height: 720 }, ...extra });
  image(pc, 0); image(pc, 300); assert.deepEqual(log.target, ['zone', true]); assert.ok(log.slots.length >= 6, `${log.slots.length} chevrons`); assert.ok(log.info.distance > 8, `à pied : ${log.info.distance}`);
  image({ x: 5, z: 5 }, 600); assert.deepEqual([log.target, log.info], [null, null], 'dans la salle : on pose où on veut');
  image({ x: 9, z: 8 }, 900, { placing: false, quiet: true }); assert.equal(log.info, null, 'pendant la fête de fin de mission, pas d’étiquette derrière le panneau'); assert.ok(log.slots.length > 0);
  assert.equal(stepText(g.objective(), { placing: true }).detail, 'Vise le sol de la salle, puis clique.'); assert.match(stepText(g.objective()).detail, /dans la réserve, sur le chariot. Va le prendre/); assert.doesNotMatch(stepText(o('Q08', 'propose', 1, 2, 'x'), { placing: true }).detail, /Vise le sol/, 'seulement quand l’étape demande une pose');
});

// --- invites (UX-B6, UX-B10) ---------------------------------------------------------------------------------------------------
test('invite d’information : l’état d’une machine s’y lit ; quand rien n’est possible, un signe à la place de la touche', async () => {
  const { promptFor, itemStatus } = await S('fp/prompts.js'); const rack = { kind: 'item', label: 'Support d’haltères' };
  assert.deepEqual(promptFor(rack, { status: itemStatus({ occ: 'v1' }) }), { text: 'Support d’haltères, occupé', info: true }); assert.equal(promptFor(rack, { status: itemStatus({ status: 'broken' }) }).text, 'Support d’haltères, hors service');
  for (const [t, opts] of [[{ kind: 'counter' }, {}], [{ kind: 'counter' }, { counterBusy: true, behindCounter: false }], [{ kind: 'phone' }, {}], [{ kind: 'person', id: 'v1' }, { counterIds: ['v1'], behindCounter: false }]]) assert.equal(promptFor(t, opts).info, true, JSON.stringify([t, opts]));
  for (const [t, opts] of [[{ kind: 'pc' }, {}], [{ kind: 'counter' }, { counterBusy: true, behindCounter: true }], [{ kind: 'phone' }, { ringing: true }], [{ kind: 'person', id: 'v1', label: 'Nora' }, {}]]) assert.equal(promptFor(t, opts).info, undefined);
  await dom(async (env) => {
    const { createHud } = await S('fp/hud.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const hud = createHud({ root: env.doc.body, settings: DEFAULT_SETTINGS, timers: fakeTimers() }); hud.show({ reticle: true, veil: null, pause: false }); const p = hud.el.querySelector('.fp-prompt');
    hud.setPrompt({ text: 'Comptoir (personne n’attend)', info: true }); assert.deepEqual([p.querySelector('.key').hidden, p.querySelector('.fp-sign').hidden, p.dataset.info], [true, false, 'true']); hud.nudgePrompt(); const a = p.dataset.nudge; hud.nudgePrompt(); assert.notEqual(p.dataset.nudge, a, 'chaque appui relance la secousse');
    hud.setPrompt({ text: 'Utiliser le PC du bureau', goal: true }); assert.deepEqual([p.querySelector('.key').hidden, p.querySelector('.fp-sign').hidden, p.dataset.info], [false, true, 'false']);
  });
});
test('invite d’information : jamais orange, et l’appui ne répète pas la phrase (son de refus seul)', async () => {
  const { feedbackFor } = await S('fp/feedback.js'); const { SOUNDS } = await S('fp/audio.js');
  for (const r of [{ ok: false, code: 'wrong_side', message: 'Passe derrière le comptoir pour servir.' }, { ok: false, code: 'silent', message: 'Le téléphone ne sonne pas.' }]) { const f = feedbackFor('counter', r, { written: true }); assert.deepEqual([f.text, f.sound], [null, SOUNDS.REFUSE]); }
  assert.equal(feedbackFor('phone', { ok: false, code: 'silent', message: 'Le téléphone ne sonne pas.' }).sound, null, 'touche T sans viser : une information, sans gronder');
  const g = await etatApresQ03(); for (let i = 0; i < 6 * 3600 && !g.atCounter().length; i += 1) g.advance(1 / 6); const { createFpView } = await S('ui/fpview.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const vus = [];
  const fp = createFpView({ game: g, renderer: { setFp() {}, anchorOf: () => null }, hud: { setPrompt: (p) => vus.push(p) }, audio: { play() {}, ring: () => ({ stop() {} }), setListener() {} }, getSettings: () => DEFAULT_SETTINGS, start: { x: 4.4, z: 3.3, yaw: Math.atan2(-0.7, -0.4), pitch: -0.9 } });
  fp.frame(0.016, { actions: {}, playing: true, visible: true, isGoal: () => true }); assert.deepEqual([vus.at(-1).info, vus.at(-1).goal], [true, undefined]); assert.equal(fp.prompt.info, true);
  const banc = g.state.items.find((i) => i.def === 'bench'); fp.teleport({ x: banc.x + 1.6, z: banc.z, yaw: -Math.PI / 2, pitch: -0.5 }); fp.frame(0.016, { actions: {}, playing: true, visible: true, signals: [] }); assert.equal(vus.at(-1).text, 'Banc bleu, libre');
  const avant = fp.body.yaw; fp.turn({ x: 1, y: 0 }, 0.1); assert.ok(fp.body.yaw > avant, 'flèches du clavier');
});

// --- mouvement réduit (UX-B9) -------------------------------------------------------------------------------------------------
test('mouvement réduit : s’asseoir et se lever sont immédiats ; la tête ne balance que si le joueur l’a choisi', async () => {
  const { createSeatControl } = await S('ui/seatctl.js'); const { Game } = await S('game.js'); const plan = Game.fresh({ dev: true }).plan(); const seat = createSeatControl({ pc: plan.pc, eyeHeight: 1.65, still: () => true });
  seat.sit({ x: 1.6, z: 1.1, yaw: 0, pitch: 0, bob: 0 }, { fov: 75, aspect: 1.6 }); assert.equal(seat.tick(0.016), 'seated'); seat.stand(); assert.equal(seat.tick(0.016), 'stood');
  const { DEFAULT_SETTINGS, updateSetting, effectiveSettings, sanitizeSettings } = await S('fp/settings.js');
  assert.equal(effectiveSettings(DEFAULT_SETTINGS, { still: false }).headBob, true); assert.equal(effectiveSettings(DEFAULT_SETTINGS, { still: true }).headBob, false); const choisi = updateSetting(DEFAULT_SETTINGS, 'headBob', true); assert.equal(effectiveSettings(choisi, { still: true }).headBob, true, 'choisi par le joueur');
  assert.equal(effectiveSettings(sanitizeSettings(JSON.parse(JSON.stringify(choisi))), { still: true }).headBob, true, 'le choix se garde dans les réglages du navigateur'); assert.equal(effectiveSettings(updateSetting(DEFAULT_SETTINGS, 'fov', 80), { still: true }).headBob, false, 'un autre réglage n’est pas ce choix'); assert.equal(effectiveSettings(DEFAULT_SETTINGS, { still: false }), DEFAULT_SETTINGS);
});

// --- panneaux (UX-B7, B12, B13, B14) -------------------------------------------------------------------------------------------
test('repères de bord : une demi-étiquette d’écart avec la carte, sous le message, aucun pour une personne à moins de 2 m', async () => {
  const { lanesOf, createHudLayout, narrowFor } = await S('ui/hudlayout.js'); const { placeIndicators } = await S('fp/indicators.js'); const rem = 16; const vp = { width: 1280, height: 720 };
  const lanes = lanesOf({ card: { x0: 20, x1: 388, y0: 20, y1: 180 }, waiting: { x0: 20, x1: 388, y0: 600, y1: 700 }, status: { x0: 1010, x1: 1260, y0: 20, y1: 72 } }, vp, rem); const demi = 5.3 * rem;
  assert.ok(lanes.top[0] - demi >= 388 && lanes.top[1] + demi <= 1010 && lanes.bottom[0] - demi >= 388);
  const el = (r) => ({ hidden: false, getBoundingClientRect: () => ({ left: r[0], right: r[1], top: r[2], bottom: r[3], width: r[1] - r[0], height: r[3] - r[2] }) }); const m = createHudLayout({ els: { card: el([20, 388, 20, 180]), flash: el([500, 780, 20, 64]), banner: { hidden: true } }, rootSize: () => rem }).measure(0, vp);
  assert.equal(m.avoid.length, 2, 'le message compte parmi les panneaux'); assert.ok(m.edges.topMin > 64);
  const cam = { x: 6, y: 1.65, z: 5, yaw: Math.PI, pitch: -1.2, fov: 75 }; const devant = (d) => ({ kind: 'counter', id: 'v1', name: 'Nora', minutes: 0, x: 6, z: 5 - d }); assert.equal(placeIndicators([devant(1.5)], cam, vp).length, 0, 'à portée de voix'); const [loin] = placeIndicators([devant(4)], cam, vp, { topMin: 120 }); assert.deepEqual([loin.edge, loin.y], ['top', 120]);
  assert.equal(placeIndicators([{ kind: 'call', id: 'c1', x: 6, z: 6 }], cam, vp).length, 1, 'un téléphone n’est pas une personne'); assert.deepEqual([narrowFor({ width: 1024 }, 16.4), narrowFor(vp, 16.0005)], [true, false], '1280 × 720 : tout tient');
});
test('nom d’un client : masqué quand il tombe sous un panneau', () => dom(async (env) => {
  const { createOverlay } = await S('ui/overlay.js'); const g = await etatApresQ03(); g.state.visitors.v1 = { id: 'v1', personId: 'nora', x: 5, z: 5, state: 'use', steps: [], stepIdx: -1, counterWait: 0, timeline: [] }; let at = { x: 200, y: 100, visible: true };
  const namesEl = env.doc.createElement('div'); const ov = createOverlay({ game: g, renderer: { anchorOf: () => null, screenOf: () => at }, hotsEl: env.doc.createElement('div'), namesEl, onAction: () => {} }); const avoid = [{ x0: 20, x1: 388, y0: 20, y1: 180 }];
  ov.update(g.state, { avoid }); assert.equal(namesEl.children[0].hidden, true); at = { x: 700, y: 300, visible: true }; ov.update(g.state, { avoid }); assert.equal(namesEl.children[0].hidden, false);
}));
test('coche d’une action réussie : au-dessus du point visé, jamais sous le réticule ; message hors de la carte d’objectif', () => {
  const css = file('fp/hud.css'); const top = Number(/\.fp-effect\[data-kind="check"\] \.fp-effect-shape \{[^}]*top: (-[\d.]+)rem/.exec(css)[1]); assert.ok(top + 2.25 <= -1.1, `bas de la coche à ${top + 2.25} rem du centre`);
  const flash = [...css.matchAll(/\.fp-flash \{([^}]*)\}/g)].map((m) => m[1]).join(' '); for (const r of [/left: clamp\([^;]*25rem\)/, /right: clamp\([^;]*18\.75rem/, /margin-inline: auto/]) assert.ok(r.test(flash), String(r));
});

// --- textes (UX-B16) -------------------------------------------------------------------------------------------------------------
test('textes des étapes : un nombre ne se sépare jamais de son unité, un guillemet de son texte', async () => {
  const { STEPS } = await S('data/steps.js'); const textes = Object.values(STEPS).flatMap((q) => Object.values(q)).flatMap((s) => [s.title, s.detail]);
  for (const t of textes) assert.doesNotMatch(t, /\d (?=€|h\b|\d)|h (?=\d)|« | »/, t); assert.ok(textes.some((t) => t.includes(`80${NB}€`)) && textes.some((t) => t.includes(`18${NB}h${NB}12`))); assert.ok(/\.goal-detail \{[^}]*text-wrap: pretty/.test(file('fp/hud.css')));
});

test('« Entraîne-toi » sous la réputation : le repère « PC du bureau » et les repères de droite se rangent à côté, jamais dessous', async () => {
  const { createHudLayout } = await S('ui/hudlayout.js'); const { beaconSpot, clearOf } = await S('fp/beacon.js'); const vp = { width: 1280, height: 720 }; const el = (r) => ({ hidden: false, getBoundingClientRect: () => ({ left: r[0], right: r[1], top: r[2], bottom: r[3], width: r[1] - r[0], height: r[3] - r[2] }) });
  const m = createHudLayout({ els: { status: el([1060, 1260, 20, 70]), growth: el([900, 1260, 120, 200]) }, rootSize: () => 16 }).measure(0, vp); const taille = { width: 180, height: 60 }; const q = beaconSpot({ x: 1270, y: 170 }, taille, vp, m.avoid);
  assert.ok(clearOf(q, taille, m.avoid), JSON.stringify(q)); assert.ok(m.edges.lanes.right[0] >= 200, `${m.edges.lanes.right[0]}`); const app = (await import('node:fs')).readFileSync(new URL('../../static/jeux/gym-tycoon/js/ui/app.js', import.meta.url), 'utf8'); assert.match(app, /growth: growth\.repute\.el/);
});
