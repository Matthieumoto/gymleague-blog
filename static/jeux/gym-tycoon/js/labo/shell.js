// Coque de la salle, version réaliste : sols, murs, plafond, plinthes, néons, vitrine. Coordonnées du jeu.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tileUv } from '../ui/pbr.js';
import { makePanel } from '../ui/panel.js';
import { ROOM, RAW, RAW_Y, ENTRY, DESK, BAY, DOOR } from './plan.js';
import { P, box, rod } from './shapes.js';

const X = new THREE.Vector3(1, 0, 0); const Y = new THREE.Vector3(0, 1, 0); const IN = new THREE.Vector3(0, 0, -1); const OUT = new THREE.Vector3(0, 0, 1);
const LEFT = new THREE.Vector3(-1, 0, 0);
const MAT = -RAW_Y;                  // m : épaisseur des dalles de caoutchouc, posées sur le béton
const BAND = Object.freeze({ y0: 2.5, y1: 2.62, gain: 1.25 });
const SKIRT = 0.09;
const CEILING = Object.freeze({ bounce: 4.1, glow: 1.9, reach: 0.45 });
// Haut des murs : les lampes ne l'éclairent pas, la lumière rebondie par le sol et le plafond oui. from : hauteur de départ (m).
const RISE = Object.freeze({ from: 1.5, side: 1.35, back: 0.5 });
const SCUFF = Object.freeze({ dark: 0.13, reach: 0.11 });   // salissures au ras du sol
const smooth = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
// Facteur de lumière d'un mur au point (a le long du mur, b en hauteur).
const wallLight = (gain) => (a, b) => (1 + gain * smooth((b - RISE.from) / (ROOM.h - RISE.from))) * (1 - SCUFF.dark * Math.exp(-b / SCUFF.reach) * (0.65 + 0.35 * Math.sin(a * 5.3 + 1.7 * Math.sin(a * 2.1))));
const ROWS = Object.freeze([1.8, 5, 8.2]); const grid = (columns) => Object.freeze(ROWS.flatMap((z) => columns.map((x) => Object.freeze({ x, z }))));
export const FIXTURES = grid([1.6, 4.6, 7.4, 10.4]);
export const LAMPS = grid([3.1, 8.9]);   // une lampe calculée pour deux réglettes
export const TUBE_LENGTH = 1.2;

// Pans de même matière réunis : un seul appel de dessin par matière, quel que soit le nombre de murs.
function mergePanels(g, list) {
  const groups = new Map(); for (const o of list) { if (!groups.has(o.material)) groups.set(o.material, []); groups.get(o.material).push(o.geometry); }
  for (const [material, geometries] of groups) { const o = new THREE.Mesh(mergeGeometries(geometries), material); o.name = `pan:${material.name}`; o.receiveShadow = true; g.add(o); geometries.forEach((x) => x.dispose()); }
}

function buildFloors(panels, trims, pbr) {
  const floor = (name, x0, x1, z0, z1, y, dark) => panels.push(makePanel(pbr, { name, origin: P(x0, z0, y), u: X, v: IN, w: x1 - x0, h: z1 - z0, start: [x0, z0], dark }));
  const { w, d } = ROOM; const { x, z } = DESK;
  floor('beton', 0, RAW.x, 0, RAW.z, -MAT, ['u0', 'v0']);
  floor('parquet', RAW.x, w, 0, ENTRY, 0, ['u1', 'v0']); floor('parquet', RAW.x, x, ENTRY, RAW.z, 0, []); floor('parquet', 0, x, RAW.z, z, 0, ['u0']);
  floor('caoutchouc', x, w, ENTRY, z, 0, ['u1']); floor('caoutchouc', 0, w, z, d, 0, ['u0', 'u1', 'v1']);
  // Chant des dalles au bord du béton, barres de seuil entre parquet et caoutchouc.
  const steel = (size, at, turn) => trims.add(box(pbr, 'acier-brosse', size, at, turn ? { uv: { turn: true } } : {}));
  trims.add(box(pbr, 'mousse-grip', [RAW.x, MAT, 0.004], [RAW.x / 2, -MAT / 2, RAW.z]), box(pbr, 'mousse-grip', [0.004, MAT, RAW.z], [RAW.x, -MAT / 2, RAW.z / 2]));
  steel([w - x, 0.004, 0.035], [(w + x) / 2, 0.002, ENTRY]); steel([0.035, 0.004, z - ENTRY], [x, 0.002, (z + ENTRY) / 2], true); steel([x, 0.004, 0.035], [x / 2, 0.002, z]); steel([0.03, 0.004, RAW.z], [RAW.x + 0.003, 0.002, RAW.z / 2], true); steel([RAW.x, 0.004, 0.03], [RAW.x / 2, 0.002, RAW.z + 0.003]);
  const middle = (DOOR.x0 + DOOR.x1) / 2; trims.add(box(pbr, 'tapis-entree', [2, 0.012, 0.9], [middle, 0.006, 0.55]));
}

