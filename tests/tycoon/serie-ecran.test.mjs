// La série et la réputation à l'écran : le rythme (fp/rhythm.js), la pose (fp/herolift.js), l'anneau et le bilan (fp/trainview.js), la conduite d'une série
// avec la vraie façade Game (ui/trainctl.js), la pilule et la fête (fp/reputeview.js, ui/reputectl.js), les places des cadeaux (fp/gift-spots.js), le PC.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { S, etatApresQ03, clubEquipe } from './helpers.mjs';
import { installFakeDocument, fakeTimers } from './helpers/fake-dom.mjs';
import { bureau } from './helpers/bureau.mjs';

const { REST, STAGES, LEAST_SEC, TAP_SEC, stepRhythm, poseTime, ringOf, cueOf } = await S('fp/rhythm.js');
const { LIFTS, heroPose } = await S('fp/herolift.js');
const { EXERCISES, WINDOW, LOADS, REPS, SKILL } = await S('data/training.js');
const { qualityOf } = await S('sim/training.js');
const { giftSpots, freeSpot, bunting, wallRows } = await S('fp/gift-spots.js');
const G = await S('sim/geometry.js');
const { GIFTS } = await S('data/reputation.js');

const BANC = Object.freeze({ tempo: { down: 1.5, up: 1 }, window: { juste: 0.18, presque: 0.4 } });
// Joue une suite [tenue, secondes] image par image ; rend l'état, les battements, et le temps passé.
function joue(gestes, { spec = BANC, assist = false, dt = 1 / 60, from = REST } = {}) {
  let state = from; const beats = []; let clock = 0;
  for (const [held, sec] of gestes) for (let t = 0; t < sec - 1e-9; t += dt) { const r = stepRhythm(state, { dt, held, assist, ...spec }); state = r.state; clock += dt; if (r.beat) beats.push({ ...r.beat, at: clock }); }
  return { state, beats, clock };
}

test('rythme : maintenir descend, relâcher au bon moment pousse, et une seule répétition est jugée', () => {
  const { state, beats } = joue([[true, 1.5], [false, 1.1]]);
  assert.equal(beats.length, 1); assert.ok(Math.abs(beats[0].offset) < 0.03, `écart ${beats[0].offset}`); assert.equal(qualityOf(beats[0].offset, BANC.window), 1);
  assert.deepEqual([state.stage, state.turns, state.lift], [STAGES.READY, 1, 0]);
});
test('rythme : trop tôt ou trop tard, la répétition est faite quand même ; tenue trop longtemps, la charge repart seule et la touche doit être reprise', () => {
  assert.equal(qualityOf(joue([[true, 0.8], [false, 1]]).beats[0].offset, BANC.window), 0); const tard = joue([[true, 6]]); assert.equal(tard.beats.length, 1, 'une seule, même touche toujours tenue'); assert.equal(qualityOf(tard.beats[0].offset, BANC.window), 0); assert.equal(tard.state.stage, STAGES.READY);
  assert.equal(joue([[false, 0.1], [true, 1.5], [false, 0.1]], { from: tard.state }).beats.length, 1);
});
test('rythme : un appui trop court ne compte pas ; la touche reprise pendant la poussée enchaîne', () => {
  const court = joue([[true, TAP_SEC - 0.1], [false, 1.5]]); assert.deepEqual([court.beats.length, court.state.turns, court.state.stage], [0, 0, STAGES.READY]);
  const suite = joue([[true, 1.5], [false, 0.5], [true, 0.5 + 1.5], [false, 0.05]]); assert.equal(suite.beats.length, 2); assert.ok(Math.abs(suite.beats[1].offset) < 0.05);
});
test('rythme : huit répétitions, même les plus rapides, durent plus de dix secondes (ce que demande le serveur)', () => {
  for (const ex of Object.values(EXERCISES)) {
    const spec = { tempo: ex.tempo, window: WINDOW }; let state = REST; let n = 0; let t = 0; let held = true; const dt = 1 / 60;
    while (n < REPS && t < 60) { const r = stepRhythm(state, { dt, held, ...spec }); state = r.state; t += dt; if (r.beat) n += 1; held = state.stage === STAGES.DOWN ? state.at < TAP_SEC : true; }
    assert.ok(t > 10 - LEAST_SEC + TAP_SEC && (REPS - 1) * LEAST_SEC + TAP_SEC >= 10, `${ex.def} : ${t.toFixed(1)} s`);
  }
});
test('rythme : série sans rythme, la touche tenue fait les huit répétitions au bon moment, en une vingtaine de secondes', () => {
  for (const ex of Object.values(EXERCISES)) { const spec = { tempo: ex.tempo, window: WINDOW }; const sec = REPS * (ex.tempo.down + ex.tempo.up); const { beats } = joue([[true, sec]], { spec, assist: true }); assert.equal(beats.length, REPS, ex.def); assert.ok(beats.every((b) => b.offset === 0)); assert.ok(sec >= 16 && sec <= 24, `${ex.def} : ${sec} s`); }
});
test('anneau : la zone où l’on relâche est autour du bon moment, plus étroite quand c’est plus lourd ; « Relâche » s’allume dedans', () => {
  const wide = LOADS.map((l) => { const window = { juste: WINDOW.juste * l.wide, presque: WINDOW.presque * l.wide }; const r = ringOf({ tempo: BANC.tempo, window }); assert.ok(r.presque[0] < r.juste[0] && r.juste[1] < r.presque[1] && r.presque[1] < 1); return (r.juste[1] - r.juste[0]) * r.span; });
  assert.ok(wide[0] > wide[1] && wide[1] > wide[2]); assert.equal(cueOf(REST, BANC), 'hold'); assert.equal(cueOf(joue([[true, 1]]).state, BANC), null); assert.equal(cueOf(joue([[true, 1.45]]).state, BANC), 'release');
});

