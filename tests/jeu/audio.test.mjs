import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioEngine, randomRate } from '../../static/jeu/js/audio.js';

function fakeContext() {
  const sources = [];
  return {
    sources, state: 'running', destination: {},
    decodeAudioData: async () => ({ fake: true }),
    createGain: () => ({ gain: { value: 1 }, connect() {} }),
    createBufferSource: () => {
      const s = {
        playbackRate: { value: 1 }, connect() {}, started: false, stopped: false,
        start() { this.started = true; }, stop() { this.stopped = true; this.onended?.(); },
      };
      sources.push(s);
      return s;
    },
  };
}

async function ready(rng) {
  const ctx = fakeContext();
  let decodes = 0;
  const engine = createAudioEngine({
    createContext: () => ctx,
    load: async () => { decodes += 1; return new ArrayBuffer(8); },
    rng,
  });
  engine.unlock();
  await new Promise((r) => setImmediate(r));
  return { ctx, engine, decodes: () => decodes };
}

test('playbackRate aléatoire entre 0,94 et 1,08', () => {
  assert.equal(randomRate(() => 0), 0.94);
  assert.ok(Math.abs(randomRate(() => 1) - 1.08) < 1e-12);
  for (let i = 0; i < 200; i += 1) {
    const r = randomRate();
    assert.ok(r >= 0.94 && r <= 1.08);
  }
});

test('le son est décodé une seule fois même après plusieurs gestes', async () => {
  const { engine, decodes } = await ready();
  engine.unlock(); engine.unlock(); engine.play();
  await new Promise((r) => setImmediate(r));
  assert.equal(decodes(), 1);
});

test('jamais plus de 3 voix simultanées', async () => {
  const { engine, ctx } = await ready();
  for (let i = 0; i < 10; i += 1) engine.play();
  assert.equal(engine.activeVoices, 3);
  assert.equal(ctx.sources.length, 10);
  assert.equal(ctx.sources.filter((s) => s.started && !s.stopped).length, 3);
});

test('un seul huss par appel de play', async () => {
  const { engine, ctx } = await ready();
  engine.play();
  assert.equal(ctx.sources.length, 1);
});

test('muet : aucune voix, et le mode muet coupe les voix en cours', async () => {
  const { engine, ctx } = await ready();
  engine.play();
  engine.setMuted(true);
  assert.equal(engine.activeVoices, 0);
  engine.play();
  assert.equal(ctx.sources.length, 1);
});

test('le premier huss demandé pendant le décodage est joué ensuite', async () => {
  const ctx = fakeContext();
  const engine = createAudioEngine({ createContext: () => ctx, load: async () => new ArrayBuffer(8) });
  engine.play();
  await new Promise((r) => setImmediate(r));
  assert.equal(ctx.sources.length, 1);
});

test('échec du chargement : pas d\'exception', async () => {
  const engine = createAudioEngine({ createContext: fakeContext, load: async () => { throw new Error('404'); } });
  engine.play();
  await new Promise((r) => setImmediate(r));
  assert.equal(engine.ready, false);
});

test('hauteur du son : un critique est plus aigu', async () => {
  const { ctx, engine } = await ready(() => 0);
  engine.play(1, 1);
  engine.play(1, 1.25);
  assert.equal(ctx.sources[0].playbackRate.value, 0.94);
  assert.ok(Math.abs(ctx.sources[1].playbackRate.value - 0.94 * 1.25) < 1e-9);
});

function synthContext() {
  const ctx = fakeContext();
  ctx.sampleRate = 8000;
  ctx.currentTime = 0;
  ctx.filters = [];
  ctx.createBuffer = (channels, length) => { const data = new Float32Array(length); return { getChannelData: () => data }; };
  ctx.createBiquadFilter = () => { const f = { type: '', frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, Q: { value: 0 }, connect() {} }; ctx.filters.push(f); return f; };
  const baseGain = ctx.createGain;
  ctx.createGain = () => ({ ...baseGain(), gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} } });
  return ctx;
}

test('fichier absent : un huss de synthèse est joué, sans retenter le chargement à chaque geste', async () => {
  const ctx = synthContext();
  let loads = 0;
  const engine = createAudioEngine({ createContext: () => ctx, load: async () => { loads += 1; throw new Error('404'); } });
  engine.play();
  await new Promise((r) => setImmediate(r));
  assert.equal(ctx.sources.length, 1, 'le premier huss part en synthèse');
  engine.unlock(); engine.unlock();
  engine.play();
  await new Promise((r) => setImmediate(r));
  assert.equal(loads, 1, 'un seul essai de chargement');
  assert.equal(ctx.sources.length, 2);
  assert.ok(ctx.filters.length >= 2 && ctx.filters.every((f) => f.type === 'bandpass'));
});
