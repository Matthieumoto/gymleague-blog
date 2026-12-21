// Drap posé sur un objet, au complet : tissu simulé (cloth.js), surface affichée (surface.js), étoffe (fabric.js), main
// virtuelle (hand.js) et poussière (dust.js). Générique : il couvre tout objet décrit par son emprise et ses formes de
// collision (le banc d'aperçu aujourd'hui, les machines de la salle abandonnée en J3). Rendu seulement : la règle du jeu
// (sim/renov.js) décide seule quand le drap est retiré ; pull(progress) suit le maintien, finish() termine le geste.
// Repère : celui du groupe parent (origine au pied de l'objet, y vertical, z du rendu).
import * as THREE from 'three';
import { createCloth } from './cloth.js';
import { capsuleShape, planeShape, moveCapsule } from './shapes.js';
import { createSurface } from './surface.js';
import { handPoint, freeSide, reelAt, TAIL_S } from './hand.js';
import { createFabric, dustColors } from './fabric.js';
import { createDust } from './dust.js';

const MARGIN = 0.03;                        // m entre l'objet et le tissu
const REFINE = 2;                          // points affichés par maille simulée
const SETTLE_SEC = 5;                      // au plus, pour le drapé de départ
const PULL_SEC = 1.2;                      // rythme de la fin du geste quand rien ne l'a donné
const AUTO_SEC = 0.8;                      // drap retiré sans geste (état changé ailleurs)
const FADE_SEC = 0.18;                     // mouvement réduit : le drap s'efface, puis reparaît en tas
const HIDDEN_FRAMES = 3; const HIDDEN_DT = 0.05;   // mouvement réduit : simulation accélérée, drap caché
const FAR = 1e4;
const PLAYER = Object.freeze({ r: 0.2, h: 1.35, back: 0.08 });    // corps du joueur : le drap ne passe pas dans la caméra
const NO_BOUNDS = Object.freeze({ x0: -50, x1: 50, z0: -50, z1: 50 });
const PHASES = Object.freeze({ COVER: 'cover', HELD: 'held', LEAVING: 'leaving', LOOSE: 'loose', HIDING: 'hiding', HIDDEN: 'hidden', SHOWING: 'showing' });

const wallShapes = (b) => [[1, 0, b.x0], [-1, 0, -b.x1], [0, 1, b.z0], [0, -1, -b.z1]].map(([nx, nz, d]) => planeShape({ nx, ny: 0, nz, d, margin: 0.02, friction: 0.2 }));
const prefersReduced = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

