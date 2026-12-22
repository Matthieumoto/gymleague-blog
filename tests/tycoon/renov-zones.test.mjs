// J3a, zones de la salle abandonnée (data/renov.js, sim/cleaning.js) : liste fermée, zones atteignables, seuil de 97 %, jamais en baisse,
// salle déjà propre des parties d'avant, visée et touche E, et preuve que le ménage ne change rien à la suite de la partie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, menage, POSE_SOIREE } from './helpers.mjs';

const EYE = 1.65;
const R = () => S('data/renov.js');
const partie = async (opts = {}) => { const { Game } = await S('game.js'); (await S('sim/visits.js')).resetPathCache(); const g = Game.fresh({ dev: true, ...opts }); g.events(); return g; };
const relue = async (g) => { const { Game } = await S('game.js'); return Game.restore(g.serialize(), { dev: true }); };
const vers = (o, p) => ({ x: p.x - o.x, y: p.y - o.y, z: p.z - o.z });
const croise = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
const pourcent = (g, id) => g.renov().zones.find((z) => z.id === id).percent;
const muet = (g) => assert.deepEqual(g.events(), [], 'le ménage n’annonce rien : chaque commande rend tout ce que l’affichage doit savoir');

// Ce que le joueur touche dans une zone : quelques points répartis sur le rectangle, le centre d'une toile, la face d'un drap.
function points(z, n = 8) {
  if (z.point) return [z.point];
  if (z.box) { const b = z.box; const y = Math.min(1.2, b.y1); return [{ x: (b.x0 + b.x1) / 2, y, z: b.z1 >= 10 ? b.z0 : b.z1 }]; }
  const k = (i) => (i + 0.5) / n; const { x0, x1 } = z.rect;
  return Array.from({ length: n * n }, (_, i) => ({ x: x0 + k(i % n) * (x1 - x0), t: k(Math.floor(i / n)) }))
    .map(({ x, t }) => (z.kind === 'glass' ? { x, y: z.rect.y0 + t * (z.rect.y1 - z.rect.y0), z: 0.02 } : { x, y: 0.01, z: z.rect.z0 + t * (z.rect.z1 - z.rect.z0) }));
}

test('liste fermée : 15 zones figées, 3 draps, 6 toiles, 2 vitres, 4 sols, avec l’outil de chaque genre', async () => {
  const { ZONES, ZONE_IDS, ZONE_BY_ID, ZONE_DONE, isBinary, REACH_OF, STROKE_R, MARKS } = await R();
  const n = (kind) => ZONES.filter((z) => z.kind === kind).length;
  assert.deepEqual([ZONES.length, n('sheet'), n('web'), n('glass'), n('floor')], [15, 3, 6, 2, 4]);
  assert.equal(new Set(ZONE_IDS).size, 15); assert.equal(ZONE_DONE, 97);
  const outil = { sheet: null, web: 'broom', glass: 'cloth', floor: 'broom' };
  for (const z of ZONES) {
    assert.ok(Object.isFrozen(z) && Object.isFrozen(z.stand) && ZONE_BY_ID[z.id] === z); assert.equal(z.tool, outil[z.kind], z.id);
    assert.equal(isBinary(z), ['sheet', 'web'].includes(z.kind), z.id); assert.ok(z.name && z.sec > 0, z.id);
    if (z.rect) assert.ok(z.areas.length && z.areas.every(Object.isFrozen), `${z.id} : aire montrée`);
  }
  assert.deepEqual([REACH_OF.broom, REACH_OF.cloth, STROKE_R.broom, STROKE_R.cloth], [3.3, 2, 0.55, 0.22]);
  assert.ok(MARKS.every((m) => m.x > 0 && m.x < 12 && m.z > 0 && m.z < 10 && m.w > 0 && m.d > 0));
});

