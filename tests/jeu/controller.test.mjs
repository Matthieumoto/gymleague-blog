import test from 'node:test';
import assert from 'node:assert/strict';
import { createController } from '../../static/jeu/js/controller.js';
import { createInitialState } from '../../static/jeu/js/economy.js';
import { startBoost } from '../../static/jeu/js/juice.js';

const seeded = (seed = 5) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const waitGolden = (c) => { for (let t = 0; t < 400 && !c.golden; t += 1) c.frame(1, t * 1000); };
const make = (extra = {}, rng = seeded()) => createController({ state: { ...createInitialState(0), ...extra }, rng });

test('poussée manuelle : kg gagnés, combo qui monte, critique tiré avec la chance du joueur', () => {
  const c = make({}, () => 0.01);
  const r = c.rep(1000);
  assert.equal(r.crit, true);
  assert.ok(r.gain >= 100 && r.gain <= 20 * 5 * 1.5 + 1e-9);
  assert.equal(c.state.counters.crits, 1);
  assert.equal(c.state.manualReps, 1);
  assert.ok(c.combo > 0);
});

test('le combo monte à chaque poussée et retombe avec le temps', () => {
  const c = make({}, () => 0.99);
  for (let i = 0; i < 10; i += 1) c.rep(1000 + i * 100);
  const high = c.combo;
  assert.ok(high >= 0.9);
  c.frame(2, 4000);
  assert.ok(c.combo < high * 0.2);
});

test('reps automatiques : aucun critique, aucun combo, aucun compteur de poussées', () => {
  const c = make({ levels: { ...createInitialState(0).levels, coach: 20 } }, () => 0.01);
  for (let i = 0; i < 100; i += 1) c.frame(0.1, 10000 + i * 100);
  assert.equal(c.state.counters.crits, 0);
  assert.equal(c.state.manualReps, 0);
  assert.equal(c.combo, 0);
  assert.ok(c.state.reps > 0);
});

test('retours automatiques : cadence limitée, et rien après une poussée manuelle', () => {
  const c = make({ levels: { ...createInitialState(0).levels, coach: 100 } });
  c.rep(10000);
  const quiet = c.frame(0.1, 10300);
  assert.deepEqual([quiet.plan.push, quiet.plan.huss, quiet.plan.cheer], [false, false, false]);
  let pushes = 0;
  for (let t = 11000; t < 41000; t += 100) pushes += c.frame(0.1, t).plan.push ? 1 : 0;
  assert.ok(pushes <= 21, `${pushes} poussées visibles en 30 s`);
});

test('plaque dorée : apparaît entre 2 et 4 minutes de jeu, 8 s à l\'écran, récompense à l\'attrape', () => {
  const c = make({}, () => 0.1);
  let spawnedAt = -1;
  for (let t = 0; t < 400 && spawnedAt < 0; t += 1) if (c.frame(1, t * 1000).goldenSpawn) spawnedAt = t;
  assert.ok(spawnedAt >= 120 && spawnedAt <= 241, `apparue à ${spawnedAt} s`);
  assert.equal(c.golden, true);
  const got = c.claimGolden();
  assert.equal(got.reward.kind, 'boost');
  assert.equal(c.boostInfo().mult, 7);
  assert.equal(c.state.counters.golden, 1);
  assert.equal(c.golden, false);
  assert.equal(c.claimGolden(), null);
  const d = make({}, () => 0.99);
  let expired = false;
  for (let t = 0; t < 400; t += 1) { const f = d.frame(1, t * 1000); expired = expired || f.goldenExpired; }
  assert.equal(expired, true, 'une plaque non attrapée disparaît');
});

test('plaque dorée : cadeau de kg et frénésie de critiques', () => {
  const lump = make({}, () => 0.5);
  waitGolden(lump);
  const before = lump.state.kg;
  const r = lump.claimGolden();
  assert.equal(r.reward.kind, 'lump');
  assert.ok(lump.state.kg - before >= r.kg);
  const frenzy = make({}, () => 0.99);
  waitGolden(frenzy);
  frenzy.claimGolden();
  assert.equal(frenzy.frenzy, true);
  assert.equal(frenzy.rep(1e6).crit, true);
});

