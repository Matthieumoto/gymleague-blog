// J3a, relecture finale : gestes du ménage. Appui trop tôt, page quittée, gestes tenus de la cabine WC, invite du premier balayage, balise qui reste
// tant que la poussière n'est pas trouvée, ligne « peut être essuyé » dite une seule fois.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, menage } from './helpers.mjs';
import { banc, fauxJeu } from './helpers/faux-menage.mjs';
import { FakeTarget, fakeTimers, installFakeDocument } from './helpers/fake-dom.mjs';

const EYE = 1.65; const vers = (o, c) => { const v = [c.x - o.x, c.y - o.y, c.z - o.z]; const l = Math.hypot(...v); return { x: v[0] / l, y: v[1] / l, z: v[2] / l }; };

test('page quittée pendant un geste : le geste finit d’abord, puis un seul envoi, avec le pourcentage affiché', async () => {
  const { bindLeave } = await S('ui/leave.js'); const doc = new FakeTarget(); const win = new FakeTarget(); doc.visibilityState = 'visible'; const suite = []; let page = null;
  page = bindLeave({ doc, win, finish: () => suite.push(['fin', page.leaving]), flush: () => suite.push(['envoi', page.leaving]) });
  doc.fire('visibilitychange'); assert.deepEqual(suite, [], 'onglet encore visible : rien');
  win.fire('pagehide'); assert.deepEqual(suite, [['fin', true], ['envoi', false]], 'l’enregistrement ordinaire se tait pendant la fin du geste'); suite.length = 0;
  doc.visibilityState = 'hidden'; doc.fire('visibilitychange'); assert.deepEqual(suite.map((x) => x[0]), ['fin', 'envoi']);
  // Avec un vrai geste : ce qui part contient le pourcentage atteint, pas celui d'avant.
  const jeu = await fauxJeu(); const { ctl, note, image } = await banc({ jeu }); const w = new FakeTarget(); let envoye = null; bindLeave({ doc: new FakeTarget(), win: w, finish: () => ctl.end(), flush: () => { envoye = jeu.percent.floor_entry; } });
  ctl.begin('renov', 'floor_entry'); for (let i = 0; i < 150; i += 1) image({ x: 8, y: EYE, z: 2 }, { x: 8 + 1.2 * Math.sin(i * 0.12), y: 0, z: 3.2 }, { id: 'floor_entry', kind: 'renov' }); const vu = Math.floor(note.propre.at(-1).percent); assert.ok(vu > 3);
  w.fire('pagehide'); assert.equal(envoye, vu);
});

