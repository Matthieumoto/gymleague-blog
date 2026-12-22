// Façade de la première personne : interactAt (portée vérifiée puis délégation), plan, point d'apparition, solides du joueur,
// visée, pose avec la position du joueur, poses des visiteurs pour l'interpolation. Game.interact(id) reste inchangé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, POSE_SOIREE, etatApresQ03, menage } from './helpers.mjs';

const G = async () => (await S('game.js')).Game;
const stand = async (id) => (await S('data/hotspots.js')).HOTSPOTS[id].stand;
const WC_STAND = { x: 1.5, z: 9.45 };

test('Q01 à Q03 avec E en visant : interactAt depuis chaque point d’appui mène à 235 € et à Q04', async () => {
  const Game = await G(); const g = Game.fresh({ seed: 1812, dev: true });
  const ok = (r, m) => assert.equal(r.ok, true, `${m} : ${r.message ?? ''}`);
  ok(g.interactAt('curtain', await stand('curtain')), 'rideau');
  ok(g.interactAt('breaker', await stand('breaker')), 'courant');
  ok(g.answerCall(g.ringing().id, 'equipped'), 'appel'); menage(g);
  ok(g.interactAt('trolley', await stand('trolley')), 'chariot');
  ok(g.buy('bench_kit'), 'kit');
  ok(g.place({ itemId: 'i1', x: 3, z: 5, rot: 0 }), 'banc');
  ok(g.buy('lot_force'), 'lot'); ok(g.buy('lockers_mod'), 'casiers'); ok(g.buy('wc_kit'), 'wc');
  for (const [def, x, z, rot] of POSE_SOIREE) ok(g.place({ uid: g.state.inventory.find((i) => i.def === def).uid, x, z, rot }), `pose ${def}`);
  ok(g.interactAt('water', await stand('water')), 'eau');
  ok(g.interactAt('clean_wc', WC_STAND), 'cuvette'); ok(g.interactAt('clean_sink', WC_STAND), 'lavabo');
  ok(g.paint('#ff6a13', 'Les Forges'), 'peinture');
  ok(g.interactAt('hours', await stand('hours')), 'horaires');
  assert.equal(g.state.cashCents, 23500);
  assert.equal(g.state.quests.active[0], 'Q04');
  assert.ok(g.cashCheck());
});

test('interactAt : trop loin, refusé sans rien changer ; inconnu, refusé', async () => {
  const Game = await G(); const g = Game.fresh({ seed: 1812 });
  const r = g.interactAt('breaker', { x: 9, z: 6 });
  assert.deepEqual([r.ok, r.code], [false, 'too_far']); assert.ok(r.message.length > 5);
  assert.equal(g.state.quests.flags.power, undefined);
  const u = g.interactAt('nimporte', { x: 6, z: 1 });
  assert.equal(u.ok, false);
  assert.equal(g.interactAt('breaker', null).ok, false, 'position absente');
});

test('interactAt : un geste rejoué sur une action déjà faite ne change rien (comme interact)', async () => {
  const Game = await G(); const g = Game.fresh({ seed: 1812 });
  assert.equal(g.interactAt('breaker', await stand('breaker')).ok, true);
  const again = g.interactAt('breaker', await stand('breaker'));
  assert.equal(again.ok, true); assert.equal(again.noop, true);
});

test('interactAt : PC et comptoir ouvrent un lieu ; machine et client ouvrent une fiche', async () => {
  const g = await etatApresQ03();
  const geo = await S('sim/geometry.js');
  const pcStand = geo.PLAYER_ACCESS.find((a) => a.id === 'pc');
  assert.deepEqual(g.interactAt('pc', pcStand), { ok: true, message: '', open: 'pc' });
  // J1b (D4) : on ne sert que depuis l'arrière du comptoir ; côté salle, le comptoir répond « wrong_side ».
  assert.deepEqual(g.interactAt('counter', { x: 4.6, z: 2.4 }), { ok: false, code: 'wrong_side', message: 'Passe derrière le comptoir pour servir.' });
  assert.deepEqual(g.interactAt('counter', { x: 2.75, z: 2.4 }).open, 'counter', 'côté personnel');
  assert.deepEqual(g.interactAt('i1', { x: 3, z: 6.4 }), { ok: true, message: '', open: 'item', id: 'i1' });
  assert.equal(g.interactAt('pc', { x: 9, z: 8 }).code, 'too_far');
  g.state.visitors.v900 = { id: 'v900', personId: 'nora', x: 6, z: 3, state: 'approach' };
  assert.deepEqual(g.interactAt('v900', { x: 6, z: 1.5 }), { ok: true, message: '', open: 'person', id: 'v900' });
  assert.equal(g.interactAt('v900', { x: 6, z: 8 }).code, 'too_far');
});

test('plan, point d’apparition et solides : la façade renvoie les exports du plan, sans copie', async () => {
  const Game = await G(); const g = Game.fresh();
  const geo = await S('sim/geometry.js'); const pl = await S('sim/player.js');
  const plan = g.plan();
  assert.equal(plan.walls, geo.WALLS); assert.equal(plan.rooms, geo.ROOMS); assert.equal(plan.furniture, geo.FURNITURE);
  assert.equal(plan.openings, geo.OPENINGS); assert.equal(plan.counter, geo.COUNTER); assert.equal(plan.pc, geo.PC);
  assert.equal(plan.room, geo.ROOM); assert.equal(plan.door, geo.DOOR); assert.equal(plan.spawn, geo.PLAYER_SPAWN);
  assert.equal(plan.player, pl.PLAYER);
  assert.equal(g.spawn(), geo.PLAYER_SPAWN);
  assert.equal(g.playerSolids(), pl.playerSolids(g.state.items));
  const p = g.stepPlayer({ x: 6, z: 1 }, { x: 0, z: -3 });
  assert.ok(Math.abs(p.z - pl.PLAYER.radius) < 1e-9);
});