test('pose : un mouvement par machine où l’on s’entraîne ; la charge en haut au départ, en bas à mi-course, et rien ne saute d’une répétition à l’autre', () => {
  assert.deepEqual(Object.keys(LIFTS).sort(), Object.keys(EXERCISES).sort()); assert.equal(heroPose('lockers', 0), null);
  const lis = (f) => JSON.parse(readFileSync(new URL(`../../static/jeux/gym-tycoon/assets/people/${f}.json`, import.meta.url))).mouvements; const moves = { ...lis('mouvements'), ...lis('mouvements-lot1') };
  for (const [def, lift] of Object.entries(LIFTS)) {
    const { duree } = moves[lift.move].h; const gap = (a, b) => { const d = Math.abs(a - b) % duree; return Math.min(d, duree - d); };
    for (let t = 0; t < 6; t += 0.01) { const [a, b] = [heroPose(def, t), heroPose(def, t + 0.01)]; assert.ok(a.time >= 0 && a.time <= duree + 1e-3, `${def} ${t} : ${a.time}`); assert.ok(gap(a.time, b.time) < 0.05, `${def} : saut à ${t.toFixed(2)}`); assert.ok(Math.abs(a.gaze.pitch - b.gaze.pitch) < 0.02); }
  }
  const barre = moves.developpe.h.pieces.barre.map((p) => p[0]); const at = (t) => barre[Math.round((heroPose('bench', t).time / moves.developpe.h.duree) * (barre.length - 1))]; assert.ok(at(0) > 1.08 && at(1) < 0.76 && at(2) > 1.08);
  assert.equal(poseTime({ stage: STAGES.UP, lift: 0.25, turns: 3 }), 7.75);
});