test('appui dans le vide : la touche reste tenue tant que rien ne l’a prise ; lâchée ou prise, elle ne l’est plus', async () => {
  const env = installFakeDocument(); try {
    const { bindInput } = await S('fp/input.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const win = new FakeTarget(); const input = bindInput({ target: env.doc.createElement('canvas'), doc: env.doc, win, getSettings: () => DEFAULT_SETTINGS }); input.emulateLock();
    const touche = (type) => win.fire(type, { code: DEFAULT_SETTINGS.keys.interact }); assert.equal(input.pressing, false); touche('keydown'); assert.equal(input.pressing, true); touche('keyup'); assert.equal(input.pressing, false);
    touche('keydown'); input.drop('interact'); assert.equal(input.pressing, false, 'action immédiate : l’appui est consommé'); input.dispose();
  } finally { env.restore(); }
});

test('cible arrivée sous le réticule, touche déjà tenue : le geste part, seulement sur ce qui se nettoie', async () => {
  const env = installFakeDocument(); try {
    const { createRenovation } = await S('ui/renovation.js'); const jeu = await fauxJeu({ items: [{ id: 'b1', def: 'bench', x: 5, z: 6, rot: 0, dirt: 0.6 }] }); const noms = []; Object.assign(jeu, { pause() {}, resume() {}, canInteract: () => false });
    const dirt = { sheet: () => null, paint() {}, finish() {}, wipeAt() {}, wipeDone() {}, burst() {}, puff() {} }; const tool = { name: null, set(n) { this.name = n; if (n) noms.push(n); }, point() {} }; const shell = { hud: { setHold() {}, setClean() {}, setTool() {}, flash() {}, announce() {} }, audio: { play() {}, loop: () => ({ set() {}, move() {}, stop() {} }) }, settings: { assist: false } };
    const r = createRenovation({ game: jeu, renderer: { dirt, tool, stage: {}, room: {} }, shell, still: () => true, root: env.doc.createElement('div') });
    for (const t of [null, { id: 'pc', kind: 'pc' }, { id: 'v1', kind: 'person' }, { id: 'curtain', kind: 'action' }]) assert.equal(r.slide(t), false, String(t?.kind)); assert.equal(r.holding, false);
    assert.equal(r.slide({ id: 'floor_left', kind: 'renov' }), true); assert.deepEqual([r.holding, r.zone, noms.at(-1)], [true, 'floor_left', 'broom']); r.end(); assert.equal(r.slide({ id: 'b1', kind: 'item' }), true); assert.deepEqual([r.wiping, r.zone], [true, null]); r.dispose();
  } finally { env.restore(); }
});

test('cabine WC : cuvette, lavabo et fuite se tiennent ; une seule commande, à la fin ; lâché avant, rien ; sans eau, le geste ne part pas', async () => {
  const { HELD_ACTIONS } = await S('data/renov.js'); const { INTERACTIONS } = await S('sim/interactions.js'); for (const id of Object.keys(HELD_ACTIONS)) assert.ok(INTERACTIONS[id], id);
  const g = await etatApresQ03(); const F = g.state.quests.flags; const { createCleanControl } = await S('ui/cleanctl.js'); const faits = []; const anneaux = []; const outils = [];
  const monte = () => createCleanControl({ game: g, view: { sheet: () => null }, tool: { name: null, set(n) { this.name = n; outils.push(n); }, point() {} }, hud: { setHold: (h) => anneaux.push(h), setClean() {}, setTool() {} }, audio: { play() {}, loop: () => ({ set() {}, stop() {} }) }, getSettings: () => ({ assist: false }), onAction: (id) => faits.push(id) });
  const c = monte(); const tient = (id, sec, target = { id, kind: 'action' }) => { for (let i = 0; i < Math.round(sec * 60); i += 1) c.tick(1 / 60, { playing: true, target, eye: { x: 6, y: EYE, z: 6 }, dir: { x: 1, y: 0, z: 0 } }); };
  Object.assign(F, { water: false, cleanWc: false, cleanSink: false }); assert.equal(c.begin('action', 'clean_wc'), false); assert.equal(c.prompt({ id: 'clean_wc', kind: 'action', label: 'Nettoyer la cuvette' }), null, 'l’invite ordinaire, et le refus qui dit d’ouvrir l’eau'); assert.equal(g.interact('clean_wc').message, 'Ouvre d’abord l’arrivée d’eau.');
  F.water = true; assert.deepEqual(c.prompt({ id: 'clean_wc', kind: 'action', label: 'Nettoyer la cuvette' }), { text: 'Nettoyer la cuvette', hold: true }); assert.equal(c.begin('action', 'clean_wc'), true); assert.equal(outils.at(-1), 'cloth'); tient('clean_wc', 1); c.end(); assert.deepEqual(faits, [], 'lâché trop tôt');
  c.begin('action', 'clean_wc'); tient('clean_wc', 1); tient('clean_wc', 0.1, null); assert.equal(c.holding, false, 'regard ailleurs'); assert.deepEqual(faits, []);
  c.begin('action', 'clean_wc'); tient('clean_wc', HELD_ACTIONS.clean_wc.sec + 0.1); assert.deepEqual(faits, ['clean_wc']); assert.equal(c.holding, false); assert.ok(anneaux.some((h) => h?.progress > 0.9)); assert.equal(c.begin('action', 'curtain'), false, 'les autres actions restent immédiates');
  F.cleanWc = true; F.cleanSink = true; assert.equal(c.begin('action', 'clean_wc'), false, 'déjà fait'); Object.assign(F, { leakClosed: true, leakCleaned: false }); assert.equal(c.begin('action', 'leak_clean'), true); assert.equal(outils.at(-1), 'broom', 'la flaque, au balai');
});

test('premier sol : debout dessus, regard trop haut, l’invite dit de viser le sol ; jamais sur le reflet du héros ; plus jamais après le premier coup de balai', async () => {
  const { AIM_FLOOR } = await S('data/renov-text.js'); assert.equal(AIM_FLOOR, 'Vise le sol pour balayer'); const jeu = await fauxJeu(); let dessus = false; const { createCleanControl } = await S('ui/cleanctl.js');
  const monte = (game) => createCleanControl({ game, view: { paint() {}, puff() {}, finish() {}, burst() {} }, tool: { name: null, set(n) { this.name = n; }, point() {} }, hud: { setHold() {}, setClean() {}, setTool() {} }, audio: { play() {}, loop: () => ({ set() {}, move() {}, stop() {} }) }, getSettings: () => ({}), onFloor: () => dessus, glass: { x0: 4.4, x1: 10.8, y0: 0.33, y1: 2.33, z: 12 } });
  const c = monte(jeu); assert.equal(c.prompt(null), null, 'ailleurs : rien'); dessus = true; assert.deepEqual(c.prompt(null), { text: AIM_FLOOR, info: true });
  const glace = (z, y) => { const o = { x: 8, y: EYE, z: 9 }; c.tick(1 / 60, { playing: true, eye: o, dir: vers(o, { x: 8, y, z }) }); return c.prompt(null)?.text ?? null; }; jeu.percent.sheet_mirror = 100; assert.equal(glace(12, 1.4), null, 'son reflet : aucun mot'); assert.equal(glace(12, 3.4), AIM_FLOOR, 'le mur au-dessus'); assert.equal(glace(0, 1.4), AIM_FLOOR, 'dos à la glace'); jeu.percent.sheet_mirror = 0; assert.equal(glace(12, 1.4), AIM_FLOOR, 'encore sous son drap');
  assert.equal(c.prompt({ id: 'pc', kind: 'pc' }), null);
  const oeil = { x: 8, y: EYE, z: 2 }; c.begin('renov', 'floor_entry'); c.tick(1 / 60, { playing: true, target: { id: 'floor_entry', kind: 'renov' }, eye: oeil, dir: vers(oeil, { x: 8, y: 0, z: 3.4 }) }); c.end(); jeu.percent.floor_entry = 0; assert.equal(c.prompt(null), null, 'il sait');
  assert.equal(monte(await fauxJeu({ zones: { floor_desk: 12 } })).prompt(null), null, 'partie reprise en cours de balayage : il sait déjà');
});

test('portée du balai : un sol se vise et se balaie à 3,1 m de l’œil ; la main, elle, reste à 2 m', async () => {
  const { Game } = await S('game.js'); const { REACH_OF } = await S('data/renov.js'); const g = Game.fresh({ dev: true }); g.cleanZone('sheet_counter', 100); const oeil = { x: 8, y: EYE, z: 1.2 }; const a = (d) => ({ x: 8, y: 0, z: 1.2 + Math.sqrt(d * d - EYE * EYE) });
  assert.ok(REACH_OF.broom > REACH_OF.cloth + 1); assert.equal(g.aim(oeil, vers(oeil, a(2.6))).id, 'floor_entry'); assert.equal(g.aim(oeil, vers(oeil, a(3.1))).id, 'floor_entry'); assert.equal(g.aim(oeil, vers(oeil, a(3.5))), null);
  // L'appui juge avec la même portée que la visée : du sol hors de portée de la main, mais à portée de balai.
  const loin = { x: 5.02, y: EYE, z: 7 }; g.cleanZone('floor_left', 100); assert.equal(g.interactAt('floor_right', { x: 6 - 2.55, y: EYE, z: 7 }).open, 'renov', 'à 3 m de l’œil'); assert.equal(g.interactAt('floor_right', { x: 6 - 4, y: EYE, z: 7 }).code, 'too_far'); assert.equal(g.interactAt('floor_right', loin).open, 'renov');
});

test('regard un peu trop loin pendant le balayage : le balai va au bout de sa portée au lieu de s’arrêter ; beaucoup trop loin, il s’arrête', async () => {
  const { stretchedPoint } = await S('ui/clean-surface.js'); const { REACH_OF } = await S('data/renov.js'); const jeu = await fauxJeu(); const { ctl, note, image } = await banc({ jeu }); const oeil = { x: 6.5, y: EYE, z: 1 }; const a = (d) => ({ x: 6.5 + d, y: 0, z: 1.6 });
  const p = stretchedPoint(oeil, vers(oeil, a(3.4)), REACH_OF.broom); assert.ok(Math.abs(Math.hypot(p.x - oeil.x, EYE, p.z - oeil.z) - REACH_OF.broom) < 1e-9); assert.equal(stretchedPoint(oeil, vers(oeil, a(2)), REACH_OF.broom), null, 'à portée : le vrai point'); assert.equal(stretchedPoint(oeil, { x: 0, y: 0.1, z: 1 }, 3.3), null); assert.equal(stretchedPoint(oeil, vers(oeil, a(9)), REACH_OF.broom), null);
  ctl.begin('renov', 'floor_entry'); image(oeil, a(3.4), null); assert.equal(note.peint.length, 0, 'le geste commence sur la poussière, pas au-delà'); image(oeil, a(2.4), { id: 'floor_entry', kind: 'renov' }); const n = note.peint.length; assert.equal(n, 1); image(oeil, a(3.4), null); assert.equal(note.peint.length, n + 1); image(oeil, a(4.8), null); image(oeil, a(3.4), null); assert.equal(note.peint.length, n + 1, 'arrêté : il faut revenir à portée'); ctl.end();
});

test('balise du ménage : elle reste tant que rien d’utile n’est visé, même debout sur la zone ; jamais pendant le geste', async () => {
  const { guideShown, stepTarget } = await S('fp/guide.js'); const base = { enabled: true, view: 'fp', busy: false }; const vu = (o) => { const s = guideShown({ ...base, ...o }); return [s.arrows, s.beacon]; };
  assert.deepEqual(vu({ distance: 5, cleaning: true }), [true, true]); assert.deepEqual(vu({ distance: 0.5, cleaning: true }), [false, true], 'toile au-dessus de la tête'); assert.deepEqual(vu({ distance: 3, arrived: true, cleaning: true }), [false, true], 'poussière à ses pieds');
  assert.deepEqual(vu({ distance: 0.5, cleaning: true, useful: true }), [false, false]); assert.deepEqual(vu({ distance: 5, cleaning: true, useful: true }), [true, true], 'de loin, viser un autre sol n’efface pas le chemin'); assert.deepEqual(vu({ distance: 5, cleaning: true, inHand: true }), [false, false]);
  assert.deepEqual(vu({ distance: 0.5 }), [false, false], 'les autres cibles : comme avant'); assert.deepEqual(vu({ distance: 5 }), [true, true]); assert.deepEqual(vu({ distance: 5, cleaning: true, busy: true }), [false, false]);
  // La zone en cours reste la cible, même si le point d'appui d'une toile est plus proche.
  const { Game } = await S('game.js'); const g = Game.fresh({ dev: true, preview: 'salle' }); const plan = g.plan(); for (const id of ['sheet_counter', 'sheet_mirror', 'sheet_kiosk']) g.cleanZone(id, 100); const coin = { x: 1.3, z: 8.6 }; const cible = (o = {}) => stepTarget(g.state, { plan, pos: coin, ...o })?.id;
  assert.equal(cible(), 'web_1'); assert.equal(cible({ working: 'floor_left' }), 'floor_left', 'geste en cours'); g.cleanZone('floor_left', 20); assert.equal(cible(), 'floor_left', 'debout sur un sol entamé'); g.cleanZone('floor_left', 100); assert.equal(cible({ working: 'floor_left' }), 'web_1', 'fini : la suivante');
});

test('carte de mission : pendant que la fête attend, l’ancienne étape reste ; la nouvelle ne paraît qu’après la coche', async () => {
  const env = installFakeDocument(); try {
    const { createObjectiveCard } = await S('fp/objective-card.js'); const timers = fakeTimers(); const el = env.doc.createElement('div'); const carte = createObjectiveCard({ el, timers }); const o = (step, index) => ({ quest: 'Q01', step, index, count: 5, title: 'Les clés', text: '' }); const lu = () => [el.querySelector('.goal-title-text').textContent, el.querySelector('.goal-count').textContent];
    carte.update(o('sheets', 4)); assert.deepEqual(lu(), ['Retire les draps', 'Étape 4 sur 5']); const suite = []; for (let i = 0; i < 5; i += 1) { carte.update(o('room', 5), { hold: true }); suite.push(lu().join(', ')); } assert.deepEqual([...new Set(suite)], ['Retire les draps, Étape 4 sur 5'], 'jamais « étape 5 » avant la coche');
    carte.update(o('room', 5)); assert.equal(el.dataset.state, 'done'); assert.deepEqual(lu(), ['Retire les draps', 'Étape 4 sur 5']); timers.run(3000); carte.update(o('room', 5)); assert.deepEqual(lu(), ['Rends la salle propre', 'Étape 5 sur 5']); carte.dispose();
  } finally { env.restore(); }
});

test('« peut être essuyé » : une ligne avec le nom de la machine, quand personne n’attend ; une seule fois, sans minute ni repère', async () => {
  const { createWipeNote, NOTE_SEC } = await S('fp/wipenote.js'); const { formatSignal, placeIndicators, waitingLines } = await S('fp/indicators.js'); const g = await etatApresQ03(); const it = g.state.items.find((i) => i.def === 'bench'); let vu = false; let retenu = 0; const n = createWipeNote({ game: g, seen: () => vu, onSeen: () => { vu = true; retenu += 1; } });
  const image = (o = {}) => n.update(0.5, { signals: [], playing: true, wiping: false, ...o }); it.dirt = 0.05; assert.deepEqual(image(), [], 'rien à essuyer'); it.dirt = 0.06; const [ligne] = image(); assert.deepEqual([ligne.kind, ligne.id], ['wipe', it.id]);
  const f = formatSignal(ligne); assert.match(f.text, /^Banc .* peut être essuyé$/); assert.equal(f.time, ''); assert.equal(f.urgent, false); assert.equal(waitingLines([ligne]).lines.length, 1); assert.deepEqual(placeIndicators([ligne], { x: 6, y: EYE, z: 2, yaw: Math.PI, pitch: 0, fov: 75 }, { width: 1280, height: 720 }), [], 'personne n’attend : aucun repère au bord');
  const appel = [{ kind: 'call', id: 'c', x: 1, z: 1 }]; assert.equal(image({ signals: appel }), appel, 'quelqu’un attend : il passe seul'); it.occ = 'v1'; assert.deepEqual(image(), [], 'prise'); it.occ = null; image(); image(); assert.equal(image().length, 1);
  assert.deepEqual(image({ wiping: true }), []); assert.deepEqual([vu, retenu], [true, 1]); for (let i = 0; i < 20; i += 1) assert.deepEqual(image(), [], 'jamais redite');
  vu = false; const m = createWipeNote({ game: g, seen: () => vu, onSeen: () => { vu = true; } }); let montre = 0; for (let i = 0; i < 400; i += 1) montre += m.update(0.5, { signals: [], playing: true, wiping: false }).length * 0.5; assert.ok(montre <= NOTE_SEC && montre > NOTE_SEC - 2, `${montre} s, puis elle s’efface`); assert.equal(vu, true);
  const { DEFAULT_SETTINGS, sanitizeSettings, updateSetting } = await S('fp/settings.js'); assert.equal(DEFAULT_SETTINGS.wipeSeen, false); assert.equal(updateSetting(DEFAULT_SETTINGS, 'wipeSeen', true).wipeSeen, true); assert.equal(sanitizeSettings({ wipeSeen: 'oui' }).wipeSeen, false);
  assert.doesNotMatch(g.serialize(), /wipeSeen/, 'rien dans la partie');
});

test('salle équipée après le ménage : la photo est rappelée une fois, sans ouvrir la carte ; jamais pour une salle encore sale', async () => {
  const env = installFakeDocument(); try {
    const { createRenovation, machinesPosed, EQUIPPED } = await S('ui/renovation.js'); const { PHOTO_TEXT } = await S('data/renov-text.js'); const { Game } = await S('game.js');
    const essai = async (propre) => {
      const g = Game.fresh({ dev: true }); if (propre) menage(g); const dits = []; const shell = { hud: { setHold() {}, setClean() {}, setTool() {}, flash: (t) => dits.push(t), announce() {} }, audio: { play() {}, loop: () => null }, settings: {} }; const r = createRenovation({ game: g, renderer: { dirt: {}, tool: { name: null, set() {}, point() {} }, stage: {}, room: {} }, shell, still: () => true, root: env.doc.createElement('div') });
      const pose = (n) => { g.state.items = [...Array.from({ length: n }, (_, i) => ({ id: `m${i}`, def: 'bench', stored: false })), { id: 'w', def: 'wc', stored: false }, { id: 'l', def: 'lockers', stored: false }, { id: 's', def: 'bench', stored: true }]; for (let i = 0; i < 3; i += 1) r.frame(1 / 60, { playing: true, target: null, sight: { eye: null, dir: null }, idle: true }); };
      pose(4); assert.equal(machinesPosed(g.state), 4, 'ni cabine, ni casiers, ni machine rangée'); assert.deepEqual(dits, []); pose(EQUIPPED); const un = [...dits]; pose(4); pose(6); assert.deepEqual(dits, un, 'une seule fois'); assert.equal(r.photoOpen, false); r.dispose(); return un;
    };
    assert.deepEqual(await essai(true), [PHOTO_TEXT.again]); assert.deepEqual(await essai(false), []);
  } finally { env.restore(); }
});
