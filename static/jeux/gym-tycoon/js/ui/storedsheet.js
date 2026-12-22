// Drap du châssis rangé : au début d'une partie, le banc dort au chariot de la réserve sous un vrai drap simulé (cloth/). Quand
// le joueur sort le châssis (drapeau chassisOut), le drap glisse du banc et tombe en tas ; il est ramassé une fois le joueur sorti
// de la pièce, tas hors de sa vue. Partie déjà commencée : rien n'est créé. Aucune règle ici, rien n'est sauvegardé.
import * as THREE from 'three';
import { P } from './materials.js';
import { buildMachine } from './machines.js';
import { createDrape } from './cloth/drape.js';
import { boxShape } from './cloth/shapes.js';

export const STORED_Y = 0.16;               // châssis rangé : posé sur le plateau du chariot
export const STORED_SCALE = 0.55;           // banc en formes simples (repli)
// Vrai châssis, sans barre ni disques (c'est le kit de remise en service) : presque à sa taille, les montants contre la poignée. z : m
// vers la porte par rapport au milieu du chariot, dans le repère du jeu.
export const CHASSIS = Object.freeze({ scale: 0.85, z: -0.13 });
// Ses pièces pour le tissu, en boîtes : demi-largeur centrée en x (ou montant, des deux côtés), hauteurs, profondeurs du modèle (m).
const POSTS = Object.freeze([[0.562, 0.632, 0, 1.09, -0.49, -0.41], [0.562, 0.632, 0, 0.09, -0.655, -0.04], [0.565, 0.63, 0.9, 1.04, -0.485, -0.345]]);
const FRAME = Object.freeze([[-0.565, 0.565, 0.26, 0.395, -0.485, -0.42], [-0.15, 0.15, 0.385, 0.476, -0.585, 0.635], [-0.05, 0.05, 0.28, 0.39, -0.45, 0.62], [-0.25, 0.25, 0, 0.09, 0.51, 0.655], [-0.05, 0.05, 0, 0.36, 0.54, 0.64]]);
const MARGIN = 0.03;                        // m : plus que la demi-diagonale d'une maille, une barre ne passe pas entre les points du tissu
const FRICTION = 0.9;                       // le drap reste accroché à la barre tant qu'on ne le tire pas
const DISC_MIN = 0.06;                      // m : un cylindre plus large que cela est un disque, pas une barre
const DISC_STEPS = Object.freeze([0.38, 0.71, 0.92]);     // un disque : trois boîtes croisées, presque un octogone
const HANG_X = 0.42; const HANG_FRONT = 0.34;     // m de drap qui pendent de la barre et devant l'assise
const GAP_BACK = 0.03;                      // m entre le bord du drap et la poignée du chariot
const PULL_SEC = 1.1;                       // durée du geste
const NEAR = 4;                             // m : plus loin, le drap est affiché avec moins de triangles
const LEAVE = 0.4;                          // m hors de la pièce avant de ramasser le tas

// Boîtes du vrai châssis, à la place où le rendu le pose sur le chariot (repère du chariot).
export function chassisBoxes() {
  const g = new THREE.Group(); const all = [...FRAME, ...POSTS.flatMap(([x0, x1, ...o]) => [[x0, x1, ...o], [-x1, -x0, ...o]])];
  for (const [x0, x1, y0, y1, z0, z1] of all) { const o = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0)); o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.add(o); }
  g.scale.setScalar(CHASSIS.scale); g.position.set(0, STORED_Y, -CHASSIS.z); return g;
}

// Formes de collision d'un modèle en formes simples : une boîte par morceau, trois pour un disque. Repère du monde donné.
export function shapesOf(root) {
  const out = []; const b = new THREE.Box3(); const c = new THREE.Vector3(); const d = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    b.setFromObject(o).getCenter(c); b.getSize(d).multiplyScalar(0.5);
    const box = (hx, hy, hz) => out.push(boxShape({ x: c.x, y: c.y, z: c.z, hx, hy, hz, margin: MARGIN, friction: FRICTION }));
    const round = o.geometry.type === 'CylinderGeometry' && d.y > DISC_MIN && Math.abs(d.y - d.z) < 0.01 && d.x < d.y;
    if (round) for (const k of DISC_STEPS) box(d.x, d.y * Math.sqrt(1 - k * k), d.z * k); else box(d.x, d.y, d.z);
  });
  return out;
}

