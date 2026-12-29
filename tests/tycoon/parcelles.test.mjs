// Parcelles (sim/parcels.js) : achat, ordre, sauvegarde, bloc abîmé ; le vrai serveur accepte la partie honnête et refuse chaque entorse.
import test from 'node:test'; import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs'; import { copie, refus, suite, allege } from './helpers/allegee.mjs'; import { constantes } from './helpers/serveur.mjs';
const [{ TERRAIN, LOTS, PARCELS, WALL }, { OFFERS }, P, { firstSpot }, { Game }, { readSaveVersion }, { siteOf }] = await Promise.all(['data/terrain.js', 'data/catalog.js', 'sim/parcels.js', 'sim/goals.js', 'game.js', 'sim/migrate.js', 'sim/terrain.js'].map(S));
const allume = (f) => async () => { const avant = TERRAIN.on; TERRAIN.on = true; try { return await f(); } finally { TERRAIN.on = avant; } };
async function club({ jour = 9, riche = 300000 } = {}) { const g = await clubEquipe({ seed: 5 }); g.devSkipTo(jour); const s = g.state; s.quests.done.Q08 ??= jour; s.flags.catalogOpen = true; if (riche) crediter(s, riche); return g; }
// Argent d'essai : abonnements réguliers seulement, le serveur juge les autres écritures. Posé dans la partie de base, qu'il ne rejuge pas.
const crediter = (s, cents) => { s.cashCents += cents; s.ledger.push({ id: `subscription:essai:p${s.ledger.length}`, type: 'resale', ref: 'essai', period: null, day: s.day, t: 0, cents, note: '' }); };
const murs = (...m) => (t) => ({ ...t, murs: m });

