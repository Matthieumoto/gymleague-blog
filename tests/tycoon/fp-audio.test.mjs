import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { FakeAudioContext } from './helpers/fake-audio.mjs';
import { fakeTimers } from './helpers/fake-dom.mjs';

const A = () => S('fp/audio.js');
const seeded = () => { let x = 7; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };

async function make(opts = {}) {
  const { createAudio } = await A();
  const contexts = []; const captions = []; const timers = fakeTimers();
  const audio = createAudio({ createContext: () => { const c = new FakeAudioContext(); contexts.push(c); return c; }, onCaption: (c) => captions.push(c), random: seeded(), timers, ...opts });
  return { audio, contexts, captions, timers };
}
const sources = (ctx) => ctx.nodes.filter((n) => n.kind === 'oscillator' || n.kind === 'buffer');

test('rien avant le premier geste : aucun contexte audio, mais l’équivalent visuel est donné', async () => {
  const { audio, contexts, captions } = await make();
  assert.equal(audio.unlocked, false);
  assert.equal(audio.play('bell'), false);
  assert.equal(contexts.length, 0, 'contexte créé paresseusement');
  assert.equal(captions.length, 1);
  assert.equal(captions[0].text, 'Clochette du comptoir');
  assert.equal(captions[0].sound, 'bell');
});

test('unlock (dans un geste) crée le contexte une seule fois, le reprend et branche le volume maître', async () => {
  const { audio, contexts } = await make({ volume: 0.5 });
  const r = audio.unlock();
  assert.equal(r.ok, true);
  assert.equal(audio.unlocked, true);
  audio.unlock();
  assert.equal(contexts.length, 1);
  const ctx = contexts[0];
  assert.ok(ctx.resumed >= 1);
  const master = ctx.nodes.find((n) => n.kind === 'gain');
  assert.equal(master.gain.value, 0.25, 'courbe perceptive : volume²');
  assert.ok(ctx.reaches(master));
});

test('chaque son est synthétisé (aucun fichier), relié à la sortie, démarré et arrêté', async () => {
  const { SOUNDS } = await A();
  for (const name of Object.values(SOUNDS)) {
    const { audio, contexts } = await make();
    audio.unlock();
    const ctx = contexts[0];
    assert.equal(audio.play(name), true, name);
    const src = sources(ctx);
    assert.ok(src.length >= 2, `${name} : plusieurs sources`);
    for (const s of src) {
      assert.ok(ctx.reaches(s), `${name} : ${s.kind} relié à la sortie`);
      assert.ok(s.started >= ctx.currentTime, `${name} : démarré`);
      assert.ok(s.stopped > s.started, `${name} : arrêté`);
    }
    assert.equal(ctx.nodes.some((n) => n.kind === 'buffer' && n.buffer && n.buffer.duration > 2), false, 'pas de long fichier');
  }
});

test('les pas sur caoutchouc et sur parquet ont deux timbres différents', async () => {
  const { SOUNDS, footstepSound } = await A();
  const { SURFACES } = await S('fp/controls.js');
  assert.equal(footstepSound(SURFACES.PARQUET), SOUNDS.STEP_PARQUET);
  assert.equal(footstepSound(SURFACES.RUBBER), SOUNDS.STEP_RUBBER);
  assert.equal(footstepSound('inconnu'), SOUNDS.STEP_RUBBER);
  const filters = async (name) => { const { audio, contexts } = await make(); audio.unlock(); audio.play(name); return contexts[0].nodes.filter((n) => n.kind === 'filter').map((f) => `${f.type}:${Math.round(f.frequency.value / 100)}`); };
  assert.notDeepEqual(await filters(SOUNDS.STEP_RUBBER), await filters(SOUNDS.STEP_PARQUET));
});

test('aucun son si le volume est à 0 ; la légende reste donnée', async () => {
  const { audio, contexts, captions } = await make({ volume: 0 });
  audio.unlock();
  const before = contexts[0].nodes.length;
  assert.equal(audio.play('till'), false);
  assert.equal(contexts[0].nodes.length, before);
  assert.equal(captions.at(-1).text, 'Tiroir-caisse');
  audio.setVolume(1);
  assert.equal(audio.play('till'), true);
  audio.setVolume(Number.NaN);
  assert.equal(audio.volume, 1, 'valeur invalide ignorée');
  audio.setVolume(7);
  assert.equal(audio.volume, 1, 'borné');
});

