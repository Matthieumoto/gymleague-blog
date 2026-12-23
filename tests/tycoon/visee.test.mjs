// Visée (portée 2 m) : la cible la plus proche dans l'axe du regard, cachée par les murs et les meubles.
// Cibles : points d'action du tutoriel disponibles, PC, comptoir, machines posées, clients (position fournie par l'appelant).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, salleNettoyee } from './helpers.mjs';

const R = () => S('sim/reach.js');
const EYE = 1.65;
const toward = (eye, p) => { const dx = p.x - eye.x; const dy = p.y - eye.y; const dz = p.z - eye.z; const d = Math.hypot(dx, dy, dz); return { x: dx / d, y: dy / d, z: dz / d }; };
const fresh = async () => { const st = await S('sim/state.js'); return salleNettoyee(st.createState()); };      // salle propre : ni drap ni poussière devant les cibles d'avant
const eyeAt = (p) => ({ x: p.x, y: EYE, z: p.z });
function placed(state, def, x, z, rot, id = `t${state.items.length}`) { state.items.push({ id, def, x, z, rot, stored: false, status: 'ok' }); return id; }

test('viewDir : cap 0 vers le fond de la salle, tangage positif vers le haut, vecteur unitaire', async () => {
  const { viewDir } = await R();
  const f = viewDir(0, 0); assert.ok(Math.abs(f.z - 1) < 1e-12 && Math.abs(f.x) < 1e-12);
  const r = viewDir(Math.PI / 2, 0); assert.ok(Math.abs(r.x - 1) < 1e-12);
  const u = viewDir(0.3, 0.4); assert.ok(Math.abs(Math.hypot(u.x, u.y, u.z) - 1) < 1e-12); assert.ok(u.y > 0);
});

test('point d’action disponible visé à portée : renvoie id, kind, label et distance', async () => {
  const { aimAt } = await R(); const { HOTSPOTS } = await S('data/hotspots.js');
  const state = await fresh();
  const eye = eyeAt(HOTSPOTS.breaker.stand);
  const hit = aimAt(state, eye, toward(eye, HOTSPOTS.breaker));
  assert.equal(hit.id, 'breaker'); assert.equal(hit.kind, 'action');
  assert.equal(hit.label, 'Rétablir le courant');
  assert.ok(hit.dist > 0 && hit.dist <= 2);
});

test('hors de portée (plus de 2 m) : rien', async () => {
  const { aimAt } = await R(); const { HOTSPOTS } = await S('data/hotspots.js');
  const state = await fresh();
  const eye = { x: HOTSPOTS.water.x - 3, y: EYE, z: HOTSPOTS.water.z + 0.5 };
  assert.equal(aimAt(state, eye, toward(eye, HOTSPOTS.water)), null);
});

test('action déjà faite : le point n’est plus une cible', async () => {
  const { aimAt } = await R(); const { HOTSPOTS } = await S('data/hotspots.js');
  const state = await fresh(); state.quests.flags.power = true;
  const eye = eyeAt(HOTSPOTS.breaker.stand);
  const hit = aimAt(state, eye, toward(eye, HOTSPOTS.breaker));
  assert.ok(hit === null || hit.id !== 'breaker');
});

test('PC du bureau : visé par la porte, caché par le mur du bureau', async () => {
  const { aimAt } = await R(); const g = await S('sim/geometry.js');
  const state = await fresh();
  const pc = { x: (g.PC.x0 + g.PC.x1) / 2, y: (g.PC.y0 + g.PC.y1) / 2, z: (g.PC.z0 + g.PC.z1) / 2 };
  const inside = eyeAt(g.PLAYER_ACCESS.find((a) => a.id === 'pc'));
  const hit = aimAt(state, inside, toward(inside, pc));
  assert.deepEqual([hit?.id, hit?.kind], ['pc', 'pc']);
  const behindWall = { x: 2.6, y: EYE, z: 1.9 };   // dans le passage, le mur du bureau entre le joueur et le PC
  const d = toward(behindWall, pc);
  const blocked = aimAt(state, behindWall, d, { reach: 3 });
  assert.ok(blocked === null || blocked.id !== 'pc', 'le mur cache le PC');
});

