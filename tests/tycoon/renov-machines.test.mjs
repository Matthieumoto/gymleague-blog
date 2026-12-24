// J3a, machines du quotidien : essuyer une machine pièce par pièce (data/pieces.js, sim/cleaning.js). Boîtes comparées aux vrais modèles, parts,
// refus exacts, client qui passe avant, travail gardé en mémoire tant que la machine n'a pas servi, effet sur la propreté ressentie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, scene, etatApresQ03, clubEquipe } from './helpers.mjs';
import { sommets } from './helpers/glb-points.mjs';

const EYE = 1.65; const RECUL = 0.35;                    // m : le joueur se tient à 35 cm de l'emprise
const dans = (b, [x, y, z]) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && z >= b.z0 && z <= b.z1;
const commun = (a, b) => ['x', 'y', 'z'].reduce((v, k) => v * Math.max(0, Math.min(a[`${k}1`], b[`${k}1`]) - Math.max(a[`${k}0`], b[`${k}0`])), 1);
async function banc(dirt = 0.4) { const g = await etatApresQ03(); const it = g.state.items.find((i) => i.def === 'bench'); it.dirt = dirt; g.events(); return { g, it, id: it.id }; }

test('chaque machine du catalogue a 2 à 4 pièces de 1,5 à 3 s, 6 à 8,5 s en tout, et des parts qui font 1', async () => {
  const { DEFS } = await S('data/catalog.js'); const { PIECES } = await S('data/pieces.js'); const { wipeView } = await S('sim/cleaning.js');
  assert.deepEqual(Object.keys(PIECES).sort(), Object.keys(DEFS).filter((d) => !DEFS[d].comfort).sort());      // un objet de confort ne se salit pas
  for (const [def, { tool, pieces }] of Object.entries(PIECES)) {
    assert.ok(pieces.length >= 2 && pieces.length <= 4, def); assert.equal(tool, def === 'carry_lane' ? 'broom' : 'cloth'); assert.equal(new Set(pieces.map((p) => p.id)).size, pieces.length, def);
    for (const p of pieces) assert.ok(p.sec >= 1.5 && p.sec <= 3 && /^(l’|les? |la )/.test(p.name) && p.boxes.length, `${def}/${p.id}`);
    const total = pieces.reduce((s, p) => s + p.sec, 0); assert.ok(total >= 6 && total <= 8.5, `${def} : ${total} s`);
    const v = wipeView({ items: [{ id: 'a', def, dirt: 1, stored: false }], visitors: {}, reservations: [], t: 0, quests: { flags: { cleanWc: true, cleanSink: true } } }, 'a');
    assert.ok(Math.abs(v.pieces.reduce((s, p) => s + p.part, 0) - 1) < 1e-9, def); assert.equal(v.next, pieces[0].id);
  }
});

test('boîtes des pièces : posées sur le vrai modèle, sans chevauchement, à portée d’un joueur debout à côté', async () => {
  const { DEFS } = await S('data/catalog.js'); const { PIECES } = await S('data/pieces.js'); const { REACH_OF } = await S('data/renov.js');
  for (const [def, { tool, pieces }] of Object.entries(PIECES)) {
    const pts = sommets(def); const boites = pieces.flatMap((p) => p.boxes.map((b) => ({ ...b, piece: p.id })));
    for (const b of boites) { assert.ok(b.x1 > b.x0 && b.y1 > b.y0 && b.z1 > b.z0); assert.ok(pts.some((p) => dans(b, p)), `${def}/${b.piece} : boîte vide`); }
    for (const a of boites) for (const b of boites) if (a !== b) assert.ok(commun(a, b) < 1e-9, `${def} : ${a.piece} et ${b.piece} se chevauchent`);
    const hw = DEFS[def].w / 2 + RECUL; const hd = DEFS[def].d / 2 + RECUL; const places = [[0, -hd], [hw, -hd * 0.6], [-hw, -hd * 0.6], [hw, 0], [-hw, 0], [hw, hd * 0.6], [-hw, hd * 0.6], [0, hd]];
    const loin = (b, [x, z]) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - EYE, 0, EYE - b.y1), Math.max(b.z0 - z, 0, z - b.z1));
    for (const p of pieces) assert.ok(places.some((q) => p.boxes.some((b) => loin(b, q) <= REACH_OF[tool])), `${def}/${p.id} : hors de portée`);
  }
});

