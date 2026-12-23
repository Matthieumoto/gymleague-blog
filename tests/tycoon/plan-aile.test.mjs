// Aile du personnel tournée vers la salle (J1c) : comptoir face à +x, bureau et réserve derrière lui, commandes déplacées
// (interrupteur au bureau, vanne dans la réserve), file dans la salle, borne de badge, clients au comptoir face au joueur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, scene, etatApresQ03, firstEvening, salleNettoyee } from './helpers.mjs';

const geo = () => S('sim/geometry.js');
const EVENING = [['bench', 3, 5, 0], ['dumbbell_rack', 8, 6, 0], ['lockers', 11.75, 5, 1], ['wc', 1.5, 8, 0]];
const asItems = (list) => list.map(([def, x, z, rot], i) => ({ id: `p${i}`, def, x, z, rot, stored: false }));
const inside = (b, p) => p.x >= b.x0 && p.x <= b.x1 && p.z >= b.z0 && p.z <= b.z1;
const room = (g, id) => g.ROOMS.find((r) => r.id === id);
const EYE = 1.65;
const toward = (eye, p) => { const d = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z); return { x: (p.x - eye.x) / d, y: (p.y - eye.y) / d, z: (p.z - eye.z) / d }; };
const angle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

test('aile : comptoir face à la salle, passage derrière lui, bureau devant la réserve, tous deux sur le passage', async () => {
  const g = await geo(); const c = g.COUNTER;
  const passage = room(g, 'passage'); const office = room(g, 'office'); const reserve = room(g, 'reserve');
  assert.ok(c.z1 - c.z0 > (c.x1 - c.x0) * 2, 'le comptoir est long selon z : il regarde la salle (+x)');
  assert.ok(g.COUNTER_QUEUE.x > c.x1 && g.COUNTER_QUEUE.z > c.z0 && g.COUNTER_QUEUE.z < c.z1, 'le client se tient côté salle, face au comptoir');
  assert.ok(Math.abs(passage.x1 - c.x0) < 1e-9, 'le passage est juste derrière le comptoir');
  assert.ok(office.z0 < 0.01 && office.x0 < 0.01, 'le bureau est dans l’angle avant gauche');
  assert.ok(reserve.z0 > office.z1 && reserve.x0 < 0.01, 'la réserve est juste derrière le bureau');
  for (const id of ['office_door', 'reserve_door']) {
    const o = g.OPENINGS.find((x) => x.id === id);
    assert.ok(o.width >= 0.9 && Math.abs(o.x1 - passage.x0) < 1e-9 && o.z0 >= passage.z0 && o.z1 <= passage.z1, `${id} donne sur le passage`);
  }
  const wing = g.STAFF_ZONES.reduce((m, z) => Math.max(m, z.z1), 0);
  assert.ok(wing <= 4.3 + 1e-9, `l’aile s’arrête à z ${wing} : le mur gauche est libre au-delà`);
});

test('aile : passages d’au moins 0,9 m (couloir, portillon, portes) et place pour s’asseoir au PC et entrer dans la réserve', async () => {
  const g = await geo(); const passage = room(g, 'passage');
  assert.ok(passage.x1 - passage.x0 >= 0.9);
  for (const o of g.OPENINGS) assert.ok(o.width >= 0.9, `${o.id} : ${o.width} m`);
  const chair = g.FURNITURE.find((f) => f.id === 'chair'); const desk = g.FURNITURE.find((f) => f.id === 'desk');
  assert.ok(chair.z0 - room(g, 'office').z0 >= 0.9, 'on circule devant la chaise');
  assert.ok(desk.z0 - chair.z1 < 0.2 && desk.z0 >= chair.z1, 'la chaise est devant le bureau');
  const reserve = room(g, 'reserve');
  const front = g.FURNITURE.filter((f) => f.room === 'reserve' && f.x1 > 0.5).reduce((m, f) => Math.min(m, f.z0), reserve.z1);
  assert.ok(front - reserve.z0 >= 0.9, 'une bande libre de 0,9 m devant le chariot');
  assert.ok(g.FURNITURE.some((f) => f.id === 'shelves' && f.room === 'reserve') && g.FURNITURE.some((f) => f.id === 'trolley' && f.room === 'reserve'));
});

