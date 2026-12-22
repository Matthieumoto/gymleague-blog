// Rue vue par la vitrine : heures, trajets, budget, fichiers. Le rendu lui-même se contrôle dans labo-navigateur.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { S } from './helpers.mjs';
import { fromGlb, toGlb } from '../../tools/rue-glb.mjs';

const JEU = resolve(dirname(fileURLToPath(import.meta.url)), '../../static/jeux/gym-tycoon'); const RUE = join(JEU, 'assets/rue');
const T = () => S('ui/street-time.js'); const V = () => S('ui/street-life.js');
const clarte = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const lit = () => { const b = gunzipSync(fromGlb(readFileSync(join(RUE, 'rue.glb')))); const n = b.readUInt32LE(0); return { tete: JSON.parse(b.toString('utf8', 4, 4 + n)), octets: b.length, corps: b.subarray(4 + n) }; };

test('heure : bornée de 17 h à 20 h, valeur absente comprise', async () => {
  const { streetLight, HOURS } = await T();
  assert.equal(streetLight(9).hour, HOURS.min); assert.equal(streetLight(23.5).hour, HOURS.max); assert.equal(streetLight(NaN).hour, HOURS.min); assert.equal(streetLight(undefined).hour, HOURS.min);
  assert.deepEqual(streetLight(17), streetLight(-Infinity)); assert.ok(Object.isFrozen(streetLight(18)));
});

test('soirée : le ciel baisse sans remonter, le soleil se couche, lampes et fenêtres s’allument peu à peu', async () => {
  const { streetLight } = await T(); const heures = Array.from({ length: 37 }, (_, i) => 17 + i / 12); const l = heures.map(streetLight);
  for (let i = 1; i < l.length; i += 1) {
    assert.ok(clarte(l[i].sky) < clarte(l[i - 1].sky), `ciel à ${heures[i]}`); assert.ok(clarte(l[i].sun) <= clarte(l[i - 1].sun)); assert.ok(clarte(l[i].lamps) >= clarte(l[i - 1].lamps)); assert.ok(l[i].lit > l[i - 1].lit); assert.ok(l[i].mirror >= l[i - 1].mirror);
    assert.ok(Math.abs(clarte(l[i].sky) - clarte(l[i - 1].sky)) < 0.14, `saut de lumière à ${heures[i]}`);
  }
  assert.equal(clarte(streetLight(17).lamps), 0); assert.equal(clarte(streetLight(19).sun), 0); assert.equal(streetLight(17.5).glow, 0); assert.equal(streetLight(20).glow, 1);
});

test('jour dans la salle : il décroît avec la rue et s’éteint à 20 h', async () => {
  const { roomDaylight } = await T(); const l = [17, 17.5, 18, 18.5, 19, 19.5, 20].map(roomDaylight);
  for (let i = 1; i < l.length; i += 1) assert.ok(l[i].intensity < l[i - 1].intensity); assert.equal(l.at(-1).intensity, 0); for (const x of l) assert.ok(Number.isInteger(x.color) && x.color >= 0 && x.color <= 0xffffff);
});

test('voiture : attend, traverse la rue une fois sans saut, puis attend de nouveau', async () => {
  const { createCar, CAR, seeded } = await V(); const car = createCar(seeded(1)); const dt = 1 / 30; let t = 0; let avant = null; let vus = 0;
  while (t < CAR.first - 0.1) { assert.equal(car.update(dt), null); t += dt; }
  for (; t < 40; t += dt) { const p = car.update(dt); if (p) { vus += 1; if (avant) { assert.ok(Math.hypot(p.x - avant.x, p.z - avant.z) < CAR.speed * dt * 1.5); let a = Math.abs(p.turn - avant.turn); a = Math.min(a, 2 * Math.PI - a); assert.ok(a < 0.12, `cap ${a}`); } } else if (avant) break; avant = p; }
  assert.ok(vus > 200, String(vus)); assert.equal(car.update(dt), null); for (let i = 0; i < (CAR.pause[0] - 1) / dt; i += 1) assert.equal(car.update(dt), null);
});

test('trajets : la voiture reste sur la chaussée devant la salle, les passants sur le trottoir d’en face, jamais près de la vitre', async () => {
  const { CAR_PATH, WALKS, measure, createWalkers } = await V(); const p = measure(CAR_PATH);
  for (let s = 0; s <= p.length; s += 0.5) { const q = p.at(s); if (Math.abs(q.x) < 14) assert.ok(q.z > 4.3 && q.z < 6.1, `voiture ${q.x} ${q.z}`); }
  for (const w of WALKS) { const m = measure(w); for (let s = 0; s <= m.length; s += 0.5) { const q = m.at(s); if (Math.abs(q.x) < 18) assert.ok(q.z > 9.6, `passant ${q.x} ${q.z}`); } }
  const g = createWalkers(7); assert.equal(g.people.length, 7); for (const x of g.people) for (const t of [0, 13, 400, 7200]) { const q = g.place(x, t); assert.ok(Number.isFinite(q.x + q.z + q.turn)); if (Math.abs(q.x) < 18) assert.ok(q.z > 9.4); }
});

