// Le corps du héros et la série (règles R1 à R5) : machines possibles, charges, répétitions, fatigue, gains, paliers, style. Aucun rendu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, clubEquipe, etatApresQ03, scene } from './helpers.mjs';

const banc = (g) => g.state.items.find((i) => i.def === 'bench' && !i.stored).id;
const serie = (g, id, qualites = Array(8).fill(1), opts = {}) => { const d = g.startSet(id, opts); assert.ok(d.ok, d.message); let r; for (const q of qualites) r = g.rep(q); return r?.end ?? g.endSet(); };
const forces = (g) => Object.fromEntries(g.body().stats.map((s) => [s.id, s.value]));

test('gain d’une série : 0,95 × justesse × (1 − stat / 120), et jamais au-delà de 100', async () => {
  const b = await S('sim/body.js');
  assert.equal(b.gainOf(0, { justesse: 1 }), 0.95); assert.ok(Math.abs(b.gainOf(60, { justesse: 0.5 }) - 0.2375) < 1e-12); assert.equal(b.gainOf(5, { justesse: 7 }), b.gainOf(5, { justesse: 1 }), 'une justesse au-delà de 1 ne vaut pas plus');
  const g = await clubEquipe(); g.state.body.force = 9999; serie(g, banc(g)); assert.equal(g.state.body.force, 10000);
});

test('plus lourd rapporte plus à qui tient le rythme : gestes à 0,3 s près, la charge du dessus l’emporte, la légère reste derrière', async () => {
  const { qualityOf } = await S('sim/training.js'); let h = 11; const alea = () => { h = (h * 16807) % 2147483647; return h / 2147483647; }; const gagne = {};
  for (const load of ['light', 'advised', 'heavy']) { h = 11; let somme = 0; for (let i = 0; i < 200; i += 1) { const g = await clubEquipe(); const v = g.trainView(banc(g)).loads.find((l) => l.id === load); somme += serie(g, banc(g), Array.from({ length: 8 }, () => qualityOf((alea() - 0.5) * 0.6, v.window)), { load }).gains.force; } gagne[load] = somme / 200; }
  assert.ok(gagne.heavy > gagne.advised && gagne.advised > gagne.light, JSON.stringify(gagne));
  const g = await clubEquipe(); const { loads, gains } = g.trainView(banc(g)); assert.deepEqual(loads.map((l) => l.gain), [0.85, 1, 1.15]); assert.ok(Math.abs(loads[1].most - gains.force) < 0.011); assert.ok(loads[0].most < loads[1].most && loads[1].most < loads[2].most, 'annoncé avant de choisir');
  assert.equal(serie(g, banc(g), undefined, { load: 'heavy' }).gains.force, loads[2].most, 'annoncé, donné');
});

test('machines possibles : posées, avec leur kit, libres ; casiers et WC jamais', async () => {
  const g = await clubEquipe(); assert.deepEqual(g.trainable().map((m) => [m.def, m.ok]), [['bench', true], ['dumbbell_rack', true]]);
  assert.equal(g.trainView(g.state.items.find((i) => i.def === 'lockers').id).code, 'unknown'); assert.equal(g.trainView('i404').ok, false); assert.equal(g.startSet('i404').code, 'unknown');
  g.carry(banc(g)); assert.equal(g.trainView(banc(g)).code, 'held'); g.carry(null);
  g.state.items.find((i) => i.def === 'bench').serviceable = false; assert.equal(g.trainView(banc(g)).code, 'no_kit');
});

test('les neuf machines du catalogue ont leur exercice, leurs trois charges et leur rythme ; les parts d’un exercice font 1', async () => {
  const { DEFS } = await S('data/catalog.js'); const { EXERCISES, REPS } = await S('data/training.js'); const t = await S('sim/training.js'); const st = await S('sim/state.js');
  assert.deepEqual(Object.keys(EXERCISES).sort(), Object.keys(DEFS).filter((d) => !['lockers', 'wc'].includes(d) && !DEFS[d].comfort).sort());
  for (const [force, endurance, mobilite] of [[500, 500, 500], [4000, 4000, 4000], [10000, 10000, 10000]]) {
    const s = st.createState(); s.body = { ...(await S('sim/body.js')).freshBody(), force, endurance, mobilite };
    for (const ex of Object.values(EXERCISES)) {
      const l = t.loadsOf(s, ex); assert.ok(l[0].value > 0 && l[0].value < l[1].value && l[1].value < l[2].value, `${ex.def} : ${l.map((x) => x.value)}`);
      assert.ok(l[0].window.juste > l[1].window.juste && l[1].window.juste > l[2].window.juste, `${ex.def} : plus lourd, plus précis`); assert.doesNotMatch(l.map((x) => x.text).join(), /[{}]|undefined|NaN|\./);
      assert.ok(Math.abs(Object.values(ex.gains).reduce((a, x) => a + x, 0) - 1) < 1e-9, ex.def); const sec = REPS * (ex.tempo.down + ex.tempo.up); assert.ok(sec >= 17 && sec <= 22, `${ex.def} : ${sec} s`);
    }
  }
  const s = st.createState(); s.body = (await S('sim/body.js')).freshBody(); assert.deepEqual(t.loadsOf(s, EXERCISES.bench).map((x) => x.text), ['15 kg', '17,5 kg', '20 kg']);
});