test('commandes : interrupteur général et ticket sur un mur du bureau, vanne et chariot dans la réserve, rien dans la salle', async () => {
  const g = await geo(); const { HOTSPOTS } = await S('data/hotspots.js');
  const office = room(g, 'office'); const reserve = room(g, 'reserve');
  const onWall = (r, p) => Math.min(p.x - r.x0, r.x1 - p.x, p.z - r.z0, r.z1 - p.z) < 0.06;
  for (const id of ['breaker', 'ticket']) assert.ok(inside(office, HOTSPOTS[id]) && onWall(office, HOTSPOTS[id]), `${id} au mur du bureau`);
  assert.ok(inside(reserve, HOTSPOTS.water) && onWall(reserve, HOTSPOTS.water), 'vanne au mur de la réserve');
  assert.ok(inside(reserve, HOTSPOTS.trolley));
  for (const id of ['breaker', 'ticket']) assert.equal(g.roomAt(HOTSPOTS[id].stand), 'office', `${id} s’actionne depuis le bureau`);
  for (const id of ['water', 'trolley']) assert.equal(g.roomAt(HOTSPOTS[id].stand), 'reserve', `${id} s’actionne depuis la réserve`);
});

test('textes : aucune mission, aucun appel ne renvoie à l’ancien emplacement', async () => {
  const { QUESTS } = await S('sim/quests.js'); const { CALLS } = await S('data/calls.js');
  const step = (q, id) => QUESTS.find((x) => x.id === q).steps.find((x) => x.id === id).text;
  assert.match(step('Q01', 'breaker'), /bureau/); assert.match(step('Q02', 'chassis'), /réserve/); assert.match(step('Q03', 'water'), /réserve/);
  const all = JSON.stringify([QUESTS, CALLS]);
  assert.doesNotMatch(all, /tableau électrique près de la porte|local technique/);
});

// Q01 à Q08 : chaque cible se rejoint à pied depuis l'apparition, puis se vise et se touche depuis l'endroit atteint.
test('Q01 à Q08 : chaque cible est atteinte à pied depuis l’apparition, puis visée à portée', async () => {
  const g = await geo(); const { findPlayerPath } = await S('sim/playerpath.js'); const { stepPlayer } = await S('sim/player.js');
  const { HOTSPOTS } = await S('data/hotspots.js'); const { aimAt, findTarget } = await S('sim/reach.js'); const st = await S('sim/state.js');
  for (const items of [[], asItems(EVENING), asItems([...EVENING, ['treadmill', 9, 2.5, 0], ['treadmill', 9.5, 8, 0]])]) {
    const grid = g.playerGrid(items); const state = await salleNettoyee(st.createState());
    state.items = items.map((i) => ({ ...i, dirt: 0, status: 'ok' })); state.quests.flags.ticketFound = true; state.quests.done.Q01 = 1;      // les horaires se posent le lendemain de la première nuit
    const goals = [...Object.entries(HOTSPOTS).map(([id, h]) => [id, h.stand]), ...['pc', 'counter'].map((id) => [id, g.PLAYER_ACCESS.find((a) => a.id === id)]), ['phone', g.PLAYER_ACCESS.find((a) => a.id === 'pc')]];
    const wc = items.find((i) => i.def === 'wc');
    if (wc) for (const id of ['clean_wc', 'clean_sink']) goals.push([id, { x: wc.x, z: wc.z + 1.3 }]);
    for (const [id, stand] of goals) {
      const path = findPlayerPath(grid, g.PLAYER_SPAWN, stand);
      assert.ok(path, `${id} : un chemin (${items.length} objets)`);
      let pos = { x: g.PLAYER_SPAWN.x, z: g.PLAYER_SPAWN.z };
      for (const q of path) pos = stepPlayer(pos, { x: q.x - pos.x, z: q.z - pos.z }, grid.solids);
      assert.ok(Math.hypot(pos.x - stand.x, pos.z - stand.z) < 0.05, `${id} : atteint en marchant (${pos.x.toFixed(2)} ; ${pos.z.toFixed(2)})`);
      const eye = { x: pos.x, y: EYE, z: pos.z }; const t = findTarget(state, id);
      assert.equal(aimAt(state, eye, toward(eye, t.point))?.id, id, `${id} : visé depuis (${pos.x.toFixed(2)} ; ${pos.z.toFixed(2)})`);
    }
  }
});

