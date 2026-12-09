// Pratiquant : personnage en blocs original, allongé sur le banc. Bras résolus par IK à chaque image.
// Prise de masse continue (0..9 décimal) : fondu de ~0,6 s, « pump » quand la valeur franchit un entier, tenues interchangeables.
import { THREE } from './three-setup.js';
import { block, placeLimb, setBox } from './scene-blocks.js';
import { createFaceTexture, faceStateFor } from './scene-face.js';
import {
  armPose, buildDims, legPose, BENCH_TOP, TORSO_Z, TORSO_LEN, HEAD, SHOULDER_Z,
} from './scene-pose.js';
import { blendBuild, clampBuild, crossedUp, pumpAmount, BUILD_BLEND_S, PUMP_S } from './scene-build.js';
import { applyLook } from './scene-outfit.js';
import { outfitById, DEFAULT_OUTFIT } from './outfits.js';

const SKIN = '#e9b48c';
const HEAD_ROLL = THREE.MathUtils.degToRad(42); // tête tournée vers la caméra
const HEAD_CENTER = new THREE.Vector3(0, BENCH_TOP + 0.155, HEAD.z);
const HEAD_SIZE = HEAD.size;
const MOUTH_LOCAL = new THREE.Vector3(0, -0.055, HEAD_SIZE / 2);
const SOCK_LEN = { ankle: 0.16, high: 0.46 }; // part de la jambe (cheville → genou) couverte par la chaussette
const CHEST_Z = -0.02; // bande de poitrine, repère du groupe torse (z monde -0,26 : devant la barre posée, bien visible)
const PEC_Z = -0.07;
const PEC_LEN = 0.26;
const SLEEVE_PART = 0.5; // la manche couvre la moitié haute du bras
const CLOTH_MARGIN = 0.024; // les vêtements dépassent un peu du muscle qu'ils couvrent, à toute masse
const SHOE_MIN_W = 0.125;

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.78, ...o });
const mix = (a, b, f) => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f });

