// Blocs : boîte unitaire partagée et placement d'un membre entre deux points.
import { THREE } from './three-setup.js';

export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);
const va = new THREE.Vector3();
const vb = new THREE.Vector3();

export function block(material, parent = null) {
  const mesh = new THREE.Mesh(UNIT_BOX, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (parent) parent.add(mesh);
  return mesh;
}

// Étire `mesh` (boîte unitaire) de a vers b, section t1 x t2, avec un léger dépassement `extend`.
export function placeLimb(mesh, a, b, t1, t2 = t1, extend = 0) {
  va.set(a.x, a.y, a.z);
  vb.set(b.x, b.y, b.z).sub(va);
  const len = vb.length() + extend;
  mesh.position.copy(va).addScaledVector(vb, 0.5);
  if (len > 1e-6) mesh.quaternion.setFromUnitVectors(UP, vb.normalize());
  mesh.scale.set(t1, len, t2);
  return mesh;
}

export function setBox(mesh, w, h, d, x, y, z) {
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  return mesh;
}
