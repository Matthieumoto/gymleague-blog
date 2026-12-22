import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const H = () => S('fp/hold.js');
const SHEET = Object.freeze({ target: 'drap', duration: 1.2 });
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const tick = (fn, h, n, dt, opts) => { let s = h; for (let i = 0; i < n; i += 1) s = fn(s, dt, opts); return s; };

test('maintenir E 1,6 s : progression de 0 à 1, puis « terminé » une seule fois', async () => {
  const { IDLE_HOLD, holdSet, holdTick, holdRing, HOLD_SECONDS } = await H();
  assert.equal(HOLD_SECONDS.sheet, 1.6);
  assert.equal(holdRing(IDLE_HOLD), null, 'au repos : pas d’anneau');
  let h = holdSet(IDLE_HOLD, true, SHEET);
  assert.equal(h.active, true);
  assert.equal(h.event, 'start');
  assert.equal(h.target, 'drap');
  assert.equal(holdRing(h), 0);
  h = tick(holdTick, h, 6, 0.1, { target: 'drap' });
  assert.ok(near(h.progress, 0.5));
  assert.equal(h.event, null);
  assert.ok(near(holdRing(h), 0.5));
  h = tick(holdTick, h, 6, 0.1, { target: 'drap' });
  assert.equal(h.event, 'done');
  assert.equal(h.active, false);
  assert.equal(h.progress, 1);
  assert.equal(holdRing(h), 1, 'anneau plein à l’instant de la fin');
  const after = holdTick(h, 0.1, { target: 'drap' });
  assert.equal(after.event, null);
  assert.equal(holdRing(after), null);
  assert.equal(holdTick(after, 0.1), after, 'au repos : rien ne bouge');
  assert.ok(Object.isFrozen(h));
});

test('relâcher avant la fin annule et remet à zéro', async () => {
  const { IDLE_HOLD, holdSet, holdTick, holdRing } = await H();
  let h = holdSet(IDLE_HOLD, true, SHEET);
  h = tick(holdTick, h, 5, 0.1, { target: 'drap' });
  h = holdSet(h, false, SHEET);
  assert.equal(h.event, 'cancel');
  assert.equal(h.active, false);
  assert.equal(h.progress, 0);
  assert.equal(holdRing(h), null);
  assert.equal(holdSet(h, false, SHEET).event, null, 'second relâchement sans effet');
});

test('viser ailleurs pendant le maintien annule ; ne rien viser aussi', async () => {
  const { IDLE_HOLD, holdSet, holdTick } = await H();
  const h = tick(holdTick, holdSet(IDLE_HOLD, true, SHEET), 3, 0.1, { target: 'drap' });
  assert.equal(holdTick(h, 0.1, { target: 'banc' }).event, 'cancel');
  assert.equal(holdTick(h, 0.1, { target: null }).event, 'cancel');
  assert.ok(near(holdTick(h, 0.1).progress, 4 / 12), 'sans cible donnée : pas de contrôle');
});

test('réglage « basculer » : un appui démarre, un second appui annule, le relâchement ne compte pas', async () => {
  const { IDLE_HOLD, holdInput, holdTick } = await H();
  const toggle = { ...SHEET, holdMode: 'toggle' };
  let h = holdInput(IDLE_HOLD, 'down', toggle);
  assert.equal(h.active, true);
  h = holdInput(h, 'up', toggle);
  assert.equal(h.active, true, 'relâcher la touche ne coupe pas');
  h = tick(holdTick, h, 3, 0.1, { target: 'drap' });
  h = holdInput(h, 'down', toggle);
  assert.equal(h.event, 'cancel');
  const hold = { ...SHEET, holdMode: 'hold' };
  let k = holdInput(IDLE_HOLD, 'down', hold);
  assert.equal(k.active, true);
  k = holdInput(k, 'up', hold);
  assert.equal(k.event, 'cancel', 'réglage « maintenir » : relâcher annule');
  assert.equal(holdInput(holdInput(IDLE_HOLD, 'down', toggle), 'release', toggle).event, 'cancel', 'perte du focus : tout est relâché');
  assert.equal(holdInput(IDLE_HOLD, 'down', { target: 'drap', duration: 1.2 }).active, true, 'réglage absent : maintenir');
});

test('sans cible ou sans durée valide, rien ne démarre', async () => {
  const { IDLE_HOLD, holdSet } = await H();
  assert.equal(holdSet(IDLE_HOLD, true, { target: null, duration: 1 }), IDLE_HOLD);
  assert.equal(holdSet(IDLE_HOLD, true, { target: 'drap', duration: 0 }), IDLE_HOLD);
  assert.equal(holdSet(IDLE_HOLD, true, { target: 'drap', duration: Number.NaN }), IDLE_HOLD);
  assert.equal(holdSet(IDLE_HOLD, true), IDLE_HOLD);
  const h = holdSet(IDLE_HOLD, true, SHEET);
  assert.equal(holdSet(h, true, { target: 'autre', duration: 3 }).target, 'drap', 'déjà en cours : inchangé');
});

test('geste continu (frotter au chiffon) : actif tant que tenu, sans fin ni anneau', async () => {
  const { IDLE_HOLD, holdSet, holdTick, holdRing } = await H();
  let h = holdSet(IDLE_HOLD, true, { target: 'banc', duration: Infinity });
  h = tick(holdTick, h, 100, 0.1, { target: 'banc' });
  assert.equal(h.active, true);
  assert.equal(h.event, null);
  assert.equal(holdRing(h), null);
  assert.equal(holdSet(h, false).event, 'cancel');
});

test('temps borné : un gel d’image ne termine pas le maintien d’un coup ; temps invalide ignoré', async () => {
  const { IDLE_HOLD, holdSet, holdTick, MAX_HOLD_DT } = await H();
  const h = holdSet(IDLE_HOLD, true, SHEET);
  const t = holdTick(h, 5, { target: 'drap' });
  assert.ok(near(t.progress, MAX_HOLD_DT / 1.2));
  assert.equal(holdTick(h, Number.NaN, { target: 'drap' }).progress, 0);
  assert.equal(holdTick(h, -1, { target: 'drap' }).progress, 0);
});
