// Point d'entrée de la scène 3D (three.js) : API décrite dans docs/jeu/contrat-scene.md.
import { THREE, createRenderer, createCameraRig, buildEnvironment, createKeyLight } from './three-setup.js';
import { barPoint } from './scene-pose.js';
import { createLifter } from './scene-character.js';
import { createBarbell } from './scene-barbell.js';
import { createFurniture } from './scene-furniture.js';
import { createCoach } from './scene-coach3d.js';
import { createTrophyShelf } from './scene-trophies.js';
import { createFx } from './scene-fx.js';
import { createGoldenPlate } from './scene-golden.js';
import { buildVenue } from './scene-venues.js';
import { VENUES, clampStage, venueName } from './scene-venue-data.js';

// Bouche approximative (px) pour la compatibilité ; la vraie position vient de scene.mouth().
export const MOUTH = Object.freeze({ x: 560, y: 250 });
const SHAKE_UNIT = 0.006;
const NS = 'http://www.w3.org/2000/svg';
const FALLBACK_TEXT = 'La 3D n’est pas disponible sur cet appareil.';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));

function createOverlay(root) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'scene-svg scene-fx');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  Object.assign(svg.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
  const flash = document.createElementNS(NS, 'rect');
  flash.setAttribute('fill', '#ffffff'); flash.setAttribute('opacity', '0');
  const fx = document.createElementNS(NS, 'g');
  fx.setAttribute('id', 'fx'); fx.setAttribute('pointer-events', 'none');
  svg.append(flash, fx);
  root.append(svg);
  return { svg, fx, flash };
}

function noopApi(root, overlay, message) {
  const note = document.createElement('p');
  note.textContent = message;
  Object.assign(note.style, { position: 'absolute', inset: '0', display: 'grid', placeItems: 'center', margin: '0', padding: '16px', textAlign: 'center', color: 'var(--muted, #6e6e73)' });
  root.append(note);
  const none = () => {};
  return {
    fx: overlay.fx, svg: overlay.svg, coach: { setVisible: none, cheer: none },
    setStage: none, setBuild: none, setWeight: none, setTrophies: none, setGear: none, setOutfit: none, onRep: none, celebrate: none,
    setPose: none, fit: none, mouth: () => ({ ...MOUTH }),
    describe(kg) { root.setAttribute('aria-label', `Un pratiquant fait du développé couché avec ${kg} kg. ${message}`); },
  };
}

