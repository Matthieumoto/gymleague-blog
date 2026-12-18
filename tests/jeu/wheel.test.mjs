import test from 'node:test';
import assert from 'node:assert/strict';
import { WHEEL, WHEEL_WEIGHT, spinWheel } from '../../static/jeu/js/wheel.js';
import { createInitialState } from '../../static/jeu/js/economy.js';
import { wheelLayout, wheelRotation } from '../../static/jeu/js/dialog-flow.js';

test('roue : segments inégaux, certains perdent, tirage selon les poids', () => {
  assert.ok(new Set(WHEEL.map((w) => w.weight)).size > 3);
  assert.ok(WHEEL.some((w) => w.reward === null));
  const s = createInitialState(0);
  const lost = spinWheel(s, () => 0);
  assert.equal(lost.won, false);
  assert.equal(lost.state.kg, s.kg, 'perdre ne coûte rien et ne rapporte rien');
  const jackpot = spinWheel(s, () => 0.999);
  assert.equal(jackpot.segment.short, 'JACKPOT');
  assert.ok(jackpot.won && jackpot.kg > 0);
  let seed = 11;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let losses = 0;
  for (let i = 0; i < 10000; i += 1) if (!spinWheel(s, rng, true).won) losses += 1;
  const expected = WHEEL.filter((w) => w.reward === null).reduce((n, w) => n + w.weight, 0) / WHEEL_WEIGHT;
  assert.ok(Math.abs(losses / 10000 - expected) < 0.02);
});

test('roue : le segment gagnant finit sous le repère de droite', () => {
  const layout = wheelLayout();
  layout.forEach((l) => {
    const rot = wheelRotation(layout, l.i, 0);
    const where = (((l.mid + rot) % 360) + 360) % 360;
    assert.ok(Math.min(where, 360 - where) < 1e-6, `segment ${l.i}`);
  });
  const total = layout.at(-1).end - layout[0].start;
  assert.ok(Math.abs(total - 360) < 1e-6);
});