function buildWalls(g, panels, trims, pbr) {
  const { w, d, h } = ROOM; const [side, back] = [wallLight(RISE.side), wallLight(RISE.back)]; const wall = (spec, use) => panels.push(makePanel(pbr, { v: Y, h, light: side, cell: 0.3, ...spec }, use));
  wall({ name: 'mur-peint', origin: P(0, d), u: X, w, light: back });
  wall({ name: 'mur-peint', origin: P(w, d), u: OUT, w: d, start: [0.7, 0.3] });
  wall({ name: 'mur-peint', origin: P(0, RAW.z), u: IN, w: d - RAW.z, start: [1.2, 0.6], dark: ['u1', 'v0', 'v1'] });
  wall({ name: 'mur-abime', origin: P(0, 0, -MAT), h: h + MAT, u: IN, w: RAW.z, start: [0.35, 0.2], dark: ['u0', 'v0', 'v1'] });
  // Façade, vue de l'intérieur : deux trumeaux et l'allège.
  wall({ name: 'mur-peint', origin: P(BAY.x0, 0, -MAT), h: h + MAT, u: LEFT, w: BAY.x0, start: [0.3, 0], dark: ['u1', 'v0', 'v1'] });
  wall({ name: 'mur-peint', origin: P(w, 0), u: LEFT, w: w - BAY.x1, start: [0.9, 0], dark: ['u0', 'v0', 'v1'] });
  // Bande orange peinte, interrompue là où le mur n'est pas encore refait ; ruban de masquage à la limite des travaux.
  const orange = { color: 0xff6a13 }; const lit = (f) => () => f(1, (BAND.y0 + BAND.y1) / 2) * BAND.gain; const band = { h: BAND.y1 - BAND.y0, v: Y, name: 'mur-peint', dark: [], light: lit(side) };
  panels.push(makePanel(pbr, { ...band, origin: P(0.001, d - 0.002, BAND.y0), u: X, w: w - 0.002, light: lit(back) }, orange), makePanel(pbr, { ...band, origin: P(w - 0.002, d, BAND.y0), u: OUT, w: d }, orange));
  panels.push(makePanel(pbr, { ...band, origin: P(0.002, RAW.z + 0.03, BAND.y0), u: IN, w: d - RAW.z - 0.03 }, orange));
  const tape = new THREE.Mesh(new THREE.PlaneGeometry(0.038, h), new THREE.MeshStandardMaterial({ name: 'ruban', color: 0xc9a86a, roughness: 0.7 })); tape.rotation.y = Math.PI / 2; tape.position.copy(P(0.003, RAW.z, h / 2)); tape.receiveShadow = true; g.add(tape);
  const skirt = (size, at) => trims.add(box(pbr, 'metal-peint.gris', size, at));
  skirt([w, SKIRT, 0.012], [w / 2, SKIRT / 2, d - 0.006]); skirt([0.012, SKIRT, d], [w - 0.006, SKIRT / 2, d / 2]); skirt([0.012, SKIRT, d - RAW.z], [0.006, SKIRT / 2, (d + RAW.z) / 2]);
}

