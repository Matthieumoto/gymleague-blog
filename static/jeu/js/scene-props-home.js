// Décors des lieux 0 à 2 : garage, salle de quartier, club municipal. Peu d'objets, tous crédibles.
import { THREE } from './three-setup.js';
import { mat, metal, box, cyl, panel, canvasTex, instanced, UNIT_BOX, UNIT_CYL } from './scene-venue-kit.js';
import { dumbbellRack, plateTree, mirror, MATS } from './scene-gear.js';

const BACK = -2.6;
const LEFT = -3.1;
const warmGlow = (k) => new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffffff', emissiveIntensity: k });

// Porte de garage basculante : lattes dessinées sur un seul panneau, cadre acier, jour sous la porte.
function garageDoor(group) {
  const tex = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#d4d6da'; g.fillRect(0, 0, w, h);
    const n = 8; const s = h / n;
    for (let i = 0; i < n; i += 1) {
      const gr = g.createLinearGradient(0, i * s, 0, (i + 1) * s);
      gr.addColorStop(0, '#e3e5e8'); gr.addColorStop(1, '#bfc2c8');
      g.fillStyle = gr; g.fillRect(0, i * s, w, s - 2);
      g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, (i + 1) * s - 2, w, 2);
    }
  });
  const door = panel(group, 3.4, 2.95, mat('#ffffff', { map: tex, roughness: 0.45, metalness: 0.3 }), 2.1, 1.55, BACK + 0.04);
  const frame = mat('#3b3c40', { roughness: 0.6 });
  box(group, 0.12, 3.15, 0.1, frame, 0.34, 1.6, BACK + 0.06);
  box(group, 0.12, 3.15, 0.1, frame, 3.86, 1.6, BACK + 0.06);
  box(group, 3.64, 0.12, 0.1, frame, 2.1, 3.16, BACK + 0.06);
  panel(group, 3.4, 0.07, warmGlow(1.6), 2.1, 0.04, BACK + 0.045); // jour sous la porte
  return door;
}

// Panneau perforé avec les silhouettes des outils, dessiné une fois.
function pegboard(group, x, y) {
  const tex = canvasTex(256, 176, (g, w, h) => {
    g.fillStyle = '#c9b28c'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(70,50,25,0.32)';
    for (let i = 8; i < w; i += 16) for (let j = 8; j < h; j += 16) g.fillRect(i, j, 2, 2);
    g.fillStyle = '#44464b';
    g.fillRect(24, 22, 6, 70); g.fillRect(16, 22, 22, 12); // marteau
    g.fillRect(78, 20, 5, 84); g.fillRect(70, 96, 21, 8); // clé
    g.fillRect(130, 24, 40, 6); g.fillRect(148, 24, 6, 60); // équerre
    g.fillRect(200, 30, 6, 92); g.fillRect(194, 118, 18, 10); // tournevis
  });
  panel(group, 1.2, 0.82, mat('#ffffff', { map: tex, roughness: 0.8 }), x, y, BACK + 0.02);
}

function workbench(group) {
  const x = -2.1; const z = BACK + 0.4;
  const wood = mat('#b58b5a', { roughness: 0.65 });
  const steel = metal('#5d6066', 0.5);
  box(group, 1.7, 0.06, 0.62, wood, x, 0.9, z);
  [-0.78, 0.78].forEach((dx) => { box(group, 0.06, 0.88, 0.5, steel, x + dx, 0.44, z); });
  box(group, 1.6, 0.04, 0.5, mat('#8a6a46'), x, 0.3, z);
  box(group, 0.16, 0.16, 0.2, mat('#6e6e73', { roughness: 0.4, metalness: 0.5 }), x + 0.55, 1.0, z); // étau
  box(group, 0.3, 0.12, 0.2, mat('#3b3c40'), x - 0.4, 0.99, z); // caisse à outils
}

function bareBulb(group) {
  const pivot = new THREE.Group();
  pivot.position.set(-0.3, 3.7, -0.9);
  group.add(pivot);
  box(pivot, 0.012, 2.8, 0.012, mat('#111'), 0, 0, 0);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffe2b0', emissiveIntensity: 4 }));
  bulb.position.y = -1.34; pivot.add(bulb);
  cyl(pivot, 0.04, 0.09, mat('#222'), 0, -1.27, 0);
  return { pivot, bulb, lamp: group.children.find((c) => c.isPointLight) };
}

function garage(group) {
  garageDoor(group);
  pegboard(group, -0.95, 1.5);
  workbench(group);
  plateTree(group, 3.5, BACK + 0.45, 0);
  const iron = MATS.iron();
  [[2.6, 0.0], [2.85, 0.1]].forEach(([dx, dz], i) => {
    const g = new THREE.Group(); g.position.set(dx, 0.07 + 0.0 * i, BACK + 0.55 + dz); g.rotation.y = 0.4 + i * 0.5;
    [-1, 1].forEach((s) => { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.07, 6), iron); h.rotation.z = Math.PI / 2; h.position.x = s * 0.13; h.castShadow = true; g.add(h); });
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.22, 8), MATS.chrome()); grip.rotation.z = Math.PI / 2; g.add(grip);
    group.add(g);
  });
  const { pivot, bulb, lamp } = bareBulb(group);
  return {
    update(t) {
      const a = Math.sin(t * 0.9) * 0.04 + Math.sin(t * 1.9) * 0.012;
      pivot.rotation.z = a; pivot.rotation.x = Math.cos(t * 0.7) * 0.025;
      if (lamp) lamp.position.set(-0.3 + Math.sin(a) * 1.34, 3.7 - Math.cos(a) * 1.34, -0.9);
      bulb.material.emissiveIntensity = 4 + 0.15 * Math.sin(t * 2.3);
    },
  };
}

