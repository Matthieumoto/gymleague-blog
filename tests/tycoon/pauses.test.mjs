// Boire, se doucher, se changer dans un vrai vestiaire (sim/breaks.js) : ce que font les clients, sans tirage, sans rien prendre à leur séance.
import test from 'node:test'; import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs'; import { allege, refus, suite } from './helpers/allegee.mjs';
const [B, { changingRoom, drawOf, kindOf }, day, { createScout }, { loadState, moveBlock }, { firstSpot }, { DRAW }, { DEFS }, { STATE_LABEL }, { breakSpot }, { cabinTrouble }] = await Promise.all(['sim/breaks.js', 'sim/rooms.js', 'sim/day.js', 'sim/rush.js', 'sim/state.js', 'sim/goals.js', 'data/terrain.js', 'data/catalog.js', 'ui/whocard.js', 'fp/stance.js', 'sim/cabins.js'].map(S));
const net = (s) => { const { pendingEvents: _, ...reste } = s; return JSON.parse(JSON.stringify(reste)); };
const crediter = (s, cents) => { s.cashCents += cents; s.ledger.push({ id: `subscription:essai:p${s.ledger.length}`, type: 'resale', ref: 'essai', period: null, day: s.day, t: 0, cents, note: '' }); };
async function club({ seed = 5, eau = false, vestiaire = false } = {}) {
  const g = await clubEquipe({ seed }); g.devSkipTo(9); const s = g.state; s.quests.done.Q08 ??= 9; s.flags.catalogOpen = true; crediter(s, 500000); let n = 0;
  const poser = (offre, at = null) => { assert.ok(g.buy(offre, `c${n += 1}`).ok, offre); const { uid, def } = s.inventory.at(-1); const p = at ?? firstSpot(s, def); const r = g.place({ uid, ...p }); assert.ok(r.ok, `${offre} : ${r.message}`); };
  if (eau) poser('water_fountain_buy'); if (vestiaire) { assert.ok(g.buyParcel('d1', 'd1').ok); assert.ok(g.walls.setRoom({ x0: 16, z0: 0, x1: 21, z1: 5 }).ok); const contre = (def, x, z) => [0, 1, 2, 3].map((rot) => ({ x, z, rot })).find((p) => g.canPlace(def, p.x, p.z, p.rot).ok); poser('lockers_mod', contre('lockers', 19.5, 4.6)); poser('shower_buy', contre('shower', 17, 4.4)); }
  return g;
}
// Une soirée vue pas à pas : chaque visite, ses états, sa chronologie.
function soirees(g, jours) { const vus = new Map(); const etats = []; g.devSkipTo(g.state.day + jours, { onSync: (s, m) => { if (m === 'pas') for (const v of Object.values(s.visitors)) { if (!vus.has(v.id)) vus.set(v.id, { v, etats: new Set() }); vus.get(v.id).etats.add(v.state); etats.push([v.state, v.stationId]); } } }); return { vus: [...vus.values()], etats }; }

