// Dehors : trottoir en béton devant la vitrine, bordure, puis la vraie rue en photo (ui/street.js). Aucune ombre portée.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tileUv } from '../ui/pbr.js';
import { createStreet } from '../ui/street.js';
import { P } from './shapes.js';

const WIDTH = 35; const CX = 3;      // m : le trottoir file jusqu'aux façades de la photo
const WALK = Object.freeze({ z0: -2.75, z1: -0.06, y: -0.02 }); const KERB = 0.16; const FLAG = Object.freeze({ long: 0.9, joint: 0.007 }); const ROAD_Y = -0.16;
const CAMERA_Z = -4.2;               // m : place de l'objectif, au milieu de la chaussée
const DAY = 1.25;                    // la rue est en plein jour : plus claire que la salle

export function buildOutside(pbr, renderer, { onError } = {}) {
  const group = new THREE.Group(); group.name = 'rue';
  const slab = (z0, z1, y, h, use) => { const o = new THREE.Mesh(tileUv(new THREE.BoxGeometry(WIDTH, h, z1 - z0), 'beton'), pbr.get('beton', use)); o.position.copy(P(CX, (z0 + z1) / 2, y - h / 2)); group.add(o); };
  slab(WALK.z0, WALK.z1, WALK.y, 0.2, { color: 0xb9b5ae }); slab(WALK.z0 - KERB, WALK.z0, WALK.y + 0.004, 0.2, { color: 0xd8d5cf });
  // Joints des dalles du trottoir : fines bandes sombres, en quinconce sur trois rangs.
  const joints = []; const line = (w, d, x, z) => { const b = new THREE.PlaneGeometry(w, d); b.rotateX(-Math.PI / 2); const c = P(x, z, WALK.y + 0.0015); b.translate(c.x, c.y, c.z); joints.push(b); };
  const row = (WALK.z1 - WALK.z0) / 3; for (let r = 0; r < 3; r += 1) { const z = WALK.z0 + row * r; if (r) line(WIDTH, FLAG.joint, CX, z); for (let x = -WIDTH / 2 + (r % 2) * FLAG.long / 2; x < WIDTH / 2; x += FLAG.long) line(FLAG.joint, row, CX + x, z + row / 2); }
  group.add(new THREE.Mesh(mergeGeometries(joints), new THREE.MeshStandardMaterial({ name: 'joint-trottoir', color: 0x4d4a45, roughness: 1 })));
  const street = createStreet(renderer, { day: DAY, onError }); street.mesh.position.copy(P(CX, CAMERA_Z, ROAD_Y)); group.add(street.mesh);
  return { group, street };
}
