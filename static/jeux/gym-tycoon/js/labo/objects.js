// Objets propres au labo, faits ici : caisse de saut, drap sur un volume, disques rouillés et vieux banc. La mise en place est dans furnish.js.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { surfaceOf } from '../ui/pbr-data.js';
import { drape } from './cloth.js';
import { oldPlateProfile } from './plates.js';
import { tileUv } from '../ui/pbr.js';
import { soft, rod } from './shapes.js';

const PLY = 0.018; const HANDLE = Object.freeze({ w: 0.13, h: 0.038, y: 0.45 });   // m : contreplaqué, poignée découpée
// Face avant en contreplaqué, vraiment percée d'une poignée aux bouts ronds.
function frontWithHandle(pbr) {
  const s = new THREE.Shape(); s.moveTo(-0.249, 0.001); s.lineTo(0.249, 0.001); s.lineTo(0.249, 0.599); s.lineTo(-0.249, 0.599); s.closePath();
  const r = HANDLE.h / 2; const a = HANDLE.w / 2 - r; const hole = new THREE.Path(); hole.moveTo(-a, HANDLE.y - r); hole.absarc(-a, HANDLE.y, r, -Math.PI / 2, Math.PI / 2, true); hole.absarc(a, HANDLE.y, r, Math.PI / 2, -Math.PI / 2, true); hole.closePath(); s.holes.push(hole);
  const edge = 0.0022; const g = new THREE.ExtrudeGeometry(s, { depth: PLY - edge, bevelEnabled: true, bevelSize: edge, bevelThickness: edge, bevelOffset: -edge, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, 0.3 - PLY); g.deleteAttribute('uv');
  const o = new THREE.Mesh(tileUv(g, 'bois-comptoir'), pbr.get('bois-comptoir')); o.castShadow = true; o.receiveShadow = true;
  return o;
}
export function plyoBox(pbr) {
  const g = new THREE.Group(); const wood = soft(pbr, 'bois-comptoir', [0.5, 0.6, 0.6 - PLY], 0.004); wood.position.z = -PLY / 2; g.add(wood, frontWithHandle(pbr));
  for (const s of [-1, 1]) for (const k of [-1, 1]) g.add(rod(pbr, 'acier-brosse', new THREE.Vector3(s * 0.2, 0.1 + (k + 1) * 0.2, 0.299), new THREE.Vector3(s * 0.2, 0.1 + (k + 1) * 0.2, 0.3015), 0.006));
  // Intérieur de la caisse, sombre, vu par la poignée.
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(HANDLE.w + 0.01, HANDLE.h + 0.01), new THREE.MeshStandardMaterial({ name: 'interieur-caisse', color: 0x120d09, roughness: 1 })); inside.position.set(0, HANDLE.y, 0.3 - PLY + 0.0004); g.add(inside);
  return g;
}

export function sheet(pbr) {
  const boxes = [{ x0: -0.42, x1: 0.38, y0: 0, y1: 0.58, z0: -0.27, z1: 0.27 }, { x0: -0.4, x1: -0.16, y0: 0, y1: 1.02, z0: -0.2, z1: 0.2 }];
  const { positions, uv, index } = drape({ width: 2, depth: 1.8, columns: 70, rows: 62, boxes, steps: 170 }); const tile = surfaceOf('drap').tile;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(positions, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv.map((v) => v / tile), 2)); g.setIndex(index); g.computeVertexNormals();
  const o = new THREE.Mesh(g, pbr.get('drap')); o.castShadow = true; o.receiveShadow = true;
  return o;
}

// Vieux disque en fonte rouillée : pièce tournée, trou au centre, bourrelet au bord. L'axe est vertical.
function oldPlate(pbr, radius) {
  const g = new THREE.LatheGeometry(oldPlateProfile(radius).map(([x, y]) => new THREE.Vector2(x, y)), 56); g.deleteAttribute('uv');
  const o = new THREE.Mesh(tileUv(toCreasedNormals(g, 0.6), 'metal-use'), pbr.get('metal-use')); o.castShadow = true; o.receiveShadow = true;
  return o;
}
export function oldPlates(pbr) {
  const g = new THREE.Group(); const put = (r, x, y, z, turn, tilt = 0) => { const o = oldPlate(pbr, r); o.position.set(x, y, z); o.rotation.set(0, turn, tilt); g.add(o); };
  put(0.225, 0.03, 0, 0, 0.3); put(0.225, 0.045, 0.037, 0.02, 2.1); put(0.19, 0.02, 0.074, -0.01, 4); put(0.14, 0.03, 0.111, 0.01, 1.2);
  return g;
}

// Vieux banc : coussin au cuir craquelé sur deux piètements en tube rouillé.
export function oldBench(pbr) {
  const g = new THREE.Group(); const pad = soft(pbr, 'cuir-use', [0.28, 0.075, 0.95], 0.028); pad.position.y = 0.375; g.add(pad); const v = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const z of [-0.33, 0.33]) { g.add(rod(pbr, 'metal-use', v(-0.17, 0.018, z), v(0.17, 0.018, z), 0.018), rod(pbr, 'metal-use', v(0, 0.02, z), v(0, 0.36, z), 0.02)); }
  g.add(rod(pbr, 'metal-use', v(0, 0.355, -0.42), v(0, 0.355, 0.42), 0.02));
  return g;
}