test('une pièce finie retire sa part de la saleté de départ, la dernière met la machine à 0', async () => {
  const { g, it, id } = await banc(0.4); const v = g.wipe(id); assert.deepEqual([v.ok, v.tool, v.dirt, v.shown, v.next], [true, 'cloth', 0.4, 0.4, 'seat']);
  assert.deepEqual(g.wipePiece(id, 'seat'), { ok: true, message: '', dirt: 0.2824, done: false, left: 3 });      // 2,5 s sur 8,5
  const w = g.wipe(id); assert.deepEqual([w.shown, w.dirt, w.next, w.pieces.filter((p) => p.done).map((p) => p.id)], [0.4, 0.2824, 'bar', ['seat']], 'les autres pièces restent aussi sales');
  assert.deepEqual(g.wipePiece(id, 'seat'), { ok: true, message: '', dirt: 0.2824, done: false, left: 3, noop: true });
  // Chaque pièce retire sa part de la saleté du départ, pas de ce qui reste : 0,4 × (1 − parts faites).
  let faites = 2.5; for (const [p, sec] of [['posts', 2], ['bar', 2]]) { faites += sec; assert.equal(g.wipePiece(id, p).ok, true); assert.ok(Math.abs(it.dirt - 0.4 * (1 - faites / 8.5)) < 2e-4, `${p} : ${it.dirt}`); }
  assert.deepEqual(g.wipePiece(id, 'plates'), { ok: true, message: '', dirt: 0, done: true, left: 0 }); assert.equal(it.dirt, 0); assert.deepEqual(g.events(), [], 'rien d’annoncé : la commande rend tout');
  const fini = g.wipe(id); assert.deepEqual([fini.ok, fini.code, fini.message, fini.next], [false, 'clean', 'C’est déjà propre.', null]); assert.equal(g.wipePiece(id, 'seat').code, 'clean');
});

test('jusqu’à 0,05 rien à faire, sauf si le travail est commencé : la dernière pièce reste faisable', async () => {
  const { g, it, id } = await banc(0.05); assert.equal(g.wipe(id).code, 'clean'); assert.equal(g.wipePiece(id, 'seat').code, 'clean'); assert.equal(it.dirt, 0.05);
  it.dirt = 0.0501; assert.equal(g.wipe(id).ok, true); g.wipePiece(id, 'seat'); assert.ok(it.dirt < 0.05); assert.equal(g.wipe(id).ok, true, 'commencé : on finit');
  for (const p of ['bar', 'plates', 'posts']) assert.equal(g.wipePiece(id, p).ok, true); assert.equal(it.dirt, 0);
});

test('machine neuve et WC nettoyés : rien à essuyer le jour même, un voile de poussière dès le lendemain', async () => {
  const g = await etatApresQ03(); const postes = g.state.items.filter((i) => !i.stored && i.def !== 'bench'); assert.ok(postes.length >= 3); for (const it of postes) assert.equal(g.wipe(it.id).code, 'clean', it.def);
  g.devSkipTo(2); const libres = g.state.items.filter((i) => !i.stored && !i.occ); assert.ok(libres.every((i) => i.dirt > 0.05)); assert.ok(libres.some((i) => g.wipe(i.id).ok));
});

