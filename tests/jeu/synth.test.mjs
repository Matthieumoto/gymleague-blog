import test from 'node:test';
import assert from 'node:assert/strict';
import { createSynth, SOUNDS, SOUND_NAMES } from '../../static/jeu/js/synth.js';

function fakeCtx() {
  const oscillators = [];
  const param = () => ({ setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  return {
    oscillators, state: 'running', currentTime: 0, destination: {},
    createGain: () => ({ gain: param(), connect() {} }),
    createOscillator: () => {
      const o = { frequency: param(), connect() {}, start() {}, stopped: 0, stop() { this.stopped += 1; } };
      oscillators.push(o);
      return o;
    },
  };
}

test('les quatre sons du cahier des charges existent', () => {
  assert.deepEqual([...SOUND_NAMES].sort(), ['arpeggio', 'click', 'coin', 'jackpot', 'lose', 'sparkle', 'tick', 'whoosh', 'win']);
  SOUND_NAMES.forEach((k) => assert.ok(SOUNDS[k].length >= 2));
});

test('un son joue ses notes ; nom inconnu ou contexte absent : rien', () => {
  const ctx = fakeCtx();
  const synth = createSynth({ getContext: () => ctx });
  assert.equal(synth.play('coin'), true);
  assert.equal(ctx.oscillators.length, SOUNDS.coin.length);
  assert.equal(synth.play('inconnu'), false);
  assert.equal(createSynth({ getContext: () => null }).play('coin'), false);
});

test('muet : aucun son', () => {
  const ctx = fakeCtx();
  const synth = createSynth({ getContext: () => ctx, isMuted: () => true });
  assert.equal(synth.play('arpeggio'), false);
  assert.equal(ctx.oscillators.length, 0);
});

test('3 sons simultanés au plus : le plus ancien est coupé', () => {
  const ctx = fakeCtx();
  const synth = createSynth({ getContext: () => ctx });
  ['coin', 'arpeggio', 'whoosh', 'sparkle'].forEach((k) => synth.play(k));
  assert.equal(synth.activeVoices, 3);
  assert.ok(ctx.oscillators.slice(0, SOUNDS.coin.length).every((o) => o.stopped > 0));
});

test('une erreur du contexte n\'interrompt pas le jeu', () => {
  const ctx = fakeCtx();
  ctx.createOscillator = () => { throw new Error('indisponible'); };
  assert.equal(createSynth({ getContext: () => ctx }).play('coin'), false);
});
