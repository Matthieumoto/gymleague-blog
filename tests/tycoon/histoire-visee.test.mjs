// Carnet, bonnet du lendemain et PC sans courant (contrat docs/jeux/J3B-HISTOIRE.md, H22, H24, H36) : ce que la touche E vise et ce qu'elle répond.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, menage } from './helpers.mjs';

const EYE = 1.65; const DEG = Math.PI / 180; const STEP = 0.1 * DEG;
const WAKE = Object.freeze({ x: 6, z: 2.4 });      // pose du lendemain : face à la porte (cap π), le regard descend jusqu'à −0,66
const GAZE = -0.66; const PITCH_MARGIN = 9; const YAW_MARGIN = 12;
const OFFICE_PLACES = Object.freeze([[0.625, 0.625], [1.625, 1.125], [1.7, 0.5], [0.35, 1.08], [1.15, 0.6]]);
const POWER_OFF = 'L’écran reste noir : il n’y a pas de courant.';

async function lendemain() { const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); g.interact('curtain'); g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); menage(g); return g; }
const eyeAt = ({ x, z }) => ({ x, y: EYE, z });
const toward = (p, q) => { const d = [q.x - p.x, q.y - p.y, q.z - p.z]; const n = Math.hypot(...d); return { x: d[0] / n, y: d[1] / n, z: d[2] / n }; };
async function look(g, yaw, pitch, from = WAKE) { const { viewDir } = await S('sim/reach.js'); return g.aim(eyeAt(from), viewDir(yaw, pitch))?.id ?? null; }
// Étendue (degrés) où la visée touche id, en tournant autour de la pose du lendemain.
async function spread(g, id, dirOf) { let n = 0; for (let a = -20 * DEG; a <= 20 * DEG; a += STEP) if (await look(g, ...dirOf(a)) === id) n += 1; return (n * STEP) / DEG; }

test('carnet : posé sur la table, à gauche du clavier, visé et ouvert depuis cinq places du bureau, dès le premier soir', async () => {
  const { Game } = await S('game.js'); const { NOTEBOOK, FURNITURE, PC, ROOMS } = await S('sim/plan.js'); const { circleHitsBox } = await S('sim/geometry.js'); const g = Game.fresh();
  const desk = FURNITURE.find((f) => f.id === 'desk'); assert.ok(NOTEBOOK.x0 >= desk.x0 && NOTEBOOK.z0 >= desk.z0 && NOTEBOOK.z1 <= desk.z1 && NOTEBOOK.y0 === desk.y1 && NOTEBOOK.x1 < PC.x0);
  const center = { x: (NOTEBOOK.x0 + NOTEBOOK.x1) / 2, y: (NOTEBOOK.y0 + NOTEBOOK.y1) / 2, z: (NOTEBOOK.z0 + NOTEBOOK.z1) / 2 }; const office = ROOMS.find((r) => r.id === 'office');
  for (const [x, z] of OFFICE_PLACES) {
    assert.ok(x > office.x0 && x < office.x1 && z > office.z0 && z < office.z1); assert.equal(g.playerSolids().some((b) => circleHitsBox({ x, z }, 0.3, b)), false, `place libre ${x} ${z}`);
    const t = g.aim(eyeAt({ x, z }), toward(eyeAt({ x, z }), center)); assert.equal(t?.id, 'notebook', `depuis ${x} ${z}`); assert.deepEqual(g.interactAt('notebook', { x, z }), { ok: true, message: '', open: 'notebook' });
  }
  assert.equal(g.interactAt('notebook', { x: 6, z: 3 }).code, 'too_far');
});

test('bonnet : visé depuis la pose du lendemain sans bouger, avec sa marge, puis plus rien une fois ramassé', async () => {
  const g = await lendemain(); assert.equal(await look(g, Math.PI, GAZE), 'cap');
  assert.ok(await spread(g, 'cap', (a) => [Math.PI, GAZE + a]) >= PITCH_MARGIN, 'hauteur'); assert.ok(await spread(g, 'cap', (a) => [Math.PI + a, GAZE]) >= YAW_MARGIN, 'largeur');
  assert.deepEqual(g.interactAt('cap', WAKE), { ok: true, message: '', open: 'cap' }); assert.equal(g.capShown(), true, 'le viser ne le ramasse pas');
  const saved = g.serialize(); assert.deepEqual(g.pickUpCap(), { ok: true }); assert.deepEqual([g.capTaken, g.capShown()], [true, false]); assert.equal(g.serialize(), saved, 'mémoire seule, aucun évènement');
  assert.equal(await look(g, Math.PI, GAZE), null); assert.equal(g.interactAt('cap', WAKE).code, 'unknown'); assert.deepEqual(g.pickUpCap(), { ok: false }, 'une seule fois');
});

test('bonnet : ni la nuit, ni le premier soir ; il peut reparaître après un rechargement', async () => {
  const { Game } = await S('game.js'); for (const g of [Game.fresh(), await etatApresQ03()]) { assert.equal(await look(g, Math.PI, GAZE), null); assert.deepEqual(g.pickUpCap(), { ok: false }); }
  const g = await lendemain(); g.pickUpCap(); const r = Game.restore(g.serialize()); assert.equal(await look(r, Math.PI, GAZE), 'cap');
});

test('PC sans courant : la touche E et la vue plan reçoivent la même réponse, puis l’écran s’ouvre', async () => {
  const { Game } = await S('game.js'); const g = Game.fresh(); const seat = { x: 1.625, z: 1.125 }; const off = { ok: false, code: 'no_power', message: POWER_OFF };
  assert.deepEqual(g.pcAccess(), off); assert.deepEqual(g.interactAt('pc', seat), off);
  g.interact('breaker'); for (const r of [g.pcAccess(), g.interactAt('pc', seat)]) assert.deepEqual(r, { ok: true, message: '', open: 'pc' });
});

test('invites : « Lire le carnet », « Ramasser ton bonnet »', async () => {
  const { promptFor } = await S('fp/prompts.js'); const g = await lendemain(); const { findTarget } = await S('sim/reach.js');
  assert.deepEqual(['notebook', 'cap'].map((id) => promptFor(findTarget(g.state, id))), [{ text: 'Lire le carnet' }, { text: 'Ramasser ton bonnet' }]);
});