test('chaque zone de sol tient dans la salle : ni comptoir, ni mur, ni pièce du personnel, ni recouvrement', async () => {
  const { ZONES } = await R(); const { ROOM, COUNTER, WALLS, STAFF_ZONES } = await S('sim/geometry.js'); const sols = ZONES.filter((z) => z.kind === 'floor');
  for (const z of sols) {
    const r = z.rect; assert.ok(r.x0 >= 0 && r.x1 <= ROOM.w && r.z0 >= 0 && r.z1 <= ROOM.d, z.id);
    for (const b of [COUNTER, ...WALLS, ...STAFF_ZONES]) assert.equal(croise(r, b), false, `${z.id} et ${b.id}`);
    for (const o of sols) if (o !== z) assert.equal(croise(r, o.rect), false, `${z.id} et ${o.id}`);
    assert.ok(z.areas.some((a) => a.x0 <= r.x0 && a.x1 >= r.x1 && a.z0 <= r.z0 && a.z1 >= r.z1), `${z.id} : l’aire montrée couvre ce qu’on frotte`);
  }
});

test('depuis l’appui de chaque zone : chemin exact, zone visée, E l’ouvre ; de trop loin, E refuse', async () => {
  const { ZONES, REACH_OF } = await R(); const g = await partie();
  for (const z of ZONES) {
    const chemin = g.playerPath(g.spawn(), z.stand); const fin = chemin?.at(-1); assert.ok(fin && Math.hypot(fin.x - z.stand.x, fin.z - z.stand.z) < 1e-6, `${z.id} : chemin jusqu’à l’appui`);
    const eye = { x: z.stand.x, y: EYE, z: z.stand.z }; const portee = REACH_OF[z.tool] ?? 2;
    const vue = points(z).filter((p) => Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z) <= portee).map((p) => g.aim(eye, vers(eye, p)));
    assert.ok(vue.some((a) => a?.id === z.id && a.kind === 'renov' && a.label === z.name), `${z.id} : visée depuis l’appui`);
    assert.deepEqual(g.interactAt(z.id, z.stand), { ok: true, message: '', open: 'renov', id: z.id });
  }
  assert.equal(g.interactAt('sheet_mirror', { x: 6, z: 1 }).code, 'too_far');
});

test('toute la surface d’une zone s’atteint : 97 % au moins, sans mur ni meuble devant', async () => {
  const { ZONES, REACH_OF } = await R(); const G = await S('sim/geometry.js'); const g = await partie(); const grid = g.playerGrid(); const vus = G.reachableCells(grid, g.spawn());
  const places = Array.from(vus.keys()).filter((i) => vus[i]).map((i) => ({ x: ((i % grid.cols) + 0.5) * grid.cell, z: (Math.floor(i / grid.cols) + 0.5) * grid.cell }));
  const caches = [...G.WALLS, ...G.FURNITURE, G.COUNTER];
  const coupe = (o, p, b) => { let t0 = 0; let t1 = 0.999; for (const [a, c, lo, hi] of [[o.x, p.x, b.x0, b.x1], [o.y, p.y, b.y0, b.y1], [o.z, p.z, b.z0, b.z1]]) { const d = c - a; if (Math.abs(d) < 1e-9) { if (a < lo || a > hi) return false; continue; } const [u, v] = [(lo - a) / d, (hi - a) / d].sort((x, y) => x - y); t0 = Math.max(t0, u); t1 = Math.min(t1, v); } return t0 <= t1; };
  for (const z of ZONES.filter((x) => x.rect)) {
    const pts = points(z, 14); const atteints = pts.filter((p) => places.some((q) => { const o = { x: q.x, y: EYE, z: q.z }; return Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) <= REACH_OF[z.tool] && !caches.some((b) => coupe(o, p, b)); }));
    assert.ok(atteints.length / pts.length >= 0.97, `${z.id} : ${Math.round((100 * atteints.length) / pts.length)} %`);
  }
});

