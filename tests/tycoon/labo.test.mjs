// Page de développement « labo » : accès réservé à la machine locale, plan du coin de salle, déplacement, drap, page HTML.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S } from './helpers.mjs';

const JEU = resolve(dirname(fileURLToPath(import.meta.url)), '../../static/jeux/gym-tycoon');
const P = () => S('labo/plan.js');
const C = () => S('labo/cloth.js');

test('accès : localhost et 127.0.0.1 seulement', async () => {
  const { isLocalHost } = await P();
  for (const h of ['localhost', '127.0.0.1']) assert.equal(isLocalHost(h), true, h);
  for (const h of ['gymleague.fr', 'www.gymleague.fr', 'localhost.gymleague.fr', '127.0.0.1.nip.io', '', undefined, '0.0.0.0', 'xlocalhost']) assert.equal(isLocalHost(h), false, String(h));
});

test('page : noindex, message de développement dans le HTML, aucun script externe, même importmap que le jeu', () => {
  const page = readFileSync(join(JEU, 'labo.html'), 'utf8'); const jeu = readFileSync(join(JEU, 'index.html'), 'utf8');
  const carte = (t) => JSON.parse(t.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  assert.match(page, /<meta name="robots" content="noindex, nofollow">/); assert.match(page, /Page de développement/); assert.doesNotMatch(page, /https?:\/\//);
  assert.deepEqual(carte(page), carte(jeu));
});

test('règles du projet : pas d’innerHTML, d’eval ni de console.log, 400 lignes au plus', () => {
  const fichiers = [...readdirSync(join(JEU, 'js/labo')).map((f) => `labo/${f}`), ...['pbr', 'pbr-data', 'pbr-uv', 'pbr-env', 'pbr-wear', 'street', 'engraving', 'mirror-player', 'assets', 'assets-data', 'mirror', 'mirror-rect', 'contact', 'panel'].map((f) => `ui/${f}.js`)];
  for (const f of fichiers.filter((x) => x.endsWith('.js'))) {
    const code = readFileSync(join(JEU, 'js', f), 'utf8');
    assert.doesNotMatch(code, /innerHTML|\beval\(|console\.log|insertAdjacentHTML/, f); assert.ok(code.split('\n').length <= 400, f);
  }
});

test('plan : tout tient dans la salle, points de vue libres, aucun meuble ni échantillon ne se chevauche', async () => {
  const { ROOM, MACHINES, FURNITURE, OBSTACLES, sampleSpots, isFree } = await P(); const { VIEWS, MACHINE_VIEWS, findView } = await S('labo/views.js'); const { SURFACES } = await S('ui/pbr-data.js'); const { isModel } = await S('ui/assets-data.js');
  assert.deepEqual([ROOM.w, ROOM.d, ROOM.h], [12, 10, 3.8], 'dimensions du local du jeu'); assert.equal(VIEWS.length, 8); assert.equal(MACHINE_VIEWS.length, MACHINES.length); assert.equal(findView('inconnue'), VIEWS[0]);
  for (const v of VIEWS) assert.ok(isFree(v.x, v.z), `point de vue ${v.label}`);
  for (const v of MACHINE_VIEWS) assert.ok(v.x > 0.1 && v.x < ROOM.w - 0.1 && v.z > 0.1 && v.z < ROOM.d - 0.1, `vue de machine hors de la salle : ${v.id}`);
  for (const m of [...MACHINES, ...FURNITURE]) assert.ok(isModel(m.model), m.id); assert.equal(new Set([...MACHINES, ...FURNITURE].map((m) => m.id)).size, MACHINES.length + FURNITURE.length);
  for (const o of OBSTACLES) assert.ok(o.x0 >= 0 && o.x1 <= ROOM.w && o.z0 >= 0 && o.z1 <= ROOM.d && o.x0 < o.x1 && o.z0 < o.z1, o.id);
  const travaux = ['drap', 'disques', 'vieux-banc']; const neufs = OBSTACLES.filter((o) => !travaux.includes(o.id)); neufs.forEach((a, i) => { for (const b of neufs.slice(i + 1)) assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0 || a.z1 <= b.z0 || b.z1 <= a.z0, `${a.id} touche ${b.id}`); });
  const spots = sampleSpots(Object.keys(SURFACES).length + 2);
  assert.equal(new Set(spots.map((s) => `${s.z.toFixed(3)},${s.y.toFixed(3)}`)).size, spots.length);
  for (const s of spots) assert.ok(s.z - s.size / 2 > 0 && s.z + s.size / 2 < ROOM.d && s.y - s.size / 2 > 0.2 && s.y + s.size / 2 < ROOM.h - 0.2);
});

test('déplacement : on glisse le long d’un mur, on ne traverse ni mur ni objet', async () => {
  const { walk, isFree, ROOM, RADIUS, OBSTACLES } = await P();
  const mur = walk({ x: 5.4, z: 1 }, 0.5, -5); assert.ok(mur.z >= RADIUS && mur.z < 1 && mur.x > 5.4, JSON.stringify(mur));
  const o = OBSTACLES.find((x) => x.id === 'banc-1'); let p = { x: (o.x0 + o.x1) / 2, z: o.z0 - 0.5 };
  assert.ok(isFree(p.x, p.z)); for (let i = 0; i < 200; i += 1) p = walk(p, 0, 0.05);
  assert.ok(p.z <= o.z0 - RADIUS + 1e-6); assert.ok(p.x > 0 && p.x < ROOM.w);
});

test('drap : il tombe sur le volume, touche le sol sans le traverser, garde sa taille, résultat identique à chaque fois', async () => {
  const { drape } = await C(); const boxes = [{ x0: -0.4, x1: 0.4, y0: 0, y1: 0.7, z0: -0.3, z1: 0.3 }];
  const a = drape({ width: 1.9, depth: 1.8, columns: 24, rows: 22, boxes, steps: 220 }); const b = drape({ width: 1.9, depth: 1.8, columns: 24, rows: 22, boxes, steps: 220 });
  assert.deepEqual(a.positions, b.positions); assert.equal(a.positions.length, 25 * 23 * 3);
  let haut = 0; let bas = 9;
  for (let i = 0; i < a.positions.length; i += 3) {
    const [x, y, z] = a.positions.slice(i, i + 3); haut = Math.max(haut, y); bas = Math.min(bas, y);
    assert.ok(y >= 0, 'sous le sol'); assert.ok(!(Math.abs(x) < 0.39 && Math.abs(z) < 0.29 && y < 0.69), 'dans le volume');
  }
  assert.ok(haut > 0.69 && haut < 0.76, `haut ${haut}`); assert.ok(bas < 0.12, `bas ${bas}`);
  const maille = 1.9 / 24; let pire = 0;
  for (let r = 0; r <= 22; r += 1) for (let c = 0; c < 24; c += 1) { const i = (r * 25 + c) * 3; pire = Math.max(pire, Math.hypot(a.positions[i + 3] - a.positions[i], a.positions[i + 4] - a.positions[i + 1], a.positions[i + 5] - a.positions[i + 2]) / maille); }
  assert.ok(pire < 1.35, `étirement ${pire}`);
});
