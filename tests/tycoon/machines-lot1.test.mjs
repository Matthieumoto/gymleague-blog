// Lot 1, machines : achetables, posables, utilisées par les clients et par le héros, animées, chargées seulement quand elles servent, et admises par
// le vrai serveur. Une ligne par machine dans ATTENDU ; tout le reste se vérifie de la même façon pour chacune.
import './three-node.mjs';
import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs'; import { dirname, join, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
import { S, clubEquipe, scene } from './helpers.mjs'; import { refus, suite } from './helpers/allegee.mjs';
const JEU = resolve(dirname(fileURLToPath(import.meta.url)), '../../static/jeux/gym-tycoon'); const THREE = await import('three');
const [{ DEFS, OFFERS }, { firstSpot }, { EXERCISES }, { PIECES }, { boardingOf }, { heroPose, liftOf }, { MOVE_OF, syncMachine, tieParts }, { createMoves }, { createRig }, { startFiles }, { MACHINE_MODELS }, { gainOf, shelves }, { NEED_LABEL }, { FITTED, LATE_MOVES }] = await Promise.all(['data/catalog.js', 'sim/goals.js', 'data/training.js', 'data/pieces.js', 'fp/boarding.js', 'fp/herolift.js', 'ui/people-machines.js', 'ui/people-moves.js', 'ui/rigs.js', 'ui/assets-start.js', 'ui/assets-machines.js', 'ui/pc/shop.js', 'data/texts.js', 'ui/people-data.js'].map(S));
const donnees = JSON.parse(readFileSync(join(JEU, 'assets/people/mouvements.json'), 'utf8')); const tardifs = JSON.parse(readFileSync(join(JEU, 'assets/people/mouvements-lot1.json'), 'utf8')); const moves = createMoves(donnees); moves.add(tardifs.mouvements);

// def : [offre, prix, revente, besoin, mouvement, rayon de la boutique]
const ATTENDU = Object.freeze({
  cable_station: ['cable_station_buy', 26000, 13000, 'lat', 'poulie', 'machines'],
  rower: ['rower_buy', 20000, 9000, 'rower', 'rameur', 'cardio'],
  pullup_bar: ['pullup_bar_buy', 12000, 5400, 'pull', 'traction', 'free'],
  incline_bench: ['incline_bench_buy', 17000, 7600, 'bench', 'incline', 'free'],
});
// Nœuds du .glb, avec leur place et leurs longueurs : les vraies pièces, sans charger le modèle.
function pieces(def) {
  const f = readFileSync(join(JEU, `assets/models/${def}.glb`)); const { nodes } = JSON.parse(f.subarray(20, 20 + f.readUInt32LE(12))); const g = new THREE.Group();
  for (const n of nodes) { const o = new THREE.Object3D(); o.name = n.name; o.position.set(...(n.translation ?? [0, 0, 0])); o.quaternion.set(...(n.rotation ?? [0, 0, 0, 1])); o.userData = { ...(n.extras ?? {}) }; g.add(o); } return g;
}
const club = async () => { const g = await clubEquipe({ seed: 4 }); g.state.flags.catalogOpen = true; g.state.cashCents = Math.max(g.state.cashCents, 60000); return g; };
const poser = (g, offre) => { const r = g.buy(offre, `m${offre}`); assert.ok(r.ok, r.message); const inv = g.state.inventory.at(-1); const at = firstSpot(g.state, inv.def); assert.ok(at, 'une place'); assert.ok(g.place({ uid: inv.uid, ...at }).ok); return g.state.items.at(-1); };

