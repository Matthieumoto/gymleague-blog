// Décors des lieux 3 et 4 : salle premium (bois, miroir, chrome) et centre de performance (plateau, écran, paroi vitrée).
import { THREE } from './three-setup.js';
import { mat, metal, box, cyl, panel, canvasTex, instanced, rng, UNIT_BOX } from './scene-venue-kit.js';
import { dumbbellRack, plateTree, squatRack, mirror, chalkBin } from './scene-gear.js';
import { platformSlab, ORANGE } from './scene-props-stage.js';

const BACK = -2.6;
const LEFT = -3.1;

// Panneau de tasseaux de chêne : un seul plan, lattes et joints sombres dessinés dans la texture.
function slatPanel(group, x0, x1, y0, y1) {
  const w = x1 - x0;
  const tex = canvasTex(512, 256, (g, cw, ch) => {
    const r = rng(7);
    const n = 40; const s = cw / n;
    for (let i = 0; i < n; i += 1) {
      const k = 0.9 + r() * 0.16;
      g.fillStyle = `rgb(${Math.round(182 * k)},${Math.round(158 * k)},${Math.round(128 * k)})`;
      g.fillRect(i * s, 0, s - 3, ch);
      g.fillStyle = '#2a2b2e'; g.fillRect(i * s + s - 3, 0, 3, ch);
    }
  });
  tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(w / 3.2, 1);
  panel(group, w, y1 - y0, mat('#ffffff', { map: tex, roughness: 0.55 }), (x0 + x1) / 2, (y0 + y1) / 2, BACK + 0.03);
  const led = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff0dc', emissiveIntensity: 2.2 });
  box(group, w, 0.025, 0.03, led, (x0 + x1) / 2, y1 + 0.03, BACK + 0.04);
}

function plant(group, x, z, scale = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(scale);
  cyl(g, 0.25, 0.45, mat('#e4e2dc', { roughness: 0.5 }), 0, 0.225, 0);
  cyl(g, 0.21, 0.02, mat('#3a2f25'), 0, 0.45, 0);
  const leaves = [];
  const r = rng(Math.floor(x * 10 + z * 7 + 99));
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * 6.283;
    leaves.push({ p: [Math.cos(a) * 0.1, 0.95, Math.sin(a) * 0.1], s: [0.13, 0.7 + r() * 0.5, 0.04], r: [Math.sin(a) * 0.45, -a, Math.cos(a) * 0.45] });
  }
  instanced(g, UNIT_BOX, mat('#5f8a5a', { roughness: 0.7 }), leaves);
  group.add(g);
}

function premium(group) {
  slatPanel(group, -1.75, 5.5, 0.12, 3.0);
  mirror(group, 4.2, 2.1, LEFT + 0.02, 1.3, -0.2, Math.PI / 2, '#2c2d30');
  dumbbellRack(group, { x: -0.9, z: BACK + 0.35, tiers: 2, count: 6, chrome: true });
  squatRack(group, 3.1, BACK + 1.0);
  plant(group, 4.9, BACK + 0.4, 1.2);
  return { update() {} };
}

// Écran de données plat : colonnes blanches, courbe orange, dessiné une fois.
function dashboardTexture() {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#1d1d20'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f5f5f7'; g.font = '700 22px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText('PROGRESSION', 28, 40);
    const vals = [0.3, 0.38, 0.35, 0.47, 0.52, 0.5, 0.63, 0.7, 0.78];
    vals.forEach((v, i) => { g.fillStyle = i === vals.length - 1 ? ORANGE : '#6e6e73'; g.fillRect(28 + i * 52, h - 28 - v * 150, 36, v * 150); });
    g.strokeStyle = '#f5f5f7'; g.lineWidth = 2; g.beginPath(); g.moveTo(28, h - 28); g.lineTo(w - 28, h - 28); g.stroke();
  });
}

// Paroi vitrée sur le mur de gauche : trois baies, montants acier, vue de ville pâle.
function glassWall(group) {
  const city = canvasTex(256, 128, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#e6eaf0'); sky.addColorStop(1, '#f7f8fa');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const r = rng(8);
    for (let i = 0; i < 16; i += 1) { const bh = 24 + r() * 50; g.fillStyle = `rgba(150,160,175,${0.3 + r() * 0.25})`; g.fillRect(i * 16, h - bh, 13 + r() * 6, bh); }
  });
  const view = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.3), new THREE.MeshBasicMaterial({ map: city }));
  view.rotation.y = Math.PI / 2; view.position.set(LEFT + 0.03, 2.1, -0.4); group.add(view);
  const steel = mat('#3b3c40', { roughness: 0.5, metalness: 0.5 });
  for (let i = 0; i < 4; i += 1) box(group, 0.07, 2.4, 0.07, steel, LEFT + 0.07, 2.1, -3.0 + i * 1.7);
  box(group, 0.07, 0.07, 5.3, steel, LEFT + 0.07, 3.28, -0.4); box(group, 0.07, 0.07, 5.3, steel, LEFT + 0.07, 0.92, -0.4);
}

function performance(group, { def }) {
  platformSlab(group, def.platform, -1.9, 2.4, -1.5, 1.4, '#c9ccd2', 'wood');
  glassWall(group);
  const frame = mat('#17181b', { roughness: 0.4 });
  box(group, 2.5, 1.4, 0.06, frame, 2.75, 2.15, BACK + 0.04);
  panel(group, 2.3, 1.2, new THREE.MeshBasicMaterial({ map: dashboardTexture() }), 2.75, 2.15, BACK + 0.08);
  dumbbellRack(group, { x: -1.0, z: BACK + 0.35, tiers: 2, count: 5 });
  chalkBin(group, 3.4, BACK + 0.55);
  plateTree(group, 4.5, BACK + 0.45, 0);
  void metal;
  return { update() {} };
}

export const PROPS_PRO = { premium, performance };
