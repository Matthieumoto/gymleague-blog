// Sols, murs extérieurs, plafond et néons de la salle, d'après fp/room-plan.js. Un groupe par mur : en vue plan, chacun s'abaisse seul.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tileUv } from './pbr.js';
import { NEON, floorZones, neonSpots, outerFaces } from '../fp/room-plan.js';
import { exteriorWalls } from '../fp/layout.js';
import { std, slab, P } from './materials.js';
import { block, box } from './shapes.js';
import { RISE, mergePanels, rise } from './room-surfaces.js';

const X = new THREE.Vector3(1, 0, 0); const IN = new THREE.Vector3(0, 0, -1); const OUT = new THREE.Vector3(0, 0, 1);
export const WALL_T = 0.15;                 // m : épaisseur des murs extérieurs, visible en vue plan
export const BAND = Object.freeze({ y0: 2.5, y1: 2.62, gain: 1.05, lift: 0.002 });      // bandeau à la couleur du club
const SKIRT = Object.freeze({ h: 0.09, d: 0.012 });
const CEILING = Object.freeze({ bounce: 4.1, glow: 1.9, reach: 0.45 });
const BAR = Object.freeze({ h: 0.004, w: 0.035 });      // barre de seuil entre deux sols
const MAT = Object.freeze({ w: 2, d: 0.9, h: 0.012, z: 0.55 });
const TUBE = Object.freeze({ on: 6, off: 0.22, sheet: 0.52 });
const NEON_INK = 0xfff7ea;

// Plinthe d'une face, à confier aux lots de dessin.
export function skirt(pbr, face) {
  const across = Math.abs(face.n.x) > 0.5; const u = { x: -face.n.z, z: face.n.x }; const x = face.origin.x + (u.x * face.w) / 2 + face.n.x * (SKIRT.d / 2); const z = face.origin.z + (u.z * face.w) / 2 + face.n.z * (SKIRT.d / 2);
  return box(pbr, 'metal-peint.gris', across ? [SKIRT.d, SKIRT.h, face.w] : [face.w, SKIRT.h, SKIRT.d], [x, SKIRT.h / 2, z]);
}

export function buildFloors(group, trims, { pbr, plan, surfaces }) {
  const zones = floorZones(plan); const laid = mergePanels(group, zones.map((f) => surfaces.panel({ name: f.name, origin: P(f.x0, f.z0), u: X, v: IN, w: f.x1 - f.x0, h: f.z1 - f.z0, start: [f.x0, f.z0], cell: 0.3 })));
  // Barres de seuil là où le parquet touche le caoutchouc.
  const steel = (x0, x1, z0, z1) => trims.add(block(pbr, 'acier-brosse', x0, x1, z0, z1, 0, BAR.h, { uv: { turn: z1 - z0 > x1 - x0 } })); const half = BAR.w / 2;
  for (const a of zones.filter((f) => f.name === 'parquet')) for (const b of zones.filter((f) => f.name === 'caoutchouc')) {
    const [z0, z1] = [Math.max(a.z0, b.z0), Math.min(a.z1, b.z1)]; if (a.x1 === b.x0 && z1 > z0) steel(a.x1 - half, a.x1 + half, z0, z1);
    const [x0, x1] = [Math.max(a.x0, b.x0), Math.min(a.x1, b.x1)]; if (a.z1 === b.z0 && x1 > x0) steel(x0, x1, a.z1 - half, a.z1 + half);
  }
  const o = plan.openings.find((x) => x.id === 'reserve_door'); steel(o.x0 - 0.01, o.x1 + 0.01, o.z0, o.z1);
  const middle = (plan.door.x0 + plan.door.x1) / 2; trims.add(box(pbr, 'tapis-entree', [MAT.w, MAT.h, MAT.d], [middle, MAT.h / 2, MAT.z])); return laid;
}

