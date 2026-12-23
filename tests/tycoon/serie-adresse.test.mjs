// L'adresse : la zone où l'on relâche change de place et de taille d'une répétition à l'autre, et de plus en plus avec les séries faites (sim/aims.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs';

const { EXERCISES, LOADS, REPS, RING_SIZE, SKILL, WINDOW } = await S('data/training.js');
const { aimsOf, skillOf } = await S('sim/aims.js');
const { ringOf, TAP_SEC, LEAST_SEC } = await S('fp/rhythm.js');
const fenetre = (l) => ({ juste: WINDOW.juste * l.wide, presque: WINDOW.presque * l.wide });
const toutes = function* () { for (const ex of Object.values(EXERCISES)) for (const l of LOADS) for (let series = 0; series <= 240; series += 1) yield { ex, l, series, aims: aimsOf(ex, fenetre(l), series) }; };
const etendue = (list) => Math.max(...list) - Math.min(...list);

test('adresse : les premières séries ne bougent pas, le geste s’apprend tranquille', () => {
  for (const ex of Object.values(EXERCISES)) for (let series = 0; series < SKILL[1].from; series += 1) {
    const aims = aimsOf(ex, WINDOW, series); assert.equal(aims.length, REPS); assert.ok(aims.every((a) => a.tempo.down === ex.tempo.down && a.window.juste === WINDOW.juste && !a.tight && a.spot.x === 0 && a.spot.y === 0 && a.spot.size === 1), ex.def);
  }
});
test('adresse : ensuite la zone change de place et de taille à chaque répétition, assez pour se voir', () => {
  for (const ex of Object.values(EXERCISES)) for (let series = SKILL[1].from; series < 80; series += 1) {
    const aims = aimsOf(ex, WINDOW, series); const { span } = aims[0];
    for (let i = 1; i < REPS; i += 1) assert.ok(Math.abs(aims[i].tempo.down - aims[i - 1].tempo.down) / span > 0.015, `${ex.def}, série ${series}, répétition ${i + 1} : la zone ne bouge pas`);
    assert.ok(etendue(aims.map((a) => a.window.juste)) > 0.02, `${ex.def}, série ${series} : même taille partout`);
  }
});
test('adresse : le rond entier change de place et de taille à l’écran, sans jamais sortir de son cadre', () => {
  for (const ex of Object.values(EXERCISES)) for (let series = SKILL[1].from; series < 80; series += 1) {
    const spots = aimsOf(ex, WINDOW, series).map((a) => a.spot); assert.ok(spots.every((s) => Math.hypot(s.x, s.y) <= 1.001 && s.size >= RING_SIZE[0] && s.size <= RING_SIZE[1]), `${ex.def} ${series}`);
    for (let i = 1; i < REPS; i += 1) assert.ok(Math.hypot(spots[i].x - spots[i - 1].x, spots[i].y - spots[i - 1].y) > 0.5, `${ex.def}, série ${series}, répétition ${i + 1} : le rond reste sur place`); assert.ok(etendue(spots.map((s) => s.size)) > 0.12, `${ex.def} ${series} : même taille`);
  }
});
test('adresse : elle monte par paliers avec les séries faites, et plus de débattement, plus d’exigence', () => {
  assert.deepEqual([0, 1, 4, 5, 14, 35, 4000].map(skillOf), [0, 1, 1, 2, 3, 4, 4]); assert.equal(skillOf(undefined), 0); assert.equal(skillOf(NaN), 0);
  const moyenne = (niveau, f) => { let s = 0; for (let k = 0; k < 40; k += 1) s += f(aimsOf(EXERCISES.bench, WINDOW, SKILL[niveau].from + (niveau === SKILL.length - 1 ? k : k % (SKILL[niveau + 1].from - SKILL[niveau].from)))); return s / 40; };
  for (let n = 1; n < SKILL.length; n += 1) {
    assert.ok(moyenne(n, (a) => etendue(a.map((x) => x.tempo.down))) > moyenne(n - 1, (a) => etendue(a.map((x) => x.tempo.down))), `palier ${n} : bouge plus`);
    assert.ok(moyenne(n, (a) => Math.min(...a.map((x) => x.window.juste))) < moyenne(n - 1, (a) => Math.min(...a.map((x) => x.window.juste))), `palier ${n} : plus étroite`);
  }
});
test('adresse : toujours jouable, dans l’anneau, et huit répétitions gardent la durée que demande le serveur', () => {
  for (const { ex, l, series, aims } of toutes()) {
    const nom = `${ex.def} ${l.id} ${series}`; assert.equal(new Set(aims.map((a) => a.span)).size, 1, `${nom} : le trait garde sa vitesse`);
    for (const a of aims) {
      assert.ok(a.window.juste >= 0.09 - 1e-9 && a.window.presque >= a.window.juste + 0.1, `${nom} : ${JSON.stringify(a.window)}`); assert.ok(a.tempo.down - a.window.presque > TAP_SEC, `${nom} : la zone commence trop tôt`);
      const r = ringOf(a); assert.ok(r.presque[0] > 0 && r.presque[0] < r.juste[0] && r.juste[1] < r.presque[1] && r.presque[1] < 1, `${nom} : hors de l’anneau`);
    }
    assert.ok(aims.reduce((s, a) => s + Math.max(a.tempo.down + a.tempo.up, LEAST_SEC), 0) > 10, nom);
  }
});
test('adresse : la même série donne la même suite ; une autre série, une autre machine, une autre suite', () => {
  const suite = (def, n) => aimsOf(EXERCISES[def], WINDOW, n).map((a) => a.tempo.down / EXERCISES[def].tempo.down).join();
  assert.equal(suite('bench', 12), suite('bench', 12)); assert.notEqual(suite('bench', 12), suite('bench', 13)); assert.notEqual(suite('bench', 12), suite('pec_fly', 12));
});
test('adresse : la façade donne la suite de la prochaine série, pour chaque charge, plus lourd restant plus étroit', async () => {
  const g = await clubEquipe(); const m = g.trainable().find((x) => x.ok); g.trainView(m.itemId).loads.forEach((l) => assert.equal(l.aims.length, REPS));
  g.state.body = { ...g.state.body, series: 20 }; const { loads } = g.trainView(m.itemId); const etroit = loads.map((l) => l.aims.reduce((s, a) => s + a.window.juste, 0)); assert.ok(etroit[0] > etroit[1] && etroit[1] > etroit[2]);
});