test('cap : un modèle qui avance vers -x est tourné dans le sens de la marche', async () => {
  const { headingOf } = await V(); const pres = (a, b) => assert.ok(Math.abs(Math.sin((a - b) / 2)) < 1e-9, `${a} ${b}`);
  // Rotation de Three autour de y : (-1, 0) devient (-cos a, sin a).
  for (const [dx, dz] of [[-1, 0], [1, 0], [0, 1], [0, -1], [-0.6, 0.8]]) { const a = headingOf(dx, dz); pres(Math.atan2(Math.sin(a), -Math.cos(a)), Math.atan2(dz, dx)); }
});

test('conteneur : un vrai .glb, contenu rendu à l’octet près, fichier abîmé refusé', () => {
  for (const n of [1, 2, 3, 4, 5, 1000]) { const b = Buffer.from(Array.from({ length: n }, (_, i) => i % 251)); const g = toGlb(b); assert.equal(g.length % 4, 0); assert.equal(g.toString('latin1', 0, 4), 'glTF'); assert.ok(fromGlb(g).equals(b)); assert.throws(() => fromGlb(g.subarray(0, g.length - 4)), /abîmé/); }
});

test('rue.glb : tableaux complets, indices valides, moins de 60 000 triangles', () => {
  const { tete, corps } = lit(); let triangles = 0;
  for (const nom of ['fixe', 'decoupes', 'voiture', 'passant']) {
    const m = tete.maillages[nom]; assert.ok(m, nom); triangles += m.triangles * (nom === 'passant' ? 7 : 1); const taille = { u8: 1, u16: 2, u32: 4 };
    for (const [k, t] of Object.entries(m.tableaux)) { const n = k === 'index' ? m.triangles * 3 : m.sommets * t.n; assert.ok(t.a % 4 === 0 && t.a + n * taille[t.type] <= corps.length, `${nom}.${k}`); }
    const x = m.tableaux.index; let max = 0; for (let i = 0; i < m.triangles * 3; i += 1) max = Math.max(max, corps.readUInt32LE(x.a + i * 4)); assert.equal(max, m.sommets - 1, nom);
  }
  assert.ok(triangles < 60000, String(triangles)); assert.ok(tete.lampes.length >= 6 && tete.lampes.every((p) => p.length === 3 && p[1] > 3 && p[2] > 2)); assert.equal(tete.plein.length, 4);
});

test('budget : moins de 16 Mo en mémoire vidéo, moins de 2 Mo à télécharger, réglages présents pour chaque qualité', async () => {
  const code = readFileSync(join(JEU, 'js/ui/street-load.js'), 'utf8'); const verre = readFileSync(join(JEU, 'js/ui/street-glass.js'), 'utf8'); const { QUALITIES } = await S('ui/pbr-data.js');
  const couches = Number(code.match(/LAYERS = (\d+)/)[1]); const cote = Number(code.match(/LAYER = (\d+)/)[1]); const face = Number(verre.match(/haut: (\d+)/)[1]);
  const octets = (couches * cote * cote * 2 * 4) / 3 + 1024 * 1024 * 4 + (512 * 512 * 4 * 4) / 3 + 1024 * 512 * 4 + face * face * 6 * 4; assert.ok(octets < 16 * 1024 * 1024, String(octets));
  for (const q of Object.keys(QUALITIES)) { assert.match(code, new RegExp(`\\b${q}: Object\\.freeze`)); assert.match(verre, new RegExp(`\\b${q}: \\d+`)); }
  assert.deepEqual(readdirSync(RUE).sort(), ['ciels.webp', 'decoupes.webp', 'lumiere.webp', 'matieres.webp', 'rue.glb']); assert.ok(readdirSync(RUE).reduce((s, f) => s + statSync(join(RUE, f)).size, 0) < 2 * 1024 * 1024);
});

test('licences : chaque fichier de la rue a sa ligne, chaque source son adresse', () => {
  const texte = readFileSync(join(JEU, 'assets/LICENCES.txt'), 'utf8'); for (const f of readdirSync(RUE)) assert.ok(texte.includes(`rue/${f}`), f);
  for (const a of ['white_stucco', 'plastered_wall_03', 'sandstone_blocks_08', 'red_brick', 'roof_slates_03', 'clay_roof_tiles_03', 'asphalt_pit_lane', 'granite_tile_04', 'square_cobblestone', 'bark_platanus', 'evening_road_01_puresky', 'qwantani_dusk_2_puresky']) assert.ok(texte.includes(`https://polyhaven.com/a/${a}`), a); assert.ok(texte.includes('https://ambientcg.com/a/LeafSet004'));
});

test('règles du projet : pas d’innerHTML, d’eval ni de console.log, 400 lignes au plus', () => {
  for (const f of readdirSync(join(JEU, 'js/ui')).filter((x) => x.startsWith('street'))) { const code = readFileSync(join(JEU, 'js/ui', f), 'utf8'); assert.doesNotMatch(code, /innerHTML|\beval\(|console\.|insertAdjacentHTML/, f); assert.ok(code.split('\n').length <= 400, f); }
});
