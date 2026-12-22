// J1c, PC du bureau : contenu calculé des applications, sans DOM. Boutique (ui/pc/shop.js) : états des offres, ordre, rayons,
// apport ; pastilles et application de l'étape (ui/pc/notify.js) ; couleurs du club (ui/pc/colors.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, clubEquipe, menage } from './helpers.mjs';

const T = () => S('ui/pc/shop.js');
const etapeQ = (s, quest, step) => { s.quests.active = [quest]; s.quests.step[quest] = step; };

test('boutique : l’état affiché d’une offre dit la même chose que la règle d’achat de la simulation', async () => {
  const { offerView } = await T(); const { OFFERS } = await S('data/catalog.js'); const { buyOffer, availableOffers, createState } = await S('sim/state.js');
  const apres = (await etatApresQ03()).state; const cas = [];
  const pousse = (nom, base, change) => { const s = structuredClone(base); change(s); cas.push([nom, s]); };
  pousse('partie neuve, tout ouvert', createState({ seed: 1812 }), (s) => { s.quests.flags.tutorialShop = 'all'; s.flags.catalogOpen = true; });
  pousse('lot pris', createState({ seed: 1812 }), (s) => { s.quests.flags.tutorialShop = 'all'; buyOffer(s, 'lot_cardio'); });
  for (const caisse of [0, 5999, 6000, 15999, 16000, 23500, 60000]) pousse(`après Q03, ${caisse}`, apres, (s) => { s.flags.catalogOpen = true; s.cashCents = caisse; });
  pousse('démonstration déjà prise', apres, (s) => { s.flags.catalogOpen = true; s.cashCents = 1000; s.scenario.demoUsed = true; });
  let vus = 0;
  for (const [nom, s] of cas) for (const o of availableOffers(s)) {
    const v = offerView(s, o); const essai = buyOffer(structuredClone(s), o.id); vus += 1;
    assert.equal(v.state === 'buy', essai.ok, `${nom}, ${o.id} : ${v.state} contre « ${essai.message ?? 'acheté'} »`);
    if (v.state === 'short') { assert.equal(v.missing, essai.short, `${nom}, ${o.id}`); assert.ok(v.share >= 0 && v.share < 1); }
    if (['done', 'off'].includes(v.state)) assert.ok(v.reason.length > 3, `${o.id} : une raison est écrite`);
  }
  assert.ok(vus > 80); assert.ok(Object.keys(OFFERS).length === 15);
});

test('boutique : nom court, apport tiré du catalogue, emprise au sol, étiquettes', async () => {
  const { offerView } = await T(); const { OFFERS } = await S('data/catalog.js'); const g = await etatApresQ03(); const s = g.state; s.flags.catalogOpen = true;
  const v = (id) => offerView(s, OFFERS[id]);
  assert.deepEqual([v('treadmill_refurb').name, v('treadmill_refurb').gain, v('treadmill_refurb').size], ['Tapis reconditionné', '+1\u00a0poste de course', '0,92 × 2,09\u00a0m']);
  assert.deepEqual([v('treadmill_new').name, v('treadmill_new').tag], ['Tapis neuf', 'Livré demain']); assert.equal(v('lockers_mod').gain, '+4\u00a0casiers');
  assert.deepEqual([v('bench_kit').name, v('bench_kit').gain, v('bench_kit').def], ['Kit du banc', '+1\u00a0banc', 'bench']); assert.match(v('bench_kit').note, /châssis/);
  assert.equal(v('lot_hybrid').gain, '+1\u00a0poste de kettlebells, +1\u00a0couloir de portage'); assert.deepEqual(v('lot_hybrid').defs, ['kettlebell_rack', 'carry_lane']);
  assert.deepEqual([v('treadmill_demo').tag, v('treadmill_demo').priceCents], ['Un jour', 0]);
  s.inventory.push({ uid: 'x1', def: 'bench', offer: 'bench_2' }); assert.equal(v('bench_2').tag, '1 en stock');
  assert.match(v('treadmill_refurb').spoken, /^Tapis reconditionné, 160 euros, \+1\u00a0poste de course, 0,92 sur 2,09 mètres$/);
});