function windowView() {
  return canvasTex(128, 128, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#dfe6ee'); sky.addColorStop(1, '#f7f8fa');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c3cad4';
    [[6, 70, 22, 58], [34, 54, 18, 74], [58, 80, 26, 48], [90, 62, 20, 66], [112, 84, 16, 44]].forEach(([x, y, bw, bh]) => g.fillRect(x, y, bw, bh));
  });
}

function quartier(group) {
  const white = mat('#f7f7f8', { roughness: 0.5 });
  const wx = 2.5; const wy = 2.35;
  panel(group, 1.8, 1.5, new THREE.MeshBasicMaterial({ map: windowView() }), wx, wy, BACK + 0.03);
  box(group, 2.0, 0.1, 0.1, white, wx, wy + 0.8, BACK + 0.06);
  box(group, 2.0, 0.1, 0.1, white, wx, wy - 0.8, BACK + 0.06);
  [-0.95, 0.95, 0].forEach((dx) => box(group, 0.08, 1.7, 0.1, white, wx + dx, wy, BACK + 0.06));
  box(group, 1.8, 0.05, 0.08, white, wx, wy, BACK + 0.06);
  mirror(group, 3.2, 1.3, LEFT + 0.02, 2.0, -1.1, Math.PI / 2);
  dumbbellRack(group, { x: -1.5, z: BACK + 0.3, tiers: 2, count: 5 });
  plateTree(group, 3.95, BACK + 0.4, 0);
  return { update() {} };
}

// Espaliers : montants et barreaux en instances (deux appels de dessin pour trois travées).
function wallBars(group) {
  const oak = mat('#c9a06a', { roughness: 0.6 });
  const dark = mat('#a47c4c', { roughness: 0.6 });
  const rungs = []; const posts = [];
  for (let b = 0; b < 3; b += 1) {
    const x0 = 2.1 + b * 0.95;
    [0, 0.85].forEach((dx) => posts.push({ p: [x0 + dx, 1.65, BACK + 0.07], s: [0.07, 3.3, 0.08] }));
    for (let r = 0; r < 17; r += 1) rungs.push({ p: [x0 + 0.425, 0.25 + r * 0.19, BACK + 0.1], s: [0.02, 0.85, 0.02], r: [0, 0, Math.PI / 2] });
  }
  instanced(group, UNIT_BOX, dark, posts);
  instanced(group, UNIT_CYL, oak, rungs);
}

function pennants(group) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.13, 0, 0, 0.13, 0, 0, 0, -0.3, 0]), 3));
  geo.computeVertexNormals();
  const orange = []; const ivory = [];
  for (let i = 0; i < 20; i += 1) {
    const x = LEFT + 0.4 + i * 0.4;
    (i % 2 ? ivory : orange).push({ p: [x, 3.55 - Math.sin((i / 19) * Math.PI) * -0.1, BACK + 0.12] });
  }
  const side = (c) => new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.8 });
  instanced(group, geo, side('#ff6a13'), orange);
  instanced(group, geo, side('#f4f1ea'), ivory);
  box(group, 8.4, 0.012, 0.012, mat('#6e6e73'), 1.0, 3.58, BACK + 0.12);
}

function club(group) {
  const wood = mat('#c9a06a', { roughness: 0.6 });
  const dark = mat('#a47c4c', { roughness: 0.6 });
  wallBars(group);
  pennants(group);
  const pane = new THREE.MeshBasicMaterial({ map: windowView(), color: '#ffffff' });
  const frame = mat('#3b3c40', { roughness: 0.5 });
  [-2.2, -0.6].forEach((z) => {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.9), pane); w.rotation.y = Math.PI / 2; w.position.set(LEFT + 0.03, 2.9, z); group.add(w);
    [-0.58, 0.58].forEach((dz) => box(group, 0.06, 2.0, 0.07, frame, LEFT + 0.05, 2.9, z + dz));
    [-0.98, 0.98, 0].forEach((dy) => box(group, 0.06, 0.06, 1.2, frame, LEFT + 0.05, 2.9 + dy, z));
    box(group, 0.05, 1.9, 0.04, frame, LEFT + 0.05, 2.9, z);
  });
  // Banc suédois en bois
  box(group, 1.6, 0.05, 0.26, wood, 3.0, 0.36, BACK + 0.8);
  [2.3, 3.7].forEach((x) => box(group, 0.06, 0.36, 0.24, dark, x, 0.18, BACK + 0.8));
  box(group, 1.6, 0.03, 0.05, dark, 3.0, 0.2, BACK + 0.8);
  return { update() {} };
}

export const PROPS_HOME = { garage, quartier, club };