test('justesse : bornée par la simulation, juste, presque ou raté ; rater ne punit pas ; plusieurs justes d’affilée ajoutent une couche', async () => {
  const g = await clubEquipe(); assert.equal(g.rep(1).code, 'none'); assert.equal(g.startSet(banc(g)).ok, true); assert.equal(g.startSet(banc(g)).code, 'already');
  const l = [1, 99, 0.6, -5, NaN, 1, 1].map((q) => g.rep(q)); assert.deepEqual(l.map((r) => r.verdict), ['juste', 'juste', 'presque', 'rate', 'rate', 'juste', 'juste']);
  assert.deepEqual(l.map((r) => r.streak), [1, 2, 0, 0, 0, 1, 2]); assert.deepEqual(l.map((r) => r.layer), [0, 1, 0, 0, 0, 0, 1]); assert.equal(l[1].quality, 1); assert.equal(l[0].end, null);
  const { end } = g.rep(1); assert.equal(end.reason, 'whole'); assert.equal(end.justesse, 0.76); assert.equal(g.currentSet(), null); assert.equal(g.lastSet, end);
  const tout = serie(g, banc(g), Array(8).fill(0)); assert.ok(tout.gains.force > 0, 'huit répétitions ratées comptent un peu'); assert.equal(tout.clean, false);
  const { qualityOf } = await S('sim/training.js'); const w = { juste: 0.18, presque: 0.4 }; assert.deepEqual([0, -0.18, 0.41, NaN].map((x) => qualityOf(x, w)), [1, 1, 0, 0]); assert.ok(qualityOf(0.19, w) < 0.85 && qualityOf(-0.399, w) > 0.49);
});

test('série « sans rythme » : la touche maintenue suffit, elle vaut 0,85 et compte comme une série juste', async () => {
  const g = await clubEquipe(); const r = serie(g, banc(g), Array(8).fill(0), { assist: true }); assert.equal(r.justesse, 0.85); assert.equal(r.clean, true); assert.ok(Math.abs(r.gains.force - 0.77) < 0.011, `${r.gains.force}`);
});

test('fatigue : trois séries à plein effet, trois à moitié, puis presque rien, puis rien ; dite avant de commencer ; effacée le lendemain', async () => {
  const g = await clubEquipe(); const vu = [];
  for (let i = 0; i < 13; i += 1) { const v = g.trainView(banc(g)); vu.push([v.fatigue.id, v.fatigue.effect, v.fatigue.fullLeft]); assert.ok(v.fatigue.text.length > 20 && !/[{}]/.test(v.fatigue.text)); serie(g, banc(g)); }
  assert.deepEqual(vu.map((x) => x[0]), [...Array(3).fill('full'), ...Array(3).fill('half'), ...Array(6).fill('little'), 'none']); assert.deepEqual(vu.slice(0, 4).map((x) => x[2]), [3, 2, 1, 0]);
  const avant = g.state.body.force; serie(g, banc(g)); assert.equal(g.state.body.force, avant, 'au-delà : plus aucun gain, et aucun refus');
  g.state.day += 1; assert.deepEqual([g.body().fatigue.id, g.body().fatigue.fullLeft], ['full', 3]);
});

test('ce qui est fait compte : une série arrêtée garde ses répétitions, et ne coûte qu’elles à la fatigue', async () => {
  const g = await clubEquipe(); const a = await clubEquipe(); const moitie = serie(g, banc(g), Array(4).fill(1)); const entiere = serie(a, banc(a));
  assert.equal(moitie.reason, 'left'); assert.ok(Math.abs(moitie.gains.force - entiere.gains.force / 2) < 0.011); assert.equal(g.state.body.reps, 4); assert.equal(g.body().fatigue.fullLeft, 3); assert.equal(moitie.clean, false);
  const vide = await clubEquipe(); vide.startSet(banc(vide)); const r = vide.endSet(); assert.equal(r.reps, 0); assert.equal(vide.state.body.series, 0, 'aucune répétition : rien ne change');
});