test('boutique : l’étape demande une offre, jamais en Q07 (la réponse est dans les avis)', async () => {
  const { wantedOffers } = await T();
  const o = (quest, step) => ({ quest, step });
  assert.deepEqual([...wantedOffers(o('Q02', 'kit'))], ['bench_kit']); assert.deepEqual([...wantedOffers(o('Q03', 'lot'))], ['lot_force', 'lot_cardio', 'lot_hybrid']);
  assert.deepEqual([...wantedOffers(o('Q03', 'lockers'))], ['lockers_mod']); assert.deepEqual([...wantedOffers(o('Q03', 'wckit'))], ['wc_kit']);
  assert.deepEqual([...wantedOffers(o('Q07', 'buy'))], []); assert.deepEqual([...wantedOffers(null)], []);
});

test('boutique : ordre à l’ouverture (demandées, achetables, trop chères, déjà achetées), figé ensuite ; rayons', async () => {
  const { shelf, SHELVES } = await T(); const g = await etatApresQ03(); const s = g.state; s.flags.catalogOpen = true;
  const debut = shelf(s, { objective: g.objective() }); const etats = debut.map((v) => v.state); const rang = { buy: 1, short: 2, done: 3, off: 3 };
  assert.deepEqual(etats.map((e) => rang[e]), [...etats.map((e) => rang[e])].sort()); assert.equal(debut.length, 15);
  g.buy('treadmill_refurb', 'r1'); const apres = shelf(s, { objective: g.objective(), order: debut.map((v) => v.id) });
  assert.deepEqual(apres.map((v) => v.id), debut.map((v) => v.id), 'aucune carte ne bouge après un achat'); assert.notDeepEqual(apres.map((v) => v.state), etats);
  assert.deepEqual(SHELVES.map((r) => r.label), ['Tout', 'Cardio', 'Charges libres', 'Machines', 'Services']);
  const dans = (id) => debut.filter((v) => SHELVES.find((r) => r.id === id).has(v)).map((v) => v.id);
  assert.ok(dans('cardio').includes('treadmill_refurb') && dans('cardio').includes('lot_cardio')); assert.ok(dans('free').includes('carry_kit') && dans('free').includes('bench_kit'));
  assert.deepEqual(dans('services').sort(), ['lockers_mod', 'wc_kit']); assert.deepEqual(dans('machines').sort(), ['lat_pulldown_buy', 'leg_curl_buy', 'pec_fly_buy']);
  const rayons = SHELVES.slice(1).flatMap((r) => dans(r.id)); assert.equal(new Set(rayons).size, rayons.length, 'une offre, un rayon'); assert.equal(rayons.length, 15);
});

test('boutique : première étape du kit, l’offre demandée passe devant', async () => {
  const { shelf } = await T(); const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); assert.deepEqual(shelf(g.state), [], 'rien à vendre au départ');
  g.interact('curtain'); g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); menage(g); g.interact('trolley'); g.buy('bench_kit', 'k'); g.place({ itemId: 'i1', x: 3, z: 5, rot: 0 });
  const v = shelf(g.state, { objective: g.objective() }); assert.equal(g.objective().step, 'lot');
  assert.deepEqual(v.slice(0, 3).map((x) => [x.wanted, x.tag]), [[true, 'Au choix'], [true, 'Au choix'], [true, 'Au choix']]); assert.equal(v.at(-1).id, 'bench_kit'); assert.equal(v.at(-1).reason, 'Déjà acheté');
});

test('pastilles : l’application de l’étape, pour chaque étape qui se fait au PC, et aucune pour les autres', async () => {
  const { stepApp } = await S('ui/pc/notify.js'); const { QUESTS } = await S('sim/quests.js'); const g = await etatApresQ03(); const s = g.state; const plan = g.plan(); const vu = {};
  for (const q of QUESTS) for (const st of q.steps) { etapeQ(s, q.id, st.id); const a = stepApp(s, plan); if (a) vu[`${q.id}/${st.id}`] = a; }
  assert.deepEqual(vu, { 'Q02/kit': 'catalog', 'Q02/place': 'stock', 'Q03/lot': 'catalog', 'Q03/lockers': 'catalog', 'Q03/wckit': 'catalog', 'Q03/install': 'stock', 'Q03/paint': 'style',
    'Q06/pc': 'today', 'Q07/next': 'today', 'Q07/review': 'reviews', 'Q07/buy': 'catalog', 'Q08/propose': 'reviews' });
  etapeQ(s, 'Q08', 'recover'); s.visits.v9 = { id: 'v9', personId: 'nora', day: 2, steps: [], retryOf: 'v0', closed: true }; assert.equal(stepApp(s, plan), 'reviews', 'la personne est revenue');
  s.quests.active = []; assert.equal(stepApp(s, plan), null, 'journée libre');
});