// --- La conduite d'une série, avec la vraie façade --------------------------------------------------------------------------
async function salle({ reglages = {}, still = false } = {}) {
  const env = installFakeDocument(); const { createTrainView } = await S('fp/trainview.js'); const { createTrainControl } = await S('ui/trainctl.js'); const { Game } = await S('game.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js');
  const game = new Game((await etatApresQ03()).state ?? (await etatApresQ03()), {}); const sons = []; const dits = []; let tenue = false; const boucles = []; const settings = { ...DEFAULT_SETTINGS, ...reglages };
  const view = createTrainView({ labels: () => ({ act: 'E', leave: 'R', left: '←', right: '→' }) }); const lift = { on: null, poses: [], start(o) { this.on = o; return true; }, set(o) { this.poses.push(o); }, stop() { this.on = null; }, view: null };
  const shell = { settings, hud: { setTool() {}, clearFlash() {}, flash: (t) => dits.push(t) }, audio: { play: (n, o = {}) => { sons.push([n, o.note]); }, loop: () => { const b = { set: (v) => boucles.push(v), stop: () => boucles.push('stop') }; return b; } } };
  const fp = { body: { x: 5, z: 4, yaw: 0, pitch: 0 }, eye: { x: 5, y: 1.65, z: 4 } }; const fins = [];
  const ctl = createTrainControl({ game, renderer: { view: 'fp', lift, tool: { set() {} }, items: { station: () => null } }, shell, fp, still: () => still, held: () => tenue, view, doc: env.doc, onEnd: (e) => fins.push(e) });
  const image = (sec, playing = true) => { for (let t = 0; t < sec - 1e-9; t += 1 / 60) ctl.frame(1 / 60, { playing }); };
  return { env, game, ctl, view, sons, dits, boucles, lift, fins, image, tient: (sec) => { tenue = true; image(sec); }, lache: (sec) => { tenue = false; image(sec); }, $: (s) => view.el.querySelector(s), $$: (s) => view.el.querySelectorAll(s), fin: () => env.restore() };
}
const libre = (t) => t.game.trainable().find((m) => m.ok);