test('fontaine : des clients vont y boire, une fois au plus par visite, l’un après l’autre', async () => {
  const g = await club({ eau: true }); let ensemble = 0; const fontaine = g.state.items.find((i) => i.def === 'water_fountain').id; const vus = new Map();
  g.devSkipTo(g.state.day + 4, { onSync: (s, m) => { if (m !== 'pas') return; const la = Object.values(s.visitors).filter((v) => v.stationId === fontaine); ensemble = Math.max(ensemble, la.length); for (const v of la) { assert.ok(['to_water', 'drinking'].includes(v.state)); vus.set(v.id, v.timeline); } } });
  assert.ok(vus.size >= 10, `${vus.size} personnes en quatre soirs`); assert.equal(ensemble, 1); for (const t of vus.values()) assert.ok(t.filter((e) => e.ev === 'water').length <= 1);
});
test('sans fontaine ni vestiaire fermé : aucun état nouveau', async () => { const { etats } = soirees(await club(), 3); assert.ok(etats.length > 0); assert.ok(etats.every(([e]) => !B.ON_BREAK.includes(e))); });
test('vestiaire : on s’y change, on s’y douche avant de repartir, et le service monte de 0,1 au plus', async () => {
  const g = await club({ vestiaire: true }); const s = g.state; const room = changingRoom(s); assert.ok(room.shower); const lk = s.items.find((i) => i.def === 'lockers' && i.x > 12).id; assert.ok(room.ids.has(lk)); assert.equal(B.lockerFor(s).id, lk, 'le vestiaire d’abord');
  const { vus } = soirees(g, 4); const douches = vus.filter((x) => x.v.timeline?.some((e) => e.ev === 'shower')); assert.ok(douches.length >= 10, `${douches.length} douches`);
  for (const { v } of douches) { assert.ok(v.service <= 1); const t = v.timeline.map((e) => e.ev); assert.ok(t.indexOf('shower') > t.indexOf('end'), 'après un exercice'); assert.equal(t.filter((e) => e === 'shower').length, 1); assert.ok(v.steps.every((p) => p.status !== 'todo')); }
  const v = { lockerId: lk, service: 0.8 }; B.changedInRoom(s, v); assert.ok(Math.abs(v.service - 0.85) < 1e-9); const w = { lockerId: lk, service: 0.99 }; B.changedInRoom(s, w); assert.equal(w.service, 1); const x = { lockerId: 'ailleurs', service: 0.8 }; B.changedInRoom(s, x); assert.equal(x.service, 0.8);
});
test('un mur ouvert, une douche rangée : plus de vestiaire, plus de douche', async () => {
  const g = await club({ vestiaire: true }); const s = g.state; assert.equal(drawOf(s).rooms, DRAW.room + DRAW.shower); const libre = s.terrain.murs.find((m) => m[0] === 1 && g.walls.at(m)); const bloc = s.terrain; s.terrain = { ...bloc, murs: bloc.murs.filter((m) => m !== libre) }; assert.equal(changingRoom(s), null); assert.equal(drawOf(s).rooms, 0); s.terrain = bloc;
  s.items = s.items.map((i) => (i.def === 'shower' ? { ...i, stored: true } : i)); assert.equal(changingRoom(s), null, 'des casiers seuls ne font pas un vestiaire'); assert.equal(kindOf(['lockers', 'shower']), 'changing'); assert.equal(kindOf(['shower']), 'room');
});
test('pas le temps, pas de pause : la séance et l’heure du départ passent avant', async () => {
  const g = await club({ eau: true }); const s = g.state; const f = s.items.find((i) => i.def === 'water_fountain'); const fait = { status: 'done', need: 'bench', min: 10 }; const v = (extra) => ({ id: 'vx', x: 6, z: 3, state: 'choose', timeline: [], steps: [fait], leaveBy: s.t + 3600, service: 0.8, stationId: null, ...extra });
  assert.equal(B.goDrink(s, v({ steps: [{ ...fait, status: 'todo' }] })), false, 'pas encore entraîné'); assert.equal(B.goDrink(s, v({ timeline: [{ ev: 'water' }] })), false); assert.equal(B.goDrink(s, v({ leaveBy: s.t + 170 })), false); assert.equal(B.goDrink(s, v({ steps: [fait, { ...fait, status: 'todo', min: 60 }] })), false); assert.equal(B.goDrink(s, v({ decision: 'wait' })), false);
  const deux = { ...fait, status: 'todo', min: 25 }; assert.equal(B.goDrink(s, v({ steps: [fait, deux] })), true); assert.equal(B.goDrink(s, v({ steps: [fait, deux, { ...deux }, { ...deux, min: 10 }] })), false, 'tout ce qui lui reste à faire compte, pas seulement la suite');
  const ok = v(); assert.equal(B.goDrink(s, ok), true); assert.deepEqual([ok.state, ok.stationId], ['to_water', f.id]); s.visitors.vx = ok; assert.equal(moveBlock(s, f.id).code, 'claimed', 'on ne la déplace pas sous ses pieds'); assert.equal(B.goDrink(s, v({ id: 'vy' })), false, 'déjà prise'); assert.equal(B.goShower(s, v({ lockerId: 'l' })), false);
  s.items = s.items.filter((i) => i !== f); B.stepBreak(s, ok, 1, { walk: () => false, log() {} }); assert.deepEqual([ok.state, ok.stationId], ['choose', null], 'vendue en route : il reprend sa visite'); delete s.visitors.vx;
});
test('éclaireur et rechargement : la même partie, pauses comprises', async () => {
  const g = await club({ seed: 6, eau: true, vestiaire: true }); const s = g.state; let garde = 0; while (!Object.values(s.visitors).some((v) => B.ON_BREAK.includes(v.state)) && (garde += 1) < 200000) { if (s.phase === 'closed') { day.closeDay(s); day.nextDay(s); } day.tick(s, 1); } assert.ok(Object.values(s.visitors).some((v) => B.ON_BREAK.includes(v.state)), 'une pause en cours');
  let devant = null; const scout = createScout({ step: (x) => { devant = x; day.tick(x, 1); }, needs: () => false }); let sur = 0; for (let i = 0; i < 20; i += 1) sur = scout.look(s); const recharge = loadState(JSON.stringify(net(s))); assert.ok(sur > 50);
  for (let i = 0; i < sur; i += 1) { day.tick(s, 1); day.tick(recharge, 1); } assert.deepEqual(net(devant), net(s)); assert.deepEqual(net(recharge), net(s));
});
test('serveur : douche achetée, soirs joués, sauvegarde en pleine pause, tout est accepté ; une douche inventée non', () => allege(async () => {
  const g = await club({ seed: 4 }); const etats = [g.serialize()]; const s = g.state; assert.ok(g.buyParcel('d1', 'd1').ok); etats.push(g.serialize()); assert.ok(g.walls.setRoom({ x0: 16, z0: 0, x1: 21, z1: 5 }).ok); assert.ok(g.buy('shower_buy', 'x1').ok); const { uid } = s.inventory.at(-1); assert.ok([0, 1, 2, 3].some((rot) => g.place({ uid, x: 17, z: 4.4, rot }).ok)); assert.ok(g.buy('lockers_mod', 'x2').ok); const casiers = s.inventory.at(-1).uid; assert.ok([0, 1, 2, 3].some((rot) => g.place({ uid: casiers, x: 19.5, z: 4.6, rot }).ok)); assert.ok(changingRoom(s).shower); etats.push(g.serialize());
  g.devSkipTo(20); etats.push(g.serialize()); let garde = 0; while (!Object.values(s.visitors).some((v) => v.state === 'showering') && (garde += 1) < 200000) { if (s.phase === 'closed') { day.closeDay(s); day.nextDay(s); } day.tick(s, 1); } assert.ok(garde < 200000); etats.push(g.serialize()); assert.deepEqual(refus(suite(etats)), []); const t = JSON.parse(etats.at(-1)); t.items.push({ ...t.items.find((i) => i.def === 'shower'), id: 'i999' }); assert.equal(refus(suite([etats.at(-1), JSON.stringify(t)])).length, 1);
}));
test('écran : chaque pause a son libellé ; mains à la fontaine, corps au milieu du bac', () => {
  for (const e of B.ON_BREAK) assert.match(STATE_LABEL[e], /\S/); const eau = breakSpot('drinking', { x: 5, z: 3 }, { x: 5, z: 4 }, DEFS.water_fountain.d); assert.equal(eau.x, 5); assert.ok(eau.z > 3 && eau.z < 4 - DEFS.water_fountain.d / 2); assert.equal(eau.heading, 0); assert.deepEqual([breakSpot('showering', { x: 5, z: 3 }, { x: 5, z: 4 }, 1).x, breakSpot('showering', { x: 5, z: 3 }, { x: 5, z: 4 }, 1).z], [5, 4]);
  assert.equal(cabinTrouble({ items: [{ def: 'wc', stored: false }], visitors: {} }), null);
});
