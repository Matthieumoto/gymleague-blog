// Petites formes habillées par la bibliothèque de matières : posées en coordonnées du jeu, UV à l'échelle réelle. Elles se confient
// aux lots de dessin (batch.js).
import * as THREE from 'three';
import { tileUv, cylinderUv } from './pbr.js';
import { P } from './materials.js';

export { P };
const cast = (o) => { o.castShadow = true; o.receiveShadow = true; return o; };

// Boîte de w × h × d mètres centrée en (x, y, z).
export function box(pbr, name, [w, h, d], [x, y, z], options = {}) {
  const o = cast(new THREE.Mesh(tileUv(new THREE.BoxGeometry(w, h, d), name, options.uv), pbr.get(name, options.use)));
  o.position.copy(P(x, z, y));
  return o;
}
// Boîte donnée par ses bornes, comme les murs et les meubles du plan.
export const block = (pbr, name, x0, x1, z0, z1, y0, y1, options) => box(pbr, name, [x1 - x0, y1 - y0, z1 - z0], [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], options);

// Tube droit de rayon r entre deux points de la scène.
export function rod(pbr, name, from, to, r) {
  const len = from.distanceTo(to); const o = cast(new THREE.Mesh(cylinderUv(new THREE.CylinderGeometry(r, r, len, 24), name, r, len), pbr.get(name)));
  o.position.copy(from).add(to).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  return o;
}
