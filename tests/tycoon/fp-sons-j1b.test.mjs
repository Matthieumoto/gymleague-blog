import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { FakeAudioContext } from './helpers/fake-audio.mjs';
import { fakeTimers } from './helpers/fake-dom.mjs';

const A = () => S('fp/audio.js');
const seeded = () => { let x = 11; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };
const NEW_SOUNDS = Object.freeze(['phone_pickup', 'sheet_slide', 'chime', 'hand_raise']);

async function make(opts = {}) {
  const { createAudio } = await A();
  const contexts = []; const captions = []; const timers = fakeTimers();
  const audio = createAudio({ createContext: () => { const c = new FakeAudioContext(); contexts.push(c); return c; }, onCaption: (c) => captions.push(c), random: seeded(), timers, ...opts });
  return { audio, contexts, captions, timers };
}
const sources = (ctx) => ctx.nodes.filter((n) => n.kind === 'oscillator' || n.kind === 'buffer');
// Plus haut niveau posé sur une enveloppe (gain) : mesure grossière du volume d'un son.
const peakGain = (ctx) => Math.max(0, ...ctx.nodes.filter((n) => n.kind === 'gain').flatMap((g) => g.gain.events.filter((e) => e[0] !== 'cancel').map((e) => e[1])));

test('nouveaux sons J1b : décrocher, drap, carillon, main levée ; synthétisés, reliés à la sortie, démarrés et arrêtés', async () => {
  const { SOUNDS, CAPTIONS } = await A();
  const values = Object.values(SOUNDS);
  for (const name of NEW_SOUNDS) {
    assert.ok(values.includes(name), `${name} déclaré`);
    assert.ok(typeof CAPTIONS[name] === 'string' && CAPTIONS[name].length > 3, `${name} : légende`);
    const { audio, contexts } = await make();
    audio.unlock();
    const ctx = contexts[0];
    assert.equal(audio.play(name), true, name);
    const src = sources(ctx);
    assert.ok(src.length >= 2, `${name} : plusieurs sources`);
    for (const s of src) {
      assert.ok(ctx.reaches(s), `${name} : ${s.kind} relié à la sortie`);
      assert.ok(s.stopped > s.started, `${name} : arrêté`);
      assert.ok(s.stopped - s.started <= 1.6, `${name} : son bref`);
    }
  }
});

test('légendes des nouveaux sons, en français ; la main levée donne la direction', async () => {
  const { CAPTIONS, SOUNDS } = await A();
  assert.equal(CAPTIONS.phone_pickup, 'Tu décroches le téléphone');
  assert.equal(CAPTIONS.sheet_slide, 'Le drap glisse');
  assert.equal(CAPTIONS.chime, 'Carillon de fin');
  assert.equal(CAPTIONS.hand_raise, 'Un client lève la main');
  assert.equal(CAPTIONS.rub, 'Frottement du chiffon');
  const { audio, captions } = await make();
  audio.unlock();
  audio.setListener({ x: 6, y: 1.6, z: 2, yaw: 0 });
  audio.play(SOUNDS.HAND_RAISE, { at: { x: 2, y: 1.9, z: 2 } });
  assert.equal(captions.at(-1).text, 'Un client lève la main (à gauche)');
  assert.equal(captions.at(-1).minor, false, 'une décision attend : légende pleine');
});

test('main levée : signal discret, bien plus faible que la clochette du comptoir', async () => {
  const level = async (name) => { const { audio, contexts } = await make(); audio.unlock(); audio.play(name); return peakGain(contexts[0]); };
  const hand = await level('hand_raise');
  const bell = await level('bell');
  assert.ok(hand > 0 && hand <= 0.08, `niveau ${hand}`);
  assert.ok(hand < bell);
});

