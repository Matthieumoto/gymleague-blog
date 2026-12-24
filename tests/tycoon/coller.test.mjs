// Coller les machines (retours de la bêta) : au mur, dans un coin et l'une contre l'autre, à zéro centimètre, quel que soit le pas de la grille.
// La place du client devant une machine reste gardée ; rien n'est réservé sur les côtés. Les clients circulent dans une salle pleine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, scene, etatApresQ03 } from './helpers.mjs';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const vide = async () => { const s = (await S('sim/state.js')).createState(); s.items = []; return s; };
const pose = (s, def, x, z, rot, id = `t${s.items.length}`) => { s.items.push({ id, def, x, z, rot, stored: false, serviceable: true, status: 'ok', dirt: 0, wear: 0, occ: null, queue: [] }); return s.items.at(-1); };
const outils = async () => ({ ...(await S('sim/geometry.js')), ...(await S('sim/magnet.js')), DEFS: (await S('data/catalog.js')).DEFS });

// Murs de la salle : bord à toucher, rotation du dos contre lui, et un endroit libre le long du mur (centre de l'autre axe).
const MURS = Object.freeze({
  fond: { a: 'z', bord: 'z1', a_zero: (g) => g.ROOM.d, dos: 2, le_long: 6 }, droite: { a: 'x', bord: 'x1', a_zero: (g) => g.ROOM.w, dos: 1, le_long: 5.5 },
  gauche: { a: 'x', bord: 'x0', a_zero: () => 0, dos: 3, le_long: 7.2 }, facade: { a: 'z', bord: 'z0', a_zero: () => 0, dos: 0, le_long: 10.7, flancs: [1] },
  reserve: { a: 'z', bord: 'z0', a_zero: () => 4.3, dos: 0, le_long: 1.2, flancs: [3] },
});
const au_mur = (m, dedans, long) => { const s = m.bord.endsWith('1') ? -1 : 1; const v = m.zero + s * dedans; return m.a === 'x' ? { x: v, z: long } : { x: long, z: v }; };

test('au mur : chaque machine, chaque mur, dos et flancs, à zéro centimètre, aux deux pas de grille, en visant le pied du mur ou près de lui', async () => {
  const g = await outils(); let cas = 0;
  for (const [nom, brut] of Object.entries(MURS)) for (const id of Object.keys(g.DEFS)) {
    const m = { ...brut, zero: brut.a_zero(g) }; const flancs = m.flancs ?? [(m.dos + 1) % 4, (m.dos + 3) % 4];      // façade et réserve : un seul flanc a la place devant
    for (const rot of [m.dos, ...flancs]) for (const step of [0.5, 0.25]) {
      const s = await vide(); if (id === 'lockers' && nom === 'reserve') continue;      // les casiers demandent un mur extérieur
      const f0 = g.footprint(g.DEFS[id], 0, 0, rot); const demi = m.a === 'x' ? f0.x1 : f0.z1; const autre = m.a === 'x' ? f0.z1 : f0.x1;
      // Une grande machine couchée le long du mur a besoin d'un peu plus de champ que le milieu prévu.
      const long = nom === 'reserve' ? Math.max(m.le_long, autre) : nom === 'gauche' ? Math.max(m.le_long, 4.3 + autre + 0.3) : nom === 'facade' ? Math.min(Math.max(m.le_long, 9.65 + autre), 12 - autre) : m.le_long;
      for (const vise of [...(nom === 'reserve' ? [] : [-0.6]), 0, 0.1, demi - 0.15, demi, demi + 0.19]) {
        const p = g.settle(id, au_mur(m, vise, long + 0.03), rot, { step, items: s.items }); const f = g.footprint(g.DEFS[id], p.x, p.z, rot);
        assert.ok(near(f[m.bord], m.zero), `${id} ${nom} rot ${rot} pas ${step} visé à ${vise} : bord à ${f[m.bord]}`); cas += 1;
      }
      const p = g.settle(id, au_mur(m, 0, long), rot, { step, items: s.items }); const r = g.validatePlacement(s, id, p.x, p.z, rot);
      assert.equal(r.ok, true, `${id} ${nom} rot ${rot} en (${p.x} ; ${p.z}) : ${r.message}`);
    }
  }
  assert.ok(cas > 1500, `${cas} visées`);
});

