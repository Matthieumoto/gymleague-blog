// Livraison des achats : la partie possède l'article dès l'achat ; la camionnette, le livreur et le moment où les cartons paraissent ne sont que du
// rendu. Rien n'est sauvegardé, rien n'est perdu, et sans écran tout est dans la réserve tout de suite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { S, etatApresQ03 } from './helpers.mjs';

const D = () => S('fp/delivery.js');
const JS = new URL('../../static/jeux/gym-tycoon/js/', import.meta.url);
// Fait avancer une tournée jusqu'au bout, à 60 images par seconde. option(t) : ce que l'image reçoit.
function tourne(d, option = () => ({}), max = 90) { let t = 0; const pas = 1 / 60; while (d.busy && t < max) { d.frame(pas, option(t)); t += pas; } return t; }
async function tournee(extra = {}) {
  const { createDelivery, deliveryRoute } = await D(); const g = await etatApresQ03(); const plan = g.plan(); const log = []; let ouvert = extra.ouvert ?? true;
  const d = createDelivery({ route: () => deliveryRoute(plan, { walk: (a, b) => g.playerPath(a, b), open: ouvert }), onCue: (n) => log.push(n), onLand: (u) => log.push([...u]), still: () => Boolean(extra.calme) });
  return { d, g, plan, log, ferme() { ouvert = false; } };
}

test('une tournée : la camionnette, sa porte, les cartons posés, sa porte ; de 12 à 20 s réelles une fois en route', async () => {
  for (const ouvert of [true, false]) {
    const { d, log } = await tournee({ ouvert }); d.order(['a']); const { DELIVERY } = await D(); const t = tourne(d, () => ({ open: ouvert })) - DELIVERY.pause;
    assert.deepEqual(log, ['van', 'van_door', 'parcel', ['a'], 'van_door']); assert.ok(t >= 12 && t <= 20, `${ouvert ? 'porte' : 'cour'} : ${t.toFixed(1)} s`); assert.equal(d.walker, null); assert.equal(d.van, null);
  }
});
test('achats à la suite : une seule livraison ; après le départ à pied, la suivante', async () => {
  const { d, log } = await tournee(); d.order(['a']); d.frame(0.1, { ready: false }); d.order(['b']); d.order(['c', 'd']); tourne(d, () => ({ ready: true })); assert.deepEqual(log.filter(Array.isArray), [['a', 'b', 'c', 'd']]); assert.equal(log.filter((x) => x === 'van').length, 1);
  log.length = 0; d.order(['e']); let dit = false; tourne(d, () => { if (!dit && d.phase === 'bring') { dit = true; d.order(['f']); } return {}; }); assert.deepEqual(log.filter(Array.isArray), [['e'], ['f']]); assert.equal(log.filter((x) => x === 'van').length, 2);
});
test('jamais bloquant : elle part même si le joueur reste au PC, patiente pour une voiture, et le livreur ne s’arrête devant le joueur qu’un instant', async () => {
  const { DELIVERY } = await D(); const { d } = await tournee(); d.order(['a']); let t = 0; while (d.phase === 'called') { d.frame(0.1, { ready: false }); t += 0.1; } assert.ok(Math.abs(t - DELIVERY.seated) < 0.3, `${t}`);
  const rue = (await tournee()).d; rue.order(['a']); t = 0; while (rue.phase === 'called') { rue.frame(0.1, { clear: false }); t += 0.1; } assert.ok(t <= DELIVERY.seated + DELIVERY.street + 0.2 && t > DELIVERY.pause);
  const gene = await tournee(); gene.d.order(['a']); const long = tourne(gene.d, () => ({ blocked: true })); const libre = await tournee(); libre.d.order(['a']); const court = tourne(libre.d); assert.ok(long - court < 2 * DELIVERY.polite + 0.2, `${long - court}`); assert.ok(gene.log.some(Array.isArray));
});
test('trajet : du trottoir à la réserve par la porte, sans saut ; rideau baissé, par la cour, sans traverser la vitre', async () => {
  const { deliveryRoute, pointAt } = await D(); const { g, plan } = await tournee(); const cible = plan.access.find((a) => a.id === 'reserve'); const walk = (a, b) => g.playerPath(a, b);
  const porte = deliveryRoute(plan, { walk }); assert.equal(porte.inside, true); const fin = pointAt(porte.track, 1e9); assert.ok(Math.hypot(fin.x - cible.x, fin.z - cible.z) < 0.6); let avant = null;
  for (let s = 0; s <= porte.track.total; s += 0.05) { const p = pointAt(porte.track, s); if (avant) assert.ok(Math.hypot(p.x - avant.x, p.z - avant.z) < 0.06 && Math.abs(p.y - avant.y) < 0.03); if (Math.abs(p.z) < 0.15) assert.ok(p.x > plan.door.x0 + 0.3 && p.x < plan.door.x1 - 0.3, `dans l’ouverture : ${p.x}`); assert.ok(p.y <= 0 && p.y >= -0.12); avant = p; }
  for (const r of [deliveryRoute(plan, { walk, open: false }), deliveryRoute(plan, { walk: () => null })]) { assert.equal(r.inside, false); for (let s = 0; s <= r.track.total; s += 0.1) assert.ok(pointAt(r.track, s).z < -1, 'dehors'); }
});
test('le rideau descend pendant la tournée : pas encore entré, il finit par la cour ; dedans, il ressort et rien n’est perdu', async () => {
  for (const quand of [(d) => d.phase === 'bring' && d.along > 5, (d) => d.phase === 'drop']) {
    const x = await tournee(); x.d.order(['a']); let bas = false; tourne(x.d, () => { if (!bas && quand(x.d)) { bas = true; x.ferme(); } if (bas && x.d.walker) assert.ok(x.d.walker.z < -0.3 || x.d.walker.z > 0.1, 'jamais dans les lames'); return { open: !bas }; }); assert.equal(bas, true); assert.deepEqual(x.log.filter(Array.isArray), [['a']]); assert.equal(x.d.busy, false);
  }
});
test('animations réduites : rien ne roule ni ne marche, les cartons sont là quand même', async () => {
  const { d, log } = await tournee({ calme: true }); d.order(['a', 'b']); tourne(d, () => { assert.equal(d.walker, null); assert.ok(d.van === null || d.van.run === 0, 'la camionnette ne roule pas'); return {}; }, 30); assert.deepEqual(log, ['van', 'parcel', ['a', 'b']]);
});
test('un article placé depuis le PC avant la livraison sort de la tournée ; plus rien à livrer : personne ne vient', async () => {
  const { d, log } = await tournee(); d.order(['a']); d.keep(() => false); tourne(d); assert.deepEqual(log, []); d.order(['a', 'b']); d.keep((u) => u === 'b'); tourne(d); assert.deepEqual(log.filter(Array.isArray), [['b']]);
});