test('aucune force ne baisse jamais, et la plus lourde charge d’une série juste est retenue', async () => {
  const g = await clubEquipe(); let avant = forces(g); let hasard = 7; const q = () => { hasard = (hasard * 16807) % 2147483647; return hasard / 2147483647; };
  for (let i = 0; i < 60; i += 1) { serie(g, g.trainable()[i % 2].itemId, Array.from({ length: i % 9 }, q)); const n = forces(g); for (const k of Object.keys(n)) assert.ok(n[k] >= avant[k]); avant = n; if (i % 7 === 6) g.state.day += 1; }
  const n = await clubEquipe(); assert.equal(serie(n, banc(n), undefined, { load: 'light' }).record.text, '15 kg'); assert.equal(serie(n, banc(n), undefined, { load: 'heavy' }).record.value, 20); assert.equal(serie(n, banc(n)).record, null); assert.equal(n.trainView(banc(n)).best.value, 20);
  assert.equal(n.startSet(banc(n), { load: 'énorme' }).code, 'wrong_load'); assert.equal(n.currentSet(), null);
});

test('un client passe avant : la série finit sa répétition et s’arrête ; elle ne change rien pour lui', async () => {
  const mettre = async () => { const { Game } = await S('game.js'); const sc = await scene({ items: [['bench', 3, 5, 0], ['lockers', 11.75, 5, 1]], people: [{ id: 'a', steps: [{ need: 'bench', min: 12 }], arriveIn: 5 }] }); sc.state.quests.flags.clockRunning = true; sc.state.flags.badgeStop = false; return new Game(sc.state, { dev: true }); };
  const g = await mettre(); const temoin = await mettre(); const avance = (x, n) => { for (let i = 0; i < n; i += 1) x.advance(1 / 6); };
  assert.equal(g.startSet('t1').ok, true); let n = 0; while (!g.currentSet().wanted && n < 4000) { avance(g, 1); avance(temoin, 1); n += 1; } assert.equal(g.currentSet().wanted, true);
  g.rep(1); assert.equal(g.currentSet(), null); assert.equal(g.lastSet.reason, 'wanted'); assert.equal(g.lastSet.reps, 1); assert.ok(g.lastSet.gains.force > 0); assert.equal(g.startSet('t1').code, 'claimed');
  avance(g, 3000); avance(temoin, 3000); const vue = (x) => Object.values(x.state.visits).map((v) => [v.id, v.timeline, v.score, v.waitSec]); assert.deepEqual(vue(g), vue(temoin)); assert.equal(g.state.rng, temoin.state.rng); assert.equal(g.state.eventSeq, temoin.state.eventSeq);
});

test('un client attend et le joueur ne finit pas sa répétition : la machine est rendue en quelques secondes ; machine partie : la série s’arrête', async () => {
  const { Game } = await S('game.js'); const sc = await scene({ items: [['bench', 3, 5, 0], ['lockers', 11.75, 5, 1]], people: [{ id: 'a', steps: [{ need: 'bench', min: 12 }], arriveIn: 5 }] }); sc.state.quests.flags.clockRunning = true; const g = new Game(sc.state, { dev: true });
  g.startSet('t1'); g.rep(1); for (let i = 0; i < 6000 && g.currentSet(); i += 1) g.advance(1 / 6); assert.equal(g.lastSet.reason, 'wanted'); assert.equal(g.lastSet.reps, 1);
  const c = await clubEquipe(); c.startSet(banc(c)); c.rep(1); assert.equal(c.pickUp('i1').ok, true); assert.equal(c.currentSet(), null); assert.equal(c.lastSet.reason, 'gone');
});

test('pendant une série : l’horloge reste à ×1, « laisser passer » et le saut du creux attendent ; quelqu’un au comptoir : pas de série', async () => {
  const g = await etatApresQ03(); g.setSpeed('fast'); assert.equal(g.effectiveSpeed, 'fast'); assert.equal(g.startSet('i1').ok, true); assert.equal(g.effectiveSpeed, 'normal'); assert.equal(g.canWait(), false); assert.equal(g.lull(), null); const t = g.state.t; for (let i = 0; i < 6; i += 1) g.advance(1 / 6); assert.equal(g.state.t - t, 6);
  g.endSet(); assert.equal(g.effectiveSpeed, 'fast'); while (!g.signals().some((x) => x.kind === 'counter')) g.advance(1 / 6); for (let i = 0; i < 3; i += 1) g.advance(1 / 6); const r = g.startSet('i1'); assert.equal(r.code, 'called'); assert.ok(r.message);
});

