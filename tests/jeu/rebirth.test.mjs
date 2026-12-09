import test from 'node:test';
import assert from 'node:assert/strict';
import {
  trophiesFor, trophyBonus, claimable, rebirthPreview, canRebirth, startRebirth, REBIRTH_MIN_RATIO,
} from '../../static/jeu/js/rebirth.js';
import { createInitialState, multiplier } from '../../static/jeu/js/economy.js';
import { UPGRADES, TROPHY_DIVISOR } from '../../static/jeu/js/config.js';

const played = (extra = {}) => ({
  ...createInitialState(0), totalKg: 8 * TROPHY_DIVISOR * 1000, kg: 5e9, seasonKg: 5e12, stage: 3, records: 2, rivals: 6,
  levels: { ...createInitialState(0).levels, plates: 40, coach: 30, muscles: 6, gear: 3, physio: 4 }, ...extra,
});

test('trophées : racine cubique des kg à vie, jamais négative', () => {
  assert.equal(trophiesFor(0), 0);
  assert.equal(trophiesFor(TROPHY_DIVISOR * 8), 2);
  assert.equal(trophiesFor(TROPHY_DIVISOR * 8 * 1000), 20);
  [NaN, -5, undefined].forEach((v) => assert.equal(trophiesFor(v), 0));
});

test('bonus permanent : +25 % par trophée', () => {
  assert.equal(trophyBonus(0), 1);
  assert.equal(trophyBonus(4), 2);
  assert.ok(multiplier({ ...createInitialState(0), trophies: 4 }) > multiplier(createInitialState(0)) * 1.99);
});

test('aperçu : trophées gagnés, production avant/après, ce qui est perdu et gardé', () => {
  const p = rebirthPreview(played());
  assert.equal(p.gain, 20);
  assert.equal(p.trophiesAfter, 20);
  assert.equal(p.bonusAfter, trophyBonus(20));
  assert.ok(p.ratio > 1);
  assert.ok(p.lost.includes('Disques') && p.lost.includes('Coach'));
  assert.ok(p.kept.includes('Muscles') && p.kept.includes('Kiné'));
  assert.ok(p.kept.some((k) => k.includes('Chapitres')));
});

test('le Rebirth n\'est pas proposé tant qu\'il rapporte trop peu', () => {
  assert.equal(canRebirth(createInitialState(0)), false);
  const tiny = played({ trophies: 19, totalKg: 8 * TROPHY_DIVISOR * 1000 * 1.0 });
  assert.equal(claimable(tiny), 1);
  assert.ok(rebirthPreview(tiny).ratio < REBIRTH_MIN_RATIO);
  assert.equal(canRebirth(tiny), false);
  assert.equal(startRebirth(tiny), tiny);
});

test('Rebirth : remet kg et améliorations de saison à zéro, garde le reste, ajoute les trophées', () => {
  const s = played();
  const next = startRebirth(s);
  assert.equal(next.kg, 0);
  assert.equal(next.seasonKg, 0);
  assert.equal(next.trophies, 20);
  assert.equal(next.rebirths, 1);
  UPGRADES.forEach((u) => assert.equal(next.levels[u.id], u.permanent ? s.levels[u.id] : 0, u.id));
  assert.equal(next.totalKg, s.totalKg);
  assert.equal(next.stage, 3);
  assert.equal(next.records, 2);
  assert.equal(next.rivals, 6);
  assert.equal(s.kg, 5e9, 'l\'ancien état n\'est pas modifié');
});

test('rebirths successifs : le nombre de trophées ne baisse jamais et chaque Rebirth demande de nouveaux kg', () => {
  const once = startRebirth(played());
  assert.equal(canRebirth(once), false);
  const more = { ...once, totalKg: once.totalKg * 1000 };
  assert.equal(canRebirth(more), true);
  assert.ok(startRebirth(more).trophies > once.trophies);
});