test('dans un coin : chaque machine, dos et flanc à zéro, aux deux pas', async () => {
  const g = await outils(); const coins = [[12, 10, 2], [12, 10, 1], [0, 10, 2], [0, 10, 3], [12, 0, 0], [12, 0, 1]];
  for (const id of Object.keys(g.DEFS)) for (const [cx, cz, rot] of coins) for (const step of [0.5, 0.25]) for (const d of [0, Math.min(0.4, g.DEFS[id].d / 2 + 0.15)]) {
    const s = await vide(); const p = g.settle(id, { x: cx ? cx - d : d, z: cz ? cz - d : d }, rot, { step, items: [] }); const f = g.footprint(g.DEFS[id], p.x, p.z, rot);
    assert.ok(near(cx ? f.x1 : f.x0, cx) && near(cz ? f.z1 : f.z0, cz), `${id} coin ${cx},${cz} rot ${rot} : ${JSON.stringify(f)}`);
    const r = g.validatePlacement(s, id, p.x, p.z, rot); assert.equal(r.ok, true, `${id} coin ${cx},${cz} rot ${rot} : ${r.message}`);
  }
});

test('sans l’aimant aussi : un bord posé pile sur le mur est accepté, un millimètre plus loin est refusé', async () => {
  const g = await outils(); const s = await vide();
  for (const id of ['bench', 'dumbbell_rack', 'lat_pulldown', 'treadmill']) { const { w, d } = g.DEFS[id]; assert.equal(g.validatePlacement(s, id, w / 2, 7, 0).ok, true, `${id} flanc`); assert.equal(g.validatePlacement(s, id, w / 2 - 0.001, 7, 0).code, 'outside'); assert.equal(g.validatePlacement(s, id, 6, 10 - d / 2, 2).ok, true, `${id} dos`); }
});

test('côte à côte : chaque paire de machines se touche sans aucun jour, façades alignées, et la pose est acceptée des deux côtés', async () => {
  const g = await outils(); const ids = Object.keys(g.DEFS).filter((d) => !['lockers', 'carry_lane'].includes(d)); let paires = 0;
  for (const a of ids) for (const b of ids) for (const cote of [1, -1]) for (const jour of [-0.3, 0.02, 0.19]) {
    const s = await vide(); const un = pose(s, a, 7, 7.13, 2); const w = (g.DEFS[a].w + g.DEFS[b].w) / 2;      // hors de la grille exprès
    const avant = un.z - g.DEFS[a].d / 2; const p = g.settle(b, { x: 7 + cote * (w + jour), z: avant + g.DEFS[b].d / 2 + 0.11 }, 2, { step: 0.5, items: s.items });
    const f = g.footprint(g.DEFS[b], p.x, p.z, 2); const fa = g.footprint(g.DEFS[a], un.x, un.z, 2);
    if (jour < 0 && Math.abs(w + jour) < g.DEFS[a].w / 2) continue;      // visé dans la voisine : rien à coller
    assert.ok(near(cote > 0 ? f.x0 : f.x1, cote > 0 ? fa.x1 : fa.x0), `${a} puis ${b}, jour ${jour} : ${f.x0} contre ${fa.x1}`); assert.ok(near(f.z0, fa.z0), `${b} aligné sur ${a} : ${f.z0} contre ${fa.z0}`);
    const r = g.validatePlacement(s, b, p.x, p.z, 2); assert.equal(r.ok, true, `${a} puis ${b} : ${r.message}`); paires += 1;
  }
  assert.ok(paires > 300, `${paires}`);
});

test('dos à dos, et casiers en rang contre le mur : collés aussi', async () => {
  const g = await outils(); let s = await vide(); pose(s, 'treadmill', 6, 7.1, 2); let p = g.settle('treadmill', { x: 6.1, z: 9.25 }, 0, { step: 0.5, items: s.items });
  assert.ok(near(p.z - 2.09 / 2, 7.1 + 2.09 / 2), `dos à dos : ${p.z}`); s = await vide(); pose(s, 'lockers', 11.75, 5, 1); p = g.settle('lockers', { x: 11.9, z: 7.12 }, 1, { step: 0.5, items: s.items }); assert.deepEqual({ ...p }, { x: 11.75, z: 7 }); assert.equal(g.validatePlacement(s, 'lockers', p.x, p.z, 1).ok, true);
});