test('le corps se voit de mieux en mieux, sans jamais reculer : rien le premier jour, deviné après 3 jours, évident après 10, athlète vers 65', async () => {
  const b = await S('sim/body.js'); const g = await clubEquipe(); assert.equal(g.body().palier, 0); assert.ok(Object.entries(g.body().look).filter(([k]) => !['tenue', 'coupe'].includes(k)).every(([, v]) => v === 0)); assert.deepEqual(g.body().look, b.START_LOOK);
  const forme = []; const palier = []; let avant = g.body().look;
  for (let j = 1; j <= 10; j += 1) { for (let i = 0; i < 3; i += 1) serie(g, g.trainable()[i % 2].itemId, Array(8).fill(0.85)); const l = g.body().look; for (const k of ['forme', 'posture', 'ventre', 'epaules', 'bras', 'jambes', 'visage']) assert.ok(l[k] >= avant[k] && l[k] <= 1, k); avant = l; forme.push(l.forme); palier.push(l.palier); g.state.day += 1; }
  assert.ok(forme[2] > 0.12 && forme[2] < 0.25, `3 jours : ${forme[2]}`); assert.ok(palier[2] >= 1, `3 jours : palier ${palier[2]}`); assert.ok(forme[9] > 0.27, `10 jours : ${forme[9]}`); assert.ok(palier[9] >= 3, `10 jours : palier ${palier[9]}`);
  const athlete = b.lookOf({ ...b.freshBody(), force: 6500, endurance: 6500, mobilite: 6500 }); assert.equal(athlete.forme, 1); assert.equal(athlete.palier, 7); assert.equal(b.lookOf({ ...b.freshBody(), force: 6000, endurance: 6000, mobilite: 6000 }).palier, 6);
});

test('effets : charges, marche et ménage suivent les forces ; 1 au départ', async () => {
  const g = await clubEquipe(); assert.deepEqual(g.body().effects, { marche: 1, menage: 1 }); const avant = g.trainView(banc(g)).loads[1].value;
  Object.assign(g.state.body, { force: 5000, endurance: 10000, mobilite: 10000 }); assert.ok(Math.abs(g.body().effects.marche - 1.15) < 1e-9 && Math.abs(g.body().effects.menage - 1.35) < 1e-9); assert.ok(g.trainView(banc(g)).loads[1].value > avant + 25);
});

test('style : la tenue suit les paliers, puis se choisit ; un choix fermé est refusé et le dit', async () => {
  const g = await clubEquipe(); assert.equal(g.body().look.tenue, 'sweat'); assert.equal(g.chooseStyle({ tenue: 'debardeur' }).code, 'locked'); assert.equal(g.chooseStyle({ coupe: 'mohawk' }).code, 'unknown'); assert.equal(g.chooseStyle({}).code, 'unknown'); assert.equal(g.chooseStyle({ coupe: 'courte' }).ok, false);
  g.devProgress({ force: 13, endurance: 9, mobilite: 9 }); assert.equal(g.body().palier, 2); assert.equal(g.body().look.tenue, 'tshirt'); assert.equal(g.chooseStyle({ tenue: 'sweat', coupe: 'courte' }).ok, true); assert.deepEqual([g.body().look.tenue, g.body().look.coupe], ['sweat', 'courte']);
  g.devProgress({ force: 40, endurance: 20, mobilite: 20 }); assert.equal(g.chooseStyle({ tenue: 'debardeur' }).ok, true); assert.equal(g.body().style.tenues.every((t) => t.ok), true); assert.equal(g.chooseStyle({ tenue: 'auto' }).ok, true); assert.equal(g.body().look.tenue, 'tshirt');
});

test('photo d’étape : proposée une fois par palier, le départ et aujourd’hui ; montrer la dernière vaut pour les précédentes', async () => {
  const g = await clubEquipe(); assert.equal(g.photoStep(), null); g.devProgress({ force: 15, endurance: 12, mobilite: 12 }); const p = g.photoStep(); assert.equal(p.palier, 3); assert.equal(p.before.forme, 0); assert.ok(p.now.forme > 0.25);
  assert.equal(g.markSeen(p.id).ok, true); assert.equal(g.photoStep(), null); assert.deepEqual(g.state.longue.perso.vus, ['photo_1', 'photo_2', 'photo_3']); assert.equal(g.markSeen('n’importe').ok, false); g.markSeen('serie'); g.markSeen('serie'); assert.equal(g.state.longue.perso.vus.length, 4); assert.equal(g.hasSeen('serie'), true);
});

test('« Encore une série ? » : rideau baissé seulement, la force en retard d’abord, rien quand le corps a tout pris', async () => {
  const g = await clubEquipe(); assert.equal(g.oneMoreSet(), null); g.state.phase = 'closed'; g.state.body.force = 2000; assert.equal(g.oneMoreSet().def, 'dumbbell_rack'); g.state.body.mobilite = 9000; assert.equal(g.oneMoreSet().def, 'bench');
  for (let i = 0; i < 6; i += 1) serie(g, banc(g)); assert.equal(g.oneMoreSet(), null);
});