test('comptoir : visé depuis la salle comme depuis le passage', async () => {
  const { aimAt } = await R(); const g = await S('sim/geometry.js');
  const state = await fresh();
  const top = { x: 3.6, y: 1.0, z: 2.2 };
  for (const eye of [{ x: 4.7, y: EYE, z: 2.2 }, { x: 2.6, y: EYE, z: 2.2 }]) {
    const hit = aimAt(state, eye, toward(eye, top));
    assert.deepEqual([hit?.id, hit?.kind], ['counter', 'counter'], JSON.stringify(eye));
  }
  assert.ok(g.COUNTER.y1 > 0.9);
});

test('machine posée : kind item, id de l’objet, nom du catalogue ; un objet rangé n’est pas visé', async () => {
  const { aimAt } = await R();
  const state = await fresh();
  const id = placed(state, 'bench', 9, 4, 0);
  const eye = { x: 9, y: EYE, z: 5.5 };
  const hit = aimAt(state, eye, toward(eye, { x: 9, y: 0.6, z: 4 }));
  assert.deepEqual([hit.id, hit.kind, hit.label], [id, 'item', 'Banc bleu']);
  state.items.find((i) => i.id === id).stored = true;
  assert.equal(aimAt(state, eye, toward(eye, { x: 9, y: 0.6, z: 4 })), null);
});

test('client : kind person à la position fournie ; le plus proche l’emporte (le client devant le comptoir cache le comptoir)', async () => {
  const { aimAt } = await R();
  const state = await fresh();
  const eye = { x: 5.2, y: EYE, z: 2.2 };
  const dir = toward(eye, { x: 3.6, y: 1.0, z: 2.2 });
  const persons = [{ id: 'v7', x: 4.45, z: 2.2, label: 'Nora' }];
  const hit = aimAt(state, eye, dir, { persons });
  assert.deepEqual([hit.id, hit.kind, hit.label], ['v7', 'person', 'Nora']);
  assert.equal(aimAt(state, eye, dir).id, 'counter');
  assert.equal(aimAt(state, eye, dir, { persons: [{ id: 'v8', x: 4.45, z: 2.2 }] }).label, 'Client');
});

test('WC posé : nettoyage et fuite sur la cabine, qui suivent sa pose et sa rotation', async () => {
  const { aimAt, findTarget } = await R();
  const state = await fresh(); state.quests.flags.water = true;
  const wcId = placed(state, 'wc', 8, 5, 0); const cabin = state.items.find((i) => i.id === wcId);
  const wc = findTarget(state, 'clean_wc'); const sink = findTarget(state, 'clean_sink');
  assert.ok(wc && sink, 'deux cibles de nettoyage');
  assert.ok(wc.point.z > 5.8, 'cuvette : sur la face avant (rot 0 : vers +z)'); assert.ok(sink.point.z > 4.2 && sink.point.z < 4.7, 'lavabo : sur la vasque, au fond de la partie ouverte (visee-cabine.test.mjs)');
  const eye = { x: 8, y: EYE, z: 6.9 };
  assert.equal(aimAt(state, eye, toward(eye, wc.point)).id, 'clean_wc');
  const near = { x: 8.46, y: EYE, z: 6.25 }; assert.equal(aimAt(state, near, toward(near, sink.point)).id, 'clean_sink');
  cabin.rot = 2;
  assert.ok(findTarget(state, 'clean_wc').point.z < 4.2, 'rot 2 : face avant vers la façade');
  cabin.rot = 0; state.quests.flags.leakStarted = true;
  const leak = findTarget(state, 'leak_close');
  assert.ok(leak && Math.abs(leak.point.x - 8) < 0.01);
  assert.equal(aimAt(state, eye, toward(eye, leak.point)).id, 'leak_close');
});

test('ticket et interrupteur au mur du bureau, chariot et vanne dans la réserve, horaires et rideau côté façade', async () => {
  const { findTarget } = await R(); const g = await S('sim/geometry.js'); const { HOTSPOTS } = await S('data/hotspots.js');
  const state = await fresh(); state.quests.flags.ticketFound = true;
  const office = g.ROOMS.find((r) => r.id === 'office'); const reserve = g.ROOMS.find((r) => r.id === 'reserve');
  const t = findTarget(state, 'ticket').point;
  const onWall = Math.abs(t.x - office.x0) < 0.06 || Math.abs(t.x - office.x1) < 0.06 || Math.abs(t.z - office.z0) < 0.06 || Math.abs(t.z - office.z1) < 0.06;
  assert.ok(onWall && t.x >= office.x0 && t.x <= office.x1 && t.z >= office.z0 && t.z <= office.z1, 'ticket sur un mur du bureau');
  const tr = findTarget(state, 'trolley').point;
  assert.ok(tr.x > reserve.x0 && tr.x < reserve.x1 && tr.z > reserve.z0 && tr.z < reserve.z1, 'chariot dans la réserve');
  for (const id of ['hours', 'curtain']) assert.ok(HOTSPOTS[id].z < 0.1, `${id} sur la façade`);
  const b = findTarget(state, 'breaker').point; const w = findTarget(state, 'water').point;
  assert.ok(b.x < 0.06 && b.z > office.z0 && b.z < office.z1, 'interrupteur général au mur gauche du bureau (J1c)');
  assert.ok(w.x < 0.06 && w.z > reserve.z0 && w.z < reserve.z1, 'vanne d’eau au mur gauche de la réserve (J1c)');
});

