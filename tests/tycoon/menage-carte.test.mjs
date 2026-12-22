// J3a : la carte de mission dit ce qui reste à nettoyer, sans compte à rebours ni reproche (fp/stepnow.js, textes dans data/steps.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

async function salle() { const { Game } = await S('game.js'); const { stepNow } = await S('fp/stepnow.js'); const { stepText } = await S('fp/steps.js'); const g = Game.fresh({ dev: true, preview: 'salle' }); return { g, carte: () => { const t = stepText(g.objective(), { spec: stepNow(g.state)?.spec }); return { ...t, detail: t.detail.replaceAll('\u00a0', ' ') }; }, fini: (...ids) => ids.forEach((id) => g.cleanZone(id, 100)) }; }

test('draps : le texte complet d’abord, puis ce qui reste, par son nom', async () => {
  const { carte, fini } = await salle(); assert.equal(carte().detail, 'Le comptoir, le miroir et la borne.');
  fini('sheet_counter'); assert.deepEqual([carte().title, carte().detail], ['Retire les draps', 'Reste : le miroir et la borne.']); fini('sheet_mirror'); assert.equal(carte().detail, 'Reste : la borne.');
});

test('salle : ce qui reste, compté par genre ; un genre fini disparaît ; accords justes', async () => {
  const { carte, fini } = await salle(); fini('sheet_counter', 'sheet_mirror', 'sheet_kiosk'); assert.deepEqual([carte().title, carte().detail], ['Rends la salle propre', 'Le sol, la vitrine et les toiles d’araignée.']);
  fini('floor_desk'); assert.equal(carte().detail, 'Reste : 3 sols, 2 vitres et 6 toiles d’araignée.'); fini('glass_left', 'web_1', 'web_2', 'web_3', 'web_4', 'web_5'); assert.equal(carte().detail, 'Reste : 3 sols, 1 vitre et 1 toile d’araignée.');
  fini('floor_left', 'floor_right', 'glass_right'); assert.equal(carte().detail, 'Reste : 1 sol et 1 toile d’araignée.'); fini('web_6'); assert.equal(carte().detail, 'Reste : 1 sol.');
});

test('un pourcentage partiel ne change pas la carte ; les autres étapes gardent leur texte écrit', async () => {
  const { g, carte, fini } = await salle(); const { STEPS } = await S('data/steps.js'); const { stepNow } = await S('fp/stepnow.js'); fini('sheet_counter', 'sheet_mirror', 'sheet_kiosk'); g.cleanZone('floor_left', 60); assert.equal(carte().detail, STEPS.Q01.room.detail);
  const { Game } = await S('game.js'); const neuf = Game.fresh({ dev: true }); assert.equal(stepNow(neuf.state).spec, STEPS.Q01.curtain);
});
