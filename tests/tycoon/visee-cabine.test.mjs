// Cabine WC : viser le vrai lavabo du modèle 3D donne « Nettoyer le lavabo », quel que soit le sens de la cabine. Le point passe avant la
// boîte de la cabine qui l'enferme, mais ni à travers la porte ou le mur du fond, ni à travers un client placé devant.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S } from './helpers.mjs';
import { lisGlb } from '../../tools/assets-check.mjs';

const MODELE = join(resolve(dirname(fileURLToPath(import.meta.url)), '../..'), 'static/jeux/gym-tycoon/assets/models/wc.glb');
const EYE = 1.65; const CABINE = { x: 6, z: 6 };
const vers = (o, p) => ({ x: p.x - o.x, y: p.y - o.y, z: p.z - o.z });
// Boîte de la céramique du lavabo dans le fichier (x > 0 : partie ouverte ; la faïence du mur, au ras de z = 0,75, est écartée). Avant vers −z.
function vasque() {
  const { doc, bin } = lisGlb(MODELE); const cabine = doc.nodes.find((n) => n.name === 'cabine'); const prim = doc.meshes[cabine.mesh].primitives.find((p) => doc.materials[p.material].name.endsWith('ceramique'));
  const a = doc.accessors[prim.attributes.POSITION]; const v = doc.bufferViews[a.bufferView]; assert.equal(a.componentType, 5126); const pas = v.byteStride ?? 12;
  const pts = Array.from({ length: a.count }, (_, i) => [0, 1, 2].map((k) => bin.readFloatLE((v.byteOffset ?? 0) + (a.byteOffset ?? 0) + i * pas + k * 4))).filter(([x, y, z]) => x > 0.1 && y > 0.4 && y < 1.05 && z > 0.2 && z < 0.74);
  assert.ok(pts.length > 100, `${pts.length} sommets`); return [0, 1, 2].map((k) => (Math.min(...pts.map((p) => p[k])) + Math.max(...pts.map((p) => p[k]))) / 2);
}
async function salle(rot) {
  const st = await S('sim/state.js'); const R = await S('sim/reach.js'); const { rotVec } = await S('sim/geometry.js'); const state = st.createState(); state.quests.flags.water = true;
  state.items.push({ id: 'wc', def: 'wc', ...CABINE, rot, stored: false, status: 'ok' }); const [fx, fz] = rotVec(rot);
  const pt = (side, fwd, y = EYE) => ({ x: CABINE.x + fx * fwd + fz * side, y, z: CABINE.z + fz * fwd - fx * side });
  return { state, pt, vise: (eye, p, o) => R.aimAt(state, eye, vers(eye, p), o), ...R };
}
const ROTS = [0, 1, 2, 3];

test('le point du lavabo est sur la vasque du modèle', async () => {
  const [x, y, z] = vasque(); const { WC_HOTSPOTS } = await S('data/hotspots.js'); const h = WC_HOTSPOTS.clean_sink;
  assert.ok(Math.hypot(h.side - x, h.fwd + z, h.y - y) < 0.15, `vasque ${[x, y, z].map((v) => v.toFixed(2))}, point ${[h.side, h.y, -h.fwd]}`);
});

test('viser le centre de la vasque, à portée depuis l’avant de la cabine : « Nettoyer le lavabo », dans les quatre sens', async () => {
  const [x, y, z] = vasque();
  for (const rot of ROTS) {
    const t = await salle(rot); const but = t.pt(x, -z, y);
    for (const [side, fwd] of [[0.46, 1.15], [0.46, 1.4], [0.1, 1.2], [0.9, 1.2]]) assert.equal(t.vise(t.pt(side, fwd), but)?.id, 'clean_sink', `sens ${rot}, depuis ${side} ; ${fwd}`);
    const appui = t.wcStand(t.state, 'clean_sink'); assert.equal(t.vise({ ...appui, y: EYE }, but)?.id, 'clean_sink', 'depuis l’appui des flèches');
    assert.equal(t.vise(t.pt(-0.4, 1.4), t.pt(-0.4, 0.8, 0.9))?.id, 'clean_wc', 'la porte : cuvette');
  }
});

test('l’ancien point, dans le vide devant la cabine, ne donne plus rien à faire', async () => {
  const t = await salle(0); assert.equal(t.vise(t.pt(0.46, 1.6), t.pt(0.46, 0.85, 1.1))?.id, 'wc');
});

test('le lavabo ne se vise ni à travers la porte, ni à travers le mur du fond, ni à travers un client', async () => {
  for (const rot of ROTS) {
    const t = await salle(rot); const but = t.pt(0.46, -0.55, 0.85);
    assert.notEqual(t.vise(t.pt(-0.7, 1.1), but)?.id, 'clean_sink', `porte, sens ${rot}`);
    assert.equal(t.vise(t.pt(0.46, -1.15), but)?.id, 'wc', `mur du fond, sens ${rot}`); assert.equal(t.vise(t.pt(-0.4, -1.15), t.pt(-0.4, 0.85, 0.9))?.id, 'wc', 'cuvette, par derrière');
    const { x, z } = t.pt(0.46, 0.95); assert.equal(t.vise(t.pt(0.46, 1.4), but, { persons: [{ id: 'v1', x, z }] })?.id, 'v1', 'client devant');
  }
});

test('lavabo propre : viser la vasque montre l’état de la cabine ; hors de portée, rien', async () => {
  const t = await salle(0); const but = t.pt(0.46, -0.55, 0.85); assert.equal(t.vise(t.pt(0.46, 2.4), but)?.id, 'wc'); t.state.quests.flags.cleanSink = true;
  assert.equal(t.vise(t.pt(0.46, 1.2), but)?.id, 'wc');
});

test('flèches : l’appui du lavabo est devant la cabine, jamais dedans', async () => {
  const { stepTarget } = await S('fp/guide.js'); const { footprint } = await S('sim/geometry.js'); const { DEFS } = await S('data/catalog.js'); const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); const s = g.state;
  for (const rot of ROTS) {
    s.items = [{ id: 'wc', def: 'wc', ...CABINE, rot, stored: false, status: 'ok' }]; s.quests.active = ['Q03']; s.quests.step.Q03 = 'clean'; Object.assign(s.quests.flags, { cleanWc: true, cleanSink: false });
    const t = stepTarget(s, { plan: g.plan() }); const b = footprint(DEFS.wc, CABINE.x, CABINE.z, rot); assert.equal(t.id, 'clean_sink');
    const dehors = Math.max(b.x0 - t.stand.x, t.stand.x - b.x1, b.z0 - t.stand.z, t.stand.z - b.z1); assert.ok(dehors > 0.3, `sens ${rot} : ${dehors.toFixed(2)} m de la cabine`);
  }
});