test('machine prise ou attendue : le chiffon attend ; un geste commencé ne cède qu’à un client qui s’installe', async () => {
  const { g, it, id } = await banc(0.5); const s = g.state;
  it.occ = 'v1'; assert.deepEqual([g.wipe(id).code, g.wipe(id).message], ['busy', 'Quelqu’un s’en sert. Attends qu’il ait fini.']); assert.equal(g.wipe(id, { going: true }).code, 'busy'); it.occ = null;
  it.queue = ['v2']; assert.deepEqual([g.wipe(id).code, g.wipe(id).message], ['reserved', 'Quelqu’un l’attend. Reviens juste après.']); assert.equal(g.wipe(id, { going: true }).ok, true); it.queue = [];
  s.reservations = [{ itemId: id, personId: 'nora', from: s.t, until: s.t + 300 }]; assert.equal(g.wipe(id).code, 'reserved'); assert.equal(g.wipe(id, { going: true }).ok, true);
  s.reservations = [{ itemId: id, personId: 'nora', from: s.t + 3600, until: s.t + 4000 }]; assert.equal(g.wipe(id).ok, true, 'réservée dans une heure : libre');
  assert.equal(g.wipePiece(id, 'seat').ok, true); it.occ = 'v1'; const r = g.wipePiece(id, 'bar'); assert.deepEqual([r.ok, r.code], [false, 'busy']);
  it.occ = null; assert.deepEqual(g.wipe(id).pieces.filter((p) => p.done).map((p) => p.id), ['seat'], 'pièce finie gardée');
  it.occ = 'v1'; it.dirt = 0.02; assert.equal(g.wipe(id).code, 'clean', 'propre : occupée ou non, rien à faire');
});

test('machine utilisée depuis : elle repart entière, avec sa saleté du moment', async () => {
  const { g, it, id } = await banc(0.6); g.wipePiece(id, 'seat'); const laissee = it.dirt; it.dirt += 0.01;
  const v = g.wipe(id); assert.deepEqual([v.shown, v.pieces.some((p) => p.done), v.next], [laissee + 0.01, false, 'seat']);
});

test('casiers et cabine WC : mêmes règles, avec leurs propres refus', async () => {
  const g = await etatApresQ03(); const s = g.state; const de = (def) => s.items.find((i) => i.def === def); const casiers = de('lockers'); const wc = de('wc'); casiers.dirt = 0.5; wc.dirt = 0.5;
  s.visitors.v1 = { id: 'v1', lockerId: casiers.id, state: 'dressing' }; assert.equal(g.wipe(casiers.id, { going: true }).code, 'busy');
  s.visitors.v1.state = 'to_locker'; assert.deepEqual([g.wipe(casiers.id).code, g.wipe(casiers.id, { going: true }).ok], ['busy', true], 'en route : il n’arrête pas le geste');
  s.visitors.v1.state = 'use'; assert.equal(g.wipe(casiers.id).ok, true, 'ses affaires sont dedans, lui est ailleurs'); s.visitors = {};
  wc.closed = true; assert.deepEqual([g.wipe(wc.id).code, g.wipe(wc.id).message], ['closed', 'La cabine est fermée.']); wc.closed = false; wc.leak = true; assert.equal(g.wipe(wc.id).code, 'closed'); wc.leak = false;
  s.quests.flags.cleanSink = false; assert.deepEqual([g.wipe(wc.id).code, g.wipePiece(wc.id, 'door').ok], ['first_water', false]); s.quests.flags.cleanSink = true;
  for (const [it, ids] of [[wc, ['door', 'sink', 'mirror', 'tiles']], [casiers, ['door_1', 'door_2', 'door_3', 'door_4']]]) { for (const id of ids) assert.equal(g.wipePiece(it.id, id).ok, true, id); assert.equal(it.dirt, 0); }
});

test('machine rangée, inconnue, pièce inconnue : refus, rien ne bouge', async () => {
  const { g, it, id } = await banc(0.5); const avant = g.serialize();
  for (const x of ['i999', null, undefined, '__proto__']) assert.equal(g.wipe(x).code, 'unknown'); for (const p of ['console', null, '__proto__']) assert.equal(g.wipePiece(id, p).code, 'unknown');
  assert.equal(g.serialize(), avant); it.stored = true; assert.equal(g.wipe(id).code, 'unknown');
});

