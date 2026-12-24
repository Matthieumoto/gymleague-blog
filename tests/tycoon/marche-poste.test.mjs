// Clients qui s'arrêtent, s'installent sur une machine et la quittent : jamais figés en pleine foulée, jamais à travers les montants.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const DT = 1 / 60; const DEG = Math.PI / 180;
const ecart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

test('arrivée : un but tout près, dans le dos, cap imposé : le corps y glisse et se pose en moins d’une seconde', async () => {
  const { bodyAt, stepBody } = await S('ui/people-path.js'); let b = bodyAt(0, 0, 0); const but = { x: 0, z: 0.08 };
  for (let i = 0; i < 60; i += 1) { const n = stepBody(b, but, DT, { heading: 0 }); assert.ok(Math.hypot(n.x - b.x, n.z - b.z) / DT < 0.7, 'un petit pas, pas un saut'); b = n; }
  assert.ok(Math.hypot(b.x, b.z - 0.08) < 0.02, `reste ${(0.08 - b.z).toFixed(3)} m`); assert.equal(b.walking, false); assert.ok(b.steps < 0.05); assert.ok(ecart(b.yaw, 0) < 0.01, 'il garde le cap demandé');
});

test('arrivée : dernier virage à 90, 135 ou 180°, puis cap imposé : personne ne reste en marche', async () => {
  const { bodyAt, stepBody } = await S('ui/people-path.js'); const figes = []; let n = 0;
  for (const v of [0.9, 1.1, 1.3]) for (const fin of [0.25, 0.5, 0.75]) for (const virage of [90, -90, 135, -135, 180]) for (const cap of [0, 90, 180, 270]) {
    const a = virage * DEG; const bout = [Math.sin(a) * fin, -3 - Math.cos(a) * fin]; let b = bodyAt(0, 0, 0); let s = 0; let g = [0, 0]; let calme = null;
    for (let i = 0; i < 60 * 8; i += 1) { s = Math.min(3 + fin, s + v * DT); const k = (s - 3) / fin; g = s <= 3 ? [0, -s] : [bout[0] * k, -3 + (bout[1] + 3) * k]; const fini = s >= 3 + fin; b = stepBody(b, { x: g[0], z: g[1] }, DT, { heading: fini ? cap * DEG : null }); if (fini && !b.walking) calme ??= i; if (b.walking) calme = null; }
    n += 1; if (calme === null || Math.hypot(g[0] - b.x, g[1] - b.z) > 0.03 || ecart(b.yaw, cap * DEG) > 0.05) figes.push([v, fin, virage, cap, Math.hypot(g[0] - b.x, g[1] - b.z).toFixed(3)].join(' '));
  }
  assert.equal(n, 180); assert.deepEqual(figes, []);
});

// Emprise pleine d'une machine à hauteur du corps, dans son repère : montants, barre chargée, console. L'assise n'y est pas : on y va.
const PLEIN = Object.freeze({ bench: [[-1.05, 1.05, -0.62, -0.32]], treadmill: [[-0.5, 0.5, -1.05, -0.12]], bike_upright: [[-0.25, 0.25, -0.5, -0.12]], pec_fly: [[-0.6, 0.6, 0.02, 0.6]], lat_pulldown: [[-0.35, 0.35, -0.5, -0.36], [-0.8, 0.8, 0.05, 0.7]], leg_curl: [[0.18, 0.5, -0.6, 0.1]], cable_station: [[-0.55, 0.55, -0.65, -0.3], [-0.55, -0.46, -0.65, 0.65], [0.46, 0.55, -0.65, 0.65]], rower: [[-0.3, 0.3, -1.1, -0.2]], pullup_bar: [[-0.57, 0.57, -0.48, -0.38], [-0.58, -0.49, -0.6, 0.6], [0.49, 0.58, -0.6, 0.6]], incline_bench: [[-0.65, 0.65, -0.7, -0.3]] });
const dedans = (p, r, [x0, x1, z0, z1]) => p.x > x0 - r && p.x < x1 + r && p.z > z0 - r && p.z < z1 + r;
const long = (a, b, n = 40) => Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n }));

