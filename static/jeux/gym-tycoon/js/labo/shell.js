// Coque du coin de salle, version réaliste : sols, murs, plafond, plinthes, néons, vitrine. Coordonnées du jeu.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tileUv } from '../ui/pbr.js';
import { makePanel } from '../ui/panel.js';
import { ROOM, RAW, ENTRY, BAY } from './plan.js';
import { P, box } from './shapes.js';

const X = new THREE.Vector3(1, 0, 0); const Y = new THREE.Vector3(0, 1, 0); const IN = new THREE.Vector3(0, 0, -1); const OUT = new THREE.Vector3(0, 0, 1);
const LEFT = new THREE.Vector3(-1, 0, 0);
const MAT = 0.012;                   // m : épaisseur des dalles de caoutchouc, posées sur le béton
const BAND = Object.freeze({ y0: 2.5, y1: 2.62, gain: 1.25 });
const SKIRT = 0.09;
const CEILING = Object.freeze({ bounce: 4.3, glow: 2, reach: 0.45 });
// Haut des murs : les lampes ne l'éclairent pas, la lumière rebondie par le sol et le plafond oui. from : hauteur de départ (m).
const RISE = Object.freeze({ from: 1.5, side: 1.35, back: 0.5 });
const SCUFF = Object.freeze({ dark: 0.13, reach: 0.11 });   // salissures au ras du sol
const smooth = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
// Facteur de lumière d'un mur au point (a le long du mur, b en hauteur).
const wallLight = (gain) => (a, b) => (1 + gain * smooth((b - RISE.from) / (ROOM.h - RISE.from))) * (1 - SCUFF.dark * Math.exp(-b / SCUFF.reach) * (0.65 + 0.35 * Math.sin(a * 5.3 + 1.7 * Math.sin(a * 2.1))));
export const FIXTURES = Object.freeze([[1.5, 1.6], [4.5, 1.6], [1.5, 3.7], [4.5, 3.7]].map(([x, z]) => Object.freeze({ x, z })));
export const TUBE_LENGTH = 1.2;

function buildFloors(g, pbr) {
  const floor = (name, x0, x1, z0, z1, y, dark, more = {}) => g.add(makePanel(pbr, { name, origin: P(x0, z0, y), u: X, v: IN, w: x1 - x0, h: z1 - z0, start: [x0, z0], dark, ...more }));
  floor('beton', 0, RAW.x, 0, RAW.z, -MAT, ['u0', 'v0']);
  floor('parquet', RAW.x, ROOM.w, 0, ENTRY, 0, ['u1', 'v0']);
  floor('caoutchouc', RAW.x, ROOM.w, ENTRY, ROOM.d, 0, ['u1', 'v1']);
  floor('caoutchouc', 0, RAW.x, RAW.z, ROOM.d, 0, ['u0', 'v1']);
  // Chant des dalles au bord du béton, barre de seuil entre parquet et caoutchouc.
  g.add(box(pbr, 'mousse-grip', [RAW.x, MAT, 0.004], [RAW.x / 2, -MAT / 2, RAW.z]), box(pbr, 'mousse-grip', [0.004, MAT, RAW.z], [RAW.x, -MAT / 2, RAW.z / 2]));
  g.add(box(pbr, 'acier-brosse', [ROOM.w - RAW.x, 0.004, 0.035], [(ROOM.w + RAW.x) / 2, 0.002, ENTRY]), box(pbr, 'acier-brosse', [0.03, 0.004, RAW.z], [RAW.x + 0.003, 0.002, RAW.z / 2], { uv: { turn: true } }));
  const mat = box(pbr, 'tapis-entree', [1.4, 0.012, 0.8], [4.6, 0.006, 0.48]); mat.castShadow = false; g.add(mat);
}

