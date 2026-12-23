// Relecture des retours de la bêta : annuler un déplacement en se tenant à la place de la machine, un banc d'une partie d'avant qui reste où il est, une
// pose qui tombe sur un client ou en travers de son chemin, le repère de la réserve, et la touche F qui répond après l'heure qui a défilé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, scene, etatApresQ03, clubEquipe } from './helpers.mjs';

const DT = 1 / 60;
const machine = (id, def, x, z, rot) => ({ id, def, x, z, rot, stored: false, serviceable: true, level: 1, wear: 0, dirt: 0, status: 'ok' });
const partie = async (items) => { const g = await etatApresQ03(); g.state.items = items.map(([def, x, z, rot], i) => machine(`m${i}`, def, x, z, rot)); return g; };
async function enMain(g, id) {
  const { createPlaceControl } = await S('ui/placectl.js'); const p = createPlaceControl({ game: g, renderer: { setGhost() {} }, hud: { setPlacement() {} } });
  const it = g.state.items.find((i) => i.id === id); p.start({ itemId: id, def: it.def, rot: it.rot }); return p;
}
const dedans = (p, b, r = 0.29) => { const dx = p.x - Math.min(Math.max(p.x, b.x0), b.x1); const dz = p.z - Math.min(Math.max(p.z, b.z0), b.z1); return Math.hypot(dx, dz) < r; };
const SENS = Object.freeze([[1, 0], [-1, 0], [0, 1], [0, -1]]);

// Dos à chaque mur de la salle, et au mur de la réserve.
const murs = (d) => [['fond', 5, 10 - d / 2, 2], ['droite', 12 - d / 2, 5, 1], ['gauche', d / 2, 6.6, 3], ['facade', 10, d / 2, 0], ['reserve', 1.2, 4.3 + d / 2, 0]];
test('annuler un déplacement debout à la place de la machine : le joueur fait un pas de côté, reste dans la salle, et marche dans les quatre sens', async () => {
  const { DEFS } = await S('data/catalog.js'); let cas = 0;
  for (const def of ['bench', 'treadmill', 'lat_pulldown', 'dumbbell_rack']) for (const [mur, x, z, rot] of murs(DEFS[def].d)) for (const [ox, oz] of [[0, 0], [0.4, 0.2], [-0.4, -0.2]]) {
    const g = await partie([[def, x, z, rot]]); const avant = g.serialize(); const nom = `${def}, ${mur}, ${ox}`; const p = await enMain(g, 'm0');
    const ici = g.stepPlayer({ x: x + ox, z: z + oz }, { x: 0, z: 1e-6 }); assert.equal(g.standClear(ici, 'm0'), null, `${nom} : en main, rien ne gêne`); p.cancel(); assert.equal(g.serialize(), avant);
    const la = g.standClear(ici, 'm0'); assert.ok(la, `${nom} : il est déplacé`); assert.equal(g.roomAt(la), null, `${nom} : pas derrière le mur`); assert.ok(Math.hypot(la.x - ici.x, la.z - ici.z) < 2.6, nom); assert.equal(g.standClear(la, 'm0'), null);
    assert.ok(g.playerPath(la, g.spawn()), `${nom} : la porte se rejoint`);
    for (const [sx, sz] of SENS) { let q = la; for (let k = 0; k < 40; k += 1) q = g.stepPlayer(q, { x: sx * 0.05, z: sz * 0.05 }); cas += 1; assert.ok(q.x >= 0.29 && q.x <= 11.71 && q.z >= 0.29 && q.z <= 9.71, `${nom} : ${JSON.stringify(q)}`); assert.ok(!g.playerSolids().some((b) => dedans(q, b)), nom); }
  }
  assert.equal(cas, 4 * 5 * 3 * 4);
});
test('collision : un joueur pris dans une machine en ressort du côté libre, jamais dans le mur ni dans la voisine', async () => {
  const g = await partie([['bench', 5, 9.34, 2], ['bench', 6.9, 9.34, 2], ['bench', 3.1, 9.34, 2]]);
  for (const [x, z] of [[5, 9.65], [4.2, 9.8], [5.85, 9.5]]) for (const [sx, sz] of SENS) { const p = g.stepPlayer({ x, z }, { x: sx * 0.02, z: sz * 0.02 }); assert.ok(p.z <= 9.71 && p.x >= 0.29, `${x} ; ${z} → ${JSON.stringify(p)}`); }
});

