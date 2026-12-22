// Dehors : la rue en 3D (ui/street.js) avec la vitre de la vitrine, posée au milieu de la baie du labo.
import * as THREE from 'three';
import { createStreet } from '../ui/street.js';
import { BAY } from './plan.js';
import { P } from './shapes.js';

export function buildOutside(renderer, { quality, hour, onError } = {}) {
  const group = new THREE.Group(); group.name = 'dehors'; const street = createStreet(renderer, { quality, hour, onError }); const middle = (BAY.x0 + BAY.x1) / 2;
  street.mesh.position.copy(P(middle, 0, 0)); group.add(street.mesh);
  return { group, street, setHour: (h) => street.setHour(h) };
}
