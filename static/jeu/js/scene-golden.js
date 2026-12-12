// Plaque dorée en 3D : un vrai disque de fonte en or qui tourne sur son axe vertical ; attrapé, il fait trois tours, monte et file.
import { THREE } from './three-setup.js';

const DISTANCE = 3.2;
const SIZE_PX = 84;
const IDLE_SPEED = 2.2; // rad/s
const CATCH_MS = 850;
const CATCH_TURNS = 3;

const gold = new THREE.MeshStandardMaterial({ color: '#ffc62e', metalness: 1, roughness: 0.2, emissive: '#6b4300', emissiveIntensity: 0.55 });
const goldDark = new THREE.MeshStandardMaterial({ color: '#d99a12', metalness: 1, roughness: 0.32, emissive: '#3d2600', emissiveIntensity: 0.5 });
const shine = new THREE.MeshStandardMaterial({ color: '#fff0a8', metalness: 1, roughness: 0.1, emissive: '#8a6a10', emissiveIntensity: 0.7 });

// Profil tourné d'un disque olympique de rayon 1 : moyeu, voile en creux, jante épaisse.
function plateGeometry() {
  const half = [[0.17, 0.17], [0.3, 0.17], [0.34, 0.09], [0.76, 0.09], [0.8, 0.19], [0.95, 0.19], [1, 0.13]];
  const points = [...half.map(([r, y]) => new THREE.Vector2(r, -y)), ...half.slice().reverse().map(([r, y]) => new THREE.Vector2(r, y)), new THREE.Vector2(0.17, -0.17)];
  const geo = new THREE.LatheGeometry(points, 40);
  geo.rotateX(Math.PI / 2); // la face regarde la caméra, la rotation Y montre la tranche
  return geo;
}

function starGeometry() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 ? 0.09 : 0.21;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r); else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false });
}

export function createGoldenPlate(scene, camera, { reduced }) {
  const root = new THREE.Group();
  const spin = new THREE.Group();
  spin.add(new THREE.Mesh(plateGeometry(), gold));
  const ringGeo = new THREE.TorusGeometry(0.56, 0.035, 8, 40);
  const star = starGeometry();
  [1, -1].forEach((side) => {
    const ring = new THREE.Mesh(ringGeo, shine); ring.position.z = side * 0.095; spin.add(ring);
    [0, 1, 2].forEach((k) => {
      const mark = new THREE.Mesh(star, k === 0 ? shine : goldDark);
      const a = Math.PI / 2 + (k * Math.PI * 2) / 3;
      mark.position.set(Math.cos(a) * 0.56, Math.sin(a) * 0.56, side > 0 ? 0.08 : -0.13);
      spin.add(mark);
    });
  });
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
