// J3a, missions : deux étapes à la fin de Q01 (« sheets », « room »), jugées sur l'état ; parties d'avant ; flèches vers la zone la plus proche.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, menage } from './helpers.mjs';

const G = () => S('fp/guide.js');
const DRAPS = Object.freeze(['sheet_counter', 'sheet_mirror', 'sheet_kiosk']);
async function partie(restore = null) { const { Game } = await S('game.js'); return restore ? Game.restore(restore, { dev: true }) : Game.fresh({ dev: true }); }
async function apresAppel(g) { const x = g ?? await partie(); x.interact('curtain'); x.interact('breaker'); assert.equal(x.answerCall(x.ringing().id, 'equipped').ok, true); return x; }
const etape = (g) => { const o = g.objective(); return `${o.quest}/${o.step}`; };
const fini = (g, id) => assert.equal(g.cleanZone(id, 100).done, true, id);

test('Q01 : cinq étapes, le ménage après l’appel, puis le banc ; les identifiants d’avant ne changent pas', async () => {
  const { QUESTS } = await S('sim/quests.js'); assert.deepEqual(QUESTS[0].steps.map((s) => s.id), ['curtain', 'breaker', 'call', 'sheets', 'room']);
  assert.deepEqual(QUESTS.slice(1).map((q) => q.steps.length), [3, 8, 1, 2, 3, 3, 2]);
  const g = await apresAppel(); assert.deepEqual([etape(g), g.objective().index, g.objective().count, g.state.objective], ['Q01/sheets', 4, 5, 'Retire les draps : le comptoir, le miroir et la borne.']);
  for (const id of DRAPS) { assert.equal(etape(g), 'Q01/sheets'); fini(g, id); } assert.equal(etape(g), 'Q01/room'); assert.equal(g.state.objective, 'Rends la salle propre : le sol, la vitrine et les toiles d’araignée.');
  g.cleanZone('floor_left', 96); assert.equal(etape(g), 'Q01/room'); menage(g); assert.equal(etape(g), 'Q02/chassis'); assert.equal(g.state.quests.flags.tutorialShop, 'bench_kit');
});

test('l’étape juge l’état, pas un clic : ménage fait avant l’appel, tout est reconnu d’un coup', async () => {
  const g = await partie(); for (const id of ['web_4', ...DRAPS]) fini(g, id); assert.equal(etape(g), 'Q01/curtain');
  await apresAppel(g); assert.equal(etape(g), 'Q01/room', 'draps déjà retirés'); const h = await apresAppel(menage(await partie())); assert.equal(etape(h), 'Q02/chassis');
});

test('partie d’avant (renov null) : les deux étapes passent toutes seules, en cours de Q01 comme plus loin', async () => {
  const g = await partie(); g.state.renov = null; g.interact('curtain'); g.interact('breaker'); const b = await partie(g.serialize()); assert.equal(etape(b), 'Q01/call');
  b.answerCall(b.ringing().id, 'equipped'); assert.equal(etape(b), 'Q02/chassis'); assert.deepEqual([b.renov().active, b.photoReady()], [false, false]);
  const v1 = { ...JSON.parse(g.serialize()), v: 1 }; delete v1.renov; v1.quests = { ...v1.quests, step: { Q01: 2 } }; const c = await partie(v1);
  assert.deepEqual([c.state.renov, etape(c)], [null, 'Q01/call']); c.answerCall(c.ringing().id, 'equipped'); assert.equal(etape(c), 'Q02/chassis');
});

test('partie rechargée en plein ménage : même étape, mêmes pourcentages', async () => {
  const g = await apresAppel(); for (const id of DRAPS) fini(g, id); g.cleanZone('floor_entry', 42); const b = await partie(g.serialize());
  assert.deepEqual([etape(b), b.renov().left, b.renov().zones.find((z) => z.id === 'floor_entry').percent], ['Q01/room', 12, 42]);
});

test('flèches : la zone la plus proche du joueur, dans le genre demandé, avec son étiquette', async () => {
  const { stepTarget } = await G(); const { ZONE_BY_ID } = await S('data/renov.js'); const g = await apresAppel(); const plan = g.plan(); const vers = (pos, keep) => stepTarget(g.state, { plan, pos, keep });
  const pres = vers({ x: 4.6, z: 2.4 }); assert.deepEqual([pres.id, pres.kind, pres.label, pres.icon, pres.area], ['sheet_counter', 'renov', 'Drap', 'cloth', null]); assert.deepEqual({ ...pres.stand }, { x: 4.75, z: 2.2 });
  assert.equal(vers({ x: 7.6, z: 8 }).id, 'sheet_mirror'); assert.equal(stepTarget(g.state, { plan }).id, 'sheet_kiosk', 'sans position : depuis l’entrée');
  for (const id of DRAPS) fini(g, id);
  const attendu = { web_1: ['Toile d’araignée', 'spray'], glass_right: ['Vitre', 'cloth'], floor_right: ['Sol', 'spray'] };
  for (const [id, [label, icon]] of Object.entries(attendu)) { const t = vers(ZONE_BY_ID[id].stand); assert.deepEqual([t.id, t.label, t.icon, t.kind], [id, label, icon, 'renov']); assert.ok(['x', 'y', 'z'].every((k) => Number.isFinite(t.point[k]))); }
  menage(g); assert.equal(stepTarget(g.state, { plan }).id, 'trolley');
});

