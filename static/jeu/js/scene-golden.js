// Haltère bonus en 3D (le « golden » du code) : il tourne sur son axe vertical ; attrapé, il fait trois tours, monte et file.
import { THREE } from './three-setup.js';

const DISTANCE = 3.2;
const SIZE_PX = 84;
const IDLE_SPEED = 2.2; // rad/s
const CATCH_MS = 850;
const CATCH_TURNS = 3;

const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.25, ...extra });
const orange = mat('#ff6a13', { emissive: '#7a2c00', emissiveIntensity: 0.45 });
const steel = mat('#e8e8ed', { metalness: 0.8, roughness: 0.25, emissive: '#55555c', emissiveIntensity: 0.35 });
const dark = mat('#1d1d1f');
const TILT = 0.6; // rad : penché, l'haltère reste lisible pendant tout le tour

// Haltère le long de l'axe X : poignée, puis de chaque côté un gros disque, un petit et un embout. Demi-longueur ≈ 1,2.
function dumbbell() {
  const group = new THREE.Group();
  const add = (radius, length, x, material) => {
    const geo = new THREE.CylinderGeometry(radius, radius, length, 28);
    geo.rotateZ(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.x = x;
    group.add(mesh);
  };
  add(0.13, 1.3, 0, steel);
  [-1, 1].forEach((side) => {
    add(0.62, 0.26, side * 0.66, orange);
    add(0.45, 0.2, side * 0.93, orange);
    add(0.17, 0.14, side * 1.12, dark);
  });
  group.rotation.z = TILT;
  return group;
}

export function createGoldenPlate(scene, camera, { reduced }) {
  const root = new THREE.Group();
  const spin = new THREE.Group();
  spin.add(dumbbell());
  root.add(spin);
  root.visible = false;
  scene.add(root);

  const ray = new THREE.Vector3();
  const state = { at: null, caughtAt: 0, angle: 0 };

  function place(width, height) {
    ray.set((state.at.x / 100) * 2 - 1, 1 - (state.at.y / 100) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    root.position.copy(camera.position).addScaledVector(ray, DISTANCE);
    root.quaternion.copy(camera.quaternion);
    const worldHeight = 2 * DISTANCE * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / (camera.zoom || 1);
    return (SIZE_PX / 2) * (worldHeight / Math.max(1, height || width));
  }

  return {
    // x, y : pourcentages de la fenêtre de scène (les mêmes que le bouton invisible).
    show(x, y) { state.at = { x, y }; state.caughtAt = 0; state.angle = 0; root.visible = true; },
    hide() { if (!state.caughtAt) root.visible = false; },
    catch() { if (root.visible) state.caughtAt = performance.now(); },
    get position() { return root.position; },
    update(now, dt, width, height) {
      if (!root.visible || !state.at) return;
      const radius = place(width, height);
      const calm = reduced();
      if (state.caughtAt) {
        const u = Math.min(1, (performance.now() - state.caughtAt) / CATCH_MS);
        const out = 1 - (1 - u) ** 3;
        spin.rotation.y = state.angle + out * Math.PI * 2 * CATCH_TURNS;
        root.translateY(out * radius * 3.2);
        root.scale.setScalar(radius * (1 + Math.sin(Math.min(1, u * 1.6) * Math.PI) * 0.45) * (u > 0.75 ? (1 - u) * 4 : 1));
        if (u >= 1) { root.visible = false; state.caughtAt = 0; }
        return;
      }
      if (!calm) state.angle += dt * IDLE_SPEED;
      spin.rotation.y = calm ? 0.5 : state.angle;
      root.translateY(calm ? 0 : Math.sin(now / 320) * radius * 0.14);
      root.scale.setScalar(radius);
    },
  };
}