test('apparition : près de l’entrée, le comptoir et le fond de la salle dans le champ, jamais encombrée', async () => {
  const g = await geo(); const sp = g.PLAYER_SPAWN; const c = g.COUNTER;
  assert.ok(sp.x > g.DOOR.x0 && sp.x < g.DOOR.x1 && sp.z < 1.4, 'dans la zone de la porte, où rien ne se pose');
  const half = Math.atan(Math.tan((75 * Math.PI) / 360) * (16 / 9));   // demi-champ horizontal en 16/9
  const seen = (x, z) => angle(Math.atan2(x - sp.x, z - sp.z), sp.yaw) < half;
  assert.ok(seen(c.x1, c.z0) && seen(c.x1, c.z1), 'tout le comptoir est dans le champ');
  assert.ok(seen(g.ROOM.w / 2, g.ROOM.d) && seen(1, g.ROOM.d), 'le fond de la salle aussi');
});

test('file : dans la salle, devant le comptoir, ni la porte ni le portillon ne sont bouchés, chacun à 0,6 m au moins', async () => {
  const g = await geo(); const gate = g.OPENINGS.find((o) => o.id === 'staff_gate'); const BODY = 0.25;
  const spots = Array.from({ length: 7 }, (_, i) => g.queueSpot(i));
  const body = (p) => ({ x0: p.x - BODY, x1: p.x + BODY, z0: p.z - BODY, z1: p.z + BODY });
  const door = { x0: g.DOOR.x0, x1: g.DOOR.x1, z0: 0, z1: 1.4 };
  const front = { x0: gate.x1, x1: gate.x1 + 0.9, z0: gate.z0, z1: gate.z1 };
  spots.forEach((p, i) => {
    assert.ok(p.x > g.COUNTER.x1, `place ${i} côté salle`);
    assert.equal(g.overlaps(body(p), door), false, `place ${i} hors de la porte`);
    assert.equal(g.overlaps(body(p), front), false, `place ${i} hors du portillon`);
    for (const q of spots.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) >= 0.6, `place ${i} à distance des autres`);
  });
  assert.ok(spots.slice(0, 3).every((p) => p.z < g.COUNTER.z1), 'les premiers sont devant le comptoir');
});

// Aucune place de la file sous une machine : un client y attendrait debout dans l'objet.
const CORPS = 0.2;
test('file : une pose qui recouvre une place de la file est refusée (banc devant l’accueil, rack devant le comptoir)', async () => {
  const g = await geo(); const s = (await etatApresQ03()).state;
  for (const [def, x, z, rot] of [['bench', 5.75, 2.25, 0], ['dumbbell_rack', 4.25, 1, 3]]) {
    const r = g.validatePlacement(s, def, x, z, rot);
    assert.deepEqual([r.ok, r.code], [false, 'queue'], `${def} (${x} ; ${z}) : ${r.message}`); assert.match(r.message, /file d’attente/);
  }
});