// Ossature de la vitrine en aluminium foncé, avec sa porte à deux battants. Les montants portent leur ombre au sol.
function buildBay(trims, pbr) {
  const { h } = ROOM; const { x0, x1, sill } = BAY; const bars = []; const middle = (DOOR.x0 + DOOR.x1) / 2; const depth = 0.07;
  const at = (w, bh, x, y, d = depth) => { const b = tileUv(new THREE.BoxGeometry(w, bh, d), 'metal-peint'); b.translate(x, y, 0.02); bars.push(b); };
  const low = (from, to) => at(to - from, sill + MAT, (from + to) / 2, (sill - MAT) / 2); low(x0, DOOR.x0); low(DOOR.x1, x1); at(x1 - x0, 0.06, (x0 + x1) / 2, h - 0.03); at(x1 - x0, 0.05, (x0 + x1) / 2, DOOR.top);
  for (const x of [x0, x0 + (DOOR.x0 - x0) / 3, x0 + (2 * (DOOR.x0 - x0)) / 3, DOOR.x0, DOOR.x1, DOOR.x1 + (x1 - DOOR.x1) / 3, DOOR.x1 + (2 * (x1 - DOOR.x1)) / 3, x1]) at(0.05, h, x, h / 2);
  // Battants : montants, traverse basse, et barres de tirage côté salle.
  for (const s of [-1, 1]) {
    const [inner, outer] = [middle + s * 0.028, s < 0 ? DOOR.x0 + 0.05 : DOOR.x1 - 0.05]; const wide = Math.abs(outer - inner); const c = (inner + outer) / 2;
    at(0.05, DOOR.top, inner, DOOR.top / 2, 0.05); at(0.05, DOOR.top, outer, DOOR.top / 2, 0.05); at(wide, 0.12, c, 0.07, 0.05); at(wide, 0.05, c, DOOR.top - 0.05, 0.05);
    const x = middle + s * 0.1; const v = (y, z) => new THREE.Vector3(x, y, z); trims.add(rod(pbr, 'acier-brosse', v(0.75, -0.06), v(1.45, -0.06), 0.014)); for (const y of [0.82, 1.38]) trims.add(rod(pbr, 'acier-brosse', v(y, -0.06), v(y, 0), 0.007));
  }
  const frame = new THREE.Mesh(mergeGeometries(bars), pbr.get('metal-peint.noir')); frame.castShadow = true; frame.receiveShadow = true; trims.add(frame);
  // La vitre elle-même (reflets, teinte, traces) est calculée avec la rue : ui/street-glass.js.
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

// trims : petites pièces (seuils, plinthes, vitrine), à confier aux lots de dessin (ui/batch.js).
export function buildShell(pbr) {
  const g = new THREE.Group(); g.name = 'coque'; const trims = new THREE.Group(); trims.name = 'finitions'; g.add(trims); const { w, d, h } = ROOM; const panels = [];
  buildFloors(panels, trims, pbr); buildWalls(g, panels, trims, pbr); buildBay(trims, pbr); mergePanels(g, panels); const tubes = buildFixtures(g);
  // Plafond : aucune lampe ne l'éclaire par-dessous. Lumière rebondie par la salle, plus la tache claire autour de chaque réglette.
  const glow = (a, b) => CEILING.bounce + FIXTURES.reduce((sum, f) => { const dx = Math.max(0, Math.abs(a - f.x) - TUBE_LENGTH / 2); const dz = Math.abs(d - b - f.z); return sum + CEILING.glow / (1 + (dx * dx + dz * dz) / CEILING.reach ** 2) ** 1.5; }, 0);
  g.add(makePanel(pbr, { name: 'dalle-plafond', origin: P(0, d, h), u: X, v: OUT, w, h: d, light: glow, cell: 0.2 }));
  // Écran invisible : murs de côté, plafond et trumeaux arrêtent le soleil, qui n'entre que par la vitrine.
  const slabs = [[w + 0.6, 0.1, d + 0.6, w / 2, h + 0.06, d / 2], [BAY.x0 + 0.3, h, 0.12, BAY.x0 / 2 - 0.15, h / 2, -0.07], [w - BAY.x1 + 0.3, h, 0.12, (w + BAY.x1) / 2 + 0.15, h / 2, -0.07], [0.12, h, d, -0.07, h / 2, d / 2], [0.12, h, d, w + 0.07, h / 2, d / 2]].map(([sw, sh, sd, x, y, z]) => new THREE.BoxGeometry(sw, sh, sd).translate(x, y, -z));
  const screen = new THREE.Mesh(mergeGeometries(slabs), new THREE.MeshBasicMaterial({ name: 'ecran', colorWrite: false, depthWrite: false })); screen.castShadow = true; g.add(screen);
  return { group: g, trims, tubes };
}