export function createLifter() {
  const root = new THREE.Group();
  const M = {
    skin: std(SKIN), hair: std('#2b1b13', { roughness: 0.9 }),
    shirt: std('#9aa0a8'), trim: std('#6e747c'), shorts: std('#1f2f66'), stripe: std('#f4f4f2'),
    sock: std('#f4f4f2'), sockStripe: std('#f4f4f2'), chest: std('#9aa0a8'), cap: std('#3a3d46'), capBand: std('#e9f1ff'),
    sole: std('#f4f4f2'), shoe: std('#9aa1ab'), band: std('#ff2d55'), wrap: std('#f6f6f2'),
    belt: std('#2a2018', { roughness: 0.55 }), buckle: std('#d9b44a', { metalness: 1, roughness: 0.25 }), hand: std(SKIN),
  };
  const face = createFaceTexture(SKIN);
  face.set('rest');
  const faceMat = new THREE.MeshStandardMaterial({ map: face.tex, roughness: 0.8 });

  // Torse (échelle verticale = respiration) : tronc, pectoraux, bande de poitrine, ourlet, col, liserés
  const chest = new THREE.Group();
  chest.position.set(0, BENCH_TOP, TORSO_Z);
  root.add(chest);
  const torso = block(M.shirt, chest);
  const pecs = [1, -1].map(() => block(M.shirt, chest));
  const chestBand = block(M.chest, chest);
  const hem = block(M.trim, chest);
  const collar = block(M.trim, chest);
  const stripeL = block(M.trim, chest);
  const stripeR = block(M.trim, chest);
  const pelvis = block(M.shorts, root);
  const neck = block(M.skin, root);
  const traps = block(M.skin, root);
  const belt = block(M.belt, root);
  const buckle = block(M.buckle, root);

  // Jambes : cuisses (peau + short), tibias, chaussettes (+ 2 rayures), chaussures
  const legs = [1, -1].map((side) => ({
    side, thigh: block(M.skin, root), short: block(M.shorts, root), stripe: block(M.stripe, root), shin: block(M.skin, root),
    sock: block(M.sock, root), rings: [block(M.sockStripe, root), block(M.sockStripe, root)],
    shoe: block(M.shoe, root), sole: block(M.sole, root), shaft: block(M.shoe, root),
  }));

  // Tête : cube, visage sur +z, cheveux courts, casquette facultative. Taille fixe quelle que soit la masse.
  const head = new THREE.Group();
  head.position.copy(HEAD_CENTER);
  head.scale.setScalar(HEAD.scale); // grosse tête de personnage en blocs
  head.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -HEAD_ROLL)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)));
  root.add(head);
  const skullMats = [M.skin, M.skin, M.skin, M.skin, faceMat, M.skin];
  const skull = new THREE.Mesh(new THREE.BoxGeometry(HEAD_SIZE, HEAD_SIZE, HEAD_SIZE), skullMats);
  skull.castShadow = true; skull.receiveShadow = true;
  head.add(skull);
  setBox(block(M.hair, head), HEAD_SIZE + 0.02, 0.085, HEAD_SIZE + 0.02, 0, 0.1, -0.005);
  setBox(block(M.hair, head), HEAD_SIZE + 0.02, HEAD_SIZE * 0.8, 0.07, 0, 0.03, -0.12);
  setBox(block(M.hair, head), 0.03, 0.12, HEAD_SIZE * 0.6, HEAD_SIZE / 2 + 0.005, 0.05, -0.04);
  setBox(block(M.hair, head), 0.03, 0.12, HEAD_SIZE * 0.6, -HEAD_SIZE / 2 - 0.005, 0.05, -0.04);
  setBox(block(M.skin, head), 0.03, 0.06, 0.05, HEAD_SIZE / 2 + 0.012, -0.01, -0.01);
  setBox(block(M.skin, head), 0.03, 0.06, 0.05, -HEAD_SIZE / 2 - 0.012, -0.01, -0.01);
  const headband = setBox(block(M.band, head), HEAD_SIZE + 0.03, 0.045, HEAD_SIZE + 0.03, 0, 0.065, 0);
  headband.visible = false;
  const capParts = [
    setBox(block(M.cap, head), HEAD_SIZE + 0.035, 0.07, HEAD_SIZE + 0.035, 0, 0.125, -0.005),
    setBox(block(M.cap, head), HEAD_SIZE + 0.01, 0.014, 0.085, 0, 0.1, HEAD_SIZE / 2 + 0.04),
    setBox(block(M.capBand, head), HEAD_SIZE + 0.045, 0.02, HEAD_SIZE + 0.045, 0, 0.098, -0.005), // liseré réfléchissant tout autour de la calotte (visible sous tous les angles)
  ];
  capParts.forEach((p) => { p.visible = false; });

  // Bras : haut du bras, manche, épaule, avant-bras, coude, main, bandage de poignet
  const arms = [1, -1].map((side) => ({
    side, upper: block(M.skin, root), sleeve: block(M.shirt, root), delt: block(M.skin, root), fore: block(M.skin, root),
    elbow: block(M.skin, root), hand: block(M.hand, root), wrap: block(M.wrap, root),
  }));
  arms.forEach((a) => { a.wrap.visible = false; a.sleeve.visible = false; });
  belt.visible = false; buckle.visible = false;

  // État de la masse : valeur affichée (`shown`), cible, fondu en cours, pump en cours.
  const body = { target: null, from: 0, shown: 0, elapsed: BUILD_BLEND_S, pumpAge: null, pump: 0 };
  const worn = { sleeves: false, sockHigh: false, sockStripes: false };
  let lastState = 'rest';

  function layout() {
    const d = buildDims(body.shown, body.pump);
    const { torsoH, pecT, torsoW } = d;
    setBox(torso, torsoW, torsoH, TORSO_LEN, 0, torsoH / 2, 0);
    pecs.forEach((pec, i) => {
      const side = i === 0 ? 1 : -1;
      setBox(pec, torsoW / 2 - 0.01, pecT, PEC_LEN, side * (torsoW / 4 + 0.003), torsoH + pecT / 2, PEC_Z);
    });
    setBox(chestBand, torsoW + 0.008, torsoH + pecT + 0.004, 0.034, 0, (torsoH + pecT + 0.004) / 2 - 0.002, CHEST_Z);
    setBox(hem, torsoW + 0.006, torsoH + 0.006, 0.03, 0, torsoH / 2, TORSO_LEN / 2 - 0.012);
    setBox(collar, torsoW * 0.5, torsoH + 0.006, 0.03, 0, torsoH / 2, -TORSO_LEN / 2 + 0.01);
    setBox(stripeL, 0.022, torsoH + 0.004, TORSO_LEN + 0.004, torsoW / 2 - 0.012, torsoH / 2, 0);
    setBox(stripeR, 0.022, torsoH + 0.004, TORSO_LEN + 0.004, -torsoW / 2 + 0.012, torsoH / 2, 0);
    setBox(pelvis, torsoW * 0.92, torsoH * 0.9, 0.22, 0, BENCH_TOP + torsoH * 0.45, 0.17);
    setBox(neck, 0.1 + 0.05 * d.t, 0.1, 0.12, 0, BENCH_TOP + 0.065, -0.54);
    setBox(traps, d.trapW, d.trapH + 0.03, d.trapLen, 0, BENCH_TOP + torsoH + d.trapH / 2 - 0.015, d.trapZ);
    setBox(belt, torsoW + 0.03, torsoH + 0.02, 0.07, 0, BENCH_TOP + torsoH / 2, -0.01);
    setBox(buckle, 0.07, 0.012, 0.045, 0, BENCH_TOP + torsoH + pecT + 0.011, -0.01);
    arms.forEach((a) => setBox(a.delt, d.deltT, d.deltH, d.deltT, a.side * d.shoulderX, d.deltY, SHOULDER_Z));
    legs.forEach(({ side, thigh, short, stripe, shin, sock, rings, shoe, sole, shaft }) => {
      const { hip, knee, ankle } = legPose(side, body.shown);
      placeLimb(thigh, hip, knee, d.thighT, d.thighT);
      placeLimb(short, hip, mix(hip, knee, 0.7), d.thighT + 0.03, d.thighT + 0.03);
      // Liseré du short : collé sur le côté extérieur de la cuisse (il suit la jambe, plus de morceau coupé en biais à la hanche).
      const edge = side * ((d.thighT + 0.03) / 2 + 0.004);
      placeLimb(stripe, { ...hip, x: hip.x + edge }, { ...mix(hip, knee, 0.7), x: mix(hip, knee, 0.7).x + edge }, 0.012, d.thighT + 0.02);
      placeLimb(shin, knee, ankle, d.shinT, d.shinT);
      const sockEnd = worn.sockHigh ? SOCK_LEN.high : SOCK_LEN.ankle;
      placeLimb(sock, ankle, mix(ankle, knee, sockEnd), d.shinT + 0.012, d.shinT + 0.012);
      rings.forEach((ring, i) => {
        const top = sockEnd - 0.04 - i * 0.07;
        placeLimb(ring, mix(ankle, knee, top - 0.035), mix(ankle, knee, top), d.shinT + 0.018, d.shinT + 0.018);
        ring.visible = worn.sockStripes && worn.sockHigh;
      });
      const shoeW = Math.max(SHOE_MIN_W, d.shinT + 0.02); // la chaussure suit le mollet
      setBox(shoe, shoeW, 0.07, 0.3, ankle.x, 0.075, ankle.z + 0.07);
      setBox(sole, shoeW + 0.005, 0.03, 0.31, ankle.x, 0.025, ankle.z + 0.07);
      setBox(shaft, Math.max(0.115, d.shinT + 0.022), 0.07, 0.12, ankle.x, 0.14, ankle.z);
    });
  }
  layout();

  // Bras : recalculés à chaque image (la main suit la barre).
  function poseArms(depth, offset) {
    const d = buildDims(body.shown, body.pump);
    arms.forEach((a) => {
      const p = armPose(a.side, depth, body.shown, offset);
      placeLimb(a.upper, p.shoulder, p.elbow, d.upperT, d.upperT, 0.02);
      const sleeveT = Math.max(d.upperT, d.deltT) + CLOTH_MARGIN; // la manche couvre aussi l'épaule, qui grossit plus vite que le bras
      placeLimb(a.sleeve, p.shoulder, mix(p.shoulder, p.elbow, SLEEVE_PART), sleeveT, sleeveT, 0.02);
      placeLimb(a.fore, p.elbow, p.wrist, d.foreT, d.foreT, 0.02);
      setBox(a.elbow, d.upperT * 1.05, d.upperT * 1.05, d.upperT * 1.05, p.elbow.x, p.elbow.y, p.elbow.z);
      setBox(a.hand, 0.1, 0.09, 0.1, p.wrist.x, p.wrist.y, p.wrist.z); // mains : taille fixe
      placeLimb(a.wrap, mix(p.wrist, p.elbow, 0.1), mix(p.wrist, p.elbow, 0.3), d.foreT + 0.014, d.foreT + 0.014);
    });
  }

  function setOutfit(id) {
    const o = outfitById(id) ?? outfitById(DEFAULT_OUTFIT);
    const flags = applyLook(M, o.look);
    Object.assign(worn, flags);
    arms.forEach((a) => { a.sleeve.visible = flags.sleeves; a.delt.material = flags.sleeves ? M.shirt : M.skin; });
    chestBand.visible = flags.chest;
    capParts.forEach((p) => { p.visible = flags.cap; });
    layout();
  }
  setOutfit(DEFAULT_OUTFIT);

  return {
    group: root,
    head,
    // Masse 0..9 décimale. `instant` : saute directement à la valeur (premier réglage, mouvement réduit). Le pump ne part que vers le haut.
    setBuild(b, { instant = false, pump = true } = {}) {
      const next = clampBuild(b);
      if (body.target === null) { Object.assign(body, { target: next, from: next, shown: next, elapsed: BUILD_BLEND_S }); layout(); return; }
      if (next === body.target) return;
      if (pump && crossedUp(body.target, next)) body.pumpAge = 0;
      body.target = next;
      if (instant) { Object.assign(body, { from: next, shown: next, elapsed: BUILD_BLEND_S }); layout(); } // saut direct : le corps entier doit suivre tout de suite
      else Object.assign(body, { from: body.shown, elapsed: 0 });
    },
    // Fait avancer le fondu et le pump (dt en secondes). Renvoie la masse affichée : la barre doit s'y poser.
    step(dt) {
      const dtS = Number.isFinite(dt) ? Math.max(0, dt) : 0;
      let shown = body.shown;
      if (body.target !== null && body.elapsed < BUILD_BLEND_S) {
        body.elapsed += dtS;
        shown = blendBuild(body.from, body.target, body.elapsed);
      }
      let pump = 0;
      if (body.pumpAge !== null) {
        body.pumpAge += dtS;
        pump = pumpAmount(body.pumpAge);
        if (body.pumpAge >= PUMP_S) body.pumpAge = null;
      }
      if (shown !== body.shown || pump !== body.pump) { body.shown = shown; body.pump = pump; layout(); }
      return body.shown;
    },
    get build() { return body.shown; },
    setOutfit,
    setGear({ headband: hb, wraps, belt: bt, chalk, shoes } = {}) {
      headband.visible = !!hb;
      arms.forEach((a) => { a.wrap.visible = !!wraps; });
      belt.visible = !!bt; buckle.visible = !!bt;
      M.hand.color.set(chalk ? '#fbfbf7' : SKIN);
      M.hand.emissive.set(chalk ? '#444444' : '#000000');
      M.shoe.color.set(shoes ? '#ff6a13' : '#9aa1ab');
      M.sole.color.set(shoes ? '#ffffff' : '#f4f4f2');
      legs.forEach((l) => { l.shaft.visible = !!shoes; });
    },
    // depth 0..1 ; offset = secousse de la barre (m).
    setPose(depth, effort, breath, offset) {
      face.set(faceStateFor(effort));
      lastState = faceStateFor(effort);
      chest.scale.y = 1 + breath * 0.012;
      chest.position.y = BENCH_TOP;
      poseArms(depth, offset);
    },
    mouthWorld(out) {
      head.updateWorldMatrix(true, false);
      return out.copy(MOUTH_LOCAL).applyMatrix4(head.matrixWorld);
    },
    get faceState() { return lastState; },
    dispose() {
      face.tex.dispose(); faceMat.dispose(); skull.geometry.dispose();
      Object.values(M).forEach((m) => m.dispose());
    },
  };
}
