// Drap posé sur un objet, au complet : tissu simulé (cloth.js), surface affichée (surface.js), étoffe (fabric.js), main
// virtuelle (hand.js) et poussière (dust.js). Générique : il couvre tout objet décrit par son emprise et ses formes de
// collision (le banc d'aperçu aujourd'hui, les machines de la salle abandonnée en J3). Rendu seulement : la règle du jeu
// (sim/renov.js) décide seule quand le drap est retiré ; pull(progress) suit le maintien, finish() termine le geste, dispose()
// rend tout à la carte graphique.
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
const BARE_DROP = 0.05;                    // m sous le dessus de l'objet : plus bas, un point du drap ne le couvre plus
const DUST_LEFT = 0.15; const DUST_SHAKE = 1.8;    // poussière gardée par un drap secoué ; part perdue par mètre parcouru
const PLAYER = Object.freeze({ r: 0.2, h: 1.35, back: 0.08 });    // corps du joueur : le drap ne passe pas dans la caméra
const NO_BOUNDS = Object.freeze({ x0: -50, x1: 50, z0: -50, z1: 50 });
const PHASES = Object.freeze({ COVER: 'cover', HELD: 'held', LEAVING: 'leaving', LOOSE: 'loose', HIDING: 'hiding', HIDDEN: 'hidden', SHOWING: 'showing' });

const wallShapes = (b) => [[1, 0, b.x0], [-1, 0, -b.x1], [0, 1, b.z0], [0, -1, -b.z1]].map(([nx, nz, d]) => planeShape({ nx, ny: 0, nz, d, margin: 0.02, friction: 0.2 }));
const prefersReduced = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