test('l’avant ne se colle pas : une machine tournée vers le mur garde la grille et se fait refuser, avec une raison', async () => {
  const g = await outils(); const s = await vide(); const p = g.settle('treadmill', { x: 6, z: 8.9 }, 0, { step: 0.5, items: [] }); assert.deepEqual({ ...p }, { x: 6, z: 9 });
  const r = g.validatePlacement(s, 'treadmill', 6, 8.5, 0); assert.equal(r.code, 'zone_outside'); assert.match(r.message, /tourne-la/);
});

test('loin de tout, l’aimant rend la grille de toujours ; une machine rangée ou celle qu’on déplace n’attire rien', async () => {
  const g = await outils(); const s = await vide(); pose(s, 'bench', 6, 6, 0, 'b'); s.items[0].stored = true;
  assert.deepEqual({ ...g.settle('dumbbell_rack', { x: 7.62, z: 6.1 }, 0, { step: 0.5, items: s.items }) }, { x: 7.5, z: 6 }); s.items[0].stored = false;
  assert.deepEqual({ ...g.settle('bench', { x: 7.62, z: 6.1 }, 0, { step: 0.5, items: s.items, ignoreId: 'b' }) }, { x: 7.5, z: 6 }); assert.deepEqual({ ...g.settle('inconnu', { x: 1.234, z: 2 }, 0) }, { x: 1.234, z: 2 });
});

test('refus gardés : la place devant une autre, la porte, la file, un accès ; chacun dit pourquoi', async () => {
  const g = await outils(); const s = (await etatApresQ03()).state; const refus = (def, x, z, rot) => { const r = g.validatePlacement(s, def, x, z, rot); assert.ok(r.ok || r.message.length > 10); return r.code; };
  assert.equal(refus('kettlebell_rack', 3, 6.3, 0), 'zone_taken', 'devant le banc'); assert.equal(refus('kettlebell_rack', 3, 7.6, 0), undefined, 'au-delà de sa profondeur'); assert.equal(refus('bike_upright', 6, 0.6, 0), 'door'); assert.equal(refus('bike_upright', 4.45, 1.1, 0), 'queue'); assert.equal(refus('lockers', 9, 0.25, 0), 'player_access');
  assert.equal(refus('dumbbell_rack', 8, 5.2, 0), 'zone_blocked', 'dans sa propre place'); assert.equal(refus('carry_lane', 3, 6.6, 1), undefined, 'un marquage au sol passe devant une machine');
});

test('la barre du banc compte : deux bancs se touchent par leurs disques, et rien n’entre dans la largeur des disques', async () => {
  const g = await outils(); const { PIECES } = await S('data/pieces.js'); const disques = PIECES.bench.pieces.find((p) => p.id === 'plates').boxes; const large = Math.max(...disques.map((b) => b.x1)) * 2; const tol = 0.03;
  assert.ok(g.DEFS.bench.w >= large - tol && g.DEFS.bench.w <= large + tol, `emprise ${g.DEFS.bench.w}, disques ${large}`); const s = await vide(); pose(s, 'bench', 6, 6, 0);
  assert.equal(g.validatePlacement(s, 'bench', 7.8, 6, 0).code, 'overlap'); assert.equal(g.validatePlacement(s, 'bench', 7.9, 6, 0).ok, true); assert.equal(g.validatePlacement(s, 'dumbbell_rack', 7.2, 6, 0).code, 'overlap');
});

