// Banc rembourré (anthracite, pas noir pur) et rack avec crochets en J derrière la tête.
import { THREE } from './three-setup.js';
import { block, setBox } from './scene-blocks.js';
import { BENCH_TOP } from './scene-pose.js';
import { canvasTex } from './scene-venue-kit.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

function padTexture() {
  return canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#3a3e46'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 2; g.setLineDash([6, 5]);
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(14, 14, w - 28, 26);
  });
}

export function createFurniture() {
  const group = new THREE.Group();
  const tex = padTexture();
  const pad = std('#ffffff', { map: tex, roughness: 0.52 });
  const padSide = std('#2b2e35', { roughness: 0.55 });
  const frame = std('#575c66', { metalness: 0.85, roughness: 0.38 });
  const accent = std('#ff6a13', { roughness: 0.5 });
  const rubber = std('#16171a', { roughness: 0.9 });
  const mats = [pad, padSide, frame, accent, rubber];

  // Banc : dessus (0.30 x 1.28), tranche plus sombre, cadre acier
  const padMesh = setBox(block(padSide, group), 0.32, 0.1, 1.3, 0, BENCH_TOP - 0.05, -0.03);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 1.28), pad);
  top.rotation.x = -Math.PI / 2; top.position.set(0, BENCH_TOP + 0.0015, -0.03); top.receiveShadow = true;
  group.add(top);
  setBox(block(frame, group), 0.08, 0.06, 1.2, 0, 0.33, 0);
  [[-0.55, 0.62], [0.5, 0.5]].forEach(([z, span]) => {
    setBox(block(frame, group), 0.07, 0.34, 0.07, 0, 0.17, z);
    setBox(block(frame, group), span, 0.05, 0.07, 0, 0.025, z);
    [1, -1].forEach((s) => setBox(block(rubber, group), 0.07, 0.03, 0.09, s * span / 2, 0.015, z));
  });
  setBox(block(accent, group), 0.085, 0.012, 0.5, 0, 0.363, 0.1);

  // Rack : deux montants, traverse, crochets en J, bras de sécurité
  [1, -1].forEach((s) => {
    const x = s * 0.64;
    setBox(block(frame, group), 0.08, 1.6, 0.08, x, 0.8, -0.95);
    setBox(block(frame, group), 0.08, 0.05, 0.9, x, 0.025, -0.65);
    setBox(block(accent, group), 0.084, 0.3, 0.084, x, 1.25, -0.95);
    setBox(block(frame, group), 0.06, 0.05, 0.22, x, 1.02, -0.8);
    setBox(block(frame, group), 0.06, 0.07, 0.04, x, 1.05, -0.69);
    setBox(block(frame, group), 0.05, 0.05, 0.42, x, 0.52, -0.72);
    setBox(block(rubber, group), 0.09, 0.03, 0.3, x, 0.015, -0.5);
  });
  setBox(block(frame, group), 1.36, 0.08, 0.08, 0, 1.6, -0.95);
  setBox(block(frame, group), 1.2, 0.05, 0.05, 0, 0.3, -0.95);
  void padMesh;

  return {
    group,
    dispose() { tex.dispose(); mats.forEach((m) => m.dispose()); top.geometry.dispose(); },
  };
}
