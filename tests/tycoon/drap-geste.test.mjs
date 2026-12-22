// Geste « retirer le drap » (ui/previewctl.js) sur un rendu au tissu simulé : E prend l'étoffe, le maintien la tire, relâcher la
// laisse retomber ; le son suit la vitesse réelle du tissu. La règle (sim/renov.js) reste la seule à décider que c'est fait.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { FakeAudioContext } from './helpers/fake-audio.mjs';

async function setup() {
  const { Game } = await S('game.js'); const { createPreviewControl } = await S('ui/previewctl.js');
  const g = Game.fresh({ dev: true, preview: 'drap' });
  const log = { view: [], pulls: [], plays: [], loops: [], holds: [] };
  const loop = { sets: [], set(i) { this.sets.push(i); }, stop() { log.loops.push('stop'); } };
  const view = { holding: false, clothSpeed: 0,
    grab() { log.view.push('grab'); this.holding = true; return true; }, pull: (p) => log.pulls.push(p),
    drop() { log.view.push('drop'); this.holding = false; }, removeDrape() { log.view.push('removeDrape'); this.holding = false; }, setMask() {}, sparkle() {} };
  const hud = { setHold: (x) => log.holds.push(x), setClean() {}, setTool() {} };
  const audio = { play: (n) => log.plays.push(n), loop: (n, o) => { log.loops.push([n, o.intensity]); return loop; } };
  const ctl = createPreviewControl({ preview: g.preview, hud, audio, view, say() {} });
  return { g, ctl, view, log, loop, id: g.preview.bench.id };
}

test('geste : E prend l’étoffe, le maintien la tire de 0 à 1, la fin du maintien retire le drap au même instant', async () => {
  const { DRAPE_HOLD_SEC } = await S('sim/renov.js');
  const { g, ctl, log, id } = await setup();
  ctl.begin('interact', 'covered');
  assert.deepEqual(log.view, ['grab']);
  const frames = Math.ceil(DRAPE_HOLD_SEC * 60) + 2;
  for (let k = 0; k < frames; k += 1) ctl.tick(1 / 60, { aimedId: id });
  assert.ok(log.pulls.every((p, k) => k === 0 || p > log.pulls[k - 1]), 'la main avance toujours');
  assert.ok(log.pulls.at(-1) > 0.95 && log.pulls.at(-1) <= 1, `jusqu’au bout (${log.pulls.at(-1)})`);
  assert.equal(g.preview.stage, 'dirty');
  assert.deepEqual(log.view, ['grab', 'removeDrape'], 'retiré une seule fois, sans être lâché avant');
});

test('geste : étoffe en main, tourner la tête ou reculer (banc hors du réticule) n’annule pas ; relâcher laisse retomber, on peut reprendre', async () => {
  const { g, ctl, log, view, id } = await setup();
  ctl.begin('interact', 'covered');
  for (let k = 0; k < 20; k += 1) ctl.tick(1 / 60, { aimedId: k < 5 ? id : null });
  assert.equal(ctl.holding, true, 'on tient toujours le drap');
  ctl.end('interact');
  assert.deepEqual([ctl.holding, view.holding, g.preview.stage, log.holds.at(-1)], [false, false, 'covered', null]);
  ctl.begin('interact', 'covered');
  for (let k = 0; k < 200 && g.preview.stage === 'covered'; k += 1) ctl.tick(1 / 60, { aimedId: null });
  assert.equal(g.preview.stage, 'dirty');
  assert.deepEqual(log.view, ['grab', 'drop', 'grab', 'removeDrape']);
  assert.ok(log.pulls[20] < 0.05, 'la règle repart de zéro : la main aussi');
});

test('lâcher E : avant 52 %, le drap retombe et reste à retirer ; après, le geste est fait et le chiffon vient en main', async () => {
  const { DRAPE_HOLD_SEC, DRAPE_COMMIT } = await S('sim/renov.js');
  for (const part of [0.4, DRAPE_COMMIT - 0.02, 0.6, 0.75, 0.95]) {
    const { g, ctl, log, view, id } = await setup(); ctl.begin('interact', 'covered');
    for (let k = 0; k < Math.floor(part * DRAPE_HOLD_SEC * 60); k += 1) ctl.tick(1 / 60, { aimedId: id });
    ctl.end('interact'); const done = part > DRAPE_COMMIT;
    assert.deepEqual([g.preview.stage, ctl.holding, view.holding, ctl.tool, log.holds.at(-1)], [done ? 'dirty' : 'covered', false, false, done ? 'cloth' : null, null], `lâché à ${part}`);
    assert.deepEqual(log.view, ['grab', done ? 'removeDrape' : 'drop'], `lâché à ${part}`);
    ctl.end('interact'); assert.equal(log.view.length, 2, 'un second relâchement ne fait rien');
  }
});