test('éteint ou avant Q08 : rien à acheter ; jamais par la boutique', async () => {
  const g = await club(); assert.equal(TERRAIN.on, true); TERRAIN.on = false; assert.equal(g.buyParcel('d1', 'x').ok, false); TERRAIN.on = true; await allume(async () => { const q = g.state.quests.done.Q08; delete g.state.quests.done.Q08; assert.equal(g.buyParcel('d1', 'x').code, 'closed'); g.state.quests.done.Q08 = q; assert.equal(g.buy('parcel_1', 'x').ok, false); assert.equal(g.state.terrain, undefined); })();
});
test('achat : voisine d’abord, prix du rang, payé une fois, rien sans argent', allume(async () => {
  const g = await club({ riche: 1500000 }); const s = g.state; for (const [id, code] of [['d2', 'far'], ['a1', 'far'], ['a2', 'far'], ['zz', 'unknown'], [null, 'unknown']]) assert.equal(g.buyParcel(id, `n${id}`).code, code);
  let avant = s.cashCents; for (const [i, id] of ['d1', 'a1', 'a2', 'd2', 'b1', 'b2'].entries()) { const bloc = s.terrain; const r = g.buyParcel(id, `r${i}`); assert.ok(r.ok, r.message); assert.match(r.message, /120 m²/); assert.notEqual(s.terrain, bloc); assert.equal(avant - s.cashCents, OFFERS[PARCELS[i]].priceCents); avant = s.cashCents; assert.equal(g.buyParcel(id, `r${i}`).duplicate, true); assert.equal(g.buyParcel(id, `s${i}`).code, 'owned'); assert.equal(s.cashCents, avant); }
  assert.equal(g.grounds().offer, null); assert.deepEqual(s.terrain, { v: 1, lots: ['d1', 'a1', 'a2', 'd2', 'b1', 'b2'], murs: [] }); assert.equal(siteOf(s).lots.length, 7); assert.equal(siteOf(s).lots.reduce((n, l) => n + (l.x1 - l.x0) * (l.z1 - l.z0), 0), 840, 'm²');
  const pauvre = await club({ riche: 0 }); pauvre.state.cashCents = 100; assert.equal(pauvre.buyParcel('d1', 'x').ok, false); assert.equal(pauvre.state.terrain, undefined);
}));
test('parité : parcelles, voisines, rangs, murs, comme le serveur', () => {
  const c = constantes(['GL_TYCOON_LOTS', 'GL_TYCOON_LOT_NEAR', 'GL_TYCOON_PARCELS', 'GL_TYCOON_WALL_MAX', 'GL_TYCOON_WALL_KIND_MAX']);
  assert.deepEqual(c.GL_TYCOON_LOTS, Object.fromEntries(Object.values(LOTS).map((l) => [l.id, [l.x0, l.x1, l.z0, l.z1]]))); assert.deepEqual(c.GL_TYCOON_LOT_NEAR, Object.fromEntries(Object.values(LOTS).map((l) => [l.id, l.near.filter((n) => n !== 'base')]))); assert.deepEqual(c.GL_TYCOON_PARCELS, PARCELS); assert.deepEqual([c.GL_TYCOON_WALL_MAX, c.GL_TYCOON_WALL_KIND_MAX + 1], [WALL.max, WALL.kinds.length]);
});
test('serveur : une partie qui s’agrandit, se meuble, clôt ses mois et se recharge est acceptée ; un achat clos se rejoue en vain', allume(() => allege(async () => {
  const g = await club(); const s = g.state; const etats = [g.serialize()]; const garde = () => { etats.push(g.serialize()); };
  assert.ok(g.buyParcel('d1', 'p1').ok); garde(); assert.ok(g.buy('bench_2', 'b1').ok); const uid = s.inventory.at(-1).uid; const pose = { uid, x: 15, z: 5, rot: 0 }; assert.ok(g.place(pose).ok); garde(); assert.ok(g.buyParcel('a1', 'p2').ok); garde();
  for (let j = 15; j <= 65; j += 5) { g.devSkipTo(j); garde(); } assert.ok(s.books.once.includes('terrain:parcel_1') && s.books.once.includes('terrain:parcel_2'), JSON.stringify(s.books.once)); assert.deepEqual(refus(suite(etats)), []);
  const r = Game.restore(etats.at(-1)); const rr = r.game ?? r; assert.deepEqual(rr.state.terrain, s.terrain); assert.ok(rr.state.items.some((i) => i.x === 15 && !i.stored), 'l’objet de l’annexe reste en place'); assert.ok(firstSpot(rr.state, 'treadmill'));
  assert.ok(g.buyParcel('d2', 'p3').ok); garde(); assert.deepEqual(refus(suite(etats.slice(-2))), []);
  const triche = (f) => { const t = JSON.parse(etats.at(-2)); f(t); return refus(suite([etats.at(-2), JSON.stringify(t)])); };
  for (const [nom, f] of Object.entries({
    'parcelle sans achat': (t) => { t.terrain.lots.push('d2'); }, 'parcelle rendue': (t) => { t.terrain.lots.pop(); }, 'bloc retiré': (t) => { delete t.terrain; }, 'autre parcelle': (t) => { t.terrain.lots = ['d1', 'd2']; }, 'champ de plus': (t) => { t.terrain.x = 1; }, 'liste objet': (t) => { t.terrain.lots = { a: 'd1' }; },
    'objet dehors': (t) => { t.items.find((i) => i.x === 15).x = 25; }, 'objet derrière la salle': (t) => { Object.assign(t.items.find((i) => i.x === 15), { x: 5, z: 12 }); },
  })) { const e = triche(f); assert.equal(e.length, 1, nom); assert.match(e[0], /40[0]|422/, `${nom} : ${e[0]}`); }
  assert.match(triche((t) => { t.terrain.lots = ['d1', 'd2']; })[0], /terrain/);
  const rejeu = JSON.parse(etats.at(-1)); const e = rejeu.ledger.at(-1); e.offer = 'parcel_1'; e.cents = -35000; rejeu.cashCents += 20000; assert.equal(refus(suite([etats.at(-2), JSON.stringify(rejeu)])).length, 1);
})));
test('murs : même verdict au chargement et au serveur', allume(async () => {
  const g = await club(); const avant = g.serialize(); assert.ok(g.buyParcel('d1', 'p1').ok); const base = JSON.parse(g.serialize()); const juge = (terrain) => { const t = { ...copie(base), terrain }; let js = true; try { readSaveVersion(t); } catch { js = false; } return [js, refus(suite([avant, JSON.stringify(t)])).length === 0]; };
  const bons = [murs(), murs([0, 12, 5, 0], [0, 13, 5, 1], [1, 15, 0, 0]), murs([1, 12, 3, 1]), murs([1, 9, 9, 0])];
  const faux = [murs([0, 12, 0, 0]), murs([0, 12, 10, 0]), murs([1, 24, 3, 0]), murs([1, 0, 3, 0]), murs([0, 5, 10, 0]), murs([0, 12, 5, 2]), murs([0, 12, 5, -1]), murs([2, 12, 5, 0]), murs([0, 12.5, 5, 0]), murs([0, '12', 5, 0]), murs([0, 12, 5]), murs([0, 12, 5, 0], [0, 12, 5, 1]), murs(null), murs({ 0: 0, 1: 12, 2: 5, 3: 0, x: 1 }), (t) => ({ ...t, murs: null }), (t) => ({ ...t, v: 2 }), (t) => ({ ...t, lots: ['a1'] }), (t) => ({ ...t, lots: ['d1', 'd1'] }), (t) => ({ ...t, lots: [3] }), (t) => ({ v: 1, lots: t.lots }), () => [], () => 'x', () => ({}),
    (t) => ({ ...t, murs: Array.from({ length: 401 }, (_, i) => [i % 2, 13 + (i % 4), 1 + (i % 8), 0]) })];
  for (const f of bons) assert.deepEqual(juge(f(base.terrain)), [true, true], JSON.stringify(f(base.terrain))); for (const f of faux) assert.deepEqual(juge(f(base.terrain)), [false, false], JSON.stringify(f(base.terrain)).slice(0, 200));
}));
test('affluence : une parcelle et une pièce aménagée amènent des curieux ; sans terrain, zéro', allume(async () => {
  const { drawOf } = await S('sim/rooms.js'); const { DRAW } = await S('data/terrain.js'); const { curiousArrivals } = await S('sim/curious.js'); const g = await club(); const s = g.state;
  assert.deepEqual(drawOf(s), { lots: 0, rooms: 0, total: 0 }); assert.ok(g.buyParcel('d1', 'x').ok); const d = drawOf(s); assert.equal(d.lots, DRAW.lot); assert.equal(d.total, d.lots + d.rooms);
  const deux = { ...s, terrain: { ...s.terrain, lots: ['d1', 'a1'] } }; assert.equal(drawOf(deux).lots, 2 * DRAW.lot); assert.equal(typeof curiousArrivals, 'function');
}));
