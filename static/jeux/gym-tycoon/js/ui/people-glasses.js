// Lunettes de vue : monture légère posée devant les yeux et attachée à la tête. Une seule géométrie et une seule matière pour tous.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const RIM = Object.freeze({ w: 0.0245, h: 0.0185, power: 2.9, wire: 0.0012, turns: 30 });      // m : demi-largeur, demi-hauteur, arrondi, épaisseur
const PUPIL = 0.032;                 // m : demi-écart des yeux de la monture, avant mise à la taille du visage
const FRONT = -0.0335;               // m : verres devant le centre de l'œil
const DROP = -0.003;                 // m : le milieu du verre est un peu sous la pupille
const TEMPLE = Object.freeze({ x: 0.076, z: 0.082, y: 0.004, thick: 0.0024, high: 0.0042 });

function shape() {
  const point = (side, a) => { const p = (v) => Math.sign(v) * Math.abs(v) ** (2 / RIM.power); return new THREE.Vector3(side * PUPIL + RIM.w * p(Math.cos(a)), DROP + RIM.h * p(Math.sin(a)), FRONT + 0.0016 * Math.abs(p(Math.cos(a)))); };
  const rims = [-1, 1].map((side) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: RIM.turns }, (_, i) => point(side, (i / RIM.turns) * Math.PI * 2)), true), RIM.turns, RIM.wire, 5, true));
  const inner = PUPIL - RIM.w; const bridge = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-inner, DROP + 0.005, FRONT), new THREE.Vector3(0, DROP + 0.0105, FRONT - 0.002), new THREE.Vector3(inner, DROP + 0.005, FRONT)), 6, RIM.wire * 1.1, 5);
  const temples = [-1, 1].map((side) => { const [x0, x1] = [side * (PUPIL + RIM.w), side * TEMPLE.x]; const long = Math.hypot(x1 - x0, TEMPLE.z - FRONT); const g = new THREE.BoxGeometry(TEMPLE.thick, TEMPLE.high, long); g.rotateY(Math.atan2(x1 - x0, TEMPLE.z - FRONT)); g.translate((x0 + x1) / 2, TEMPLE.y, (FRONT + TEMPLE.z) / 2); return g; });
  const all = [...rims, bridge, ...temples]; const merged = mergeGeometries(all); for (const g of all) g.dispose(); merged.name = 'lunettes'; return merged;
}

let shared = null;                   // { geometry, material, users }
// person : people-model.js, encore dans sa pose de repos. Renvoie l'objet posé sur la tête ; dispose() le retire.
export function createGlasses(person) {
  shared ??= { geometry: shape(), material: Object.assign(new THREE.MeshStandardMaterial({ name: 'lunettes', color: 0x17181b, roughness: 0.38, metalness: 0.1 }), { userData: { batch: true } }), users: 0 }; shared.users += 1;
  const { bones, group } = person; const { Head, LEye, REye } = bones; const mesh = new THREE.Mesh(shared.geometry, shared.material); mesh.castShadow = false; const holder = new THREE.Group(); holder.name = 'lunettes'; holder.add(mesh);
  group.updateMatrixWorld(true); const still = group.getWorldQuaternion(new THREE.Quaternion()); const [a, b] = [LEye, REye].map((o) => o.getWorldPosition(new THREE.Vector3())); const gap = a.distanceTo(b) / 2;
  holder.quaternion.copy(Head.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(still)); holder.position.copy(Head.worldToLocal(a.add(b).multiplyScalar(0.5))); holder.scale.setScalar(Math.min(1.08, Math.max(0.94, gap / PUPIL))); Head.add(holder);
  return { object: holder, dispose() { holder.removeFromParent(); shared.users -= 1; if (shared.users === 0) { shared.geometry.dispose(); shared.material.dispose(); shared = null; } } };
}
