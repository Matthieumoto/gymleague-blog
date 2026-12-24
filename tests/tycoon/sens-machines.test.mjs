// Sens des machines : on arrive par le point d'accès de la simulation, donc par les pieds du banc, l'arrière du tapis, l'assise des machines
// guidées, l'avant des râteliers, des casiers et de la cabine. Une machine par test ; les parties sauvegardées gardent x, z et rot.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S } from './helpers.mjs';

const JEU = resolve(dirname(fileURLToPath(import.meta.url)), '../../static/jeux/gym-tycoon'); const THREE = await import('three'); const { DEFS } = await S('data/catalog.js'); const { PIECES } = await S('data/pieces.js'); const { accessSide, halfTurn, modelRot } = await S('data/facing.js');
const { accessPoint, useZone } = await S('sim/geometry.js'); const { toModel, toPlan } = await S('fp/rub.js'); const { boardingOf } = await S('fp/boarding.js');

// Ce qu'on touche en premier en arrivant, et ce qui est au fond (null : le milieu de l'emprise). Noms des pièces : data/pieces.js.
const ARRIVEE = Object.freeze({
  bench: ['seat', 'bar'], treadmill: ['belt', 'console'], bike_upright: ['saddle', 'console'], pec_fly: ['seat', 'stack'], lat_pulldown: ['seat', 'plates'], leg_curl: ['pads', 'back'],
  cable_station: ['feet', 'stack'], rower: ['seat', 'fan'], pullup_bar: ['feet', 'steps'], incline_bench: ['seat', 'bar'], dumbbell_rack: ['low', 'top'], kettlebell_rack: ['low', 'top'], carry_lane: ['start', 'end'], lockers: ['door_1', null], wc: ['door', null],
});
// Pièce mobile du fichier .glb qui dit le même sens, sans passer par pieces.js : [nœud, au fond ?].
const NOEUD = Object.freeze({ bench: ['barre', true], treadmill: ['bouton_arret', true], bike_upright: ['selle', false], lat_pulldown: ['assise', false], cable_station: ['barre', true], rower: ['poignee', true], incline_bench: ['barre', true] });
const milieu = (def, id) => { if (!id) return { x: 0, y: 0, z: 0 }; const { boxes } = PIECES[def].pieces.find((p) => p.id === id); const b = boxes[0]; return { x: 0, y: (b.y0 + b.y1) / 2, z: (b.z0 + b.z1) / 2 }; };
const noeud = (def, nom) => { const f = readFileSync(join(JEU, `assets/models/${def}.glb`)); const { nodes } = JSON.parse(f.subarray(20, 20 + f.readUInt32LE(12))); const [x, y, z] = nodes.find((n) => n.name === nom).translation; return { x, y, z }; };

test('sens : toutes les machines du catalogue sont vérifiées', () => { assert.deepEqual(Object.keys(ARRIVEE).sort(), Object.keys(DEFS).filter((d) => !DEFS[d].comfort).sort()); });

for (const [def, [devant, fond]] of Object.entries(ARRIVEE)) test(`sens : ${DEFS[def].name} (${def}), on arrive du bon côté, aux quatre rotations`, () => {
  for (let rot = 0; rot < 4; rot += 1) {
    const it = { def, x: 6, z: 5, rot }; const acces = accessPoint(DEFS[def], it.x, it.z, rot); const zone = useZone(DEFS[def], it.x, it.z, rot); const loin = (p) => Math.hypot(p.x - acces.x, p.z - acces.z);
    assert.ok(loin(toPlan(it, milieu(def, devant))) < loin(toPlan(it, milieu(def, fond))) - 0.005, `rot ${rot} : ${devant} avant ${fond ?? 'le milieu'}`);
    if (NOEUD[def]) { const [nom, auFond] = NOEUD[def]; const d = loin(toPlan(it, noeud(def, nom))); assert.ok(auFond ? d > loin(it) : d < loin(it) + 0.2, `rot ${rot} : ${nom} du fichier .glb`); }
    // Le modèle dessiné (rotation.y = modelRot × 90°) et les pièces à essuyer sont dans le même repère.
    const vu = new THREE.Vector3(...Object.values(milieu(def, devant))).applyMatrix4(new THREE.Matrix4().makeRotationY(modelRot(it) * Math.PI / 2).setPosition(it.x, 0, -it.z)); const p = toPlan(it, milieu(def, devant)); assert.ok(Math.hypot(vu.x - p.x, vu.y - p.y, vu.z + p.z) < 1e-9);
    assert.equal(Math.sign(toModel(it, { ...acces, y: 0 }).z), accessSide(def)); if (!DEFS[def].walkable) assert.ok((acces.x - it.x) * ((zone.x0 + zone.x1) / 2 - it.x) + (acces.z - it.z) * ((zone.z0 + zone.z1) / 2 - it.z) > 0, 'le point d’accès est du côté de la zone dessinée au sol');
    // Il s'installe depuis ce côté : ses derniers pas ne contournent pas la machine.
    for (const cote of [1, -1]) { const b = boardingOf(def, cote); if (b) for (const q of [...b.way, b.at]) assert.ok(loin(toPlan(it, { ...q, y: 0 })) < DEFS[def].d, `rot ${rot}, côté ${cote}`); }
  }
});

test('sens : un demi-tour pour le banc, le tapis, le vélo et les machines du lot 1 seulement ; ni la partie ni la simulation ne le savent', () => {
  assert.deepEqual(Object.keys(DEFS).filter((d) => halfTurn(d)), ['bench', 'bike_upright', 'treadmill', 'cable_station', 'rower', 'pullup_bar', 'incline_bench']); assert.deepEqual([0, 1, 2, 3, -1].map((rot) => modelRot({ def: 'bench', rot })), [2, 3, 0, 1, 1]); assert.equal(modelRot({ def: 'lockers', rot: 3 }), 3); assert.equal(halfTurn('constructor'), 0);
  for (const f of ['sim/geometry.js', 'sim/reach.js', 'sim/stations.js', 'sim/visits.js', 'game.js']) assert.doesNotMatch(readFileSync(join(JEU, 'js', f), 'utf8'), /facing\.js/, f);
  for (const f of ['ui/items.js', 'ui/render.js', 'ui/dirt-items.js', 'fp/rub.js', 'fp/boarding.js']) assert.match(readFileSync(join(JEU, 'js', f), 'utf8'), /modelRot/, f);
});
