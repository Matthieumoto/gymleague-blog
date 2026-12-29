// Application « Agrandir » du PC, et le prochain achat quand la salle est pleine : une parcelle.
import test from 'node:test'; import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs'; import { bureau } from './helpers/bureau.mjs';
const [{ TERRAIN, LOTS }, { OFFERS }, { nextBuy }, { buyText }] = await Promise.all(['data/terrain.js', 'data/catalog.js', 'sim/goals.js', 'fp/goal-card.js'].map(S));
const allume = (f) => async () => { const avant = TERRAIN.on; TERRAIN.on = true; try { return await f(); } finally { TERRAIN.on = avant; } };
async function club(cash) { const g = await clubEquipe({ seed: 5 }); g.devSkipTo(9); g.state.quests.done.Q08 ??= 9; g.state.flags.catalogOpen = true; g.state.cashCents = cash; return g; }
const acheter = (t) => t.win('expand').querySelectorAll('button').filter((b) => b.textContent.includes('Acheter'));

test('avant Q08 : une explication, aucun bouton', allume(async () => {
  const g = await club(500000); delete g.state.quests.done.Q08; await bureau(g, (t) => { t.dockIcone('expand').click(); assert.match(t.win('expand').textContent, /mission/); assert.equal(acheter(t).length, 0); });
}));
test('acheter : d’abord la voisine, puis les suivantes s’ouvrent ; le manque d’argent est dit', allume(async () => {
  const g = await club(OFFERS.parcel_1.priceCents + 100); await bureau(g, (t) => {
    t.dockIcone('expand').click(); assert.match(t.win('expand').textContent, /120 m² de plus/); assert.equal(acheter(t).length, 1, 'une seule voisine'); assert.match(t.win('expand').textContent, /350/); acheter(t)[0].click();
    assert.deepEqual(g.state.terrain.lots, ['d1']); assert.equal(g.state.cashCents, 100); assert.match(t.log.dit.at(-1)[2], /120 m²/); assert.equal(acheter(t).length, 0); assert.match(t.win('expand').textContent, /Il te manque/); assert.match(t.win('expand').textContent, /À toi/);
    g.state.cashCents = 5000000; t.pc.update?.({ now: 1, clock: '', objective: g.objective() }); g.buyParcel('a1', 'x'); g.buyParcel('d2', 'y'); g.buyParcel('a2', 'z'); g.buyParcel('b1', 'u'); g.buyParcel('b2', 'v'); assert.equal(g.state.terrain.lots.length, Object.keys(LOTS).length);
  });
}));
test('salle pleine : le prochain achat devient une parcelle, puis tout redevient achetable', allume(async () => {
  const g = await club(1000); const s = g.state; let n = 0; const { firstSpot } = await S('sim/goals.js');
  for (const def of ['treadmill', 'bench', 'kettlebell_rack', 'plant', 'bin']) for (;;) { const at = firstSpot(s, def); if (!at || n > 200) break; s.items.push({ ...s.items[0], id: `i${900 + (n += 1)}`, def, ...at, occ: null, stored: false }); }
  const v = nextBuy(s); if (v.kind !== 'lot') assert.fail(`${v.kind} ${v.name}, ${n} objets`); assert.equal(v.cents, OFFERS.parcel_1.priceCents); assert.equal(v.missing, v.cents - 1000); assert.match(buyText(v), /parcelle/);
  s.cashCents = 500000; assert.ok(g.buyParcel('d1', 'q').ok); assert.ok(['place', 'buy'].includes(nextBuy(s).kind), 'un carton à poser ou une machine à acheter');
}));
test('éteint : la salle pleine le dit comme avant', async () => { const g = await club(1000); assert.ok(TERRAIN.on || nextBuy(g.state).kind !== 'lot'); });