// size : { w, d, h } de l'objet couvert ; shapes : ses formes de collision ; overhang : longueur qui pend de chaque côté ;
// bounds : murs de la pièce { x0, x1, z0, z1 } ; yaw, shift : pose un peu de travers (un drap jeté n'est jamais droit).
export function createDrape(parent, { size, shapes, overhang = size.h + 0.04, bounds = NO_BOUNDS, yaw = 0.035, shift = [0.015, -0.01], reduced = prefersReduced, tune = {} }) {
  const player = capsuleShape({ ax: FAR, ay: 0.1, az: FAR, bx: FAR, by: PLAYER.h, bz: FAR, r: PLAYER.r, friction: 0.05 });
  const width = size.w + 2 * overhang; const depth = size.d + 2 * overhang;
  const cloth = createCloth({ width, depth, shapes: [...shapes, ...wallShapes(bounds), player], ...tune });
  cloth.lay({ x: shift[0], y: size.h + MARGIN + 0.01, z: shift[1], yaw, ripple: 0.022, slack: 0.05 });
  cloth.settle(SETTLE_SEC);

  const surface = createSurface(cloth.nx, cloth.nz, REFINE); surface.update(cloth.pos);
  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(surface.position, 3).setUsage(THREE.DynamicDrawUsage); const aNor = new THREE.BufferAttribute(surface.normal, 3).setUsage(THREE.DynamicDrawUsage);
  const aCav = new THREE.BufferAttribute(surface.cavity, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos); geo.setAttribute('normal', aNor); geo.setAttribute('cavity', aCav); geo.setAttribute('uv', new THREE.BufferAttribute(surface.uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(dustColors(surface, width, depth), 3)); geo.setIndex(new THREE.BufferAttribute(surface.index, 1));
  const fabric = createFabric(width, depth);
  const front = new THREE.Mesh(geo, fabric.front); const back = new THREE.Mesh(geo, fabric.back);
  front.castShadow = true;
  for (const m of [front, back]) { m.receiveShadow = true; m.frustumCulled = false; }
  const group = new THREE.Group(); group.add(front, back); parent.add(group);
  const dust = createDust(parent);

  const body = { hw: size.w / 2, hd: size.d / 2 }; const clear = 0.75;
  const cam = { x: 0, y: 1.65, z: 1.5, fx: 0, fy: -0.4, fz: -0.9, rx: 1, rz: 0 }; const dir = new THREE.Vector3(); const eye = new THREE.Vector3();
  const from = { x: 0, y: 0, z: 0 }; const hand = { x: 0, y: 0, z: 0 }; const path = { from, body, bounds, clear, side: 1 };
  let phase = PHASES.COVER; let removed = false; let s = 0; let rate = 1 / PULL_SEC; let fade = 1;

  function readCamera(camera) {
    if (!camera) return;
    camera.getWorldPosition(eye); parent.worldToLocal(eye); camera.getWorldDirection(dir);
    const flat = Math.hypot(dir.x, dir.z) || 1;
    cam.x = eye.x; cam.y = eye.y; cam.z = eye.z; cam.fx = dir.x; cam.fy = dir.y; cam.fz = dir.z; cam.rx = -dir.z / flat; cam.rz = dir.x / flat;
  }
  // Prend l'étoffe sous le réticule, sinon au plus près du bord tourné vers le joueur.
  function take() {
    let i = cloth.nearestToRay(cam.x, cam.y, cam.z, cam.fx, cam.fy, cam.fz);
    if (i < 0) { const k = Math.max(Math.abs(cam.x) / body.hw, Math.abs(cam.z) / body.hd, 1); i = cloth.nearest(cam.x / k, size.h, cam.z / k); }
    cloth.grab(i);
    from.x = cloth.pos[i * 3]; from.y = cloth.pos[i * 3 + 1]; from.z = cloth.pos[i * 3 + 2]; s = 0; path.side = freeSide(cam, bounds);
  }
  function letGo() { cloth.release(); player.ax = FAR; player.bx = FAR; phase = PHASES.LOOSE; }
  function show() { aPos.needsUpdate = true; aNor.needsUpdate = true; aCav.needsUpdate = true; }

  // Une image du geste : la main avance, le tissu suit, la poussière se lève. Renvoie true si la surface a changé.
  function simulate(dt) {
    if (phase === PHASES.LEAVING || phase === PHASES.HIDDEN) s += dt * rate;
    if (cloth.holding) {
      handPoint(cam, s, path, hand); cloth.moveGrip(hand.x, hand.y, hand.z); cloth.setReel(reelAt(s));
      moveCapsule(player, cam.x - cam.fx * PLAYER.back, cam.z - cam.fz * PLAYER.back);
    }
    const steps = cloth.advance(dt);
    if (cloth.holding && s >= 1 + TAIL_S) { if (phase === PHASES.HIDDEN) cloth.release(); else letGo(); }
    return steps > 0;
  }
  // Mouvement réduit : effacement, simulation cachée en quelques images, puis le tas apparaît.
  function fadeStep(dt) {
    if (phase === PHASES.HIDING) { fade = Math.max(0, fade - dt / FADE_SEC); fabric.setOpacity(fade); if (fade === 0) { group.visible = false; take(); rate = 1 / AUTO_SEC; phase = PHASES.HIDDEN; } return; }
    if (phase === PHASES.HIDDEN) {
      for (let k = 0; k < HIDDEN_FRAMES && cloth.awake; k += 1) simulate(HIDDEN_DT);
      if (!cloth.awake) { player.ax = FAR; player.bx = FAR; surface.update(cloth.pos); show(); group.visible = true; phase = PHASES.SHOWING; }
      return;
    }
    fade = Math.min(1, fade + dt / FADE_SEC); fabric.setOpacity(fade); if (fade === 1) phase = PHASES.LOOSE;
  }

  return {
    cloth,
    // E enfoncé sur le drap : l'étoffe est prise sous le réticule. false : plus rien à prendre.
    grab(camera) {
      if (removed || phase === PHASES.HELD) return false;
      readCamera(camera);
      if (reduced()) return true;                 // mouvement réduit : rien ne bouge avant la fin du maintien
      take(); phase = PHASES.HELD;
      return true;
    },
    // Avancement du maintien (0 à 1), donné par la règle.
    pull(progress) { if (phase === PHASES.HELD) s = Math.min(1, Math.max(s, progress)); },
    // E relâché trop tôt : le drap retombe là où il en est, on peut le reprendre.
    drop() { if (phase === PHASES.HELD) letGo(); },
    // La règle a tranché : le drap est retiré. holdSec : durée du maintien, pour finir au même rythme.
    finish(holdSec = PULL_SEC) {
      if (removed) return;
      removed = true;
      if (reduced()) { phase = PHASES.HIDING; return; }
      if (phase === PHASES.HELD) { s = 1; rate = 1 / holdSec; } else { take(); rate = 1 / AUTO_SEC; }
      phase = PHASES.LEAVING;
    },
    // Une image : dt en secondes réelles, camera : celle du joueur. Ne calcule rien quand le tissu dort.
    update(dt, camera) {
      dust.update(dt);
      if (phase === PHASES.HIDING || phase === PHASES.HIDDEN || phase === PHASES.SHOWING) { fadeStep(dt); return; }
      if (!cloth.awake) return;
      if (cloth.holding) readCamera(camera);
      if (simulate(dt)) { surface.update(cloth.pos); show(); if (cloth.holding) dust.lift(cloth, dt); }
    },
    // Vitesse moyenne réelle du tissu visible, en m/s (son).
    get speed() { return group.visible && cloth.awake ? cloth.speed : 0; },
    get holding() { return phase === PHASES.HELD; },
    get covered() { return !removed; },
    get moving() { return cloth.awake || fade < 1; },
  };
}