// Bancs acceptés par le code en ligne (03e08d7), jugé sur un châssis de 1,30 m.
const BANCS = Object.freeze([[5.5, 4, 3], [6, 4, 3], [8, 2, 0], [5.75, 4, 3], [6.25, 2.75, 2]]);
test('partie en ligne : un banc accepté avant reste posé à l’ouverture ; au même endroit, un banc neuf est refusé', async () => {
  const { Game } = await S('game.js');
  for (const [x, z, rot] of BANCS) {
    const g = await partie([['bench', x, z, rot]]); const r = Game.restore(g.serialize()); const nom = `(${x} ; ${z}), rot ${rot}`; assert.deepEqual([...r.relayout.moved, ...r.relayout.stuck], [], nom); assert.deepEqual([r.state.items[0].x, r.state.items[0].z, r.state.items[0].stored], [x, z, false], nom);
    const neuf = r.canPlace('bench', x, z, rot, { ignoreId: 'm0' }); assert.equal(neuf.ok, true, 'repris, il retrouve sa place'); r.state.items = []; assert.ok(['queue', 'door'].includes(r.canPlace('bench', x, z, rot).code), nom);
  }
});
test('partie en ligne : la file reste entière à côté de ce banc, et une autre pose ne peut pas la prendre', async () => {
  const { queueReach, queueSpot, QUEUE_SPOTS } = await S('sim/geometry.js'); const g = await partie([['bench', 6, 4, 3]]); assert.ok(queueReach(g.state.items).every(Boolean));
  const pres = [-0.5, 0, 0.5]; for (let i = 0; i < QUEUE_SPOTS.length; i += 1) { const c = queueSpot(i); const codes = pres.flatMap((dx) => pres.flatMap((dz) => [0, 1, 2, 3].map((rot) => g.canPlace('dumbbell_rack', c.x + dx, c.z + dz, rot).code))); assert.ok(codes.includes('queue'), `place ${i + 1} : ${codes}`); }
});
test('vieille partie : un banc serré contre son voisin, pris en main, se repose à sa place exacte', async () => {
  const g = await partie([['bench', 5, 7, 0], ['dumbbell_rack', 6.25, 7, 0], ['bench', 7.5, 7, 0]]); const avant = g.serialize();
  for (const [id, x] of [['m0', 5], ['m2', 7.5]]) { const p = await enMain(g, id); p.moveTo({ x, z: 7 }); assert.equal(p.frame({ view: 'plan' }).ok, true, 'jamais rouge là d’où elle vient'); p.cancel(); }
  for (const [id, x] of [['m1', 6.25]]) { const p = await enMain(g, id); p.moveTo({ x: x - 0.1, z: 7.1 }); const look = p.frame({ view: 'plan', player: { x: 9, z: 9 } }); assert.deepEqual([look.ok, p.state.x, p.state.z], [true, x, 7], look.message); assert.equal(p.frame({ view: 'plan', player: { x, z: 7 } }).ok, false, 'jamais sur le joueur'); assert.equal(p.commit({ x: 9, z: 9 }).ok, true); }
  assert.deepEqual(JSON.parse(g.serialize()).items, JSON.parse(avant).items);
  const p = await enMain(g, 'm0'); p.moveTo({ x: 9, z: 4 }); p.frame({ view: 'plan' }); assert.deepEqual([p.state.x, p.state.z], [9, 4], 'ailleurs, rien ne la rappelle');
});