// Murs extérieurs : { group, n (normale sortante, repère de la scène), id, stripe }. solid : épaisseur, montrée en vue plan seulement.
export function buildOuterWalls(world, { pbr, plan, surfaces, color }) {
  const shells = new Map(exteriorWalls(plan, WALL_T).map((w) => [w.id, w])); const wing = plan.walls.find((w) => w.id === 'wing_back').z1; const { h } = plan.room; const plain = std(0xf2f1ec, { roughness: 0.92 });
  return outerFaces(plan).map((face) => {
    const g = new THREE.Group(); g.name = face.id; world.add(g); const back = face.id === 'wall_back'; const glow = rise(back ? RISE.back : RISE.side, h); const w = shells.get(face.id);
    mergePanels(g, [surfaces.wall(face, 'mur-peint', { glow, start: back ? [0, 0] : [0.7, 0.3] })]);
    // Bandeau : sur tout le mur, sauf derrière les pièces du personnel.
    const seen = face.id === 'wall_left' ? { ...face, origin: { x: 0, z: wing }, w: plan.room.d - wing } : face; const lit = glow({ y: (BAND.y0 + BAND.y1) / 2 }) * BAND.gain;
    const [stripe] = mergePanels(g, [surfaces.wall(seen, 'mur-peint', { use: { color }, glow: () => lit, band: BAND, lift: BAND.lift })]); stripe.name = 'bandeau';
    const trims = new THREE.Group(); trims.add(skirt(pbr, face)); g.add(trims);
    const off = { x: w.n.x * 0.01, z: w.n.z * 0.01 }; const solid = slab(w.x0 + off.x, w.x1 + off.x, w.z0 + off.z, w.z1 + off.z, w.y0, w.y1, plain, { cast: false, receive: false }); g.add(solid);
    return { id: face.id, group: g, n: { x: w.n.x, z: -w.n.z }, k: 1, deco: [], stripe, trims, solid };
  });
}

// Plafond : aucune lampe ne l'éclaire par-dessous. Lumière rebondie par la salle, plus la tache claire autour de chaque néon.
export function buildCeiling(group, { plan, surfaces }) {
  const { w, d, h } = plan.room;
  return mergePanels(group, [surfaces.panel({ name: 'dalle-plafond', origin: P(0, d, h), u: X, v: OUT, w, h: d, cell: 0.2 }, { glow: ceilingGlow(neonSpots(plan)) })])[0];
}
export function ceilingGlow(spots) {
  const half = NEON.length / 2;
  return (p) => CEILING.bounce + spots.reduce((sum, f) => { const [a, b] = f.turn ? [Math.abs(p.z - f.z), Math.abs(p.x - f.x)] : [Math.abs(p.x - f.x), Math.abs(p.z - f.z)]; const dx = Math.max(0, a - half); return sum + CEILING.glow / (1 + (dx * dx + b * b) / CEILING.reach ** 2) ** 1.5; }, 0);
}

// Néons : réglettes à deux tubes. La tôle blanche, à quelques centimètres des tubes, brille un peu par elle-même. Deux matières
// partagées par toute la salle (mats, pour en poser d'autres). Renvoie setLevel(0 à 1).
export function buildNeons(group, plan, spots = neonSpots(plan), mats = null) {
  const bodies = []; const tubes = []; const long = NEON.length - 0.06; const y = plan.room.h;
  for (const f of spots) {
    const place = (g) => { if (f.turn) g.rotateY(Math.PI / 2); const c = P(f.x, f.z, y); g.translate(c.x, c.y, c.z); return g; }; const tin = (g) => tileUv(g, 'metal-peint');
    bodies.push(place(tin(new THREE.BoxGeometry(NEON.length, 0.05, NEON.width)).translate(0, -0.025, 0)));
    for (const s of [-1, 1]) {
      tubes.push(place(new THREE.CylinderGeometry(0.013, 0.013, long - 0.05, 12).rotateZ(Math.PI / 2).translate(0, -0.072, s * 0.035)));
      for (const e of [-1, 1]) bodies.push(place(tin(new THREE.BoxGeometry(0.03, 0.05, 0.034)).translate(e * (long / 2), -0.068, s * 0.035)));
    }
  }
  const sheet = mats?.sheet ?? new THREE.MeshStandardMaterial({ name: 'tole-neon', color: 0xf0efea, roughness: 0.45, emissive: 0xfff4e4, emissiveIntensity: 0 }); const tube = mats?.tube ?? new THREE.MeshBasicMaterial({ name: 'neon', color: NEON_INK });
  const body = new THREE.Mesh(mergeGeometries(bodies), sheet); const lit = new THREE.Mesh(mergeGeometries(tubes), tube); body.name = 'reglettes'; lit.name = 'tubes'; group.add(body, lit); [...bodies, ...tubes].forEach((g) => g.dispose());
  return { mats: { sheet, tube }, meshes: [body, lit], setLevel(k) { sheet.emissiveIntensity = TUBE.sheet * k; tube.color.set(NEON_INK).multiplyScalar(TUBE.off + (TUBE.on - TUBE.off) * k); } };
}