test('façade : achat ordinaire et livraison du matin passent par la camionnette ; rangement et cadeau, non ; sauvegarde identique', async () => {
  const joue = (g, partis) => { g.state.flags.catalogOpen = true; g.state.cashCents = 900000; assert.equal(g.buy('dumbbell_set', 'a').ok, true); assert.equal(g.buy('treadmill_new', 'b').ok, true); partis?.push('soir'); g.pickUp(g.state.items.find((i) => i.def === 'dumbbell_rack').id); return g; };
  const sans = joue(await etatApresQ03()); assert.equal(sans.parcels().length, sans.state.inventory.length, 'sans écran : tout est là');
  const g = await etatApresQ03(); const partis = []; g.road.call = (uids) => partis.push(uids); joue(g); const neuf = g.state.inventory.find((i) => i.offer === 'dumbbell_set'); assert.ok(neuf);
  assert.deepEqual(partis, [[neuf.uid]], 'ni l’article de demain, ni la machine rangée'); assert.equal(g.road.has(neuf.uid), true); assert.ok(!g.parcels().some((p) => p.uid === neuf.uid)); assert.equal(g.parcels().length, g.state.inventory.length - 1);
  assert.equal(g.serialize(), sans.serialize(), 'aucune donnée nouvelle'); g.road.land([neuf.uid]); assert.deepEqual(g.parcels().map((p) => [p.uid, p.slot.id]), sans.parcels().map((p) => [p.uid, p.slot.id]), 'chacun à la même place que sans livraison');
  g.state.orders = [{ uid: 'o9', def: 'treadmill', offer: 'treadmill_new', deliverDay: g.state.day + 1 }]; g.state.phase = 'closed'; g.state.closedDays.push(g.state.day); const r = g.nextDay(); assert.equal(r.ok, true, r.message); assert.equal(partis.length, 2, 'livré demain : arrive de la même façon'); assert.ok(partis[1].every((u) => g.road.has(u)));
});
test('câblage : cartons en route cachés puis posés, une ligne claire, flèches jusqu’au premier carton pris ; page rechargée au milieu, rien ne manque', async () => {
  const { createDeliveryControl } = await S('ui/deliveryctl.js'); const { createMoveControl } = await S('ui/movectl.js'); const { guideNow } = await S('fp/guide.js'); const { Game } = await S('game.js'); const g = await etatApresQ03(); g.state.flags.catalogOpen = true; g.state.cashCents = 900000; const sons = []; const vues = []; const place = { state: null }; const dit = [];
  const renderer = { cue: (n, at) => sons.push([n, at]), room: { shutter: { open: 3 }, street: { traffic: { clear: true } } }, courier: { load() {}, set(v) { vues.push(v); } } }; const c = createDeliveryControl({ game: g, renderer, place }); const move = createMoveControl({ game: g, fp: {}, hud: { flash: (t) => dit.push(t) }, tell: () => {}, place, brought: c.brought });
  g.buy('dumbbell_set', 'a'); const { uid } = g.state.inventory.at(-1); assert.equal(g.parcels().length, 0); assert.equal(c.waiting, false); assert.equal(c.coming(uid), true); const relu = Game.restore(g.serialize()); assert.equal((relu.game ?? relu).parcels().length, 1, 'page fermée au milieu : le carton est dans la réserve');
  for (let i = 0; i < 2400 && !c.waiting; i += 1) { c.frame(1 / 60, { pos: { x: 9, z: 8 } }); move.frame(true); } move.frame(true); assert.equal(g.parcels().length, 1); assert.deepEqual(dit, ['Livré dans la réserve : Support d’haltères.']); assert.deepEqual(sons.map(([n]) => n), ['van', 'van_door', 'parcel']); assert.ok(sons.every(([, at]) => Number.isFinite(at.x) && Number.isFinite(at.z))); assert.ok(vues.some((v) => v?.van) && vues.some((v) => v?.walker && v.cargo === 1));
  const cible = () => guideNow(g.state, { plan: g.plan(), pos: { x: 6, z: 5 }, parcels: g.parcels(), fetch: c.waiting }).target; g.state.quests.active = []; assert.deepEqual([cible().kind, cible().id], ['take', g.parcels()[0].id]);
  for (let i = 0; i < 1200; i += 1) c.frame(1 / 60); assert.equal(vues.at(-1), null, 'plus personne dehors'); place.state = { uid }; c.frame(1 / 60); assert.equal(c.waiting, false); assert.equal(cible(), null, 'premier carton pris : plus de flèches');
  g.buy('dumbbell_set', 'z'); const milieu = c.along; c.frame(1, { running: false }); assert.equal(c.along, milieu, 'en pause, rien n’avance');
});
test('guidage : une étape qui demande encore un achat garde ses flèches vers le PC ; le rideau passe devant', async () => {
  const { guideNow } = await S('fp/guide.js'); const g = await etatApresQ03(); g.state.inventory.push({ uid: 'x', def: 'bench', offer: 'bench_2' }); const opts = { plan: g.plan(), pos: { x: 6, z: 5 }, parcels: g.parcels(), fetch: true };
  g.state.quests.active = ['Q03']; g.state.quests.step.Q03 = 'lockers'; assert.equal(guideNow(g.state, opts).target.id, 'pc'); g.state.quests.step.Q03 = 'paint'; assert.equal(guideNow(g.state, opts).target.kind, 'take'); assert.equal(guideNow(g.state, { ...opts, placing: true }).target.kind, 'zone');
});