function buildWalls(g, pbr) {
  const { w, d, h } = ROOM; const [side, back] = [wallLight(RISE.side), wallLight(RISE.back)]; const wall = (spec, use) => g.add(makePanel(pbr, { v: Y, h, light: side, cell: 0.3, ...spec }, use));
  wall({ name: 'mur-peint', origin: P(0, d), u: X, w, light: back });
  wall({ name: 'mur-peint', origin: P(w, d), u: OUT, w: d, start: [0.7, 0.3] });
  wall({ name: 'mur-peint', origin: P(0, RAW.z), u: IN, w: d - RAW.z, start: [1.2, 0.6], dark: ['u1', 'v0', 'v1'] });
  wall({ name: 'mur-abime', origin: P(0, 0, -MAT), h: h + MAT, u: IN, w: RAW.z, start: [0.35, 0.2], dark: ['u0', 'v0', 'v1'] });
  // Façade, vue de l'intérieur : deux trumeaux et l'allège.
  wall({ name: 'mur-peint', origin: P(BAY.x0, 0, -MAT), h: h + MAT, u: LEFT, w: BAY.x0, start: [0.3, 0], dark: ['u1', 'v0', 'v1'] });
  wall({ name: 'mur-peint', origin: P(w, 0), u: LEFT, w: w - BAY.x1, start: [0.9, 0], dark: ['u0', 'v0', 'v1'] });
  // Bande orange peinte, interrompue là où le mur n'est pas encore refait ; ruban de masquage à la limite des travaux.
  const orange = { color: 0xff6a13 }; const lit = (f) => () => f(1, (BAND.y0 + BAND.y1) / 2) * BAND.gain; const band = { h: BAND.y1 - BAND.y0, v: Y, name: 'mur-peint', dark: [], light: lit(side) };
  g.add(makePanel(pbr, { ...band, origin: P(0.001, d - 0.002, BAND.y0), u: X, w: w - 0.002, light: lit(back) }, orange), makePanel(pbr, { ...band, origin: P(w - 0.002, d, BAND.y0), u: OUT, w: d }, orange));
  g.add(makePanel(pbr, { ...band, origin: P(0.002, RAW.z + 0.03, BAND.y0), u: IN, w: d - RAW.z - 0.03 }, orange));
  const tape = new THREE.Mesh(new THREE.PlaneGeometry(0.038, h), new THREE.MeshStandardMaterial({ name: 'ruban', color: 0xc9a86a, roughness: 0.7 })); tape.rotation.y = Math.PI / 2; tape.position.copy(P(0.003, RAW.z, h / 2)); tape.receiveShadow = true; g.add(tape);
  const skirt = (size, at) => { const o = box(pbr, 'metal-peint.gris', size, at); o.castShadow = false; g.add(o); };
  skirt([w, SKIRT, 0.012], [w / 2, SKIRT / 2, d - 0.006]); skirt([0.012, SKIRT, d], [w - 0.006, SKIRT / 2, d / 2]); skirt([0.012, SKIRT, d - RAW.z], [0.006, SKIRT / 2, (d + RAW.z) / 2]);
}

// Ossature de la vitrine en aluminium foncé et vitrages. Les montants portent leur ombre au sol.
function buildBay(g, pbr) {
  const { h } = ROOM; const alu = 'metal-peint.noir'; const { x0, x1, sill } = BAY; const bars = []; const at = (w, bh, x, y) => { const b = tileUv(new THREE.BoxGeometry(w, bh, 0.07), 'metal-peint'); b.translate(x, y, 0.02); bars.push(b); };
  at(x1 - x0, sill + MAT, (x0 + x1) / 2, (sill - MAT) / 2); at(x1 - x0, 0.06, (x0 + x1) / 2, h - 0.03); at(x1 - x0, 0.05, (x0 + x1) / 2, 2.25);
  const n = 4; for (let i = 0; i <= n; i += 1) at(0.05, h, x0 + ((x1 - x0) * i) / n, h / 2);
  const frame = new THREE.Mesh(mergeGeometries(bars), pbr.get(alu)); frame.castShadow = true; frame.receiveShadow = true; g.add(frame);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, h - sill), pbr.get('verre')); pane.rotation.y = Math.PI; pane.position.copy(P((x0 + x1) / 2, -0.02, (h + sill) / 2)); pane.renderOrder = 3; g.add(pane);
}