export function createScene(root) {
  if (getComputedStyle(root).position === 'static') root.style.position = 'relative';
  root.setAttribute('role', 'img');
  const overlay = createOverlay(root);
  const renderer = createRenderer();
  if (!renderer) return noopApi(root, overlay, FALLBACK_TEXT);

  const canvas = renderer.domElement;
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%' });
  root.insertBefore(canvas, overlay.svg);
  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isReduced = () => reducedQuery.matches;

  const scene = new THREE.Scene();
  scene.environment = buildEnvironment(renderer);
  const rigCam = createCameraRig();
  const hemi = new THREE.HemisphereLight('#ffffff', '#8a8a8e', 0.8);
  const key = createKeyLight();
  const rim = new THREE.DirectionalLight('#eef1f6', 0.5);
  rim.position.set(-1.5, 2.6, -4);
  scene.add(hemi, key, key.target, rim);

  const stage = new THREE.Group(); // tout ce qui suit le plateau (banc, perso, coach)
  scene.add(stage);
  const lifter = createLifter();
  const bar = createBarbell();
  const furniture = createFurniture();
  const coach = createCoach(isReduced);
  const shelf = createTrophyShelf();
  stage.add(furniture.group, lifter.group, bar.group, coach.group, shelf.group);
  bar.setWeight(20);
  shelf.set(0);

  let exposureBase = 1.1;
  let exposureBoost = 0;
  const fxSys = createFx(scene, {
    reduced: isReduced,
    barPos: () => bar.group.position,
    centerPos: () => ({ x: 0, y: 0.7 + stage.position.y, z: -0.2 }),
    setGlow: (v) => bar.setGlow(v),
    setCameraFactor: (f) => rigCam.setFactor(f),
    setExposureBoost: (v) => { exposureBoost = v; },
    overlayFlash: (a) => { flashLevel = a; },
  });

  const golden = createGoldenPlate(scene, rigCam.camera, { reduced: isReduced });

  const view = { stage: -1, build: -1, venue: null, label: '', w: 0, h: 0, buildNow: 0 };
  let flashLevel = 0;
  let lastT = performance.now() / 1000;
  const rigCtx = { scene, hemi, key, rim, renderer };

  function setStage(i) {
    const idx = clampStage(i);
    if (idx === view.stage) return;
    view.stage = idx;
    view.venue?.dispose();
    view.venue = buildVenue(idx, rigCtx);
    scene.add(view.venue.group);
    exposureBase = renderer.toneMappingExposure;
    stage.position.y = VENUES[idx].platform;
    fxSys.setRigY(stage.position.y);
    root.dataset.stage = String(idx);
  }

  function fit() {
    const w = root.clientWidth; const h = root.clientHeight;
    if (!w || !h) return;
    if (w !== view.w || h !== view.h) {
      view.w = w; view.h = h;
      renderer.setSize(w, h, false);
      overlay.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      overlay.flash.setAttribute('width', String(w)); overlay.flash.setAttribute('height', String(h));
      rigCam.setAspect(w / h);
      const fov = THREE.MathUtils.degToRad(rigCam.camera.fov);
      fxSys.setScale((h * renderer.getPixelRatio()) / (2 * Math.tan(fov / 2)));
    }
  }
  new ResizeObserver(fit).observe(root);

  const mouthVec = new THREE.Vector3();
  function mouth() {
    fit();
    scene.updateMatrixWorld();
    lifter.mouthWorld(mouthVec);
    mouthVec.y += stage.position.y;
    mouthVec.project(rigCam.camera);
    return { x: (mouthVec.x * 0.5 + 0.5) * (view.w || 1), y: (-mouthVec.y * 0.5 + 0.5) * (view.h || 1) };
  }

  function render(depth, effort, breath, sx, sy) {
    const now = performance.now();
    const t = now / 1000;
    const dt = Math.min(0.1, Math.max(0, t - lastT));
    lastT = t;
    const calm = isReduced();
    const shakeX = calm ? 0 : sx; const shakeY = calm ? 0 : sy; const b = calm ? 0 : breath;
    const d = clamp(depth, 0, 1);
    view.buildNow = lifter.step(dt); // une seule masse (fondu en cours) pour le corps, les bras et la barre
    const point = barPoint(d, view.buildNow);
    bar.place(point, shakeX, shakeY);
    lifter.setPose(d, effort, b, { x: 0, y: shakeY * SHAKE_UNIT, z: shakeX * SHAKE_UNIT });
    coach.update(t);
    view.venue?.update(t, dt, calm);
    fxSys.update(now, dt);
    golden.update(now, dt, view.w, view.h);
    renderer.toneMappingExposure = exposureBase + exposureBoost;
    if (flashLevel > 0.001) {
      flashLevel = Math.max(0, flashLevel - dt * 1.8);
      overlay.flash.setAttribute('opacity', flashLevel.toFixed(3));
    }
    renderer.render(scene, rigCam.camera);
  }

  const api = {
    fx: overlay.fx, svg: overlay.svg, coach: { setVisible: (v) => coach.setVisible(v), cheer: (v) => coach.cheer(v) },
    setStage,
    // Masse 0..9, décimale acceptée (les entiers marchent comme avant). Fondu ~0,6 s et pump si on franchit un entier ;
    // premier réglage et mouvement réduit : saut direct, sans pump.
    setBuild(n) {
      const b = clamp(n, 0, 9);
      if (b === view.build) return;
      const first = view.build < 0;
      view.build = b;
      lifter.setBuild(b, { instant: first || isReduced(), pump: !isReduced() });
      if (first) view.buildNow = lifter.build;
    },
    setWeight: (kg) => bar.setWeight(Math.max(20, Number.isFinite(kg) ? kg : 20)),
    setTrophies: (n) => shelf.set(n),
    setGear: (g) => lifter.setGear(g || {}),
    setOutfit: (id) => lifter.setOutfit(id),
    onRep: () => view.venue?.onRep(performance.now() / 1000),
    celebrate: (kind, power = 1) => fxSys.celebrate(kind, power),
    golden: {
      show: (x, y) => golden.show(x, y),
      hide: () => golden.hide(),
      catch: () => { golden.catch(); fxSys.pickup(golden.position); },
    },
    describe(kg) {
      const label = `Un pratiquant fait du développé couché avec ${kg} kg, dans un décor : ${venueName(Math.max(0, view.stage)).toLowerCase()}.`;
      if (label !== view.label) { view.label = label; root.setAttribute('aria-label', label); }
    },
    setPose({ depth = 0, effort = 0, breath = 0, shakeX = 0, shakeY = 0 } = {}) { fit(); render(depth, effort, breath, shakeX, shakeY); },
    mouth,
    fit,
  };
  return api;
}
