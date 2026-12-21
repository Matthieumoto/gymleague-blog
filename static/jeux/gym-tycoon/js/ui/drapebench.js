// Rendu de l'aperçu « drap et chiffon » (D10) : banc plat poussiéreux sous un drap blanc froissé qui retombe jusqu'au sol.
// Le drap glisse puis tombe en tas à côté du banc (animation courte) ; la saleté du dessus vient du masque 128 × 128 de
// game.preview (CanvasTexture renvoyée à chaque trait) ; à 100 % des étincelles montent. Aucune règle ici : l'état vient de
// sim/preview.js. Rien n'est sauvegardé. Formes simples, matières dessinées sur place (aucun fichier externe).
import * as THREE from 'three';
import { P, std } from './materials.js';
import { maskToRGBA } from './previewctl.js';

const LIFT = 0.012;            // le drap flotte un peu au-dessus du coussin
const EDGE_R = 0.035;          // rayon de l'arrondi du drap sur l'arête du coussin
const FLOOR_Y = 0.012;         // le bas du drap s'étale au sol
const POOL = 0.05;             // longueur de drap posée au sol
const FALL_SEC = 0.9;          // le drap glisse puis tombe
const SLIDE_PART = 0.38;       // part du glissement dans l'animation
const PILE_DX = 0.86;          // tas de drap au sol, à droite du banc
const SPARK_COUNT = 72;
const SPARK_SEC = 1.6;
const HIT_PAD = 0.01;          // le dessus visé déborde à peine du coussin

const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
// Bruit fixe du rendu (aucun lien avec l'aléa de la simulation).
function noise(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// Point du drap posé : (px, pz) sur la nappe à plat, centrée sur le banc → position 3D locale (repère du jeu, y vertical).
function drapePoint(px, pz, b) {
  const hw = b.w / 2; const hd = b.d / 2; const top = b.h + LIFT;
  const cx = clamp(px, -hw, hw); const cz = clamp(pz, -hd, hd);
  const ox = px - cx; const oz = pz - cz; const raw = Math.hypot(ox, oz);
  // Coins de la nappe : le tissu en trop se rassemble au sol au lieu de pointer loin du banc.
  const s = Math.min(raw, (EDGE_R * Math.PI) / 2 + (top - EDGE_R - FLOOR_Y) + POOL);
  if (raw < 1e-6) return { x: px, y: top + 0.004 * Math.sin(px * 17.3) * Math.sin(pz * 23.1 + 0.7), z: pz, top: true };
  const dx = ox / raw; const dz = oz / raw; const arc = (EDGE_R * Math.PI) / 2;
  let hor; let y;
  if (s <= arc) { const th = s / EDGE_R; hor = EDGE_R * Math.sin(th); y = top - EDGE_R * (1 - Math.cos(th)); } else {
    const drop = s - arc; const fall = top - EDGE_R - FLOOR_Y;
    hor = EDGE_R + 0.05 * Math.min(1, drop / fall) ** 2; y = top - EDGE_R - drop;
    // Plis verticaux : ondulation le long de l'arête, nulle au ras du coussin.
    const along = Math.abs(dx) > Math.abs(dz) ? pz : px;
    hor += (0.016 * Math.sin(along * 37 + 1.3) + 0.007 * Math.sin(along * 83 + 0.4)) * smooth(Math.min(1, drop / 0.16));
  }
  if (y < FLOOR_Y) { hor += FLOOR_Y - y; y = FLOOR_Y + 0.002 * Math.sin(px * 9 + pz * 7); }
  return { x: cx + dx * hor, y, z: cz + dz * hor, top: false };
}

function drapeGeometry(b) {
  const hang = (EDGE_R * Math.PI) / 2 + (b.h + LIFT - EDGE_R - FLOOR_Y) + POOL;
  const W = b.w + 2 * hang; const D = b.d + 2 * hang;
  const geo = new THREE.PlaneGeometry(W, D, 84, 52);
  const pos = geo.attributes.position; const colors = new Float32Array(pos.count * 3); const rnd = noise(97);
  for (let k = 0; k < pos.count; k += 1) {
    const p = drapePoint(pos.getX(k), -pos.getY(k), b);
    pos.setXYZ(k, p.x, p.y, -p.z);
    // Poussière grise sur le dessus du drap, plus légère sur les pans.
    const c = p.top ? 0.84 + rnd() * 0.08 : 0.93 + rnd() * 0.05;
    colors.set([c, c * 0.995, c * 0.985], k * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function sparkTexture() {
  const c = document.createElement('canvas'); c.width = 32; c.height = 32; const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.3, 'rgba(255,244,200,0.85)'); grad.addColorStop(1, 'rgba(255,230,160,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function buildBench(b, steel) {
  const g = new THREE.Group();
  const vinyl = std(0x1c2738, { roughness: 0.5 });
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.075, b.d), vinyl); cushion.position.y = b.h - 0.0375;
  const board = new THREE.Mesh(new THREE.BoxGeometry(b.w - 0.04, 0.02, b.d - 0.04), std(0x2b2d31)); board.position.y = b.h - 0.085;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(b.w - 0.22, 0.06, 0.06), steel); beam.position.y = b.h - 0.125;
  g.add(cushion, board, beam);
  for (const sx of [-1, 1]) {
    const x = sx * (b.w / 2 - 0.14);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, b.h - 0.12, 0.05), steel); post.position.set(x, (b.h - 0.12) / 2 + 0.02, 0);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, b.d + 0.06), steel); foot.position.set(x, 0.02, 0);
    const caps = [-1, 1].map((sz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.02), std(0x111214)); m.position.set(x, 0.022, sz * (b.d / 2 + 0.04)); return m; });
    g.add(post, foot, ...caps);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, cushion };
}