test('file : aucune pose acceptée, au pas de 25 cm, ne laisse un client debout dans une machine', async () => {
  const g = await geo(); const { DEFS } = await S('data/catalog.js'); const s = (await etatApresQ03()).state;
  const bad = []; let ok = 0;
  for (const def of ['bench', 'dumbbell_rack', 'kettlebell_rack', 'treadmill', 'bike_upright']) for (let x = 3.5; x <= 7; x += 0.25) for (let z = 0; z <= 5; z += 0.25) for (let rot = 0; rot < 4; rot += 1) {
    const f = g.footprint(DEFS[def], x, z, rot);
    if (!g.QUEUE_SPOTS.some((p) => g.circleHitsBox(p, CORPS, f))) continue;
    if (g.validatePlacement(s, def, x, z, rot).ok) bad.push([def, x, z, rot]); else ok += 1;
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} poses acceptées sur une place`); assert.ok(ok > 100, 'le balayage a bien couvert la file');
});

test('file : une place déjà prise par un objet (vieille partie) ne bloque pas les autres poses ; un marquage au sol ne gêne personne', async () => {
  const g = await geo(); const s = (await etatApresQ03()).state;
  s.items.push({ id: 'vieux', def: 'kettlebell_rack', x: 5.25, z: 3, rot: 1, stored: false, dirt: 0, status: 'ok' });
  assert.equal(g.queueReach(s.items).includes(false), true);
  assert.equal(g.validatePlacement(s, 'treadmill', 9.5, 8, 0).ok, true);
  s.items.pop(); assert.equal(g.queueReach([...s.items, { id: 'sol', def: 'carry_lane', x: 5, z: 2.4, rot: 0, stored: false }]).every(Boolean), true);
});

test('comptoir : du poste de service on voit le banc de la première soirée et presque toute la salle, par-dessus un muret', async () => {
  const g = await geo(); const { Game } = await S('game.js'); const { lineOfSight } = await S('fp/layout.js'); const plan = Game.fresh().plan();
  assert.equal(lineOfSight(plan, g.COUNTER_STAND, { x: 3, z: 5 }), true, 'le banc');
  let all = 0; let hidden = 0;
  for (let x = 0.05; x < g.ROOM.w; x += 0.1) for (let z = 0.05; z < g.ROOM.d; z += 0.1) { if (g.inStaffZone({ x, z })) continue; all += 1; if (!lineOfSight(plan, g.COUNTER_STAND, { x, z })) hidden += 1; }
  assert.ok(hidden / all < 0.12, `${Math.round((100 * hidden) / all)} % de la salle cachée`);
  const reserve = room(g, 'reserve'); const low = g.WALLS.find((w) => w.id === 'wing_low'); const full = g.WALLS.find((w) => w.id === 'wing_back');
  assert.ok(full.x1 >= reserve.x1 && full.y1 === g.ROOM.h, 'la réserve reste fermée par un mur plein');
  assert.deepEqual([low.x0, low.x1, low.y0, low.y1], [full.x1, g.COUNTER.x1, 0, g.COUNTER.y1], 'le passage est fermé par un muret à hauteur de comptoir');
  assert.ok(g.playerBlockers([]).includes(low), 'on ne le traverse pas');
});

test('clients au comptoir : arrivés à leur place, ils regardent le joueur qui sert', async () => {
  const g = await etatApresQ03(); const G = await geo(); const serve = G.PLAYER_ACCESS.find((a) => a.id === 'counter');
  let v = null;
  for (let i = 0; i < 20000 && !v; i += 1) { g.advance(1 / 6); v = g.atCounter().find((x) => x.state === 'counter_wait' && x.counterWait > 3); }
  assert.ok(v, 'un client attend');
  const pose = g.visitorPoses().find((p) => p.id === v.id);
  assert.ok(angle(pose.heading, Math.atan2(serve.x - v.x, serve.z - v.z)) < 1e-9, `cap ${pose.heading}`);
  assert.ok(Math.sin(pose.heading) < -0.8, 'tourné vers le comptoir (−x)');
});

// --- Borne de badge ---------------------------------------------------------------------------
const MEMBRE = { id: 'mia', name: 'Mia', steps: [{ need: 'dumbbells', min: 5, required: true }] };
const ITEMS = [['dumbbell_rack', 8, 6, 0], ['lockers', 11.75, 5, 1]];

test('borne : meuble fixe à droite de la porte, côté salle ; personne ne la traverse, rien ne s’y pose', async () => {
  const g = await geo(); const st = await S('sim/state.js'); const k = g.KIOSK;
  assert.ok(k.x0 >= g.DOOR.x1 && k.x0 - g.DOOR.x1 < 1 && k.z0 > 0 && k.z1 < 1.6, 'juste à droite de la porte');
  assert.ok(g.FURNITURE.includes(k) && g.playerBlockers([]).includes(k), 'solide pour le joueur');
  const grid = g.buildGrid([]);
  const path = g.findPath(grid, { x: 6, z: 0.6 }, { x: 9, z: 0.9 });
  let p = { x: 6, z: 0.6 };
  for (const q of path) { for (let t = 0; t <= 1; t += 0.02) assert.equal(inside(k, { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }), false, 'un client la contourne'); p = q; }
  const r = g.validatePlacement(st.createState(), 'kettlebell_rack', 7.75, 1, 0);
  assert.deepEqual([r.ok, r.with], [false, 'kiosk']); assert.match(r.message, /borne/);
  assert.ok(g.findPath(grid, { x: 6, z: -3 }, g.BADGE_SPOT), 'on badge depuis l’entrée');
});

test('borne : l’abonné s’arrête une seconde réelle devant, un seul BadgeScanned, puis il entre', async () => {
  const g = await geo(); const { CFG } = await S('data/config.js'); const { atKiosk, motionOf } = await S('sim/visits.js');
  const s = await scene({ items: ITEMS, people: [MEMBRE] });
  let stopped = 0; let scans = 0; let entered = null;
  for (let i = 0; i < 200 && entered === null; i += 1) {
    s.run(1);
    const v = Object.values(s.state.visitors)[0]; if (!v) continue;
    scans = s.state.eventsLog.filter((e) => e.type === 'BadgeScanned').length;
    if (atKiosk(v)) {
      stopped += 1;
      assert.ok(Math.hypot(v.x - g.BADGE_SPOT.x, v.z - g.BADGE_SPOT.z) < 0.02, 'immobile devant la borne');
      assert.equal(scans, 1, 'le bip part à l’arrêt');
      const m = motionOf(v); if (stopped > 1) assert.ok(Math.sin(m.heading) > 0.9, 'une fois arrêté, tourné vers la borne');
    }
    if (v.state === 'to_locker') entered = i;
  }
  assert.equal(scans, 1); assert.notEqual(entered, null, 'il entre');
  assert.equal(stopped, CFG.speeds.normal, `arrêt de ${stopped} s de jeu, soit une seconde réelle à ×1`);
  assert.equal(CFG.badgeStopSec, CFG.speeds.normal);
});

test('borne : partie rechargée pendant l’arrêt, pas de second bip, aucun champ nouveau dans la visite', async () => {
  const { stepAll, atKiosk } = await S('sim/visits.js');
  const s = await scene({ items: ITEMS, people: [MEMBRE] });
  let v = null; let before = null;
  for (let i = 0; i < 200; i += 1) { s.run(1); v = Object.values(s.state.visitors)[0]; before ??= v && Object.keys(v).sort().join(); if (v && atKiosk(v)) break; }
  assert.ok(atKiosk(v)); assert.equal(Object.keys(v).sort().join(), before, 'mêmes champs sauvegardés qu’à l’arrivée');
  const again = JSON.parse(JSON.stringify(s.state)); again.pendingEvents = [];
  for (let i = 0; i < 12; i += 1) { again.t += 1; stepAll(again, 1); }
  assert.equal(again.eventsLog.filter((e) => e.type === 'BadgeScanned').length, 1);
  assert.notEqual(Object.values(again.visitors)[0].state, 'approach', 'il est entré');
});

test('borne : quatre abonnés à 2 s d’écart, un seul arrêté à la fois ; les autres badgent en passant, sans se superposer', async () => {
  const { atKiosk } = await S('sim/visits.js');
  const people = Array.from({ length: 4 }, (_, i) => ({ id: `m${i}`, name: `M${i}`, arriveIn: i * 2, steps: [{ need: 'dumbbells', min: 5, required: true }] }));
  const s = await scene({ items: ITEMS, people }); let most = 0; let near = Infinity; let stops = 0;
  for (let i = 0; i < 80; i += 1) {
    s.run(1); const vs = Object.values(s.state.visitors); const at = vs.filter(atKiosk); most = Math.max(most, at.length); stops += at.length;
    for (const v of at) for (const o of vs) if (o !== v && o.state === 'approach') near = Math.min(near, Math.hypot(o.x - v.x, o.z - v.z));
  }
  assert.equal(most, 1, 'jamais deux devant la borne'); assert.ok(stops > 0); assert.ok(near > 0.4, `personne n’entre dans celui qui badge (${near.toFixed(2)} m)`);
  assert.equal(s.state.eventsLog.filter((e) => e.type === 'BadgeScanned').length, 4, 'un bip chacun');
  assert.ok(Object.values(s.state.visitors).every((v) => v.state !== 'approach'), 'tous entrés');
});

test('borne : option coupée (badgeStop: false), l’abonné passe sans s’arrêter ; un prospect ne badge pas', async () => {
  const { atKiosk } = await S('sim/visits.js');
  const s = await scene({ items: ITEMS, people: [MEMBRE] }); s.state.flags.badgeStop = false;
  let stops = 0;
  for (let i = 0; i < 200; i += 1) { s.run(1); const v = Object.values(s.state.visitors)[0]; if (v && atKiosk(v)) stops += 1; }
  assert.equal(stops, 0); assert.equal(s.state.eventsLog.filter((e) => e.type === 'BadgeScanned').length, 1);
  assert.equal(atKiosk({ state: 'approach', member: false, timer: 3 }), false); assert.equal(atKiosk(null), false);
});

test('bip et légende : BadgeScanned donne un signal sonore discret, synthétisé', async () => {
  const { cueSnapshot, cuesBetween } = await S('fp/cues.js'); const { SOUNDS, CAPTIONS } = await S('fp/audio.js'); const { RECIPES } = await S('fp/sounds.js');
  const s = cueSnapshot({});
  assert.deepEqual(cuesBetween(s, s, [{ type: 'BadgeScanned', id: 5 }]), [{ cue: 'badge', id: 5 }]);
  assert.equal(typeof RECIPES[SOUNDS.BADGE], 'function'); assert.ok(CAPTIONS[SOUNDS.BADGE].length > 3);
});

test('soldes : la première soirée garde 386, 344 et 218 €, arrêt à la borne actif ou coupé', async () => {
  for (const badgeStop of [true, false]) for (const [sellTo, attendu] of [[['nora', 'malik', 'lucie', 'sami'], 38600], [['nora', 'malik', 'lucie'], 34400], [[], 21800]]) {
    const { state, day } = await firstEvening({ sellTo, flags: { badgeStop } });
    day.closeDay(state);
    assert.equal(state.cashCents, attendu, `badgeStop ${badgeStop}, ${sellTo.length} vente(s)`);
  }
});

// --- Partie enregistrée avec le plan d'avant (J1a) ----------------------------------------------
// Poses que l'ancien plan acceptait : casiers contre la façade à gauche (là où est le bureau), banc devant l'accueil ;
// clients dans l'ancienne file, le long de la façade.
async function partieDavant() {
  const g = await etatApresQ03(); const s = JSON.parse(g.serialize());
  Object.assign(s.items.find((i) => i.def === 'lockers'), { x: 1, z: 0.25, rot: 0 });
  Object.assign(s.items.find((i) => i.def === 'bench'), { x: 5.25, z: 2.5, rot: 0 });
  const dehors = s.items.find((i) => i.def === 'wc'); Object.assign(dehors, { x: 1, z: 8, rot: 0 });
  return s;
}

test('ancienne partie : les objets qui gênent le nouveau plan passent au stock, le reste ne bouge pas, la caisse non plus', async () => {
  const { Game } = await S('game.js'); const { relayoutMessage } = await S('sim/relayout.js'); const g = await geo();
  const s = await partieDavant();
  const r = Game.restore(JSON.stringify(s), { dev: true });
  assert.deepEqual(r.relayout.moved.map((m) => [m.def, m.code]).sort(), [['bench', 'queue'], ['lockers', 'staff']]);
  assert.deepEqual(r.state.items.filter((i) => !i.stored).map((i) => i.def).sort(), ['dumbbell_rack', 'wc']);
  assert.equal(r.state.cashCents, s.cashCents); assert.ok(r.cashCheck(), 'aucun mouvement d’argent');
  assert.match(relayoutMessage(r.relayout), /Module de quatre casiers/);
  assert.equal(r.place({ uid: r.state.inventory.find((i) => i.def === 'lockers').uid, x: 11.75, z: 5, rot: 1 }).ok, true, 'reposés ailleurs');
  assert.equal(g.stationIssue(r.state.items), null); assert.ok(g.queueReach(r.state.items).every(Boolean));
  assert.deepEqual(Game.restore(r.serialize(), { dev: true }).relayout, { moved: [], stuck: [] }, 'rangé une seule fois');
});

test('ancienne partie : un client dans l’ancienne file (bureau d’aujourd’hui) reprend la file et peut être servi', async () => {
  const { Game } = await S('game.js'); const g = await geo();
  const live = await etatApresQ03();
  for (let i = 0; i < 20000 && live.atCounter().length < 1; i += 1) live.advance(1 / 6);
  const v0 = live.atCounter()[0]; const s = JSON.parse(live.serialize());
  Object.assign(s.visitors[v0.id], { x: 0.65, z: 0.9, path: [{ x: 1.35, z: 0.9 }, { x: 0.65, z: 0.9 }], pathI: 1 });
  s.visits[v0.id] = s.visitors[v0.id];
  const r = Game.restore(JSON.stringify(s), { dev: true }); const v = r.state.visitors[v0.id];
  assert.ok(g.STAFF_ZONES.every((z) => !inside(z, v)), `client côté salle (${v.x} ; ${v.z})`);
  for (let i = 0; i < 60; i += 1) r.advance(1 / 6);
  assert.deepEqual([v.x, v.z], [g.COUNTER_QUEUE.x, g.COUNTER_QUEUE.z]);
  assert.equal(r.serve(v.id, { type: 'trial' }).ok, true);
  for (let i = 0; i < 400 && v.state === 'to_locker'; i += 1) r.advance(1 / 6);
  assert.equal(v.state, 'dressing', 'il rejoint les casiers');
});

test('vitrages : le bureau est derrière un film dépoli, le passage et le reste de la façade restent clairs', async () => {
  const { facadePanels, facadeSpans, facadePiers, kioskSpot } = await S('fp/layout.js'); const { Game } = await S('game.js'); const p = Game.fresh().plan();
  const panels = facadePanels(p, facadeSpans(p, facadePiers(p))); const office = p.rooms.find((r) => r.id === 'office');
  assert.deepEqual(panels.filter((x) => x.frosted).map((x) => [x.x0, x.x1]), [[office.x0, office.x1]]);
  assert.ok(panels.some((x) => !x.frosted && x.x0 > office.x1 && x.x0 < p.door.x0), 'le bout du passage donne sur la rue');
  assert.ok(panels.every((x) => p.walls.every((w) => w.z0 > 0.05 || w.y1 < p.room.h || x.x1 <= w.x0 || x.x0 >= w.x1)), 'aucun vitrage en travers d’une cloison');
  const k = kioskSpot(p); assert.ok(k.x >= p.door.x1 && k.y > 0.9 && k.y < 1.4, 'écran à portée de main');
});

test('déterminisme : même graine, même partie jusqu’au jour 4', async () => {
  const { clubEquipe } = await import('./helpers.mjs');
  const run = async () => { const g = await clubEquipe({ seed: 1812 }); g.devSkipTo(4); return JSON.stringify([g.state.cashCents, g.state.ledger, g.state.visits]); };
  assert.equal(await run(), await run());
});