// Néons : réglettes à deux tubes. La tôle blanche, à quelques centimètres des tubes, est la surface la plus claire du plafond :
// aucune lampe de la scène ne l'éclaire, elle brille donc un peu par elle-même. Une seule matière lumineuse, partagée.
function buildFixtures(g) {
  const bodies = []; const tubes = []; const y = ROOM.h;
  for (const f of FIXTURES) {
    const c = P(f.x, f.z, y); const b = tileUv(new THREE.BoxGeometry(TUBE_LENGTH + 0.06, 0.05, 0.13), 'metal-peint'); b.translate(c.x, c.y - 0.025, c.z); bodies.push(b);
    for (const s of [-1, 1]) {
      const t = new THREE.CylinderGeometry(0.013, 0.013, TUBE_LENGTH - 0.05, 12); t.rotateZ(Math.PI / 2); t.translate(c.x, c.y - 0.072, c.z + s * 0.035); tubes.push(t);
      for (const e of [-1, 1]) { const cap = tileUv(new THREE.BoxGeometry(0.03, 0.05, 0.034), 'metal-peint'); cap.translate(c.x + e * (TUBE_LENGTH / 2), c.y - 0.068, c.z + s * 0.035); bodies.push(cap); }
    }
  }
  const body = new THREE.Mesh(mergeGeometries(bodies), new THREE.MeshStandardMaterial({ name: 'tole-neon', color: 0xf0efea, roughness: 0.45, emissive: 0xfff4e4, emissiveIntensity: 0.52 })); g.add(body);
  const light = new THREE.Mesh(mergeGeometries(tubes), new THREE.MeshBasicMaterial({ name: 'neon', color: new THREE.Color(0xfff7ea).multiplyScalar(6) })); g.add(light);
  return light;
}

export function buildShell(pbr) {
  const g = new THREE.Group(); g.name = 'coque'; const { w, d, h } = ROOM;
  buildFloors(g, pbr); buildWalls(g, pbr); buildBay(g, pbr); const tubes = buildFixtures(g);
  // Plafond : aucune lampe ne l'éclaire par-dessous. Lumière rebondie par la salle, plus la tache claire autour de chaque réglette.
  const glow = (a, b) => CEILING.bounce + FIXTURES.reduce((sum, f) => { const dx = Math.max(0, Math.abs(a - f.x) - TUBE_LENGTH / 2); const dz = Math.abs(d - b - f.z); return sum + CEILING.glow / (1 + (dx * dx + dz * dz) / CEILING.reach ** 2) ** 1.5; }, 0);
  g.add(makePanel(pbr, { name: 'dalle-plafond', origin: P(0, d, h), u: X, v: OUT, w, h: d, light: glow, cell: 0.15 }));
  // Écran invisible : murs, plafond et trumeaux arrêtent le soleil, qui n'entre que par la vitrine.
  const dark = new THREE.MeshBasicMaterial({ name: 'ecran', colorWrite: false, depthWrite: false }); const screen = (sw, sh, sd, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), dark); o.position.copy(P(x, z, y)); o.castShadow = true; g.add(o); };
  screen(w + 0.6, 0.1, d + 0.6, w / 2, h + 0.06, d / 2); screen(BAY.x0 + 0.3, h, 0.12, BAY.x0 / 2 - 0.15, h / 2, -0.07); screen(w - BAY.x1 + 0.3, h, 0.12, (w + BAY.x1) / 2 + 0.15, h / 2, -0.07);
  return { group: g, tubes };
}