test('partie en cours : un poste qu’on n’atteint qu’en frôlant les disques du banc le reste, et rien n’est rangé', async () => {
  const g = await outils(); const { storeMisplaced } = await S('sim/relayout.js'); const s = await vide();
  // Coin fermé par un banc et des râteliers : le seul passage, 35 cm entre son châssis et le mur, est sous ses disques.
  pose(s, 'bench', 1, 6.5, 0); for (const z of [7.075, 8.245, 9.415]) pose(s, 'dumbbell_rack', 2.2, z, 3); pose(s, 'kettlebell_rack', 0.75, 9.75, 2);
  const avant = JSON.stringify(s.items); assert.equal(g.narrowed(s.items), true, 'le châssis seul compte pour passer'); assert.deepEqual([...storeMisplaced(s).moved], []); assert.equal(JSON.stringify(s.items), avant); assert.equal(g.stationIssue(s.items), null); assert.equal(g.validatePlacement(s, 'treadmill', 9.5, 8, 0).ok, true, 'et les autres poses se font');
  s.items = s.items.slice(1); assert.equal(g.narrowed(s.items), false, 'sans banc, la vraie emprise');
});

// Salle pleine de machines collées : un rang contre le mur du fond, un contre chaque mur, et un îlot dos à dos au milieu.
const RANGS = Object.freeze([
  [['lockers', 0, 5.4, 3], ['wc', 0, 7.2, 3]], [['bench', 3.3, 10, 2], ['bench', 5.2, 10, 2], ['bench', 7.1, 10, 2], ['bike_upright', 8.4, 10, 2], ['bike_upright', 8.95, 10, 2], ['bike_upright', 9.5, 10, 2], ['lat_pulldown', 10.6, 10, 2]],
  [['treadmill', 12, 2.6, 1], ['treadmill', 12, 3.55, 1], ['treadmill', 12, 4.45, 1], ['pec_fly', 12, 5.5, 1]], [['dumbbell_rack', 5.6, 4.9, 0], ['dumbbell_rack', 6.8, 4.95, 0], ['kettlebell_rack', 5.6, 4.35, 2]],
]);
async function sallePleine() {
  const g = await outils(); const s = await vide();
  for (const [def, x, z, rot] of RANGS.flat()) { const p = g.settle(def, { x, z }, rot, { step: 0.25, items: s.items }); const r = g.validatePlacement(s, def, p.x, p.z, rot); assert.equal(r.ok, true, `${def} en (${p.x} ; ${p.z}) : ${r.message}`); pose(s, def, p.x, p.z, rot); }
  return { g, s };
}
test('salle pleine de machines collées : seize machines sans jour, chaque poste et chaque place de la file atteints', async () => {
  const { g, s } = await sallePleine(); assert.equal(s.items.length, 16); assert.equal(g.stationIssue(s.items), null); assert.ok(g.queueReach(s.items).every(Boolean));
  const f = s.items.map((it) => ({ id: it.id, ...g.footprint(g.DEFS[it.def], it.x, it.z, it.rot) })); let colles = 0; let murs = 0;
  for (const a of f) { if ([a.x0, a.z0, a.x1 - 12, a.z1 - 10].some((v) => near(v, 0))) murs += 1; for (const b of f) if (a.id < b.id) { assert.equal(g.overlaps(a, b), false); const [dx, dz] = [Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1), Math.max(a.z0, b.z0) - Math.min(a.z1, b.z1)]; if ((near(dx, 0) && dz < -0.05) || (near(dz, 0) && dx < -0.05)) colles += 1; } }
  assert.equal(murs, 13, 'treize machines contre un mur'); assert.ok(colles >= 12, `${colles} contacts`);
});

test('une soirée dans cette salle : douze abonnés s’entraînent, personne ne traverse une machine ni ne reste coincé', async () => {
  const { s: plein, g } = await sallePleine(); const besoins = ['bench', 'dumbbells', 'bike', 'run'];
  const people = Array.from({ length: 12 }, (_, i) => ({ id: `m${i}`, name: `M${i}`, arriveIn: i * 25, patienceMin: 30, steps: [{ need: besoins[i % 4], min: 6, required: true }, { need: besoins[(i + 1) % 4], min: 5, required: true }] }));
  const sc = await scene({ items: plein.items.map((it) => [it.def, it.x, it.z, it.rot]), people }); const boites = sc.state.items.map((it) => ({ def: it.def, ...g.footprint(g.DEFS[it.def], it.x, it.z, it.rot) })); const { tick } = await S('sim/day.js');
  let present = 0; for (let i = 0; i < 5400; i += 1) { tick(sc.state, 1); const vs = Object.values(sc.state.visitors); present = Math.max(present, vs.length); for (const v of vs) for (const b of boites) assert.ok(!(v.x > b.x0 + 0.03 && v.x < b.x1 - 0.03 && v.z > b.z0 + 0.03 && v.z < b.z1 - 0.03), `${v.personId} dans ${b.def} (${v.x.toFixed(2)} ; ${v.z.toFixed(2)}), ${v.state}`); }
  assert.ok(present >= 8, `${present} présents`); const visites = Object.values(sc.state.visits).filter((v) => /^m\d/.test(v.personId)); assert.equal(visites.length, 12);
  for (const v of visites) assert.ok(v.closed && v.steps.every((x) => x.status === 'done' && !['BLOCKED', 'MISSING'].includes(x.cause)), `${v.personId} : ${JSON.stringify(v.steps.map((x) => [x.status, x.cause]))}`);
  assert.equal(Object.keys(sc.state.visitors).length, 0, 'tout le monde est ressorti');
});