test('aim : la cible visée par la façade est celle de reach.js', async () => {
  const Game = await G(); const g = Game.fresh();
  const s = await stand('breaker'); const { HOTSPOTS } = await S('data/hotspots.js');
  const eye = { x: s.x, y: 1.65, z: s.z }; const b = HOTSPOTS.breaker;
  const d = Math.hypot(b.x - eye.x, b.y - eye.y, b.z - eye.z);
  const hit = g.aim(eye, { x: (b.x - eye.x) / d, y: (b.y - eye.y) / d, z: (b.z - eye.z) / d });
  assert.equal(hit.id, 'breaker');
});

test('place / canPlace : la position du joueur, facultative, empêche de poser sur lui', async () => {
  const g = await etatApresQ03();
  assert.ok(g.buy('bench_2').ok);
  const uid = g.state.inventory.find((i) => i.def === 'bench').uid;
  assert.equal(g.canPlace('bench', 9.5, 2, 0, { player: { x: 9.5, z: 2 } }).code, 'player');
  assert.equal(g.canPlace('bench', 9.5, 2, 0).ok, true);
  const r = g.place({ uid, x: 9.5, z: 2, rot: 0, player: { x: 9.5, z: 2 } });
  assert.equal(r.ok, false); assert.ok(g.state.inventory.some((i) => i.uid === uid), 'toujours en stock');
  assert.equal(g.place({ uid, x: 9.5, z: 2, rot: 0, player: { x: 6, z: 1 } }).ok, true);
  const moved = g.state.items.find((i) => i.def === 'bench' && i.id !== 'i1');
  assert.equal(g.place({ itemId: moved.id, x: 9.5, z: 2.25, rot: 0, player: { x: 9.5, z: 2.3 } }).code, 'player', 'déplacer sur le joueur : refusé aussi');
});

test('visitorPoses et interpolation : position du pas précédent et cap, hors sauvegarde', async () => {
  const g = await etatApresQ03();
  for (let i = 0; i < 6 * 60 * 14 && Object.keys(g.state.visitors).length === 0; i += 1) g.advance(1 / 6);
  for (let i = 0; i < 12; i += 1) g.advance(1 / 6);
  const poses = g.visitorPoses();
  assert.ok(poses.length > 0, 'un visiteur est arrivé');
  const v = poses[0];
  for (const k of ['id', 'personId', 'name', 'state', 'x', 'z', 'px', 'pz', 'heading']) assert.ok(k in v, k);
  assert.ok(Number.isFinite(v.px) && Number.isFinite(v.heading));
  assert.ok(v.heading > -Math.PI - 1e-9 && v.heading <= Math.PI + 1e-9);
  const f = g.interpolation(); assert.ok(f >= 0 && f < 1);
  const saved = JSON.parse(g.serialize());
  const raw = saved.visitors[v.id];
  assert.ok(raw && !('px' in raw) && !('heading' in raw), 'rien de nouveau dans la sauvegarde');
});

test('interactAt : la portée d’un client se mesure à sa position affichée (assis sur la machine), comme la visée', async () => {
  const g = await etatApresQ03();
  g.state.visitors.v900 = { id: 'v900', personId: 'nora', x: 6, z: 6, state: 'use' };   // simulation : au point d'accès de la machine
  const shown = [{ id: 'v900', x: 6, z: 4.6 }];                                         // rendu : assis 1,4 m plus loin, côté joueur
  const eye = { x: 6, z: 2.7 };
  assert.equal(g.interactAt('v900', eye).code, 'too_far', 'sans positions affichées : repli sur la simulation');
  assert.deepEqual(g.interactAt('v900', eye, { persons: shown }), { ok: true, message: '', open: 'person', id: 'v900' });
  assert.equal(g.interactAt('v900', { x: 6, z: 1 }, { persons: shown }).code, 'too_far', 'trop loin de la position affichée aussi');
  assert.equal(g.interactAt('ghost', eye, { persons: [{ id: 'ghost', x: 6, z: 3 }] }).code, 'unknown', 'un client absent de la simulation n’est pas visable');
  assert.equal(g.interactAt('v900', eye, { persons: [{ id: 'v900', x: Number.NaN, z: 3 }] }).code, 'too_far', 'position illisible : repli sur la simulation');
});

test('interactAt : une action déjà faite, ou sans point visable, n’est jamais exécutée de loin', async () => {
  const Game = await G(); const g = Game.fresh({ seed: 1812 });
  assert.equal(g.interactAt('curtain', await stand('curtain')).ok, true);
  const far = g.interactAt('curtain', { x: 11, z: 9 });
  assert.deepEqual([far.ok, far.code], [false, 'too_far'], 'rejeu depuis l’autre bout de la salle : refusé');
  assert.equal(g.interactAt('curtain', await stand('curtain')).noop, true, 'rejeu à portée : sans effet, comme interact');
  const noWc = g.interactAt('clean_wc', { x: 6, z: 1 });
  assert.deepEqual([noWc.ok, noWc.code], [false, 'unknown'], 'cabine WC absente : rien à viser');
});