test('série : on s’installe, on choisit sa charge au clavier, huit répétitions justes montent la gamme et la musique, le bilan paraît, et la même touche recommence', async () => {
  const t = await salle(); try {
    const m = libre(t); assert.ok(m, 'une machine libre'); assert.deepEqual(t.ctl.begin(m.itemId), { ok: true, message: '' }); assert.equal(t.ctl.phase, 'pick'); assert.equal(t.view.el.hidden, false); assert.match(t.$('.tr-dose').textContent, /3 séries à plein effet/);
    assert.match(t.$('.tr-loads').textContent, /jusqu’à \+0,8.*jusqu’à \+0,9.*jusqu’à \+1,0/, 'ce que chaque charge rapporte'); assert.equal(t.ctl.key('ArrowRight'), true); assert.equal(t.$('.tr-loads').children[1].children[2].getAttribute('aria-current'), 'true'); t.ctl.key('ArrowLeft'); assert.equal(t.ctl.key('KeyE'), false, 'la touche d’action reste au rythme'); assert.equal(t.game.currentSet(), null, 'rien ne commence avant la touche');
    const { tempo } = t.game.trainView(m.itemId); t.lache(0.7); for (let i = 0; i < REPS; i += 1) { t.tient(tempo.down); t.lache(tempo.up + 0.05); }
    const notes = t.sons.filter(([n]) => n === 'note').map(([, k]) => k); assert.equal(notes.length, REPS); assert.ok(notes.every((k, i) => i === 0 || k > notes[i - 1]), `notes ${notes}`); assert.deepEqual(t.boucles.filter((b) => b !== 'stop').filter((b, i, l) => b !== l[i - 1]), [0, 0.25, 0.5, 0.75, 1]); assert.equal(t.boucles.at(-1), 'stop');
    assert.equal(t.fins.length, 1); assert.equal(t.fins[0].clean, true); assert.equal(t.$('.tr-title').textContent, 'Série juste'); assert.equal(t.$$('.tr-stat').length > 0, true); assert.equal(t.$('.tr-next').hidden, false); assert.match(t.$('.tr-next').textContent, /Prochain palier : On le devine/); assert.ok(t.game.body().next.share > 0.1, 'une série se voit sur le chemin du palier'); assert.equal(t.$$('.tr-bar').length, 1, 'une seule barre : celle qui bouge'); assert.equal(t.game.hasSeen('serie'), true); assert.equal(t.ctl.phase, 'pick', 'toujours installé');
    t.lache(1.2); assert.match(t.$('.tr-dose').textContent, /2 séries à plein effet/); t.tient(0.3); assert.equal(t.ctl.phase, 'set'); assert.equal(t.game.currentSet().reps, 0);
  } finally { t.fin(); }
});
test('adresse à l’écran : passé la première série, la zone change de place et de taille à chaque répétition ; la suivre fait une série juste, l’ancien rythme non', async () => {
  const suivre = async (temps) => {
    const t = await salle(); try {
      const m = libre(t); t.game.state.body = { ...t.game.state.body, series: 20 }; t.ctl.begin(m.itemId); t.lache(0.7); const zones = []; const feux = []; const combos = []; const { tempo, loads } = t.game.trainView(m.itemId); const aims = loads.find((l) => l.id === 'advised').aims;
      for (const aim of aims) { zones.push(t.$('.tr-just').getAttribute('stroke-dasharray') + t.$('.tr-just').getAttribute('stroke-dashoffset')); t.tient(temps(aim, tempo)); t.lache(0.05); feux.push(t.$('.tr-burst').dataset.feat); combos.push(t.$('.tr-combo').hidden ? '' : t.$('.tr-combo').textContent); t.lache(tempo.up + 0.05); }
      return { zones, feux, combos, aims, fin: t.fins[0], notes: t.sons.filter(([n]) => n === 'note').length };
    } finally { t.fin(); }
  };
  const suivie = await suivre((aim) => aim.tempo.down); assert.equal(new Set(suivie.zones).size, REPS, 'huit zones différentes'); assert.equal(suivie.fin.clean, true); assert.equal(suivie.fin.justesse, 1);
  assert.deepEqual(suivie.feux, suivie.aims.map((a) => String(a.tight)), 'zone étroite réussie : double éclat'); assert.ok(suivie.aims.some((a) => a.tight)); assert.equal(suivie.notes, REPS + suivie.aims.filter((a) => a.tight).length);
  assert.deepEqual(suivie.combos, ['', '×2', '×3', '×4', '×5', '×6', '×7', '×8'], 'l’enchaînement se compte au milieu du rond');
  const sourde = await suivre((aim, tempo) => tempo.down); assert.ok(sourde.fin.justesse < 0.75, `sans regarder : ${sourde.fin.justesse}`); assert.equal(sourde.fin.clean, false);
});
test('adresse à l’écran : le palier s’annonce au bilan ; en série sans rythme, rien ne bouge', async () => {
  const t = await salle(); try {
    const m = libre(t); t.game.state.body = { ...t.game.state.body, series: SKILL[1].from - 1 }; t.ctl.begin(m.itemId); t.lache(0.7); const { tempo } = t.game.trainView(m.itemId); for (let i = 0; i < REPS; i += 1) { t.tient(tempo.down); t.lache(tempo.up + 0.05); }
    assert.match(t.$('.tr-news').textContent, /Le rond bouge maintenant/);
  } finally { t.fin(); }
  const s = await salle({ reglages: { steady: true } }); try {
    const m = libre(s); s.game.state.body = { ...s.game.state.body, series: 60 }; s.ctl.begin(m.itemId); s.lache(0.7); const { tempo } = s.game.trainView(m.itemId); const zone = () => s.$('.tr-just').getAttribute('stroke-dashoffset'); const avant = zone(); s.tient(tempo.down + tempo.up + 0.3); assert.equal(zone(), avant); s.tient((REPS - 1) * (tempo.down + tempo.up) + 2.2); assert.equal(s.fins[0].clean, true); assert.doesNotMatch(s.$('.tr-news').textContent, /zone|rond/);
  } finally { s.fin(); }
});
test('série : un client qui veut la machine passe avant ; ce qui est fait compte, le joueur se relève et on le lui dit', async () => {
  const t = await salle(); try {
    const m = libre(t); t.ctl.begin(m.itemId); t.lache(0.7); const { tempo } = t.game.trainView(m.itemId); t.tient(tempo.down); t.lache(tempo.up + 0.05); const avant = t.game.body().series; t.game.state.items.find((i) => i.id === m.itemId).queue = ['v1']; t.tient(tempo.down); t.lache(0.1);
    assert.equal(t.fins[0].reason, 'wanted'); assert.equal(t.fins[0].reps, 2); assert.equal(t.game.body().series, avant + 1); assert.equal(t.ctl.phase, 'out'); assert.match(t.dits[0], /tu lui laisses la place/); t.lache(1); assert.equal(t.ctl.busy, false); assert.equal(t.lift.on, null); assert.equal(t.env.doc.body.classList.contains('training'), false);
  } finally { t.fin(); }
});
test('série : la pause en plein geste ne coûte rien ; R fait se lever ; une machine prise se refuse avec sa raison', async () => {
  const t = await salle(); try {
    const m = libre(t); t.ctl.begin(m.itemId); t.lache(0.7); t.tient(0.9); t.image(0.5, false); t.lache(1.2); assert.equal(t.game.currentSet().reps, 0); assert.equal(t.ctl.phase, 'set'); assert.equal(t.ctl.key('KeyR'), true); assert.equal(t.ctl.phase, 'out'); assert.equal(t.fins[0].reason, 'left'); t.lache(1); assert.equal(t.ctl.busy, false);
    t.game.state.items.find((i) => i.id === m.itemId).occ = 'v9'; t.game.state.visitors.v9 = { id: 'v9', state: 'use', stationId: m.itemId, px: 0, pz: 0 }; const r = t.ctl.begin(m.itemId); assert.equal(r.ok, false); assert.match(r.message, /passe avant toi/); assert.equal(t.ctl.busy, false);
  } finally { t.fin(); }
});
test('série sans rythme : la touche tenue suffit, la série compte comme juste, et tenir encore n’en lance pas une autre', async () => {
  const t = await salle({ reglages: { steady: true } }); try {
    const m = libre(t); t.ctl.begin(m.itemId); t.lache(0.7); const { tempo } = t.game.trainView(m.itemId); t.tient(REPS * (tempo.down + tempo.up) + 2.5); assert.equal(t.fins.length, 1); assert.equal(t.fins[0].clean, true); assert.equal(t.game.currentSet(), null); assert.equal(t.ctl.phase, 'pick');
  } finally { t.fin(); }
});

