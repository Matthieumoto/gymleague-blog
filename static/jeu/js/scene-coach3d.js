// Coach : figure en blocs originale (sweat gris, casquette orange, planche à pince), à côté du rack.
import { THREE } from './three-setup.js';
import { block, setBox } from './scene-blocks.js';
import { createFaceTexture } from './scene-face.js';

const SKIN = '#b87a55';
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
const easeOut = (u) => 1 - (1 - u) ** 3;
const ARM_DOWN = 0.14;
const ARM_UP = 2.85;

export function createCoach(isReduced) {
  const root = new THREE.Group();
  root.position.set(1.55, 0, -0.6);
  root.rotation.y = 0.38; // de trois quarts : regarde la caméra et la barre
  const M = {
    hoodie: std('#8b94a3'), hoodieDark: std('#6f7886'), pants: std('#262a35'), skin: std(SKIN), cap: std('#ff6a13'),
    shoe: std('#f2f2f2'), board: std('#8a5a2b'), paper: std('#fafaf5', { roughness: 0.9 }), clip: std('#c9ccd2', { metalness: 1, roughness: 0.3 }),
  };
  const face = createFaceTexture(SKIN, { coach: true });
  face.set('rest');
  const faceMat = new THREE.MeshStandardMaterial({ map: face.tex, roughness: 0.8 });
  const body = new THREE.Group();
  root.add(body);
  [0.075, -0.075].forEach((x) => {
    setBox(block(M.pants, body), 0.14, 0.78, 0.17, x, 0.43, 0);
    setBox(block(M.shoe, body), 0.15, 0.08, 0.28, x, 0.04, 0.05);
  });
  setBox(block(M.hoodie, body), 0.42, 0.52, 0.25, 0, 1.08, 0);
  setBox(block(M.hoodieDark, body), 0.28, 0.14, 0.02, 0, 0.96, 0.135);
  setBox(block(M.hoodieDark, body), 0.3, 0.13, 0.12, 0, 1.4, -0.09);
  setBox(block(M.hoodieDark, body), 0.44, 0.05, 0.27, 0, 0.83, 0);
  const head = new THREE.Group();
  head.position.set(0, 1.58, 0);
  body.add(head);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), [M.skin, M.skin, M.skin, M.skin, faceMat, M.skin]);
  skull.castShadow = true; head.add(skull);
  setBox(block(M.cap, head), 0.28, 0.08, 0.28, 0, 0.14, -0.005);
  setBox(block(M.cap, head), 0.26, 0.025, 0.15, 0, 0.115, 0.2);
  setBox(block(M.hoodieDark, head), 0.06, 0.04, 0.03, 0.14, -0.05, 0);
  // Bras gauche : tient la planche à pince devant lui
  const left = new THREE.Group(); left.position.set(-0.27, 1.3, 0); body.add(left);
  setBox(block(M.hoodie, left), 0.11, 0.26, 0.11, 0, -0.12, 0.03).rotation.x = -0.3;
  setBox(block(M.hoodie, left), 0.1, 0.1, 0.26, 0.01, -0.28, 0.17);
  setBox(block(M.skin, left), 0.09, 0.09, 0.09, 0.02, -0.28, 0.32);
  setBox(block(M.board, left), 0.24, 0.32, 0.025, 0.03, -0.2, 0.36);
  setBox(block(M.paper, left), 0.2, 0.27, 0.01, 0.03, -0.2, 0.375);
  setBox(block(M.clip, left), 0.08, 0.04, 0.02, 0.03, -0.04, 0.37);
  // Bras droit : levé quand il encourage
  const right = new THREE.Group(); right.position.set(0.27, 1.3, 0); body.add(right);
  setBox(block(M.hoodie, right), 0.11, 0.3, 0.11, 0, -0.14, 0);
  setBox(block(M.skin, right), 0.1, 0.3, 0.1, 0, -0.44, 0);
  setBox(block(M.skin, right), 0.13, 0.13, 0.13, 0, -0.62, 0);
  let visible = true;
  let cheer = 0;
  return {
    group: root,
    setVisible(v) { visible = !!v; root.visible = visible; },
    cheer(v) { cheer = Math.min(1, Math.max(0, v)); },
    update(t) {
      if (!visible) return;
      const calm = isReduced();
      const sway = calm ? 0 : Math.sin(t * 1.3);
      body.rotation.y = sway * 0.04;
      body.position.y = calm ? 0 : Math.abs(Math.sin(t * 2.6)) * 0.008;
      head.rotation.z = calm ? 0 : Math.sin(t * 0.9) * 0.04;
      const wave = cheer > 0 ? Math.sin(t * 22) * 0.12 * cheer : 0;
      right.rotation.z = ARM_DOWN + (ARM_UP - ARM_DOWN) * easeOut(cheer) + wave;
      left.rotation.x = calm ? 0 : Math.sin(t * 1.6) * 0.03;
      face.set(cheer > 0.35 ? 'huss' : 'rest');
    },
    dispose() { face.tex.dispose(); faceMat.dispose(); skull.geometry.dispose(); Object.values(M).forEach((m) => m.dispose()); },
  };
}