for (const [def, [offre, prix, revente, besoin, geste, rayon]] of Object.entries(ATTENDU)) {
  test(`${def} : prix, revente, besoin, rayon de la boutique`, () => {
    const o = OFFERS[offre]; assert.deepEqual([o.priceCents, o.delivers, o.lot1, DEFS[def].resale], [prix, [def], true, revente]); assert.ok(DEFS[def].provides[besoin] >= 1); assert.ok(NEED_LABEL[besoin]); assert.match(gainOf(def), /^\+1/);
    assert.ok(shelves().find((s) => s.id === rayon).has({ def }));
  });
  test(`${def} : achetée, posée, le héros y fait sa série entière`, async () => {
    const g = await club(); const it = poser(g, offre); assert.equal(g.trainView(it.id).ok, true, g.trainView(it.id).message); assert.equal(g.startSet(it.id, {}).ok, true); let r; for (let i = 0; i < 40 && !r?.end; i += 1) r = g.rep(1);
    assert.equal(r.end.reason, 'whole'); assert.ok(Object.values(r.end.gains).some((v) => v > 0));
  });
  test(`${def} : un client qui la demande s’y installe et finit`, async () => {
    const sc = await scene({ items: [[def, 6, 6, 0], ['lockers', 11.75, 5, 1]], people: [{ id: 'ana', steps: [{ need: besoin, min: 8, required: true }] }] }); let dessus = false;
    for (let i = 0; i < 1800 && sc.visitOf('ana')?.steps[0].status !== 'done'; i += 1) { sc.run(2); dessus ||= sc.visitOf('ana')?.stationId === 't1'; }
    assert.equal(sc.visitOf('ana').steps[0].status, 'done'); assert.ok(dessus, 'sur la machine');
  });
  test(`${def} : pièces à essuyer dans l’emprise, montée hors de la machine`, () => {
    const { w, d } = DEFS[def]; for (const p of PIECES[def].pieces) for (const b of p.boxes) assert.ok(b.x0 >= -w / 2 - 0.03 && b.x1 <= w / 2 + 0.03 && b.z0 >= -d / 2 - 0.03 && b.z1 <= d / 2 + 0.03, p.id); assert.ok(boardingOf(def, 1));
  });
  test(`${def} : le geste existe pour les deux corps, le héros le joue, la fonte ou le siège suit sans se décrocher`, () => {
    assert.equal(MOVE_OF[def], geste); assert.ok(FITTED.includes(geste)); const lift = liftOf(def); assert.equal(lift.move, geste); assert.equal(lift.on, true); assert.ok(Math.abs(Object.values(EXERCISES[def].gains).reduce((a, b) => a + b, 0) - 1) < 1e-9);
    for (const sexe of ['h', 'f']) { const { duree, boucle } = moves.info(geste, sexe); assert.equal(boucle, true); for (let t = 0; t <= 6; t += 0.25) { const p = heroPose(def, t); assert.ok(p.time >= 0 && p.time <= duree + 0.01, `${t} : ${p.time}`); } }
    const g = pieces(def); const rig = createRig(g, def); const repos = g.children.map((o) => [...o.position.toArray(), o.rotation.x, o.scale.y]);
    for (const sexe of ['h', 'f']) for (const poids of [0.3, 1]) for (let k = 0; k <= 24; k += 1) {
      const t = k / 24 * moves.info(geste, sexe).duree; rig.follow({ move: geste, sex: sexe, moves, part: (n) => moves.part(geste, sexe, n, t) }, 0, poids); verifie[def]?.(g);
    }
    for (let i = 0; i < 400 && rig.relax(0.05); i += 1); g.children.forEach((o, i) => [...o.position.toArray(), o.rotation.x, o.scale.y].forEach((v, j) => assert.ok(Math.abs(v - repos[i][j]) < 2e-3, `${o.name} revient`)));
  });
  test(`${def} : modèle livré, chargé seulement après l’ouverture`, () => {
    assert.ok(existsSync(join(JEU, `assets/models/${def}.glb`))); assert.ok(Object.hasOwn(MACHINE_MODELS, def)); const noms = new Set(pieces(def).children.map((o) => o.name)); for (const n of MACHINE_MODELS[def].moving) assert.ok(noms.has(n), n);
    assert.ok(!startFiles({ items: [{ def }] }).models.includes(def));
  });
}
// Ce qui doit rester vrai à chaque instant : le bout du câble est sur l'attache, la pile ne descend jamais sous son repos.
const bout = (cable, crochet) => { const l = cable.userData.longueur * cable.scale.y + crochet; return new THREE.Vector3(0, -l, 0).applyEuler(cable.rotation).add(cable.position); };
const verifie = {
  incline_bench(g) { const { y, z } = g.getObjectByName('barre').position; assert.ok(y > 0.9 && y < 1.7 && z > -0.5 && z < 0.1, `${y} ${z}`); },
  rower(g) {
    const n = (k) => g.getObjectByName(k); assert.ok(bout(n('chaine'), n('chaine').userData.etrier).distanceTo(n('poignee').position) < 1e-6, 'chaîne décrochée'); assert.ok(n('siege').position.z > 0.13 && n('siege').position.z < 0.62, `siège ${n('siege').position.z}`);
    assert.ok(n('poignee').position.y > 0.7 && n('poignee').position.y < 0.86 && n('poignee').position.z < 0.45); assert.ok(n('chaine').scale.y > 0.99, 'la chaîne ne rentre pas dans le carter');
  },
  cable_station(g) {
    const n = (k) => g.getObjectByName(k); assert.ok(bout(n('cable_avant'), n('cable_avant').userData.etrier).distanceTo(n('barre').position) < 1e-6, 'câble décroché'); assert.ok(n('barre').position.y > 0.7 && n('barre').position.y < 1.72);
    const monte = n('pile_mobile').position.y - n('pile_mobile').userData.rest; assert.ok(monte >= 0 && monte < 0.6, String(monte)); assert.ok(Math.abs(n('cable').scale.y * n('cable').userData.longueur + monte - n('cable').userData.longueur) < 1e-6);
  },
};

