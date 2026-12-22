// Rendu de l'aperçu « drap et chiffon » (D10) : banc plat poussiéreux sous un drap de coton simulé (cloth/), que la main du
// joueur attrape, tire et laisse tomber en tas à côté de lui ; la saleté du dessus vient du masque 128 × 128 de
// game.preview (CanvasTexture renvoyée à chaque trait) ; à 100 % des étincelles montent. Aucune règle ici : l'état vient de
// sim/preview.js. Rien n'est sauvegardé. Formes simples, matières dessinées sur place (aucun fichier externe).
import * as THREE from 'three';
import { P, std } from './materials.js';
import { maskToRGBA } from './previewctl.js';
import { DRAPE_HOLD_SEC } from '../sim/renov.js';
import { createDrape } from './cloth/drape.js';
import { boxShape } from './cloth/shapes.js';

const SPARK_COUNT = 72;
const SPARK_SEC = 1.6;
const HIT_PAD = 0.01;          // le dessus visé déborde à peine du coussin
const LEG_IN = 0.14;           // m entre le bout du banc et l'axe d'un montant

// Bruit fixe du rendu (aucun lien avec l'aléa de la simulation).
function noise(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// Ce que le drap touche : l'assise (jusqu'au longeron), les deux montants et leurs pieds.
function benchShapes(b) {
  const seat = 0.15; const post = (b.h - seat) / 2;
  return [boxShape({ x: 0, y: b.h - seat / 2, z: 0, hx: b.w / 2, hy: seat / 2, hz: b.d / 2, margin: 0.03, friction: 0.45 }),
    ...[-1, 1].flatMap((sx) => {
      const x = sx * (b.w / 2 - LEG_IN);
      return [boxShape({ x, y: post, z: 0, hx: 0.025, hy: post, hz: 0.025 }), boxShape({ x, y: 0.022, z: 0, hx: 0.028, hy: 0.022, hz: b.d / 2 + 0.05 })];
    })];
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
    const x = sx * (b.w / 2 - LEG_IN);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, b.h - 0.12, 0.05), steel); post.position.set(x, (b.h - 0.12) / 2 + 0.02, 0);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, b.d + 0.06), steel); foot.position.set(x, 0.02, 0);
    const caps = [-1, 1].map((sz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.02), std(0x111214)); m.position.set(x, 0.022, sz * (b.d / 2 + 0.04)); return m; });
    g.add(post, foot, ...caps);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group: g, cushion };
}

// world : groupe de la scène ; bench : game.preview.bench ({ x, z, w, d, h }) ; room : { w, d } de la salle (murs du drap) ;
// camera : celle de la première personne (la main qui tire le drap la suit).
export function createDrapeBench(world, bench, { room = null, camera = null } = {}) {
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

  // Murs dans le repère du banc (z du rendu = -z du jeu).
  const bounds = room ? { x0: -bench.x, x1: room.w - bench.x, z0: bench.z - room.d, z1: bench.z } : undefined;
  const drape = createDrape(root, { size: bench, shapes: benchShapes(bench), bounds });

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
      if (!preview.drape.covered && drape.covered) drape.finish(DRAPE_HOLD_SEC, camera);
      if (preview.version !== shown) { shown = preview.version; setMask(preview.mask); }
    }
    drape.update(dt, camera);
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
    update, setMask, sparkle,
    // Geste sur le drap (ui/previewctl.js) : prendre sous le réticule, tirer selon le maintien, lâcher, terminer.
    grab() { return drape.grab(camera); },
    pull(progress) { drape.pull(progress); },
    drop() { drape.drop(); },
    removeDrape() { drape.finish(DRAPE_HOLD_SEC, camera); },
    get holding() { return drape.holding; },
    get bare() { return drape.bare; },
    // Vitesse réelle du tissu, en m/s : le son la suit.
    get clothSpeed() { return drape.speed; },
    // Dessus du banc visé (raycast) : surface où frotte le chiffon ; uv de l'intersection → masque.
    hitMesh: dirt,
    get falling() { return !drape.covered && drape.moving; },
    get covered() { return drape.covered; },
    drape,
    // Retire le banc et son drap de la scène, et rend géométries, matières et textures à la carte graphique.
    dispose() {
      drape.dispose(); world.remove(root);
      root.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material ?? []].flat()) { m.map?.dispose(); m.dispose(); } });
    },
  };
}