test('le drap passe devant ce qu’il couvre ; une fois retiré, le comptoir et le sol se visent comme avant', async () => {
  const g = await partie(); const devant = { x: 4.75, y: EYE, z: 2.2 }; const comptoir = vers(devant, { x: 3.6, y: 0.9, z: 2.2 }); const sol = vers(devant, { x: 5.6, y: 0, z: 2.6 });
  assert.equal(g.aim(devant, comptoir).id, 'sheet_counter'); assert.equal(g.aim(devant, sol).id, 'floor_entry');
  menage(g); assert.equal(g.aim(devant, comptoir).id, 'counter'); assert.equal(g.aim(devant, sol), null);
  assert.equal(g.interactAt('floor_entry', { x: 5.6, z: 2.6 }).code, 'unknown', 'zone propre : plus une cible');
});

test('seuil : 96 % ne termine pas, 97 % passe à 100 ; arrondi vers le bas ; jamais en baisse', async () => {
  const g = await partie();
  assert.deepEqual(g.cleanZone('floor_left', 40.9), { ok: true, message: '', percent: 40, done: false, left: 15 });
  assert.deepEqual(g.cleanZone('floor_left', 12), { ok: true, message: '', percent: 40, done: false, left: 15 }, 'plus bas : accepté sans effet');
  assert.equal(g.cleanZone('floor_left', 96.99).percent, 96); assert.equal(g.renov().clean, false);
  assert.deepEqual(g.cleanZone('floor_left', 97), { ok: true, message: '', percent: 100, done: true, left: 14 });
  assert.deepEqual([g.cleanZone('floor_left', 100).code, g.cleanZone('floor_left', 5).percent], ['clean', 100]); muet(g);
  assert.equal(g.cleanZone('glass_left', -20).percent, 0); assert.equal(g.cleanZone('glass_left', 1e9).percent, 100);
});

test('drap et toile : 0 ou 100, rien entre les deux', async () => {
  const g = await partie();
  for (const id of ['sheet_mirror', 'web_3']) {
    for (const p of [1, 52, 99.9]) assert.deepEqual([g.cleanZone(id, p).percent, g.state.renov.zones[id]], [0, 0], `${id} à ${p}`);
    assert.deepEqual([g.cleanZone(id, 100).done, g.state.renov.zones[id]], [true, 100]);
  }
});

test('refus : zone inconnue, pourcentage illisible, salle déjà propre (renov null)', async () => {
  const g = await partie(); const avant = g.serialize();
  for (const id of ['sol', '', null, undefined, 'constructor', '__proto__', 4]) assert.deepEqual([g.cleanZone(id, 100).ok, g.cleanZone(id, 100).code], [false, 'unknown'], String(id));
  for (const p of [NaN, Infinity, '50', null, undefined, {}]) assert.equal(g.cleanZone('floor_left', p).code, 'unknown', String(p));
  assert.equal(g.serialize(), avant);
  g.state.renov = null; const r = g.cleanZone('floor_left', 100); assert.deepEqual([r.ok, r.code, r.message], [false, 'none', 'La salle est déjà propre.']);
  const v = g.renov(); assert.deepEqual([v.active, v.clean, v.left, v.zones.every((z) => z.percent === 100)], [false, true, 0, true]);
  assert.equal(g.photoReady(), false, 'partie d’avant : pas de photo');
});