test('règles du projet : pas de hasard, pas de minuterie, rien dans la sauvegarde, 400 lignes au plus', () => {
  for (const f of ['fp/delivery.js', 'ui/deliveryctl.js', 'ui/courier.js', 'ui/street-van.js']) { const code = readFileSync(new URL(f, JS), 'utf8'); assert.doesNotMatch(code, /Math\.random|setTimeout|setInterval|localStorage|innerHTML|\beval\(|console\./, f); assert.ok(code.split('\n').length <= 400, f); }
  assert.doesNotMatch(readFileSync(new URL('fp/delivery.js', JS), 'utf8'), /from 'three'|document|window/);
});

test('dans la salle, le livreur passe au large du comptoir : à plus de 50 cm de chaque place où un client attend', async () => {
  const { deliveryRoute, pointAt } = await D(); const { QUEUE_SPOTS } = await S('sim/plan.js'); const { g, plan } = await tournee(); const r = deliveryRoute(plan, { walk: (a, b) => g.playerPath(a, b) }); assert.equal(r.inside, true);
  for (let s = 0; s <= r.track.total; s += 0.05) { const p = pointAt(r.track, s); for (const q of QUEUE_SPOTS) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 0.5, `${p.x.toFixed(2)} ; ${p.z.toFixed(2)} près de ${q.x} ; ${q.z}`); }
  const barre = deliveryRoute(plan, { walk: (a, b) => (Math.abs(a.x - b.x) + Math.abs(a.z - b.z) < 3.4 ? null : [a, b]) }); assert.equal(barre.inside, true, 'un des points est barré : il prend le plus court');
});
test('quelqu’un sur son chemin : il s’écarte du côté libre et le contourne, sans entrer dans un mur ; aucune place : il attend', async () => {
  const { DODGE, beside, dodge } = await D(); const pas = Array.from({ length: 26 }, (_, i) => ({ x: 0, z: i * 0.1 - 0.6, ux: 0, uz: 1, y: 0 })); assert.equal(dodge(pas, []), 0); assert.equal(dodge(pas, [{ x: 0.9, z: 1 }]), 0, 'il passe déjà'); assert.equal(dodge(pas, [{ x: 0, z: 4 }]), 0, 'loin devant'); assert.equal(dodge(pas, [{ x: 0, z: -1 }]), 0, 'déjà passé');
  const droite = dodge(pas, [{ x: -0.1, z: 1 }]); assert.ok(Math.abs(droite - (DODGE.room - 0.1)) < 1e-9, `${droite}`); assert.ok(Math.abs(beside(pas[0], droite).x - droite) < 1e-9); assert.ok(dodge(pas, [{ x: -0.1, z: 1 }], [], -0.5) < 0, 'engagé d’un côté, il y reste');
  const mur = [{ x0: 0.7, x1: 1, z0: -1, z1: 3 }]; assert.ok(dodge(pas, [{ x: -0.1, z: 1 }], mur) < 0, 'mur à droite : l’autre côté'); assert.equal(dodge(pas, [{ x: 0, z: 1 }], [...mur, { x0: -1, x1: -0.7, z0: -1, z1: 3 }]), null);
});
test('joueur planté devant la porte, client au comptoir : la livraison arrive sans toucher personne ni s’arrêter plus d’un instant', async () => {
  const { createDeliveryControl } = await S('ui/deliveryctl.js'); const { circleHitsBox } = await S('sim/geometry.js'); const joue = async (pos) => { const g = await etatApresQ03(); g.state.flags.catalogOpen = true; g.state.cashCents = 900000; let vue = null; const gens = [{ id: 'v1', x: 4.45, z: 2.4 }]; g.visitorPoses = () => gens;
    const c = createDeliveryControl({ game: g, renderer: { cue() {}, room: { shutter: { open: 3 }, street: null }, courier: { load() {}, set(v) { vue = v; } } }, place: { state: null } }); g.buy('dumbbell_set', 'a'); let t = 0; let pres = 9; let avant = null; const murs = g.playerGrid().solids;
    for (; t < 60 && (t < 1 || c.passing); t += 1 / 60) { c.frame(1 / 60, { pos }); const p = vue?.walker; if (p) { for (const q of [...gens, ...(pos ? [pos] : [])]) pres = Math.min(pres, Math.hypot(p.x - q.x, p.z - q.z)); assert.ok(p.z < 0.6 || !murs.some((b) => circleHitsBox(p, 0.2, b)), `dans un mur : ${p.x} ; ${p.z}`); if (avant) assert.ok(Math.hypot(p.x - avant.x, p.z - avant.z) < 0.09, 'sans saut'); } avant = p ?? null; } assert.equal(g.parcels().length, 1, 'livré'); return { t, pres }; };
  const seul = await joue(null); for (const pos of [{ x: 5.6, z: 1.6 }, { x: 5.9, z: 2.4 }, { x: 5.2, z: 3.4 }]) { const r = await joue(pos); assert.ok(r.pres > 0.48, `${r.pres.toFixed(2)} m de ${pos.x} ; ${pos.z}`); assert.ok(r.t - seul.t < 4.2, `${(r.t - seul.t).toFixed(1)} s de plus`); }
});