test('pose : on ne s’enferme pas derrière une machine', async () => {
  const g = await outils(); const s = await vide(); pose(s, 'lat_pulldown', 11.25, 7.6, 1); const coin = { x: 11.6, z: 9.6 };
  const r = g.validatePlacement(s, 'bench', 10.5, 9.05, 3, null, { player: coin }); assert.equal(r.ok, false); assert.equal(g.validatePlacement(s, 'bench', 6, 6, 0, null, { player: coin }).ok, true);
});

// --- La pose en main (ui/placectl.js) ---------------------------------------------------------------------------------------
const viewTo = (fx, fz, x, z, y = 0) => { const [dx, dz] = [x - fx, z - fz]; return { eye: { x: fx, y: 1.65, z: fz }, yaw: Math.atan2(dx, dz), pitch: Math.atan2(y - 1.65, Math.hypot(dx, dz)) }; };
async function enMain(def, items = []) {
  const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); g.state.items = []; for (const [d, x, z, rot] of items) pose(g.state, d, x, z, rot); g.state.inventory.push({ uid: 'inv900', def, offer: 'x' });
  const { createPlaceControl } = await S('ui/placectl.js'); const vus = []; const pc = createPlaceControl({ game: g, renderer: { setGhost: (...a) => vus.push(a) }, hud: { setPlacement() {} } }); pc.start({ uid: 'inv900', def }); return { g, pc, vus };
}
test('en main : viser le mur lui-même, à hauteur d’yeux ou à son pied, colle la machine ; R la garde collée ; le clic la pose là', async () => {
  const { g, pc } = await enMain('bench'); pc.key('rotate'); pc.key('rotate'); for (const y of [0, 0.8, 1.6]) { const look = pc.frame({ view: 'fp', ...viewTo(6.1, 7, 6.1, 10, y), player: { x: 6.1, z: 7 } }); assert.deepEqual([pc.state.z, look.ok], [9.34, true], `visé à ${y} m : ${look.message}`); }
  pc.key('rotate'); assert.deepEqual([pc.state.rot, pc.state.z], [3, 9.05], 'le flanc, disques contre le mur'); pc.key('rotate'); pc.key('rotate'); pc.key('rotate'); assert.equal(pc.state.z, 9.34);
  const r = pc.commit({ x: 6.1, z: 7 }); assert.equal(r.ok, true, r.message); assert.equal(g.state.items.at(-1).z + 0.66, 10);
});
test('en main, depuis la salle : le mur de la réserve se colle aussi ; depuis la réserve, il cache toujours la salle', async () => {
  const { pc } = await enMain('kettlebell_rack'); const look = pc.frame({ view: 'fp', ...viewTo(1.2, 7, 1.2, 4.3, 0.9), player: { x: 1.2, z: 7 } }); assert.deepEqual([pc.state.hidden, pc.state.z, look.ok], [false, 4.55, true], look.message);
  const dedans = pc.frame({ view: 'fp', ...viewTo(1.2, 3, 1.2, 6), player: { x: 1.2, z: 3 } }); assert.deepEqual([pc.state.hidden, dedans.ok], [true, false]);
});
test('en main : le jour entre deux machines ne se voit jamais entre 0 et 20 cm, où que l’on vise le long d’une voisine', async () => {
  const { DEFS } = await S('data/catalog.js'); const { footprint } = await S('sim/geometry.js'); const { pc } = await enMain('dumbbell_rack', [['dumbbell_rack', 5.3, 9.75, 2]]); pc.key('rotate'); pc.key('rotate'); const bord = 5.3 + 0.585; let colle = 0;
  for (let x = bord + 0.02; x < 9; x += 0.03) { pc.frame({ view: 'fp', ...viewTo(6.5, 6.6, x, 9.7), player: { x: 6.5, z: 6.6 } }); const jour = footprint(DEFS.dumbbell_rack, pc.state.x, pc.state.z, 2).x0 - bord; assert.ok(Math.abs(jour) < 1e-6 || jour >= 0.2 - 1e-6, `visé à ${x.toFixed(2)} : jour de ${jour}`); if (Math.abs(jour) < 1e-6) colle += 1; }
  assert.ok(colle > 20, `${colle} visées collées`);
});
test('vue plan : le pointeur colle de la même façon', async () => {
  const { pc } = await enMain('lat_pulldown'); pc.moveTo({ x: 11.8, z: 9.98 }); pc.frame({ view: 'plan' }); assert.deepEqual([pc.state.rot, pc.state.x, pc.state.z], [2, 11.25, 9.05]); pc.key('snap'); assert.deepEqual([pc.state.x, pc.state.z, pc.step], [11.25, 9.05, 0.25]); pc.moveTo({ x: 6.13, z: 6.2 }); assert.deepEqual([pc.state.x, pc.state.z], [6.25, 6.25]);
});
test('en main : la machine met d’elle-même le dos au mur visé, jusqu’à ce que le joueur la tourne ; une machine déjà posée garde son sens', async () => {
  const { g, pc } = await enMain('treadmill'); const vise = (x, z) => { pc.frame({ view: 'fp', ...viewTo(6.5, 6.5, x, z), player: { x: 6.5, z: 6.5 } }); return pc.state.rot; };
  assert.equal(vise(6.5, 8), 0, 'loin des murs'); assert.equal(vise(6.5, 9.9), 2); assert.equal(vise(9.9, 6.5), 2, 'il garde le dernier sens'); pc.moveTo({ x: 11.9, z: 6 }); pc.frame({ view: 'plan' }); assert.equal(pc.state.rot, 1); pc.moveTo({ x: 0.1, z: 7 }); pc.frame({ view: 'plan' }); assert.equal(pc.state.rot, 3); pc.moveTo({ x: 1, z: 4.4 }); pc.frame({ view: 'plan' }); assert.equal(pc.state.rot, 0);
  pc.key('rotate'); assert.equal(vise(6.5, 9.9), 1, 'choisi par le joueur'); pc.cancel(); pose(g.state, 'bench', 6, 5, 3, 'b1'); pc.start({ itemId: 'b1', def: 'bench', rot: 3 }); assert.equal(vise(6.5, 9.9), 3);
});
test('devant une voisine, à quelques centimètres de sa place : l’aimant décale la machine au lieu de la refuser, des deux côtés', async () => {
  const { g, pc } = await enMain('bench', [['dumbbell_rack', 6, 9.75, 2]]); g.state.items[0].id = 'r'; pc.key('rotate'); pc.key('rotate'); pc.key('rotate'); pc.key('rotate');
  for (const [x, attendu] of [[7.4, 6.585 + 0.95], [7.2, 6.585 + 0.95], [4.7, 5.415 - 0.95]]) { pc.moveTo({ x, z: 8.4 }); const look = pc.frame({ view: 'plan' }); assert.ok(near(pc.state.x, attendu), `visé à ${x} : ${pc.state.x}`); assert.equal(g.canPlace('bench', pc.state.x, 7, 2).ok, true, look.message); }
  // À l'inverse : la place du banc, devant lui, ne mord pas un râtelier posé là.
  const s = await vide(); const o = await outils(); pose(s, 'dumbbell_rack', 6, 7, 1); const p = o.settle('treadmill', { x: 6.6, z: 4.7 }, 0, { step: 0.5, items: s.items }); assert.equal(o.validatePlacement(s, 'treadmill', p.x, p.z, 0).ok, true, JSON.stringify(p)); assert.ok(near(p.x, 6.25 + 0.46));
});