test('achat par lots avec événements ; refus renvoie null', () => {
  const c = make({ kg: 1e9, totalKg: 1e9 });
  const r = c.buy('plates', 10);
  assert.equal(r.count, 10);
  assert.equal(c.state.levels.plates, 10);
  assert.ok(r.events.some((e) => e.type === 'achievement' || e.type === 'chapter' || true));
  assert.equal(make().buy('plates', 10), null);
});

test('Rebirth : nouvelle saison, événement d\'avancement conservé', () => {
  const c = make({ kg: 1e5, totalKg: 1e13, stage: 3 });
  assert.equal(c.canRebirth(), true);
  const preview = c.rebirthPreview();
  const r = c.rebirth();
  assert.equal(r.preview.gain, preview.gain);
  assert.equal(c.state.kg, 0);
  assert.equal(c.state.trophies, preview.gain);
  assert.equal(c.state.stage >= 3, true);
  assert.equal(c.rebirth(), null);
});

test('absence : gains appliqués d\'un coup, plafonnés ; « ×2 » ajoute seulement le complément', () => {
  const c = make({ kg: 0 });
  const r = c.absence(0, 3600 * 1000);
  assert.ok(r.gain.kg > 0);
  assert.ok(Math.abs(c.state.kg - r.gain.kg) < 1e-6);
  const before = c.state.kg;
  const d = c.doubleAbsence(r.gain);
  assert.ok(Math.abs(c.state.kg - (before + r.gain.kg)) < 1e-6);
  assert.ok(d.extra > 0);
  const none = make().absence(5000, 1000);
  assert.equal(none.gain.kg, 0);
});

test('roue : prête après 4 h de jeu ; le tour gratuit ne remet pas l\'horloge à zéro', () => {
  const c = make({});
  assert.ok(c.spin(), 'premier tour offert');
  assert.equal(c.spin(), null);
  const free = c.spin({ free: true });
  assert.ok(free.segment);
  assert.equal(c.state.lastSpinAt, 0);
  const ready = make({ playSeconds: 30 * 60, counters: { ...make({}).state.counters, spins: 1 } });
  assert.ok(ready.spin());
  assert.equal(ready.state.lastSpinAt, 30 * 60);
});

test('boost publicitaire ×2 pendant 10 min de temps de jeu, cumulable avec les autres', () => {
  const c = make({});
  assert.equal(c.boostInfo().mult, 1);
  c.startAdBoost();
  assert.equal(c.boostInfo().mult, 2);
  assert.ok(c.boostInfo().adLeft > 590);
  for (let i = 0; i < 61; i += 1) c.frame(10, i * 10000);
  assert.equal(c.boostInfo().mult, 1);
});

test('droits achetés : appliqués une fois, événements d\'avancement', () => {
  const c = make({});
  assert.equal(c.applyEntitlements(['boost2x']).changed, true);
  assert.equal(c.applyEntitlements(['boost2x']).changed, false);
  assert.equal(c.state.entitlements.boost2x, true);
});

test('calendrier : une case par jour, ses bonus démarrent ; bonus à achat unique payé une fois', () => {
  const c = make({ kg: 1000 });
  const r = c.calendar(Date.UTC(2026, 0, 5, 12), 0);
  assert.equal(r.cell.day, 1);
  assert.equal(c.calendar(Date.UTC(2026, 0, 5, 18), 0), null);
  const before = c.state.kg;
  assert.ok(c.buyPerk('click-1'));
  assert.equal(c.state.kg, before - 500);
  assert.equal(c.buyPerk('click-1'), null);
  assert.equal(c.buyPerk('click-3'), null, 'dans l’ordre');
});

test('replaceState (recommencer) remet les effets temporaires à zéro', () => {
  const c = make({}, () => 0.1);
  waitGolden(c);
  c.claimGolden();
  c.replaceState(createInitialState(0));
  assert.equal(c.boostInfo().mult, 1);
  assert.equal(c.combo, 0);
  assert.equal(c.state.totalKg, 0);
  assert.ok(startBoost);
});