test('machines du lot 1 : le vrai serveur admet l’achat, la pose et les séries', async () => {
  const base = await clubEquipe({ seed: 4 }); base.state.flags.catalogOpen = true; const envois = [base.serialize()];
  for (const [def, [offre]] of Object.entries(ATTENDU)) { let j = base.state.day; while (base.state.cashCents < OFFERS[offre].priceCents && j < 60) { j += 2; base.devSkipTo(j); envois.push(base.serialize()); } const it = poser(base, offre); assert.ok(base.startSet(it.id, {}).ok); for (let i = 0, r = null; i < 40 && !r?.end; i += 1) r = base.rep(1); envois.push(base.serialize()); assert.ok(base.state.items.some((i) => i.def === def)); }
  assert.deepEqual(refus(suite(envois)), []);
});
test('gestes livrés à part : jamais au départ, un seul fichier pour toutes ces machines, et les gestes communs ne changent pas', () => {
  const attendus = Object.values(ATTENDU).map((a) => a[4]).sort(); assert.deepEqual([...LATE_MOVES].sort(), attendus); assert.deepEqual(Object.keys(tardifs.mouvements).sort(), attendus); const communs = createMoves(donnees); for (const n of attendus) assert.equal(communs.info(n, 'h'), null);
  const f = readFileSync(join(JEU, 'assets/people/animations-lot1.glb')); const g = JSON.parse(f.subarray(20, 20 + f.readUInt32LE(12))); assert.deepEqual(g.animations.map((a) => a.name).sort(), attendus.flatMap((n) => [`${n}.f`, `${n}.h`]).sort());
  communs.add({ developpe: null, poulie: tardifs.mouvements.poulie }); assert.equal(communs.info('developpe', 'h'), moves.info('developpe', 'h')); assert.ok(communs.names.includes('poulie')); assert.equal(Object.hasOwn(donnees.mouvements, 'poulie'), false);
});
test('un groupe sans pièces, ou une machine inconnue : rien ne casse', () => { const g = new THREE.Group(); for (const def of [...Object.keys(ATTENDU), 'constructor', undefined]) assert.doesNotThrow(() => { tieParts(def, g); syncMachine(MOVE_OF[def] ?? 'constructor', g, () => null); }); });