test('setVolume suit le réglage sur le gain maître', async () => {
  const { audio, contexts } = await make();
  audio.setVolume(0.6);
  audio.unlock();
  const master = contexts[0].nodes.find((n) => n.kind === 'gain');
  assert.ok(Math.abs(master.gain.value - 0.36) < 1e-9);
  audio.setVolume(0.2);
  assert.ok(Math.abs(master.gain.value - 0.04) < 1e-9);
});

test('son positionnel : PannerNode placé au repère du rendu (x, y, -z), légende avec la direction', async () => {
  const { audio, contexts, captions } = await make();
  audio.unlock();
  audio.setListener({ x: 6, y: 1.6, z: 1, yaw: 0 });
  assert.equal(audio.play('bell', { at: { x: 9, y: 1.1, z: 1 } }), true);
  const panner = contexts[0].nodes.find((n) => n.kind === 'panner');
  assert.deepEqual([panner.positionX.value, panner.positionY.value, panner.positionZ.value], [9, 1.1, -1]);
  assert.equal(panner.panningModel, 'HRTF');
  assert.ok(contexts[0].reaches(panner));
  assert.equal(captions.at(-1).text, 'Clochette du comptoir (à droite)');
  const l = contexts[0].listener;
  assert.deepEqual([l.positionX.value, l.positionY.value, l.positionZ.value], [6, 1.6, -1]);
  assert.ok(Math.abs(l.forwardZ.value - -1) < 1e-12, 'cap 0 : regard vers -z du rendu');
});

test('sonnerie de téléphone : répétée, déplaçable, arrêtable, une légende par sonnerie', async () => {
  const { RING_CYCLE_MS } = await A();
  const { audio, contexts, captions, timers } = await make();
  audio.unlock();
  audio.setListener({ x: 6, y: 1.6, z: 5, yaw: 0 });
  const ring = audio.ring({ x: 6, y: 0.9, z: 1 });
  assert.equal(ring.active, true);
  assert.equal(captions.at(-1).text, 'Le téléphone sonne (derrière)');
  const n1 = contexts[0].count('panner');
  timers.run(RING_CYCLE_MS);
  assert.equal(contexts[0].count('panner'), n1 + 1);
  ring.move({ x: 0.5, y: 0.9, z: 5 });
  timers.run(RING_CYCLE_MS);
  assert.equal(captions.at(-1).text, 'Le téléphone sonne (à gauche)');
  ring.stop();
  const n = contexts[0].nodes.length; const c = captions.length;
  timers.run(RING_CYCLE_MS * 3);
  assert.equal(contexts[0].nodes.length, n);
  assert.equal(captions.length, c);
  assert.equal(ring.active, false);
  assert.equal(timers.size, 0);
});

test('sonnerie avant le premier geste : légendes seulement, puis son après unlock', async () => {
  const { RING_CYCLE_MS } = await A();
  const { audio, contexts, captions, timers } = await make();
  const ring = audio.ring({ x: 1, y: 1, z: 1 });
  assert.equal(contexts.length, 0);
  assert.equal(captions.length, 1);
  audio.unlock();
  timers.run(RING_CYCLE_MS);
  assert.ok(contexts[0].count('panner') >= 1);
  audio.dispose();
  assert.equal(ring.active, false, 'dispose coupe les sonneries');
  assert.equal(contexts[0].closed, true);
});

test('les nœuds d’un son sont débranchés quand ses sources se terminent', async () => {
  const { audio, contexts } = await make();
  audio.unlock();
  audio.play('click', { at: { x: 1, y: 1, z: 1 } });
  const ctx = contexts[0];
  const own = ctx.nodes.slice(3);
  sources(ctx).forEach((s) => s.end());
  assert.ok(own.every((n) => n.disconnected), 'filtres, gains et panoramique libérés');
});

test('WebAudio absent : unlock le signale, le jeu continue avec les légendes', async () => {
  const { audio, captions } = await make({ createContext: () => { throw new Error('absent'); } });
  const r = audio.unlock();
  assert.equal(r.ok, false);
  assert.match(r.message, /Son indisponible/);
  assert.equal(audio.unlocked, false);
  assert.equal(audio.play('click'), false);
  assert.equal(captions.at(-1).minor, true, 'le clic est un son mineur');
  assert.equal(audio.unlock().ok, false, 'pas de nouvel essai coûteux');
});

