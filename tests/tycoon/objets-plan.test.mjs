// Objets et gens du jeu, partie pure : place des meubles tirée du plan du local, clic par capsule et par boîte, attitude d'un client,
// corps choisi d'après l'identifiant et le prénom. Aucun Three.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S } from './helpers.mjs';

const JEU = resolve(dirname(fileURLToPath(import.meta.url)), '../../static/jeux/gym-tycoon');
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} ≈ ${b}`);
const plan = async () => (await S('game.js')).Game.fresh().plan();
const tous = (f) => Object.values(f).flat();
// Emprise d'un modèle .glb dans son repère, lue dans l'en-tête du fichier (bornes des positions, nœuds sans rotation).
function emprise(nom) {
  const b = readFileSync(join(JEU, 'assets/models', `${nom}.glb`)); const j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))); const lo = [9, 9, 9]; const hi = [-9, -9, -9];
  const visite = (i, at) => { const n = j.nodes[i]; const t = at.map((v, k) => v + (n.translation?.[k] ?? 0)); if (n.mesh !== undefined && !n.rotation) for (const p of j.meshes[n.mesh].primitives) { const a = j.accessors[p.attributes.POSITION]; for (let k = 0; k < 3; k += 1) { const s = (n.scale?.[k] ?? 1) / (a.normalized ? 32767 : 1); const [x, y] = [t[k] + a.min[k] * s, t[k] + a.max[k] * s]; lo[k] = Math.min(lo[k], x, y); hi[k] = Math.max(hi[k], x, y); } } for (const c of n.children ?? []) visite(c, t); };
  for (const r of j.scenes[0].nodes) visite(r, [0, 0, 0]); return { lo, hi };
}
// Boîte au sol d'une pièce posée, en repère du jeu.
function boite(f) { const { lo, hi } = emprise(f.model); const a = f.rot * Math.PI / 2 + f.turn; const pts = [lo[0], hi[0]].flatMap((x) => [lo[2], hi[2]].map((z) => [x * Math.cos(a) + z * Math.sin(a), x * Math.sin(a) - z * Math.cos(a)])).map(([x, z]) => [f.x + x * f.scale, f.z + z * f.scale]); const xs = pts.map((p) => p[0]); const zs = pts.map((p) => p[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), y0: f.y + lo[1] * f.scale, y1: f.y + hi[1] * f.scale }; }

test('mobilier : chaque modèle est dans la liste de départ et chaque pièce tient dans le local, hors des cloisons', async () => {
  const { furnishing } = await S('fp/furnishing.js'); const { startFiles } = await S('ui/assets-start.js'); const p = await plan(); const f = furnishing(p); const depart = startFiles({}).models;
  assert.deepEqual(Object.keys(f), ['comptoir', 'bureau', 'reserve', 'commandes', 'borne', 'murs']); assert.equal(new Set(tous(f).map((o) => o.id)).size, tous(f).length, 'identifiants uniques'); assert.ok(Object.isFrozen(f) && Object.isFrozen(f.comptoir[0]));
  for (const o of tous(f)) {
    assert.ok(depart.includes(o.model), `${o.model} chargé avant l’ouverture`); const b = boite(o); assert.ok(b.x0 > -0.02 && b.x1 < p.room.w && b.z0 > -0.02 && b.z1 < p.room.d && b.y0 >= -1e-6 && b.y1 < p.room.h, `${o.id} dans le local ${JSON.stringify(b)}`);
    for (const w of p.walls) { const dans = Math.min(b.x1, w.x1) - Math.max(b.x0, w.x0); const prof = Math.min(b.z1, w.z1) - Math.max(b.z0, w.z0); const haut = Math.min(b.y1, w.y1) - Math.max(b.y0, w.y0); assert.ok(!(dans > 0.03 && prof > 0.03 && haut > 0.03), `${o.id} dans ${w.id}`); }
  }
});

test('mobilier : le modèle est là où le jeu vise et où le joueur bute', async () => {
  const { furnishing, HUNG } = await S('fp/furnishing.js'); const { tillSpot, phoneSpot } = await S('fp/layout.js'); const { HOTSPOTS } = await S('data/hotspots.js'); const p = await plan(); const f = furnishing(p); const par = (id) => tous(f).find((o) => o.id === id); const box = (id) => p.furniture.find((o) => o.id === id);
  const colle = (id, b, eps) => { const m = boite(par(id)); for (const k of ['x0', 'x1', 'z0', 'z1']) near(m[k], b[k], eps, `${id} ${k}`); }; colle('comptoir', p.counter, 0.03); colle('bureau', box('desk'), 0.03); colle('borne', box('kiosk'), 0.04); colle('etagere', box('shelves'), 0.08);
  const pc = boite(par('ordinateur')); assert.ok(pc.x0 >= p.pc.x0 - 0.01 && pc.x1 <= p.pc.x1 + 0.01 && pc.y1 > p.pc.y1 - 0.06, 'écran là où la caméra s’assoit'); near(par('telephone').x, phoneSpot(p).x, 1e-9); near(par('caisse').z, tillSpot(p).z, 0.05);
  near(par('comptoir').rot, 3, 0, 'les clients sont côté salle (+x)'); near(par('caisse').rot, 1, 0, 'la caisse regarde le personnel'); near(par('borne').rot, 1, 0, 'la borne regarde l’entrée'); near(par('bureau').rot, 2, 0, 'on s’assoit côté façade');
  near(par('tableau').y, HOTSPOTS.breaker.y, 1e-9); near(par('vanne').y + 0.6, HOTSPOTS.water.y, 1e-9, 'volant au point visé'); for (const id of HUNG.wall_left) assert.ok(boite(par(id)).x0 < 0.02, `${id} au mur gauche`);
  // Rien ne se pose sur ce que le joueur peut utiliser : les objets du comptoir restent sur son plateau, sans se toucher.
  const dessus = f.comptoir.slice(1).map((o) => [o.id, boite(o)]); for (const [id, b] of dessus) assert.ok(b.x0 > p.counter.x0 - 0.03 && b.x1 < p.counter.x1 && b.z0 > p.counter.z0 && b.z1 < p.counter.z1 && Math.abs(b.y0 - p.counter.y1) < 0.01, id); for (let i = 0; i < dessus.length; i += 1) for (let j = i + 1; j < dessus.length; j += 1) { const [a, b] = [dessus[i][1], dessus[j][1]]; assert.ok(a.x1 < b.x0 || b.x1 < a.x0 || a.z1 < b.z0 || b.z1 < a.z0, `${dessus[i][0]} et ${dessus[j][0]}`); }
  // La plante du bureau est dans un recoin plus étroit que le joueur : il ne peut pas la traverser.
  const g = boite(par('plante-bureau')); assert.ok(p.rooms.find((r) => r.id === 'office').x1 - box('desk').x1 < p.player.radius * 2); assert.ok(g.x0 > box('desk').x1 - 0.06, `${g.x0}`);
});

test('clic en vue plan : capsule d’un client, boîte d’une machine, le plus proche l’emporte', async () => {
  const { rayBox, rayCapsule, nearestHit } = await S('fp/pick.js'); const c = { x: 2, z: 3, r: 0.3, y0: 0, y1: 1.8 }; const bas = { x: 0, y: -1, z: 0 };
  near(rayCapsule({ x: 2, y: 10, z: 3 }, bas, c), 8.2, 1e-9, 'par le dessus'); assert.equal(rayCapsule({ x: 2.4, y: 10, z: 3 }, bas, c), null); near(rayCapsule({ x: 0, y: 1, z: 3 }, { x: 1, y: 0, z: 0 }, c), 1.7, 1e-9, 'par le côté'); assert.equal(rayCapsule({ x: 0, y: 1.9, z: 3 }, { x: 1, y: 0, z: 0 }, c), null, 'au-dessus de la tête'); assert.equal(rayCapsule({ x: 4, y: 1, z: 3 }, { x: 1, y: 0, z: 0 }, c), null, 'derrière'); assert.equal(rayCapsule({ x: 2, y: 1, z: 3 }, { x: 1, y: 0, z: 0 }, c), 0, 'dedans');
  const k = Math.SQRT1_2; assert.ok(rayCapsule({ x: 2, y: 4, z: 0 }, { x: 0, y: -k, z: k }, c) > 0, 'de biais, comme la caméra'); const b = { x0: 0, x1: 1, y0: 0, y1: 1, z0: 0, z1: 1 }; near(rayBox({ x: 0.5, y: 3, z: 0.5 }, bas, b), 2, 1e-9); assert.equal(rayBox({ x: 2, y: 3, z: 0.5 }, bas, b), null); assert.equal(rayBox({ x: -1, y: 2, z: 0.5 }, { x: k, y: 0, z: k }, b), null); assert.equal(rayBox({ x: 0.5, y: 0.5, z: 0.5 }, bas, b), 0);
  assert.equal(nearestHit([{ id: 'loin', hit: 5 }, { id: 'pres', hit: 2 }, { id: 'rate', hit: null }]), 'pres'); assert.equal(nearestHit([{ id: 'rate', hit: null }]), null); assert.equal(nearestHit([]), null);
});

test('attitudes : mains au comptoir pour le premier de la file, main levée qui recommence, carte sur le lecteur', async () => {
  const { stanceOf, takenFrom, BADGE } = await S('fp/stance.js'); const { COUNTER_QUEUE, BADGE_SPOT, KIOSK } = await S('sim/plan.js'); const p = await plan(); const v = (o) => ({ x: 5, z: 5, state: 'choose', ...o });
  assert.deepEqual(stanceOf(v()), { x: 5, z: 5, pose: null, again: 0 }); const file = v({ ...COUNTER_QUEUE, state: 'counter_wait' }); const c = stanceOf(file, { first: true }); assert.equal(c.pose, 'comptoir'); near(c.x - p.counter.x1, 0.27, 1e-9, 'bord du plateau'); assert.equal(c.z, COUNTER_QUEUE.z); assert.equal(stanceOf(file).pose, null, 'le deuxième attend'); assert.equal(stanceOf({ ...file, x: 5.4 }, { first: true }).pose, null, 'encore en marche');
  const main = v({ state: 'wait_decision', askPlayer: true }); assert.deepEqual([0, 5.9, 6.1, 13].map((clock) => stanceOf(main, { clock }).again), [0, 0, 1, 2]); assert.equal(stanceOf(main).pose, 'salut'); assert.equal(stanceOf(v({ state: 'wait_decision' })).pose, null, 'personne n’est appelé');
  const carte = v({ ...BADGE_SPOT, state: 'approach', member: true, timer: 2 }); const b = stanceOf(carte); assert.equal(b.pose, 'badge'); assert.ok(b.x > BADGE_SPOT.x && b.x < KIOSK.x0 - 0.3 && b.from < BADGE.read, 'un peu plus près, jamais dans la borne'); near(b.heading, Math.PI / 2, 1e-9, 'face à la borne');
  // La simulation repart au bout d'une seconde : le geste finit, puis l'affichage la suit. Partie trop loin (vitesse ×2), il est abandonné.
  const parti = { ...carte, state: 'to_locker', timer: 0, x: 7.3, z: 1.4 }; assert.equal(stanceOf(parti, { badged: 1 }).pose, 'badge'); assert.equal(stanceOf(parti, { badged: BADGE.sec }).pose, null); assert.equal(stanceOf({ ...parti, z: 3 }, { badged: 1 }).pose, null); assert.equal(stanceOf(parti).pose, null);
  assert.deepEqual(takenFrom('dumbbell_rack', { curl: 10, swing: 16 }), { kg: 10, count: 1 }); assert.deepEqual(takenFrom('kettlebell_rack', { curl: 10, swing: 16 }), { kg: 16, count: 1 }); assert.equal(takenFrom('treadmill', { curl: 10 }), null); assert.equal(takenFrom('dumbbell_rack', undefined), null); assert.equal(takenFrom('constructor', { curl: 1 }), null);
});

test('corps : écrit à la main pour les personnes connues, sinon tiré de l’identifiant et du prénom, sans regarder les autres', async () => {
  const { BODIES } = await S('data/bodies.js'); const { SCRIPTED, FIRST_NAMES } = await S('data/people.js'); const { CLIENTS, PEOPLE } = await S('ui/people-data.js'); const { bodyOfClient, bodyFor, lookOf, sexOfName } = await S('ui/people-look.js');
  for (const p of SCRIPTED) { assert.ok(CLIENTS.includes(BODIES[p.id]), p.id); assert.equal(PEOPLE[BODIES[p.id]].sexe, sexOfName(p.name), `${p.name} ressemble à son prénom`); assert.equal(bodyOfClient(p.id, p.name), BODIES[p.id]); } assert.equal(new Set(SCRIPTED.map((p) => BODIES[p.id])).size, 4, 'quatre visages le premier soir'); assert.equal(PEOPLE[BODIES.marc].age, 'mûr');
  const vus = new Set(); for (let i = 0; i < 200; i += 1) { const nom = FIRST_NAMES[i % FIRST_NAMES.length]; const id = `p${i}`; const c = bodyOfClient(id, nom); vus.add(c); assert.equal(c, bodyFor(id, { sexe: sexOfName(nom), taken: {} }), 'stable après un rechargement'); if (sexOfName(nom)) assert.equal(PEOPLE[c].sexe, sexOfName(nom)); assert.equal(lookOf(id, { name: nom, model: c, taken: { [c]: 9 } }).id, c, 'la foule n’y change rien'); }
  assert.equal(vus.size, CLIENTS.length, 'tous les corps servent'); assert.ok(CLIENTS.includes(bodyOfClient('constructor', 'Alix')));
});

test('invite : l’état d’une machine se lit quand on la vise', async () => {
  const { promptFor, itemStatus } = await S('fp/prompts.js'); const t = { kind: 'item', id: 'i1', label: 'Banc bleu' }; assert.equal(promptFor(t, { status: itemStatus({ status: 'ok' }) }).text, 'Banc bleu, libre'); assert.equal(promptFor(t, { status: itemStatus({ status: 'ok', occ: 'v1' }) }).text, 'Banc bleu, occupé'); assert.equal(promptFor(t, { status: itemStatus({ status: 'broken' }) }).text, 'Banc bleu, hors service');
});