// world : groupe de la scène ; bench : game.preview.bench ({ x, z, w, d, h }).
export function createDrapeBench(world, bench) {
  const root = new THREE.Group(); root.position.copy(P(bench.x, bench.z)); world.add(root);
  const dusty = new THREE.Color(0x8d8a83); const clean = new THREE.Color(0x737980);
  const steel = std(dusty.getHex(), { metalness: 0.6, roughness: 0.6 });
  const { group, cushion } = buildBench(bench, steel); root.add(group);

  // Saleté du dessus : masque → texture (ligne 0 = v 0, sans retournement), u selon x, v selon z.
  const size = 128;
  const cvs = document.createElement('canvas'); cvs.width = size; cvs.height = size; const ctx = cvs.getContext('2d');
  const img = ctx.createImageData(size, size);
  const tex = new THREE.CanvasTexture(cvs); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const dirtMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
  const dirtGeo = new THREE.PlaneGeometry(bench.w + HIT_PAD * 2, bench.d + HIT_PAD * 2); dirtGeo.rotateX(-Math.PI / 2);
  const dirt = new THREE.Mesh(dirtGeo, dirtMat); dirt.position.y = bench.h + 0.0015; dirt.receiveShadow = true; root.add(dirt);
  // Voile de poussière sur les côtés du coussin : s'efface avec le pourcentage de propreté.
  const veilMat = new THREE.MeshStandardMaterial({ color: 0x9a958c, transparent: true, opacity: 0.5, roughness: 1, depthWrite: false });
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const veil = new THREE.Mesh(new THREE.BoxGeometry(bench.w + 0.004, 0.077, bench.d + 0.004), [veilMat, veilMat, hidden, hidden, veilMat, veilMat]);
  veil.position.y = bench.h - 0.0375; root.add(veil);

  const drape = new THREE.Mesh(drapeGeometry(bench), new THREE.MeshStandardMaterial({ color: 0xf3f0e9, roughness: 0.95, side: THREE.DoubleSide, vertexColors: true }));
  drape.castShadow = true; drape.receiveShadow = true;
  const drapeG = new THREE.Group(); drapeG.add(drape); root.add(drapeG);
  let fall = -1;        // -1 : drap posé ; 0 à 1 : il tombe ; 1 : tas au sol

  const sparkGeo = new THREE.BufferGeometry(); const sparkPos = new Float32Array(SPARK_COUNT * 3); const sparkVel = new Float32Array(SPARK_COUNT * 3);
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({ size: 0.045, map: sparkTexture(), color: 0xfff0c0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const sparks = new THREE.Points(sparkGeo, sparkMat); sparks.visible = false; sparks.frustumCulled = false; root.add(sparks);
  let sparkT = -1; let shown = -1; let shine = 0;

  function setMask(mask) {
    maskToRGBA(mask, img.data); ctx.putImageData(img, 0, 0); tex.needsUpdate = true;
    let cleanCount = 0; for (const d of mask.data) if (!d) cleanCount += 1;
    const k = cleanCount / mask.data.length;
    veilMat.opacity = 0.5 * (1 - k); veil.visible = veilMat.opacity > 0.01;
    steel.color.copy(dusty).lerp(clean, k);
  }
  function removeDrape() { if (fall < 0) fall = 0; }
  function sparkle() {
    const rnd = noise(311);
    for (let k = 0; k < SPARK_COUNT; k += 1) {
      sparkPos.set([(rnd() - 0.5) * bench.w, bench.h + 0.02 + rnd() * 0.05, (rnd() - 0.5) * bench.d], k * 3);
      sparkVel.set([(rnd() - 0.5) * 0.25, 0.25 + rnd() * 0.55, (rnd() - 0.5) * 0.25], k * 3);
    }
    sparkGeo.attributes.position.needsUpdate = true; sparkT = 0; sparks.visible = true; shine = 1;
  }

  // Une image : dt en secondes réelles ; preview : game.preview (drap et masque suivis même s'ils changent ailleurs).
  function update(dt, preview) {
    if (preview) {
      if (!preview.drape.covered && fall < 0) removeDrape();
      if (preview.version !== shown) { shown = preview.version; setMask(preview.mask); }
    }
    if (fall >= 0 && fall < 1) {
      fall = Math.min(1, fall + dt / FALL_SEC);
      const s = smooth(Math.min(1, fall / SLIDE_PART)); const f = smooth(clamp((fall - SLIDE_PART) / (1 - SLIDE_PART), 0, 1));
      drapeG.position.set(lerp(0.3 * s, PILE_DX, f), 0.035 * Math.sin(Math.PI * Math.min(1, fall / SLIDE_PART)) * (1 - f), 0);
      drapeG.scale.set(lerp(1, 0.34, f), lerp(1, 0.11, f), lerp(1, 0.82, f));
      drapeG.rotation.y = lerp(0, 0.35, f);
    }
    if (sparkT >= 0) {
      sparkT += dt;
      for (let k = 0; k < SPARK_COUNT; k += 1) for (let a = 0; a < 3; a += 1) sparkPos[k * 3 + a] += sparkVel[k * 3 + a] * dt;
      sparkGeo.attributes.position.needsUpdate = true;
      sparkMat.opacity = Math.max(0, 1 - sparkT / SPARK_SEC);
      if (sparkT >= SPARK_SEC) { sparkT = -1; sparks.visible = false; }
    }
    if (shine > 0) { shine = Math.max(0, shine - dt); cushion.material.emissive.setRGB(0.02 * shine, 0.03 * shine, 0.06 * shine); }
  }

  return {
    update, setMask, removeDrape, sparkle,
    // Dessus du banc visé (raycast) : surface où frotte le chiffon ; uv de l'intersection → masque.
    hitMesh: dirt,
    get falling() { return fall >= 0 && fall < 1; },
    get covered() { return fall < 0; },
  };
}