// world : groupe de la scène ; at : { x, z } du chariot ; room : pièce { x0, x1, z0, z1 } ; trolley : morceaux du chariot ;
// around : autres obstacles, boîtes { x0, x1, z0, z1, y1 } (étagères, battant) ; reduced : mouvement réduit ; real : vrai châssis.
export function createStoredSheet(world, { at, room, trolley = [], around = [], reduced, real = false }) {
  const root = new THREE.Group(); root.position.copy(P(at.x, at.z)); world.add(root);
  // Le banc tel que le rendu le pose sur le chariot, pour ses formes seulement (le vrai modèle est celui de render.js).
  const model = real ? chassisBoxes() : new THREE.Group(); if (!real) { model.add(buildMachine('bench')); model.position.y = STORED_Y; model.scale.setScalar(STORED_SCALE); }
  const cart = new THREE.Group(); for (const m of trolley) { const o = new THREE.Mesh(m.geometry); o.position.copy(m.position).sub(root.position); cart.add(o); }
  const size = new THREE.Vector3(); const mid = new THREE.Vector3(); const bench = new THREE.Box3().setFromObject(model); bench.getSize(size); bench.getCenter(mid);
  const back = trolley.length ? new THREE.Box3().setFromObject(cart).min.z + 0.04 + GAP_BACK : bench.min.z - HANG_FRONT;    // devant la poignée
  const front = bench.max.z + HANG_FRONT;
  const boxes = around.map((o) => boxShape({ x: (o.x0 + o.x1) / 2 - at.x, y: o.y1 / 2, z: at.z - (o.z0 + o.z1) / 2, hx: (o.x1 - o.x0) / 2, hy: o.y1 / 2, hz: (o.z1 - o.z0) / 2 }));
  const drape = createDrape(root, {
    size: { w: size.x, d: size.z, h: bench.max.y }, sheet: { w: size.x + 2 * HANG_X, d: front - back }, shift: [mid.x, (front + back) / 2], yaw: 0.02,
    shapes: [...shapesOf(model), ...shapesOf(cart)], around: boxes, bounds: { x0: room.x0 - at.x, x1: room.x1 - at.x, z0: at.z - room.z1, z1: at.z - room.z0 }, clear: 0.6, reduced,
  });
  const eye = new THREE.Vector3(); const frustum = new THREE.Frustum(); const m4 = new THREE.Matrix4(); const ball = new THREE.Sphere(new THREE.Vector3(), 0.9);
  // Le joueur est sorti et ne voit plus le tas : quelqu'un l'a ramassé.
  function unseen(camera) {
    camera.getWorldPosition(eye); const x = eye.x; const z = -eye.z;
    if (x > room.x0 - LEAVE && x < room.x1 + LEAVE && z > room.z0 - LEAVE && z < room.z1 + LEAVE) return false;
    ball.center.set((room.x0 + room.x1) / 2, 0.2, -(room.z0 + room.z1) / 2);
    return !frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsSphere(ball);
  }
  let gone = false;
  return {
    drape, root,
    get gone() { return gone; },
    // Une image : out (le châssis est sorti), camera (celle de la première personne).
    update(dt, out, camera) {
      if (gone) return;
      if (out && drape.covered) { if (camera) drape.grab(camera); drape.finish(PULL_SEC, camera); }
      if (camera) drape.setDetail(drape.moving || camera.getWorldPosition(eye).distanceTo(root.position) < NEAR);
      drape.update(dt, camera);
      if (out && !drape.moving && camera && unseen(camera)) this.dispose();
    },
    dispose() { if (gone) return; gone = true; drape.dispose(); world.remove(root); },
  };
}