test('compteur du tapis : la vitesse choisie, même au-delà de l’allure de l’animation, et un chronomètre juste à 60 comme à 144 images par seconde', async () => {
  const { STILL, stepGauge, readingOf } = await S('fp/gauges.js'); const court = (load, sec, dt) => { let g = STILL; for (let t = 0; t < sec - 1e-9; t += dt) g = stepGauge(g, { dt, load, going: true, rate: 1.35 }); return readingOf('treadmill', g, 1.35); };
  for (const load of [6.5, 14, 15.5]) assert.equal(court(load, 8, 1 / 60).speed, load); const [a, b] = [court(6.5, 22, 1 / 60), court(6.5, 22, 1 / 144)]; assert.ok(Math.abs(a.time - 22) <= 1 && Math.abs(b.time - a.time) <= 1, `${a.time} et ${b.time} s`); assert.equal(a.distance, b.distance); assert.equal(a.distance, 0.04);
  let g = STILL; for (let i = 0; i < 600; i += 1) g = stepGauge(g, { dt: 1 / 60, load: 14, going: false, rate: 0.4 }); assert.ok(g.speed > 3 && g.speed < 4, 'au repos, il marche'); assert.equal(g.time, 0);
});

test('machine à moitié essuyée : la touche qui essuie ne lance pas de série, même sur une pièce déjà propre ; l’autre touche, oui', async () => {
  const env = installFakeDocument(); try {
    const { createProgress, progressViews } = await S('ui/progress.js'); const { Game } = await S('game.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const game = new Game((await etatApresQ03()).state ?? (await etatApresQ03()), {}); const banc = game.state.items.find((i) => i.def === 'bench'); banc.dirt = 0.5;
    const shell = { settings: { ...DEFAULT_SETTINGS }, keyLabel: (c) => c, hud: { setTool() {}, clearFlash() {}, flash() {} }, audio: { play() {}, loop: () => ({ set() {}, stop() {} }) } }; const cible = { kind: 'item', id: banc.id };
    const p = createProgress({ views: progressViews(), game, renderer: { view: 'fp', items: { station: () => null } }, shell, fp: { target: cible, body: { x: 5, z: 4, yaw: 0, pitch: 0 }, eye: { x: 5, y: 1.65, z: 4 } }, still: () => true, held: () => false, drop() {}, tell() {} }); const info = { text: 'Banc bleu', info: true };
    assert.equal(game.wipePiece(banc.id, game.wipe(banc.id).next).ok, true); assert.ok(banc.dirt > 0.05 && banc.dirt < 0.5); assert.equal(p.invite(cible, info).train, true); assert.equal(p.invite(cible, info).text, 'Banc bleu'); assert.equal(p.start(banc.id, { wiping: true }), false); assert.equal(p.busy, false);
    while (game.wipe(banc.id).ok) game.wipePiece(banc.id, game.wipe(banc.id).next); assert.equal(banc.dirt, 0); assert.equal(p.invite(cible, info).text, 'S’entraîner'); assert.equal(p.start(banc.id, { wiping: true }), true); assert.equal(p.busy, true); p.reset();
    banc.dirt = 0.5; assert.equal(p.start(cible, { aloud: true }), true, 'R : on s’entraîne aussi sur une machine à essuyer');
  } finally { env.restore(); }
});

// --- La réputation à l'écran ---------------------------------------------------------------------------------------------------
test('réputation : la pilule dit le niveau et le prochain cadeau ; un point saute, un niveau se fête quand le joueur est libre, trois d’un coup se fêtent ensemble', async () => {
  const env = installFakeDocument(); try {
    const { createReputeView } = await S('fp/reputeview.js'); const { createReputeControl } = await S('ui/reputectl.js'); const { Game } = await S('game.js'); const timers = fakeTimers(); const view = createReputeView({ timers }); const game = new Game((await etatApresQ03()).state ?? (await etatApresQ03()), { dev: true }); game.events(); const sons = []; let now = 0;
    const ctl = createReputeControl({ game, view, audio: { play: (n) => sons.push(n) }, hud: { flash() {} }, now: () => now }); game.devProgress({ finies: 1 }); ctl.events(game.events()); ctl.frame(0.02, { free: false });
    assert.equal(view.el.querySelector('.rp-level').textContent, '1'); assert.equal(view.el.querySelector('.rp-next').textContent, 'La lampe du comptoir'); assert.equal(view.el.querySelector('.rp-gain').textContent, '+1'); assert.equal(view.banner.hidden, true, 'pas pendant un geste'); assert.deepEqual(sons, ['point']);
    ctl.frame(0.02, { free: true }); assert.equal(view.banner.hidden, false); assert.match(view.banner.querySelector('h2').textContent, /^\p{Lu}/u); assert.ok(sons.includes('level')); timers.run(5000); assert.equal(view.banner.hidden, true); for (let i = 0; i < 120; i += 1) ctl.frame(1 / 60, { free: true });
    now = 9000; game.devProgress({ finies: 18 }); ctl.events(game.events()); ctl.frame(0.02, { free: true }); assert.equal(view.banner.querySelectorAll('li').length, 4, 'quatre cadeaux, une seule fête'); assert.equal(view.banner.querySelector('.rp-kicker').textContent, 'Réputation 5');
  } finally { env.restore(); }
});
test('PC : la feuille du soir montre la réputation gagnée, puis « Encore une série ? », qui mène à la machine', async () => {
  const club = await clubEquipe(); await bureau(club, (t) => {
    const { game } = t; assert.ok(t.dockIcone('repute'), 'une application Réputation'); t.dockIcone('repute').click(); const corps = t.$$('.pc-win').at(-1); assert.match(corps.textContent, /Réputation \d+/); assert.match(corps.textContent, /Force/); assert.doesNotMatch(corps.textContent, /\bpoids\b|\bIMC\b/i); assert.ok(game.reputation());
  });
});

test('ligne du corps : avant la toute première série, elle dit où et comment s’entraîner ; ensuite, ce qui reste à plein effet', async () => {
  const env = installFakeDocument(); try {
    const { createReputeView } = await S('fp/reputeview.js'); const { createReputeControl } = await S('ui/reputectl.js'); const { Game } = await S('game.js'); const game = new Game((await etatApresQ03()).state ?? (await etatApresQ03()), {}); const view = createReputeView({ timers: fakeTimers() }); const lit = () => { createReputeControl({ game, view, audio: { play() {} }, hud: { flash() {} }, act: () => 'E' }).frame(0.02); return view.el.querySelector('.rp-body'); };
    game.state.quests.flags.clockRunning = false; assert.match(lit().textContent, /Entraîne-toi : vise le banc, touche E/); assert.equal(view.el.hidden, false); assert.equal(view.el.querySelector('.rp-row').hidden, true, 'la réputation attend l’ouverture');
    game.markSeen('serie'); assert.equal(lit().hidden, true, 'rien de plus avant l’ouverture'); game.state.quests.flags.clockRunning = true; assert.match(lit().textContent, /3 séries à plein effet/); assert.equal(view.el.querySelector('.rp-row').hidden, false);
  } finally { env.restore(); }
});
test('PC : avant de clôturer, la salle propre se dit tant qu’on peut l’avoir ; rien après', async () => {
  const { reputationView } = await S('sim/reputation.js'); const { cleanEverything } = await S('sim/cleaning.js'); const g = await clubEquipe(); const s = g.state; cleanEverything(s); for (const i of s.items) i.dirt = 0; assert.equal(reputationView(s).tidy, null); assert.equal(reputationView(s).clean, true); s.items.find((i) => i.def === 'bench').dirt = 0.4; assert.match(reputationView(s).tidy, /encore 1 machine .*\+2/);
  s.items.find((i) => i.def === 'dumbbell_rack').dirt = 0.4; assert.match(reputationView(s).tidy, /encore 2 machines/); s.closedDays.push(s.day); assert.equal(reputationView(s).tidy, null);
});

// --- Les cadeaux dans la salle ---------------------------------------------------------------------------------------------------
test('cadeaux : chaque objet de la frise a sa place dans le local ; au sol, il cède le coin à une machine', () => {
  const spots = giftSpots({ room: G.ROOM, counter: G.COUNTER, door: G.DOOR }); for (const { object } of GIFTS.filter((g) => g.object)) { const s = spots[object]; assert.ok(s, object); for (const p of s.spots ?? (s.at ? [s.at] : [])) assert.ok(p.x >= 0 && p.x <= G.ROOM.w && p.z >= 0 && p.z <= G.ROOM.d, object); }
  const { spots: list, r } = spots['plante-fond']; assert.equal(freeSpot(list, r, []), list[0]); assert.equal(freeSpot(list, r, [{ x0: 10, x1: 12, z0: 9, z1: 10 }]), list[1]); assert.equal(freeSpot(list, r, [{ x0: 0, x1: 12, z0: 0, z1: 10 }]), null);
  assert.equal(bunting(spots.fanions).length, 33); assert.ok(spots.mur.x1 < G.ROOM.w * 0.633 - 3.2, 'à côté du miroir, pas dessous');
});
test('mur : un prénom ou quarante, tous tiennent dans le cadre, sans se toucher', () => {
  const cadre = { w: 940, h: 316 }; for (const n of [1, 8, 28, 40]) { const names = Array.from({ length: n }, (_, i) => `Prénom${i}`); const { rows, px, step } = wallRows(names, cadre); assert.equal(rows.flat().length, n); assert.ok(rows.length * step <= cadre.h + 1, `${n} prénoms : ${rows.length} lignes de ${px}`); for (const row of rows) row.forEach((x, i) => { assert.ok(x.x >= 0 && x.x + x.text.length * px * 0.55 <= cadre.w + 1); if (i) assert.ok(x.x > row[i - 1].x + row[i - 1].text.length * px * 0.55); }); }
});

test('règles du projet : modules neufs sans innerHTML, eval ni console.log, 400 lignes au plus ; app.js aussi', () => {
  for (const f of ['ui/app.js', 'ui/liftbody.js', 'ui/trainctl.js', 'ui/reputectl.js', 'ui/progress.js', 'ui/gifts.js', 'ui/pc/apps/repute.js', 'fp/herolift.js', 'fp/rhythm.js', 'fp/trainview.js', 'fp/reputeview.js', 'fp/gift-spots.js', 'fp/sounds-train.js']) {
    const src = readFileSync(new URL(`../../static/jeux/gym-tycoon/js/${f}`, import.meta.url), 'utf8'); assert.ok(src.split('\n').length <= 400, f); assert.ok(!/\.innerHTML|\beval\(|console\.log/.test(src), f); if (f !== 'ui/app.js') assert.ok(!/https?:\/\//.test(src), f);
  }
});

test('le corps n’est pas prêt : on réessaie sans bouger la série, et il s’installe dès que son geste arrive', async () => {
  const t = await salle(); try {
    let essais = 0; let pret = false; const vrai = t.lift.start; t.lift.start = function start(o) { essais += 1; return pret ? vrai.call(this, o) : false; };
    assert.equal(t.ctl.begin(libre(t).itemId).ok, true); assert.equal(essais, 1); t.image(1); assert.ok(essais >= 3 && essais <= 6, `${essais}`); assert.equal(t.lift.on, null);
    pret = true; t.image(0.3); assert.ok(t.lift.on); const fait = essais; t.image(1); assert.equal(essais, fait, 'installé : plus d’essai'); assert.equal(t.ctl.phase, 'pick');
  } finally { t.fin(); }
});