test('drap lâché tôt mais tombé tout entier (on reculait) : le banc est nu, il n’y a plus de drap à retirer', async () => {
  const { g, ctl, log, view, id } = await setup(); view.bare = false;
  ctl.begin('interact', 'covered'); for (let k = 0; k < 30; k += 1) ctl.tick(1 / 60, { aimedId: id });
  ctl.end('interact'); ctl.tick(1 / 60, { aimedId: id });
  assert.equal(g.preview.stage, 'covered', 'encore sur le banc');
  view.bare = true; ctl.tick(1 / 60, { aimedId: id });
  assert.deepEqual([g.preview.stage, ctl.tool], ['dirty', 'cloth']); assert.deepEqual(log.view, ['grab', 'drop', 'removeDrape']);
  for (let k = 0; k < 5; k += 1) ctl.tick(1 / 60, { aimedId: id }); assert.equal(log.view.length, 3, 'une seule fois');
});

test('son : le glissement du drap suit la vitesse réelle du tissu, et se tait quand il dort', async () => {
  const { ctl, log, view, loop, id } = await setup();
  ctl.tick(1 / 60, { aimedId: id });
  assert.deepEqual(log.loops, [], 'drap immobile : silence');
  ctl.begin('interact', 'covered'); view.clothSpeed = 0.6; ctl.tick(1 / 60, { aimedId: id });
  view.clothSpeed = 1.6; ctl.tick(1 / 60, { aimedId: id });
  assert.equal(log.loops.length, 1); assert.equal(log.loops[0][0], 'sheet');
  assert.ok(loop.sets.at(-1) > log.loops[0][1], 'plus vite, plus fort'); assert.ok(loop.sets.at(-1) <= 1);
  for (let k = 0; k < 200; k += 1) ctl.tick(1 / 60, { aimedId: id });
  assert.deepEqual(log.plays, [], 'pas de second son plaqué par-dessus');
  view.clothSpeed = 0.02; ctl.tick(1 / 60, {});
  assert.equal(loop.sets.at(-1), 0, 'presque immobile : inaudible');
  view.clothSpeed = 0; ctl.tick(1 / 60, {});
  assert.equal(log.loops.at(-1), 'stop');
  view.clothSpeed = 1; ctl.tick(1 / 60, {}); ctl.dispose();
  assert.equal(log.loops.at(-1), 'stop', 'dispose coupe le son');
});

test('boucle « drap » : souffle de tissu synthétisé, relié à la sortie, plus aigu et plus fort quand le tissu va vite ; arrêtée', async () => {
  const { createAudio, LOOPS, CAPTIONS } = await S('fp/audio.js');
  assert.equal(CAPTIONS[LOOPS.SHEET], 'Le drap glisse');
  let ctx = null; const captions = [];
  const audio = createAudio({ createContext: () => { ctx = new FakeAudioContext(); return ctx; }, onCaption: (c) => captions.push(c), random: () => 0.4 });
  audio.unlock();
  const slide = audio.loop(LOOPS.SHEET, { at: { x: 10, y: 0.5, z: 9 }, intensity: 0.2 });
  assert.match(captions.at(-1).text, /^Le drap glisse/);
  const src = ctx.nodes.filter((n) => n.kind === 'buffer'); const gains = ctx.nodes.filter((n) => n.kind === 'gain'); const band = ctx.nodes.find((n) => n.kind === 'filter' && n.type === 'bandpass');
  assert.ok(src.length >= 1 && src.every((s) => s.loop && ctx.reaches(s)));
  const level = () => Math.max(...gains.slice(1).map((g) => g.gain.value)); const low = level(); const freq = band.frequency.value;
  slide.set(1);
  assert.ok(level() > low); assert.ok(band.frequency.value > freq);
  slide.stop();
  assert.equal(slide.active, false); assert.ok(src.every((s) => s.stopped > s.started));
});