test('installation : le chemin contourne les montants, des deux côtés, et finit près de l’assise', async () => {
  const { BOARDING, boardingOf } = await S('fp/boarding.js'); const { DEFS } = await S('data/catalog.js'); const { MOVE_OF } = await S('ui/people-machines.js'); const { accessSide } = await S('data/facing.js'); assert.deepEqual(Object.keys(BOARDING).sort(), Object.keys(PLEIN).sort());
  for (const [def, boites] of Object.entries(PLEIN)) for (const side of [1, -1]) {
    const b = boardingOf(def, side); const depart = { x: 0, z: accessSide(def) * (DEFS[def].d / 2 + 0.45) }; const pts = [depart, ...b.way, b.at]; assert.ok(MOVE_OF[def]);
    for (let i = 1; i < pts.length; i += 1) for (const p of long(pts[i - 1], pts[i])) for (const r of boites) assert.ok(!dedans(p, 0.14, r), `${def} côté ${side} : ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
    assert.ok(def === 'treadmill' ? Math.hypot(b.at.x, b.at.z - 1.011) < 0.3 : Math.hypot(b.at.x, b.at.z) < 1.1, `${def} : au bout de la bande, ou près de l’assise`); assert.ok(Number.isFinite(b.yaw)); if (BOARDING[def].side) assert.equal(Math.sign(b.at.x), BOARDING[def].side, 'le mécanisme occupe l’autre côté');
  }
  assert.equal(boardingOf('constructor', 1), null); assert.equal(boardingOf('dumbbell_rack', 1), null);
});

test('installation : on monte et on descend du côté libre, jamais dans un mur ni dans la machine voisine', async () => {
  const { NARROW, boardingOf, sidesOf } = await S('fp/boarding.js'); const { DEFS } = await S('data/catalog.js'); const it = (def, x, z, rot = 0, id = def) => ({ id, def, x, z, rot }); const salle = { w: 12, d: 10 };
  const seul = it('bench', 6, 5); assert.deepEqual(sidesOf(seul, [seul], { room: salle }), { in: 1, out: -1 }, 'monté d’un côté, descendu de l’autre'); const droite = it('bench', 11.2, 5); assert.deepEqual(sidesOf(droite, [droite], { room: salle }), { in: 1, out: 1 }, 'le modèle est tourné : sa droite est à gauche du plan'); const gauche = it('bench', 0.8, 5); assert.deepEqual(sidesOf(gauche, [gauche], { room: salle }), { in: -1, out: -1 });
  const tapis = it('treadmill', 6, 3); const voisin = it('treadmill', 7, 3, 0, 'b'); assert.deepEqual(sidesOf(tapis, [tapis, voisin], { room: salle }), { in: 1, out: -1 }, 'on monte par l’arrière : le tapis voisin ne gêne pas'); const banc2 = it('bench', 7.4, 5, 0, 'b'); assert.deepEqual(sidesOf(seul, [seul, banc2], { room: salle }), { in: 1, out: 1 }); assert.deepEqual(sidesOf(seul, [seul, { ...banc2, stored: true }], { room: salle }), { in: 1, out: -1 }, 'une machine rangée ne gêne pas');
  const colle = (def, w) => { const l = [-1, 0, 1].map((k) => it(def, 6 + k * w, 5, 0, `c${k}`)); return sidesOf(l[1], l, { room: salle }); }; for (const def of ['bike_upright', 'lat_pulldown', 'leg_curl']) { const { w } = DEFS[def]; const s = colle(def, w); assert.equal(Math.abs(s.in), NARROW, `${def} : collé des deux côtés, au plus près`); assert.equal(s.in, s.out); const b = boardingOf(def, s.in); assert.ok([...b.way, b.at].every((p) => Math.abs(p.x) <= w / 2), 'jamais dans la machine voisine'); } assert.deepEqual(colle('treadmill', DEFS.treadmill.w), { in: 1, out: -1 }); assert.equal(Math.abs(colle('bench', 1.3).in), NARROW); assert.deepEqual(boardingOf('bench', NARROW).at, { x: 0, z: 0.98 }, 'par les pieds du banc');
  const tourne = it('bench', 6, 9.2, 1); assert.equal(sidesOf(tourne, [tourne], { room: salle }).in, sidesOf(tourne, [tourne], { room: salle }).out, 'tournée contre le mur du fond'); const mur = [{ x0: 6.8, x1: 7, z0: 2, z1: 8 }]; assert.deepEqual(sidesOf(seul, [seul], { room: salle, solids: mur }), { in: 1, out: 1 }); assert.deepEqual(sidesOf(it('leg_curl', 6, 5), [], { room: salle }), { in: -1, out: -1 });
});

test('trajet : le guide suit les points un à un, attend le corps et s’arrête au dernier', async () => {
  const { guideAlong } = await S('ui/people-route.js'); let g = { x: 0, z: 0, points: [{ x: 1, z: 0 }, { x: 1, z: 2 }] }; const vus = []; for (let i = 0; i < 100; i += 1) { g = guideAlong(g, 0.05); vus.push([g.x, g.z]); assert.ok(Object.isFrozen(g)); }
  assert.deepEqual([g.x, g.z, g.points.length], [1, 2, 0]); assert.ok(vus.every(([x, z]) => z === 0 || x === 1), 'il ne coupe pas le coin'); const un = guideAlong({ x: 0, z: 0, points: [{ x: 0.02, z: 0 }, { x: 0.02, z: 1 }] }, 0.05); assert.ok(Math.abs(un.z - 0.03) < 1e-9, 'le reste du pas passe au point suivant'); assert.equal(guideAlong({ x: 3, z: 4, points: [] }, 1).x, 3);
});

// Corps factice, avec un bassin : même contrat que people-model.js.
const THREE = await import('three');
function gens() {
  const moves = { info: () => ({ duree: 2, boucle: true, vitesse: 1.3 }), place: (n) => (n === 'course' ? [0, 0.28, 0.12, 0] : [0, 0, 0, 0]), pace: (n, s, v) => v / 1.3 }; const couche = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, Math.PI, 0, 'YXZ'));
  const create = async (id) => {
    const bones = Object.fromEntries(['Head', 'LEye', 'REye', 'Pelvis', 'LFoot', 'RFoot', 'LToe0', 'RToe0'].map((n) => [n, new THREE.Object3D()])); bones.Pelvis.position.y = 0.9; const body = new THREE.Group(); body.add(...Object.values(bones)); const group = new THREE.Group(); group.add(body); let actuel = null; const joue = [];
    const hips = (n) => (n === 'developpe' ? { p: new THREE.Vector3(0, 0.55, 0.1), q: couche.clone() } : { p: new THREE.Vector3(0, 0.9, 0), q: new THREE.Quaternion() });
    return { id, sex: 'h', group, body, bones, parts: {}, moves, joue, hips, action: { time: 0, reset: () => ({ play() {} }) }, get move() { return actuel; }, play(n) { actuel = n; if (joue.at(-1) !== n) joue.push(n); }, dress() {}, shape() {}, veil() {}, lookAt() {}, update() { const h = hips(actuel); bones.Pelvis.position.lerp(h.p, 0.2); bones.Pelvis.quaternion.slerp(h.q, 0.2); }, part: () => null, hold() {}, dispose() {} };
  };
  return { create, load: async () => {}, loadMoves: async () => {}, memory: () => 0, dispose: async () => {} };
}
async function scene(def, rot = 0) {
  const { createPeople3d } = await S('ui/people3d.js'); const { accessPoint } = await S('sim/geometry.js'); const { DEFS } = await S('data/catalog.js'); const { modelRot } = await S('data/facing.js'); const p3d = createPeople3d({ people: gens() }); const monde = new THREE.Scene(); const m = p3d.createPerson('client', { name: 'Hugo' }); monde.add(m); await p3d.ready(); const machine = new THREE.Group(); machine.position.set(6, 0, -5); machine.rotation.y = modelRot({ def, rot }) * Math.PI / 2; monde.add(machine); const suivis = []; const rig = { follow: (p, dt, k) => suivis.push(k), relax: () => false };
  const image = (v, station) => { p3d.updatePerson(m, v, DT, 0, station); p3d.settle(DT); monde.updateMatrixWorld(true); return m; }; const acces = accessPoint(DEFS[def], 6, 5, rot); const bassin = () => m.userData.person.bones.Pelvis.getWorldPosition(new THREE.Vector3()); const local = (p) => machine.worldToLocal(p.clone());
  return { p3d, m, machine, image, acces, bassin, local, suivis, poste: { group: machine, defId: def, rig, sides: { in: 1, out: -1 } } };
}

test('banc : il fait le tour, s’assoit de côté, se couche ; son bassin ne passe ni par la barre ni par les montants ; il repart de l’autre côté', async () => {
  for (const [def, rot] of [['bench', 0], ['bench', 1], ['treadmill', 2], ['lat_pulldown', 3]]) {
    const s = await scene(def, rot); const { m, image, acces, poste } = s; const { trip } = m.userData; let v = { x: acces.x, z: acces.z, state: 'queued', heading: 0 }; for (let i = 0; i < 60; i += 1) image(v, poste); assert.equal(trip.phase, null); v = { ...v, state: 'use' }; let avant = s.bassin(); let sens = null; let sec = 0; const phases = []; const boites = PLEIN[def];
    const suit = () => { const b = s.bassin(); assert.ok(b.distanceTo(avant) < 0.12, `${def} : saut de ${b.distanceTo(avant).toFixed(2)} m, ${trip.phase}`); avant = b; const q = m.userData.person.bones.Pelvis.getWorldQuaternion(new THREE.Quaternion()); assert.ok(!sens || q.angleTo(sens) < 0.2, `${def} ${trip.phase} : il bascule de ${(q.angleTo(sens ?? q) * 180 / Math.PI).toFixed(0)}° en une image`); sens = q; const l = s.local(b); if (def !== 'lat_pulldown' || trip.phase !== 'monter') for (const r of boites) assert.ok(!dedans(l, 0.05, r), `${def} ${trip.phase} : ${l.x.toFixed(2)}, ${l.z.toFixed(2)}`); if (phases.at(-1) !== trip.phase) phases.push(trip.phase); };
    while (trip.phase !== 'assis' && sec < 9) { image(v, poste); suit(); sec += DT; } assert.ok(sec < 6, `${def} : ${sec.toFixed(1)} s pour s’installer`); assert.deepEqual(phases, ['aller', 'monter', 'assis']); assert.ok(m.userData.person.joue.includes('marche'), 'à pied'); image(v, poste); const place = m.userData.person.moves.place(m.userData.job.move, 'h'); assert.ok(s.local(m.position).distanceTo(new THREE.Vector3(...place)) < 1e-6, 'exactement sur sa machine'); assert.ok(Math.abs(m.rotation.x) + Math.abs(m.rotation.z) < 1e-9); assert.ok(s.suivis.length > 0 && s.suivis[0] < 0.1 && s.suivis.at(-1) === 1, 'la barre quitte ses crochets en douceur');
    // Il s'en va : la simulation marche déjà devant lui.
    let loin = 0; for (let i = 0; i < 60 * 12 && trip.phase !== null || i < 5; i += 1) { loin = Math.min(4, loin + 1.4 * DT); const d = [[0, 1], [-1, 0], [0, -1], [1, 0]][rot]; v = { x: acces.x + d[0] * loin * 0.2 - d[1] * loin, z: acces.z + d[1] * loin * 0.2 + d[0] * loin, state: 'choose' }; image(v, null); suit(); }
    assert.deepEqual(phases, ['aller', 'monter', 'assis', 'descendre', 'suivre', null], def); for (let i = 0; i < 90; i += 1) image(v, null); assert.ok(Math.hypot(m.position.x - v.x, m.position.z + v.z) < 0.03, 'il a rejoint la simulation');
  }
});

test('poste : partie reprise, déjà installé ; attente écourtée ou saut de la simulation, il ne reste pas en route', async () => {
  const a = await scene('bench'); a.image({ x: a.acces.x, z: a.acces.z, state: 'use' }, a.poste); assert.equal(a.m.userData.trip.phase, 'assis', 'à l’ouverture, il est déjà couché');
  const b = await scene('bench'); const v = { x: b.acces.x, z: b.acces.z, state: 'queued', heading: 0 }; for (let i = 0; i < 30; i += 1) b.image(v, null); for (let i = 0; i < 40; i += 1) b.image({ ...v, state: 'use' }, b.poste); assert.equal(b.m.userData.trip.phase, 'aller'); for (let i = 0; i < 300; i += 1) b.image({ ...v, state: 'choose' }, null); assert.equal(b.m.userData.trip.phase, null); assert.ok(Math.hypot(b.m.position.x - v.x, b.m.position.z + v.z) < 0.03);
  for (let i = 0; i < 400; i += 1) b.image({ ...v, state: 'use' }, b.poste); assert.equal(b.m.userData.trip.phase, 'assis'); b.image({ x: 1, z: 1, state: 'choose' }, null); b.image({ x: 1, z: 1, state: 'choose' }, null); assert.equal(b.m.userData.trip.phase, null); assert.ok(Math.hypot(b.m.position.x - 1, b.m.position.z + 1) < 0.03, 'téléporté avec elle');
});

test('retard : le corps semé rejoint la simulation à pied au lieu de sauter ; trop loin derrière, il est reposé près d’elle', async () => {
  const s = await scene('bench'); let v = { x: 2, z: 2, state: 'walk', heading: 0 }; for (let i = 0; i < 20; i += 1) s.image(v, null); let avant = s.m.position.clone(); let saut = 0; const vite = (sec, vitesse) => { for (let i = 0; i < sec * 60; i += 1) { v = { ...v, x: v.x + vitesse * DT }; s.image(v, null); saut = Math.max(saut, s.m.position.distanceTo(avant)); avant = s.m.position.clone(); } };
  for (let i = 0; i < 30; i += 1) s.image({ ...v, pose: 'badge' }, null); avant = s.m.position.clone(); v = { ...v, x: v.x + 1.3, z: v.z + 0.4 }; vite(1.5, 0); assert.ok(saut < 0.12, `fin de badge : saut de ${saut.toFixed(2)} m`); v = { ...v, x: v.x + 1.3 }; vite(0.1, 0); assert.ok(saut > 1, 'la simulation l’a déplacé d’un coup : il est posé près d’elle'); saut = 0; vite(2.5, 2.8); assert.ok(saut < 0.12, `saut de ${saut.toFixed(2)} m`); for (let i = 0; i < 240; i += 1) s.image(v, null); assert.ok(Math.abs(s.m.position.x - v.x) < 0.03); saut = 0; vite(3, 9); assert.ok(Math.abs(s.m.position.x - v.x) < 9, 'jamais plus de quelques mètres derrière'); assert.ok(saut > 1, 'il est reposé près d’elle');
});

test('place affichée : pendant l’installation, le nom et la visée suivent le bassin, sans saut', async () => {
  const s = await scene('bench'); let v = { x: s.acces.x, z: s.acces.z, state: 'queued', heading: 0 }; for (let i = 0; i < 30; i += 1) s.image(v, s.poste); v = { ...v, state: 'use' }; let avant = null; const u = s.m.userData; const place = () => u.hip ?? s.m.position; for (let i = 0; i < 60 * 7; i += 1) { s.image(v, s.poste); const p = { x: place().x, z: place().z }; if (avant) assert.ok(Math.hypot(p.x - avant.x, p.z - avant.z) < 0.15, `${u.trip.phase} : ${Math.hypot(p.x - avant.x, p.z - avant.z).toFixed(2)} m`); avant = p; } assert.equal(u.trip.phase, 'assis'); assert.ok(u.hip); for (let i = 0; i < 500; i += 1) s.image({ ...v, state: 'choose' }, null); assert.equal(u.hip, null);
});

test('temps du jeu sauté (outil de réglage, robot) : chacun est reposé à sa place, sans refaire le tour de sa machine', async () => {
  const s = await scene('bench'); const v = { x: s.acces.x, z: s.acces.z, state: 'use' }; s.image(v, s.poste); for (let i = 0; i < 20; i += 1) s.image(v, s.poste); s.image({ ...v, state: 'wait_decision', skipped: true }, null); s.image({ ...v, state: 'wait_decision' }, null); assert.equal(s.m.userData.trip.phase, null); assert.ok(Math.hypot(s.m.position.x - v.x, s.m.position.z + v.z) < 0.03); s.image({ ...v, skipped: true }, s.poste); assert.equal(s.m.userData.trip.phase, 'assis');
  const { createCrowd } = await S('ui/crowd.js'); const p = (await S('game.js')).Game.fresh().plan(); const avant = globalThis.document; globalThis.document = { createElement: () => ({ getContext: () => null }) }; try { const vus = []; const people3d = { createPerson() { const m = new THREE.Group(); m.userData = {}; return m; }, updatePerson(m, w) { vus.push(Boolean(w.skipped)); }, disposePerson() {} }; const foule = createCrowd(new THREE.Group(), p, { stage: { people3d }, items: { station: () => null, lend() {} } }); const state = { t: 63000, day: 1, visitors: { v: { id: 'v', personId: 'q', x: 5, z: 5, state: 'choose' } }, people: {}, queue: [], items: [] }; foule.update(state, DT); state.t += 0.5; foule.update(state, 0.25); state.t += 7.5; foule.update(state, 0.25); state.t += 120; Object.assign(state.visitors.v, { x: 9, z: 6 }); assert.deepEqual(foule.anchorOf('v'), { x: 9, z: 6 }, 'avant même l’image suivante'); foule.update(state, DT); state.t += 0.1; foule.update(state, DT); state.day = 2; foule.update(state, DT); assert.deepEqual(vus, [false, false, false, true, false, true]); } finally { if (avant === undefined) delete globalThis.document; else globalThis.document = avant; }
});

test('poste sans côtés connus (page labo) : on s’installe d’où l’on est, sans tour ni saut', async () => {
  const s = await scene('bench'); const poste = { ...s.poste, sides: undefined }; const v = { x: 5, z: 4, state: 'choose', heading: 0 }; for (let i = 0; i < 30; i += 1) s.image(v, null); let avant = s.m.position.clone(); const { trip } = s.m.userData; const suit = (w, st, n) => { for (let i = 0; i < n; i += 1) { s.image(w, st); assert.ok(s.m.position.distanceTo(avant) < 0.12, `${s.m.position.distanceTo(avant).toFixed(2)} m`); avant = s.m.position.clone(); } };
  suit({ ...v, state: 'use' }, poste, 60); assert.equal(trip.phase, 'assis'); suit(v, null, 90); assert.equal(trip.phase, null); assert.ok(Math.hypot(s.m.position.x - 5, s.m.position.z + 4) < 0.03);
});