test('pose : jamais sur un client ; le refus dit quoi faire, et un couloir de portage passe', async () => {
  const g = await partie([]); g.state.visitors = { v1: { id: 'v1', state: 'choose', x: 6, z: 6 } }; const r = g.canPlace('lat_pulldown', 6, 6, 0); assert.deepEqual([r.ok, r.code], [false, 'person']); assert.match(r.message, /annule et attends/);
  assert.equal(g.canPlace('lat_pulldown', 8, 6, 0).ok, true); assert.equal(g.canPlace('carry_lane', 6, 6, 0).ok, true); g.state.visitors.v1.state = 'gone'; assert.equal(g.canPlace('lat_pulldown', 6, 6, 0).ok, true);
});
test('machine posée en travers du chemin d’un client : il la contourne, sans aucun tirage', async () => {
  const { Game } = await S('game.js'); const { footprint } = await S('sim/geometry.js'); const { DEFS } = await S('data/catalog.js'); const { tick } = await S('sim/day.js');
  const sc = await scene({ items: [['bench', 6, 9, 2], ['lockers', 11.75, 5, 1]], people: [{ id: 'm1', steps: [{ need: 'bench', min: 5, required: true }] }] }); const v = () => Object.values(sc.state.visitors)[0];
  for (let i = 0; i < 400 && !(v()?.state === 'to_station' || v()?.state === 'to_locker'); i += 1) tick(sc.state, 1); const p = v(); while (!p.path?.length) tick(sc.state, 1);
  const but = p.path.at(-1); const milieu = { x: (p.x + but.x) / 2, z: (p.z + but.z) / 2 }; const g = new Game(sc.state); g.state.inventory.push({ uid: 'inv9', def: 'kettlebell_rack', offer: 'x' }); const rng = g.state.rng;
  const pose = [0, 1, 2, 3].map((rot) => ({ uid: 'inv9', x: milieu.x, z: milieu.z, rot })).find((a) => g.canPlace('kettlebell_rack', a.x, a.z, a.rot).ok); assert.ok(pose, 'une pose en plein milieu'); assert.equal(g.place(pose).ok, true); assert.equal(g.state.rng, rng);
  assert.deepEqual([p.path.at(-1).x, p.path.at(-1).z], [but.x, but.z], 'même arrivée'); const b = footprint(DEFS.kettlebell_rack, pose.x, pose.z, pose.rot); const etat = p.state;
  for (let i = 0; i < 200 && p.state === etat; i += 1) { tick(sc.state, 1); assert.ok(!(p.x > b.x0 + 0.05 && p.x < b.x1 - 0.05 && p.z > b.z0 + 0.05 && p.z < b.z1 - 0.05), `dans la machine : ${p.x} ; ${p.z}`); } assert.notEqual(p.state, etat, 'il arrive');
});

