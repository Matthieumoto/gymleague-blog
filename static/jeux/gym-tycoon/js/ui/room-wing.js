// Aile du personnel : cloisons du bureau et de la réserve, murets de l'accueil, chambranles et portes ouvertes. Tout vient des murs et
// des ouvertures du plan. Les cloisons sont dans un groupe à part : la vue plan les coupe à mi-hauteur.
import * as THREE from 'three';
import { doorLeaf } from '../fp/layout.js';
import { WALL_T } from '../sim/plan.js';
import { innerFaces, lowWalls } from '../fp/room-plan.js';
import { std, slab, P } from './materials.js';
import { block, rod } from './shapes.js';
import { RISE, mergePanels, rise } from './room-surfaces.js';
import { skirt } from './room-shell.js';

const CAP = 0.04;                    // m : épaisseur du chant de bois d'un muret
const OVER = 0.02;                   // m : le chant déborde des deux faces
const FRAME = Object.freeze({ side: 0.05, out: 0.025, top: 0.06, lip: 0.004 });      // lip : le chambranle couvre le chant du mur
const HANDLE = Object.freeze({ y: 1.02, r: 0.009, len: 0.12, gap: 0.045 });
const GREY = 0xa3a7ac;                // la « porte grise » des appels de Marc
const DOOR_NEAR = 0.03;               // m
const KICK_PLATE = 0.2;              // m : plaque de propreté au bas de la porte de la réserve

// Faces d'un muret : quatre pans jusqu'au chant.
function lowFaces(w, h) {
  const mid = { wall: w.id, h, y0: 0 }; const dx = w.x1 - w.x0; const dz = w.z1 - w.z0;
  return [{ ...mid, n: { x: 1, z: 0 }, origin: { x: w.x1, z: w.z0 }, w: dz }, { ...mid, n: { x: -1, z: 0 }, origin: { x: w.x0, z: w.z1 }, w: dz }, { ...mid, n: { x: 0, z: 1 }, origin: { x: w.x1, z: w.z1 }, w: dx }, { ...mid, n: { x: 0, z: -1 }, origin: { x: w.x0, z: w.z0 }, w: dx }];
}

// Porte ouverte à 90° dans sa pièce : battant, plaque basse, béquille des deux côtés.
function buildDoor(trims, pbr, plan, opening) {
  const leaf = doorLeaf(plan, opening); const top = opening.y1 - 0.03; const grey = opening.room === 'reserve'; const name = grey ? 'metal-peint' : 'bois-comptoir';
  trims.add(block(pbr, name, leaf.x0, leaf.x1, leaf.z0, leaf.z1, 0.01, top, { uv: { turn: !grey }, use: grey ? { color: GREY } : {} })); const { x } = leaf.handle; const inward = leaf.x0 < x && x - leaf.x0 < 0.2 ? 1 : -1;
  for (const [z, s] of [[leaf.z0, -1], [leaf.z1, 1]]) {
    if (grey) trims.add(block(pbr, 'acier-brosse', leaf.x0 + 0.03, leaf.x1 - 0.03, Math.min(z, z + s * 0.002), Math.max(z, z + s * 0.002), 0.03, KICK_PLATE));
    const out = z + s * HANDLE.gap; trims.add(rod(pbr, 'acier-brosse', P(x, z, HANDLE.y), P(x, out, HANDLE.y), HANDLE.r), rod(pbr, 'acier-brosse', P(x - inward * 0.005, out, HANDLE.y), P(x + inward * HANDLE.len, out, HANDLE.y), HANDLE.r));
  }
}

// Chant de cloison qui borde un passage : l'habillage de la porte le couvre, une plinthe en sortirait.
const inDoorway = (plan, f) => { if (f.w > WALL_T + 0.02) return false; const mid = { x: f.origin.x - f.n.z * f.w / 2, z: f.origin.z + f.n.x * f.w / 2 }; return plan.openings.some((o) => mid.x > o.x0 - DOOR_NEAR && mid.x < o.x1 + DOOR_NEAR && mid.z > o.z0 - DOOR_NEAR && mid.z < o.z1 + DOOR_NEAR); };

// Renvoie { inner (cloisons, à abaisser en vue plan), low (murets), trims (finitions des deux), openings (portes et chambranles) }.
export function buildWing(world, { pbr, plan, surfaces }) {
  const inner = new THREE.Group(); inner.name = 'cloisons'; const low = new THREE.Group(); low.name = 'murets'; const openings = new THREE.Group(); openings.name = 'portes'; world.add(inner, low, openings); const { h } = plan.room;
  const faces = innerFaces(plan); const plain = std(0xf2f1ec, { roughness: 0.92 });
  mergePanels(inner, faces.map((f) => surfaces.wall(f, 'mur-peint', { glow: rise(f.n.z < 0 ? RISE.back : RISE.side, h), start: [f.origin.x + 0.4, 0.1 * f.origin.z] })));
  const trims = new THREE.Group(); trims.add(...faces.filter((f) => f.y0 === 0 && !inDoorway(plan, f)).map((f) => skirt(pbr, f))); inner.add(trims);
  // Dessus des cloisons coupées : ne se voit qu'en vue plan.
  const tops = new THREE.Group(); tops.name = 'coupe'; tops.add(...plan.walls.filter((w) => w.y1 >= h && !w.y0).map((w) => slab(w.x0, w.x1, w.z0, w.z1, h - 0.002, h, plain, { cast: false }))); inner.add(tops);
  mergePanels(low, lowWalls(plan).flatMap((w) => lowFaces(w, w.y1 - CAP).map((f) => surfaces.wall(f, 'mur-peint', { start: [f.origin.x, 0] }))));
  const caps = new THREE.Group(); caps.add(...lowWalls(plan).map((w) => { const [ox, oz] = w.x1 - w.x0 < w.z1 - w.z0 ? [OVER, 0] : [0, OVER]; return block(pbr, 'bois-comptoir', w.x0 - ox, w.x1 + ox, w.z0 - oz, w.z1 + oz, w.y1 - CAP, w.y1, { uv: { turn: !ox } }); })); low.add(caps);
  for (const o of plan.openings.filter((x) => x.y1 > 2)) {
    const [x0, x1] = [o.x0 - FRAME.out, o.x1 + FRAME.out]; const jamb = (z0, z1, y0, y1) => openings.add(block(pbr, 'metal-peint.blanc', x0, x1, z0, z1, y0, y1));
    jamb(o.z0 - FRAME.side, o.z0 + FRAME.lip, 0, o.y1); jamb(o.z1 - FRAME.lip, o.z1 + FRAME.side, 0, o.y1); jamb(o.z0 - FRAME.side, o.z1 + FRAME.side, o.y1 - FRAME.lip, o.y1 + FRAME.top); buildDoor(openings, pbr, plan, o);
  }
  return { inner, low, trims: [trims, caps, openings], openings, tops };
}