test('pastilles : avis non lus, machines à placer, renouvellements et clôture ; orange pour l’étape', async () => {
  const { badgesOf } = await S('ui/pc/notify.js'); const g = await etatApresQ03(); const s = g.state;
  assert.deepEqual(badgesOf(g, null), {});
  s.reviews.push({ id: 'r1', visitId: 'v1', read: false }, { id: 'r2', visitId: 'v2', read: true }, { id: 'r3', visitId: null, read: undefined });
  s.inventory.push({ uid: 'a', def: 'bench' }); s.items.push({ id: 'i9', def: 'bench', stored: true, serviceable: true }, { id: 'i8', def: 'bench', stored: true, serviceable: false }); s.phase = 'closed';
  const b = badgesOf(g, 'reviews');
  assert.deepEqual(b.reviews, { n: 1, goal: true, text: '1 avis non lu, objectif en cours' }, 'une demande sans visite ne s’ouvre pas : elle ne compte pas');
  assert.deepEqual(b.stock, { n: 2, goal: false, text: '2 machines à placer' }); assert.deepEqual(b.today, { n: 1, goal: false, text: 'caisse à clôturer' });
  assert.deepEqual(badgesOf(g, 'catalog').catalog, { n: 1, goal: true, text: 'objectif en cours' });
  g.pendingRenewals = () => [{}, {}]; assert.deepEqual(badgesOf(g, null).today, { n: 3, goal: false, text: '2 renouvellements à demander, caisse à clôturer' });
  s.closedDays.push(s.day); assert.equal(badgesOf(g, null).today.n, 2);
});

test('couleurs du club : mélange avec du blanc, encre lisible sur n’importe quelle couleur', async () => {
  const { tint, inkOn, contrast } = await S('ui/pc/colors.js');
  assert.equal(tint('#ff6a13', 1), '#ff6a13'); assert.equal(tint('#000000', 0.5), '#808080'); assert.equal(tint('#ff6a13', 0), '#ffffff'); assert.equal(tint('rouge', 0.5), tint('#ff6a13', 0.5), 'couleur illisible : orange du club');
  for (const c of ['#ff6a13', '#2457c5', '#1f7a55', '#b3261e', '#7657a3', '#1d1d1f', '#ffffff', '#000000', '#f0b32a', '#808080']) assert.ok(contrast(inkOn(c), c) >= 4.5, `${c} : ${contrast(inkOn(c), c).toFixed(2)}`);
});

test('club équipé : la boutique et les pastilles restent justes après quelques jours', async () => {
  const { shelf } = await T(); const { badgesOf, stepApp } = await S('ui/pc/notify.js'); const g = await clubEquipe(); g.devSkipTo(5); const s = g.state;
  assert.equal(shelf(s, { objective: g.objective() }).length, (await S('sim/state.js')).availableOffers(s).length); const b = badgesOf(g, stepApp(s, g.plan())); for (const v of Object.values(b)) assert.ok(v.n >= 1 && v.text);
});

test('images : cache borné, le moins récemment servi part le premier, les autres familles ne comptent pas', async () => {
  const { touch, overflow } = await S('ui/recent.js'); const cache = new Map([['face:a', 1], ['machine:banc', 1], ['face:b', 1], ['face:c', 1]]); const visage = (k) => k.startsWith('face:');
  assert.deepEqual(overflow(cache, 3, visage), []); assert.deepEqual(overflow(cache, 2, visage), ['face:a']); touch(cache, 'face:a'); assert.deepEqual(overflow(cache, 2, visage), ['face:b'], 'revu : il reste');
  touch(cache, 'face:z'); assert.equal(cache.size, 4, 'une clé inconnue n’entre pas'); assert.deepEqual(overflow(cache, 0), ['machine:banc', 'face:b', 'face:c', 'face:a']);
});