// --- L'heure qui défile et la touche F -----------------------------------------------------------------------------------------
async function histoire(g, fn, { plan = false, toDo = () => false } = {}) {
  const { installFakeDocument } = await import('./helpers/fake-dom.mjs'); const env = installFakeDocument(); try {
    const { createStory } = await S('ui/story.js'); const dits = []; const root = document.createElement('div'); const rien = () => {};
    const shell = { hud: { flash: (t) => dits.push(t), announce: rien, setWait: rien, setFast: rien, setTool: rien, markPage: rien, subtitle: rien, refocus: rien }, audio: { play: rien, soften: rien, unlock: rien }, settings: { holdMode: 'hold', keys: { interact: 'KeyE', wait: 'KeyF' } }, keyLabel: (c) => c };
    const story = createStory({ game: g, renderer: { story: { cap: rien, page: rien }, holdNight: rien, clearDrapes: rien, tool: { set: rien } }, shell, still: () => true, input: { drop: rien, resume: rien }, fp: { body: { x: 6, z: 5 }, teleport: rien, turnTo: rien }, start: g.spawn(), isPlan: () => plan, toDo, root, makeNextDay: () => ({ active: false, rising: false, play: rien }) });
    const image = (s, o = {}) => { for (let k = 0; k < Math.round(s / DT) && !story.lull; k += 1) { g.advance(DT); story.frame(DT, { playing: !plan, ...o }); } return story.lull; }; const passe = () => { for (let k = 0; k < 600 && story.lull; k += 1) { g.advance(DT); story.frame(DT, { playing: !plan }); } }; return await fn({ story, image, passe, dits });
  } finally { env.restore(); }
}
test('l’écran ne s’assombrit pas sur qui marche vers quelque chose : trois secondes après l’arrêt, ou huit à se promener ; sous le noir le joueur ne marche pas à l’aveugle', async () => {
  await histoire(await etatApresQ03(), ({ story, image }) => { assert.equal(image(4, { actions: { forward: true } }), false); assert.equal(image(2.8), false); assert.equal(image(0.4), true); assert.equal(Object.values(story.actions({ forward: true })).some(Boolean), false); });
  await histoire(await etatApresQ03(), ({ image }) => { assert.equal(image(7.8, { actions: { forward: true } }), false); assert.equal(image(0.4, { actions: { forward: true } }), true); });
});
test('vue plan, tout est posé : l’heure avance aussi, après neuf secondes ; un écran ou une machine en main l’en empêche', async () => {
  await histoire(await etatApresQ03(), ({ image }) => { assert.equal(image(20, { busy: true }), false); assert.equal(image(8.8), false); assert.equal(image(0.4), true); }, { plan: true });
});
test('après l’heure qui a défilé, la touche F et ×2 disent pourquoi elles attendent, puis F marche quand la journée est assez longue', async () => {
  const g = await clubEquipe({ seed: 3 }); g.devSkipTo(2);
  await histoire(g, ({ story, image, passe, dits }) => {
    assert.equal(image(4), true); passe(); g.state.schedule = []; g.state.visitors = {}; const court = g.heldBack(); if (court) { story.wait('start'); assert.equal(story.waiting, false); assert.match(dits.at(-1), /Quelqu’un arrive/); story.sped(); assert.equal(dits.length, 2); }
    g.spent = 1000; assert.equal(g.heldBack(), false); const n = dits.length; story.sped(); story.wait('start'); assert.equal(story.waiting, true); assert.equal(dits.length, n, 'rien à expliquer');
  });
  const un = await etatApresQ03(); await histoire(un, ({ story, image, passe, dits }) => { image(4); passe(); assert.equal(un.heldBack(), true); assert.equal(un.canWait(), false); story.wait('start'); assert.deepEqual(dits, ['Quelqu’un arrive : encore un instant.']); });
});

test('de partout, le repère montre le carton ou le banc du chariot, jamais le PC ; rien à prendre : la réserve', async () => {
  const { stepTarget, isGoalAim } = await S('fp/guide.js'); const { Game } = await S('game.js'); const { menage } = await import('./helpers.mjs'); const g = Game.fresh({ dev: true }); g.interact('curtain'); g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); menage(g); g.interact('trolley');
  const cible = (pos) => stepTarget(g.state, { plan: g.plan(), pos, parcels: g.parcels() }); const RESERVE = { x: 1.6, z: 2.6 }; const BUREAU = { x: 1.6, z: 1.1 };
  assert.equal(cible(RESERVE).id, 'pc', 'sans son kit, le banc ne se prend pas : il s’achète au PC'); assert.equal(g.buy('bench_kit', 'k').ok, true); assert.deepEqual([cible(RESERVE).id, cible(RESERVE).kind, cible(BUREAU).id, stepTarget(g.state, { plan: g.plan() }).id], ['i1', 'take', 'i1', 'reserve']); assert.ok(isGoalAim(cible(RESERVE), { id: 'i1', kind: 'stored', ready: true }));
  assert.equal(g.place({ itemId: 'i1', x: 3, z: 6, rot: 0 }).ok, true); for (const o of ['lot_force', 'lockers_mod', 'wc_kit']) assert.equal(g.buy(o, o).ok, true, o); const t = cible(RESERVE); assert.deepEqual([t.kind, t.id], ['take', g.parcels()[0].id]); assert.equal(t.label, 'À placer'); assert.ok(t.point.y > 1); assert.ok(isGoalAim(t, { id: g.parcels()[1].id, kind: 'parcel' }), 'n’importe quel carton'); assert.equal(cible(BUREAU).id, t.id);
});