test('son inconnu : rien, ni nœud ni légende', async () => {
  const { audio, contexts, captions } = await make();
  audio.unlock();
  const n = contexts[0].nodes.length;
  assert.equal(audio.play('explosion'), false);
  assert.equal(contexts[0].nodes.length, n);
  assert.equal(captions.length, 0);
});

test('directionLabel : devant, à droite, derrière, à gauche, ou rien tout près', async () => {
  const { directionLabel } = await A();
  const me = { x: 5, z: 5, yaw: 0 };
  assert.equal(directionLabel(me, { x: 5, z: 8 }), 'devant');
  assert.equal(directionLabel(me, { x: 8, z: 5 }), 'à droite');
  assert.equal(directionLabel(me, { x: 5, z: 2 }), 'derrière');
  assert.equal(directionLabel(me, { x: 2, z: 5 }), 'à gauche');
  assert.equal(directionLabel(me, { x: 5.1, z: 5.1 }), '');
  assert.equal(directionLabel({ x: 5, z: 5, yaw: Math.PI / 2 }, { x: 8, z: 5 }), 'devant');
});

test('les rampes exponentielles ne visent jamais 0 (erreur WebAudio évitée)', async () => {
  const { SOUNDS } = await A();
  const { audio } = await make();
  audio.unlock();
  for (const name of Object.values(SOUNDS)) assert.doesNotThrow(() => audio.play(name, { at: { x: 1, y: 1, z: 1 } }), name);
});

test('anciennes API (setPosition, setOrientation, gain sans lissage) et contexte par défaut du navigateur', async () => {
  const { createAudio } = await A();
  class OldContext extends FakeAudioContext {
    constructor() {
      super();
      this.calls = [];
      this.listener = { setPosition: (...a) => this.calls.push(['pos', ...a]), setOrientation: (...a) => this.calls.push(['ori', ...a]) };
      OldContext.last = this;
    }
    createPanner() { const p = super.createPanner(); delete p.positionX; p.setPosition = (...a) => { p.pos = a; }; return p; }
    createGain() { const g = super.createGain(); g.gain.setTargetAtTime = undefined; return g; }
    createDynamicsCompressor = undefined;
  }
  const before = globalThis.AudioContext;
  globalThis.AudioContext = OldContext;
  try {
    const audio = createAudio({ random: seeded(), timers: fakeTimers() });
    assert.equal(audio.unlock().ok, true);
    const ctx = OldContext.last;
    audio.setListener({ x: 2, z: 3, yaw: 0 });
    assert.deepEqual(ctx.calls.at(-2), ['pos', 2, 1.6, -3]);
    assert.deepEqual(ctx.calls.at(-1), ['ori', 0, 0, -1, 0, 1, 0]);
    audio.play('bell', { at: { x: 4, z: 1 } });
    const panner = ctx.nodes.find((n) => n.kind === 'panner');
    assert.deepEqual(panner.pos, [4, 1, -1], 'hauteur par défaut 1 m');
    audio.setVolume(0.5);
    assert.equal(ctx.nodes.find((n) => n.kind === 'gain').gain.value, 0.25);
    assert.equal(ctx.count('compressor'), 0);
  } finally {
    globalThis.AudioContext = before;
  }
  const none = createAudio({ timers: fakeTimers() });
  assert.equal(none.unlock().ok, false, 'sans AudioContext global');
});

test('sonnerie : contexte audio suspendu (onglet interrompu), aucune sonnerie planifiée qui s’accumule ; reprise ensuite', async () => {
  const { RING_CYCLE_MS } = await A();
  const { audio, contexts, captions, timers } = await make();
  audio.unlock();
  const ring = audio.ring({ x: 1, y: 1, z: 1 });
  const ctx = contexts[0]; ctx.state = 'suspended';
  const nodes = ctx.nodes.length; const c = captions.length;
  timers.run(RING_CYCLE_MS * 3);
  assert.equal(ctx.nodes.length, nodes, 'rien planifié pendant la suspension');
  assert.equal(captions.length, c);
  ctx.state = 'running';
  timers.run(RING_CYCLE_MS);
  assert.ok(ctx.nodes.length > nodes, 'la sonnerie reprend');
  ring.stop();
});