test('frottement du chiffon : boucle tant qu’on frotte, intensité réglable, arrêt propre', async () => {
  const { LOOPS } = await A();
  assert.equal(LOOPS.RUB, 'rub');
  const { audio, contexts, captions } = await make();
  audio.unlock();
  audio.setListener({ x: 6, y: 1.6, z: 2, yaw: 0 });
  const rub = audio.loop(LOOPS.RUB, { at: { x: 6, y: 0.5, z: 3.2 } });
  assert.equal(rub.active, true);
  assert.equal(captions.at(-1).text, 'Frottement du chiffon (devant)');
  assert.equal(captions.at(-1).minor, true);
  const ctx = contexts[0];
  const bed = ctx.nodes.find((n) => n.kind === 'buffer' && n.loop === true);
  assert.ok(bed, 'bruit en boucle');
  assert.ok(ctx.reaches(bed));
  assert.equal(bed.stopped, null, 'aucun arrêt planifié tant qu’on frotte');
  const panner = ctx.nodes.find((n) => n.kind === 'panner');
  rub.move({ x: 7, y: 0.5, z: 3 });
  assert.deepEqual([panner.positionX.value, panner.positionZ.value], [7, -3]);
  const gains = ctx.nodes.filter((n) => n.kind === 'gain');
  const before = gains.map((g) => g.gain.events.length);
  rub.set(0.3);
  assert.ok(gains.some((g, i) => g.gain.events.length > before[i] && g.gain.events.at(-1)[0] === 'target'), 'intensité lissée');
  rub.set(Number.NaN);
  rub.stop();
  assert.equal(rub.active, false);
  assert.ok(bed.stopped > ctx.currentTime, 'arrêt planifié après un court fondu');
  const n = ctx.nodes.length;
  rub.stop(); rub.set(1); rub.move({ x: 0, z: 0 });
  assert.equal(ctx.nodes.length, n, 'arrêté : plus rien');
  assert.equal(audio.loop('inconnu'), null);
});

test('frottement avant le premier geste ou au volume 0 : légende seulement, poignée inerte ; dispose coupe les boucles', async () => {
  const { audio, contexts, captions } = await make();
  const silent = audio.loop('rub');
  assert.equal(contexts.length, 0);
  assert.equal(captions.at(-1).text, 'Frottement du chiffon');
  assert.equal(silent.active, false);
  silent.set(1); silent.move({ x: 1, z: 1 }); silent.stop();
  const muted = await make({ volume: 0 });
  muted.audio.unlock();
  const before = muted.contexts[0].nodes.length;
  assert.equal(muted.audio.loop('rub').active, false);
  assert.equal(muted.contexts[0].nodes.length, before);
  const live = await make();
  live.audio.unlock();
  const rub = live.audio.loop('rub');
  live.audio.dispose();
  assert.equal(rub.active, false, 'dispose arrête le frottement');
});

test('signal de main levée tiré de l’état : un par nouvelle décision, rien au premier relevé', async () => {
  const { cueSnapshot, cuesBetween } = await S('fp/cues.js');
  const a = cueSnapshot({ decisionIds: ['v2'] });
  assert.deepEqual([...a.decisions], ['v2']);
  assert.deepEqual(cuesBetween(null, a), [], 'déjà là au chargement : pas de signal');
  const b = cueSnapshot({ decisionIds: ['v5', 'v2'] });
  assert.deepEqual(cuesBetween(a, b), [{ cue: 'hand', id: 'v5' }]);
  assert.deepEqual(cuesBetween(b, a), []);
  assert.deepEqual([...cueSnapshot({}).decisions], []);
});

test('enveloppes : gain déjà au silence avant le premier évènement (pas d’échantillon à pleine amplitude au départ)', async () => {
  // Un gain vaut 1 avant son premier évènement : si la source démarre une trame avant l'enveloppe (instant non aligné,
  // 0,01 + 0,14 par exemple), un échantillon passe à pleine amplitude. Mesuré dans Chromium : crête de 0,79 au lieu de 0,13.
  const { RECIPES, createVoice, makeNoiseBuffer } = await S('fp/sounds.js');
  for (const [name, recipe] of Object.entries(RECIPES)) {
    const ctx = new FakeAudioContext();
    const before = [];
    const createGain = ctx.createGain.bind(ctx);
    ctx.createGain = () => {
      const g = createGain(); const param = g.gain; const set = param.setValueAtTime.bind(param);
      param.setValueAtTime = (v, t) => { if (param.events.length === 0) before.push(param.value); return set(v, t); };
      return g;
    };
    const random = seeded();
    recipe(createVoice(ctx, ctx.destination), 0.15000000000000002, { noise: makeNoiseBuffer(ctx, random), random });
    assert.ok(before.length > 0, `${name} : au moins une enveloppe`);
    assert.ok(before.every((v) => v <= 0.001), `${name} : gain au silence avant l’enveloppe (${before.join(', ')})`);
  }
});