test('dernière zone : chaque fin n’est rendue qu’une fois, la dernière dit qu’il ne reste rien ; la photo est prête', async () => {
  const g = await partie(); const { ZONE_IDS } = await R(); assert.equal(g.photoReady(), false);
  const rendus = ZONE_IDS.map((id) => g.cleanZone(id, 100)); assert.ok(rendus.every((r) => r.ok && r.done)); assert.deepEqual(rendus.map((r) => r.left), [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  assert.deepEqual([g.renov().clean, g.renov().left, g.photoReady()], [true, 0, true]);
  for (const id of ZONE_IDS) assert.equal(g.cleanZone(id, 100).code, 'clean'); muet(g);
});

test('ménage de développement : réservé au mode dev, muet, même état que zone par zone', async () => {
  const g = await partie(); assert.equal(g.devCleanAll().ok, true); muet(g); assert.equal(g.renov().clean, true);
  assert.deepEqual(g.state.renov, menage(await partie()).state.renov);
  const joueur = await partie({ dev: false }); assert.equal(joueur.devCleanAll().ok, false); assert.equal(joueur.renov().left, 15);
});

test('envoi : un pourcentage partiel attend l’envoi groupé, une fin part tout de suite', async () => {
  const g = await partie(); const vus = []; g.on((k) => vus.push(k));
  g.cleanZone('floor_desk', 30); g.cleanZone('floor_desk', 98); g.cleanZone('floor_desk', 100);
  assert.deepEqual(vus, ['soft', 'cmd', 'soft']);
});

test('sauvegarde : 15 entiers relus à l’identique, rien d’autre ; une partie d’avant garde null', async () => {
  const { ZONE_IDS } = await R(); const g = await partie(); const { migrate } = await S('sim/migrate.js');
  assert.deepEqual(Object.keys(g.state.renov), ['v', 'zones']); assert.deepEqual(Object.keys(g.state.renov.zones), [...ZONE_IDS]); assert.ok(Object.values(g.state.renov.zones).every((p) => p === 0));
  g.cleanZone('floor_right', 61.7); g.cleanZone('web_2', 100); const b = await relue(g);
  assert.deepEqual(b.state.renov, g.state.renov); assert.deepEqual([pourcent(b, 'floor_right'), pourcent(b, 'web_2')], [61, 100]);
  assert.ok(JSON.stringify(g.state.renov).length < 300);
  const v1 = { ...JSON.parse(g.serialize()), v: 1 }; delete v1.renov; assert.equal(migrate(v1).renov, null); assert.equal(migrate({ ...JSON.parse(g.serialize()), renov: null }).renov, null);
});

// --- Le ménage n'est pas une règle d'argent ni de hasard ------------------------------------------------------------------
async function premiereSoiree({ seed, avant, jours = 4 }) {
  const { devFastForward } = await S('game.js'); const g = await partie({ seed }); avant(g);
  g.interact('curtain'); g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); if (g.state.renov) menage(g);
  g.interact('trolley'); g.buy('bench_kit', 'k1'); g.place({ itemId: 'i1', x: 3, z: 5, rot: 0 }); for (const o of ['lot_force', 'lockers_mod', 'wc_kit']) g.buy(o, `k_${o}`);
  for (const [def, x, z, rot] of POSE_SOIREE) g.place({ uid: g.state.inventory.find((i) => i.def === def).uid, x, z, rot });
  for (const id of ['water', 'clean_wc', 'clean_sink']) g.interact(id); g.paint('#ff6a13', 'Les Forges'); g.interact('hours');
  assert.deepEqual([g.state.cashCents, g.objective().quest], [23500, 'Q04']); devFastForward(g.state, jours); return JSON.parse(g.serialize());
}
test('salle nettoyée ou partie d’avant : même hasard, même registre, mêmes clients, mêmes textes, sur 12 graines', async () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    const { renov: a, ...neuve } = await premiereSoiree({ seed, avant: () => {} }); const { renov: b, ...ancienne } = await premiereSoiree({ seed, avant: (g) => { g.state.renov = null; } });
    assert.ok(a && b === null); assert.deepEqual(neuve, ancienne, `graine ${seed}`);
  }
});

test('frotter ne tire rien au hasard, ne coûte et ne rapporte rien, et n’allonge pas le journal sauvegardé', async () => {
  const g = await partie(); const cles = ['rng', 'cashCents', 'ledger', 'eventSeq', 'eventsLog', 'seq', 'people', 'items', 't']; const photo = () => JSON.stringify(cles.map((k) => g.state[k]));
  const avant = photo(); g.cleanZone('floor_left', 50); menage(g); assert.equal(photo(), avant);
});