test('flèches : la zone montrée est gardée tant qu’aucune autre n’est plus proche de 2 m', async () => {
  const { stepTarget, GUIDE } = await G(); assert.equal(GUIDE.keep, 2); const g = await apresAppel(); const plan = g.plan(); const vers = (pos, keep) => stepTarget(g.state, { plan, pos, keep });
  const entre = { x: 6.4, z: 2.05 }; assert.equal(vers(entre).id, 'sheet_kiosk'); const gardee = vers(entre, { id: 'sheet_counter' }); assert.equal(gardee.id, 'sheet_counter', 'à 50 cm près, on garde');
  assert.equal(vers({ x: 9, z: 2 }, gardee).id, 'sheet_kiosk', 'bien plus loin : on change'); fini(g, 'sheet_counter'); assert.equal(vers(entre, gardee).id, 'sheet_kiosk', 'faite : on change');
});

test('flèches : dans le sol à balayer, on est arrivé ; ailleurs, non', async () => {
  const { stepTarget, zoneReached } = await G(); const g = await apresAppel(); for (const id of DRAPS) fini(g, id); const plan = g.plan(); const t = stepTarget(g.state, { plan, pos: { x: 8.9, z: 6.8 } });
  assert.equal(t.id, 'floor_right'); assert.deepEqual([zoneReached(t, { x: 7, z: 9 }), zoneReached(t, { x: 5, z: 7 })], [true, false]);
  assert.equal(zoneReached(stepTarget(g.state, { plan, pos: { x: 10.65, z: 8.65 } }), { x: 10.65, z: 8.65 }), false, 'une toile n’est pas au sol'); assert.equal(zoneReached(null, { x: 1, z: 1 }), false);
});

test('touche orange : tout drap à l’étape des draps, toute zone ensuite ; le reste comme avant', async () => {
  const { stepTarget, isGoalAim } = await G(); const g = await apresAppel(); const plan = g.plan(); const zone = (id) => ({ id, kind: 'renov' }); const drap = stepTarget(g.state, { plan });
  assert.deepEqual([isGoalAim(drap, zone('sheet_mirror')), isGoalAim(drap, zone('floor_left')), isGoalAim(drap, { id: 'counter', kind: 'counter' }), isGoalAim(drap, null)], [true, false, false, false]);
  for (const id of DRAPS) fini(g, id); const sol = stepTarget(g.state, { plan }); assert.deepEqual([isGoalAim(sol, zone('web_6')), isGoalAim(sol, zone('glass_left')), isGoalAim(sol, { id: 'pc', kind: 'pc' })], [true, true, false]);
  assert.deepEqual([isGoalAim({ id: 'counter', kind: 'counter' }, { id: 'v1', kind: 'person' }, ['v1']), isGoalAim({ id: 'counter', kind: 'counter' }, { id: 'v2', kind: 'person' }, ['v1']), isGoalAim(null, zone('web_1'))], [true, false, false]);
});

test('en suivant les flèches, tout le ménage se fait : chaque cible se joint, se vise et s’ouvre', async () => {
  const { stepTarget } = await G(); const g = await apresAppel(); const plan = g.plan(); let pos = { x: 1.6, z: 1.1 }; let keep = null; const vues = [];
  while (etape(g).startsWith('Q01')) {
    const t = stepTarget(g.state, { plan, pos, keep }); assert.ok(t && vues.length < 15, 'une cible à chaque pas'); const chemin = g.playerPath(pos, t.stand); assert.ok(chemin, `${t.id} : chemin`); vues.push(t.id);
    pos = t.stand; const eye = { x: pos.x, y: 1.65, z: pos.z }; const a = g.aim(eye, { x: t.point.x - eye.x, y: t.point.y - eye.y, z: t.point.z - eye.z }); assert.equal(a?.id, t.id, `${t.id} : la balise est ce qu’on vise`);
    assert.equal(g.interactAt(t.id, pos).open, 'renov'); fini(g, t.id); keep = t;
  }
  assert.equal(new Set(vues).size, 15); assert.deepEqual([...vues.slice(0, 3)].sort(), [...DRAPS].sort(), 'les draps d’abord');
});