// size : { w, d, h } de l'objet couvert ; shapes : ses formes de collision ; overhang : longueur qui pend de chaque côté, ou
// sheet : { w, d } du drap ; bounds : murs de la pièce { x0, x1, z0, z1 } ; around : autres obstacles, qui ne comptent qu'une fois
// le drapé de départ posé ; yaw, shift : pose un peu de travers (un drap jeté n'est jamais droit) ; clear : m entre l'objet et la
// main à la fin du geste.
export function createDrape(parent, { size, shapes, overhang = size.h + 0.04, sheet = { w: size.w + 2 * overhang, d: size.d + 2 * overhang }, around = [], bounds = NO_BOUNDS, yaw = 0.035, shift = [0.015, -0.01], clear = 0.75, reduced = prefersReduced, tune = {} }) {
  const player = capsuleShape({ ax: FAR, ay: 0, az: FAR, bx: FAR, by: PLAYER.h, bz: FAR, r: PLAYER.r, friction: 0.05 });
  const width = sheet.w; const depth = sheet.d;
  const cloth = createCloth({ width, depth, shapes, ...tune });
  cloth.lay({ x: shift[0], y: size.h + MARGIN + 0.01, z: shift[1], yaw, ripple: 0.022, slack: 0.05 });
  cloth.settle(SETTLE_SEC); cloth.addShapes([...wallShapes(bounds), ...around, player]);

  const surface = createSurface(cloth.nx, cloth.nz, REFINE); surface.update(cloth.pos);
  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(surface.position, 3).setUsage(THREE.DynamicDrawUsage); const aNor = new THREE.BufferAttribute(surface.normal, 3).setUsage(THREE.DynamicDrawUsage);
  const aCav = new THREE.BufferAttribute(surface.cavity, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos); geo.setAttribute('normal', aNor); geo.setAttribute('cavity', aCav); geo.setAttribute('uv', new THREE.BufferAttribute(surface.uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(dustColors(surface, width, depth), 3));
  // Un seul tampon d'indices : la surface entière, puis sa version légère (vue de loin).
  const { index, coarse } = surface; const both = new index.constructor(index.length + coarse.length); both.set(index); both.set(coarse, index.length); geo.setIndex(new THREE.BufferAttribute(both, 1)); geo.setDrawRange(0, index.length);
  const fabric = createFabric(width, depth);
  const mesh = new THREE.Mesh(geo, fabric.material); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  let drawn = false; mesh.onAfterRender = () => { drawn = true; };
  const group = new THREE.Group(); group.add(mesh); parent.add(group);
  const dust = createDust(parent);

  const body = { hw: size.w / 2, hd: size.d / 2 };
  const cam = { x: 0, y: 1.65, z: 1.5, fx: 0, fy: -0.4, fz: -0.9, rx: 1, rz: 0 }; const dir = new THREE.Vector3(); const eye = new THREE.Vector3();
  const from = { x: 0, y: 0, z: 0 }; const hand = { x: 0, y: 0, z: 0 }; const path = { from, body, bounds, clear, side: 1 };
  let phase = PHASES.COVER; let removed = false; let s = 0; let rate = 1 / PULL_SEC; let fade = 1; let shaken = 0; let gone = false;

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
  // Endormi, le drap ne change plus de place : hors du champ, il n'est plus dessiné. Il l'est toujours une première fois (matière
  // compilée au chargement, pas quand le joueur tourne la tête vers lui).
  function settleView() { const still = drawn && !cloth.awake; if (mesh.frustumCulled === still) return; if (still) geo.computeBoundingSphere(); mesh.frustumCulled = still; }
  function show() { aPos.needsUpdate = true; aNor.needsUpdate = true; aCav.needsUpdate = true; }

  // Une image du geste : la main avance, le tissu suit, la poussière se lève. Renvoie true si la surface a changé.
  function simulate(dt) {
    if (phase === PHASES.LEAVING || phase === PHASES.HIDDEN) s += dt * rate;
    if (cloth.holding) {
      handPoint(cam, s, path, hand); cloth.moveGrip(hand.x, hand.y, hand.z); cloth.setReel(reelAt(s));
      moveCapsule(player, cam.x - cam.fx * PLAYER.back, cam.z - cam.fz * PLAYER.back);
    }
    const steps = cloth.advance(dt); shaken += cloth.speed * dt; fabric.setDust(DUST_LEFT + (1 - DUST_LEFT) * Math.exp(-DUST_SHAKE * shaken));
    if (cloth.holding && s >= 1 + TAIL_S) { if (phase === PHASES.HIDDEN) cloth.release(); else letGo(); }
    return steps > 0;
  }
  // Plus un point du drap au-dessus de l'objet.
  function offObject() {
    const p = cloth.pos; const y = size.h - BARE_DROP;
    for (let a = 0; a < p.length; a += 3) if (p[a + 1] > y && Math.abs(p[a]) < body.hw && Math.abs(p[a + 2]) < body.hd) return false;
    return true;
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
      if (gone || removed || phase === PHASES.HELD) return false;
      readCamera(camera);
      if (reduced()) return true;                 // mouvement réduit : rien ne bouge avant la fin du maintien
      take(); phase = PHASES.HELD;
      return true;
    },
    // Avancement du maintien (0 à 1), donné par la règle.
    pull(progress) { if (phase === PHASES.HELD) s = Math.min(1, Math.max(s, progress)); },
    // E relâché trop tôt : le drap retombe là où il en est, on peut le reprendre.
    drop() { if (phase === PHASES.HELD) letGo(); },
    // La règle a tranché : le drap est retiré. En main, le geste finit d'où il en est, au même rythme (holdSec : durée du
    // maintien) ; déjà par terre, il y reste ; sinon une main le prend et l'enlève (camera : celle du joueur).
    finish(holdSec = PULL_SEC, camera = null) {
      if (removed || gone) return;
      removed = true;
      if (reduced()) { readCamera(camera); phase = PHASES.HIDING; return; }
      if (phase === PHASES.HELD) rate = 1 / holdSec; else if (this.bare) return; else { readCamera(camera); take(); rate = 1 / AUTO_SEC; }
      phase = PHASES.LEAVING;
    },
    // Une image : dt en secondes réelles, camera : celle du joueur. Ne calcule rien quand le tissu dort.
    update(dt, camera) {
      if (gone) return;
      settleView(); dust.update(dt);
      if (phase === PHASES.HIDING || phase === PHASES.HIDDEN || phase === PHASES.SHOWING) { fadeStep(dt); return; }
      if (!cloth.awake) return;
      if (cloth.holding) readCamera(camera);
      if (simulate(dt)) { surface.update(cloth.pos); show(); if (cloth.holding) dust.lift(cloth, dt); }
    },
    // Vu de loin, une maille simulée par carreau suffit (quatre fois moins de triangles).
    setDetail(full) { geo.setDrawRange(full ? 0 : index.length, full ? index.length : coarse.length); },
    // Vitesse moyenne réelle du tissu visible, en m/s (son).
    get speed() { return group.visible && cloth.awake ? cloth.speed : 0; },
    get holding() { return phase === PHASES.HELD; },
    get covered() { return !removed; },
    // Lâché et tombé tout entier hors de l'objet.
    get bare() { return phase === PHASES.LOOSE && offObject(); },
    get moving() { return !gone && (cloth.awake || fade < 1); },
    dispose() { if (gone) return; gone = true; group.removeFromParent(); geo.dispose(); fabric.dispose(); dust.dispose(); },
  };
}