test('étape 9 : chaque point d’action du tutoriel est visé depuis son point d’appui, quand il est disponible', async () => {
  const { aimAt, findTarget } = await R(); const { HOTSPOTS } = await S('data/hotspots.js');
  const state = await fresh(); state.quests.flags.ticketFound = true; assert.equal(findTarget(state, 'hours'), null, 'la première nuit, la porte n’annonce rien'); state.quests.done.Q01 = 1;
  for (const id of Object.keys(HOTSPOTS)) {
    const target = findTarget(state, id); assert.ok(target, `${id} disponible`);
    const eye = eyeAt(HOTSPOTS[id].stand);
    const hit = aimAt(state, eye, toward(eye, target.point));
    assert.equal(hit?.id, id, `${id} visé depuis ${JSON.stringify(HOTSPOTS[id].stand)}`);
  }
});

test('aimTargets : seuls les points disponibles, le PC, le comptoir, les machines et les clients donnés', async () => {
  const { aimTargets } = await R();
  const g = await etatApresQ03();
  const ids = aimTargets(g.state, { persons: [{ id: 'v1', x: 6, z: 3 }] }).map((t) => t.id);
  for (const id of ['pc', 'counter', 'v1', 'i1']) assert.ok(ids.includes(id), id);
  for (const id of ['curtain', 'breaker', 'trolley', 'water', 'hours']) assert.ok(!ids.includes(id), `${id} déjà fait`);
});

test('aimAt : direction nulle ou invalide, rien ; findTarget inconnu, null', async () => {
  const { aimAt, findTarget } = await R();
  const state = await fresh();
  assert.equal(aimAt(state, { x: 6, y: EYE, z: 1 }, { x: 0, y: 0, z: 0 }), null);
  assert.equal(aimAt(state, { x: 6, y: EYE, z: 1 }, { x: Number.NaN, y: 0, z: 1 }), null);
  assert.equal(findTarget(state, 'nimporte'), null);
});

test('targetDistance : distance de l’œil au point le plus proche de la cible', async () => {
  const { findTarget, targetDistance } = await R();
  const state = await fresh();
  const counter = findTarget(state, 'counter');
  const d = targetDistance(counter, { x: 4.9, y: 1.0, z: 2.2 });
  assert.ok(Math.abs(d - 1.0) < 1e-9);
  const breaker = findTarget(state, 'breaker');
  assert.ok(targetDistance(breaker, { x: breaker.point.x, y: breaker.point.y, z: breaker.point.z }) === 0);
});

test('visée : une main levée passe avant quelqu’un qui se tient devant elle ; sans main levée, le plus proche', async () => {
  const { aimAt } = await R(); const state = await fresh(); const eye = { x: 6, y: 1.6, z: 4 }; const dir = { x: 0, y: -0.1, z: 1 }; const persons = [{ id: 'v1', x: 6, z: 5.6 }, { id: 'v2', x: 6.1, z: 4.9 }];
  state.visitors = { v1: { id: 'v1', state: 'use' }, v2: { id: 'v2', state: 'use' } }; assert.equal(aimAt(state, eye, dir, { persons })?.id, 'v2');
  state.visitors.v1 = { id: 'v1', state: 'wait_decision', askPlayer: true }; assert.equal(aimAt(state, eye, dir, { persons })?.id, 'v1');
  assert.equal(aimAt(state, eye, dir, { persons: [persons[0], { id: 'v2', x: 4, z: 5 }] })?.id, 'v1'); assert.equal(aimAt(state, eye, { x: 0, y: 0, z: -1 }, { persons }) === null || aimAt(state, eye, { x: 0, y: 0, z: -1 }, { persons }).kind !== 'person', true);
});