test('E sur une machine : chiffon si elle est sale et libre, refus qui le dit si elle est prise, sa fiche si elle est propre', async () => {
  const { g, it, id } = await banc(0.5); const pos = { x: it.x, z: it.z + 1.5 };
  assert.deepEqual(g.interactAt(id, pos), { ok: true, message: '', open: 'wipe', id }); it.occ = 'v1'; assert.deepEqual(g.interactAt(id, pos), { ok: false, code: 'busy', message: 'Quelqu’un s’en sert. Attends qu’il ait fini.' });
  it.dirt = 0.05; assert.deepEqual(g.interactAt(id, pos), { ok: true, message: '', open: 'item', id });
});

test('avancement jamais sauvegardé : après rechargement, seule la saleté reste ; envoi immédiat à la dernière pièce seulement', async () => {
  const { Game } = await S('game.js'); const { g, id } = await banc(0.5); const vus = []; g.on((k) => vus.push(k)); g.wipePiece(id, 'seat'); g.wipePiece(id, 'bar');
  const b = Game.restore(g.serialize(), { dev: true }); assert.deepEqual([b.wipe(id).pieces.some((p) => p.done), b.wipe(id).shown], [false, g.wipe(id).dirt]); assert.equal(g.serialize().includes('wipes'), false);
  g.wipePiece(id, 'plates'); g.wipePiece(id, 'posts'); assert.deepEqual(vus, ['soft', 'soft', 'soft', 'cmd']);
});

test('aucun tirage, aucun argent, aucun journal : essuyer ne touche que la saleté', async () => {
  const { g, it, id } = await banc(0.5); const cliche = () => JSON.stringify({ ...JSON.parse(g.serialize()), items: g.state.items.map(({ dirt: _d, ...x }) => x) });
  const avant = cliche(); for (const p of ['seat', 'bar', 'plates', 'posts']) g.wipePiece(id, p); assert.equal(cliche(), avant); assert.equal(it.dirt, 0);
});

test('un client assis sur une machine essuyée trouve la salle plus propre : sa note monte', async () => {
  const note = async (essuie) => {
    const { Game } = await S('game.js'); const sc = await scene({ items: [['treadmill', 6, 5, 0], ['lockers', 11.75, 5, 1]], people: [{ id: 'a', steps: [{ need: 'run', min: 20, required: true }] }] });
    const tapis = sc.state.items.find((i) => i.def === 'treadmill'); tapis.dirt = 0.9; const g = new Game(sc.state, { dev: true });
    if (essuie) for (const p of g.wipe(tapis.id).pieces) assert.equal(g.wipePiece(tapis.id, p.id).ok, true); sc.run(5400); return sc.visitOf('a').score;
  };
  const [sale, propre] = [await note(false), await note(true)]; assert.ok(propre - sale > 4, `${sale} puis ${propre}`);
});

test('dans une vraie soirée : un client qui vient au banc pendant le geste passe avant, les pièces finies restent', async () => {
  const g = await clubEquipe(); assert.equal(g.devSkipTo(2).ok, true); const s = g.state; const it = s.items.find((i) => i.def === 'bench'); it.dirt = 0.8; let vu = null;
  while (s.phase !== 'closed' && !vu) {
    g.advance(1 / 6); for (const v of g.atCounter()) if (!g.serve(v.id, { type: 'sell', payment: 'card' }).ok) g.serve(v.id, { type: 'trial' });
    if (it.queue?.length && !it.occ && it.dirt === 0.8) { assert.equal(g.wipe(it.id).code, 'reserved'); assert.equal(g.wipePiece(it.id, 'seat').ok, true); }
    if (it.occ && it.dirt < 0.8) vu = g.wipePiece(it.id, 'bar');
  }
  assert.deepEqual([vu?.ok, vu?.code], [false, 'busy']); assert.ok(it.dirt < 0.6);
});
