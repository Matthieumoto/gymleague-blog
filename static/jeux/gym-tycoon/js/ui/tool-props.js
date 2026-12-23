// Balai d'atelier et chiffon en microfibre, faits en code avec les matières de la bibliothèque. Le balai a son origine à la brosse, le manche
// vers +y ; le chiffon est plié sous la main, face frottée vers −y.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cylinderUv } from './pbr.js';
import { std } from './materials.js';
import { lottery } from './dirt-traces.js';
import { STICK } from '../fp/broom.js';

export const BROOM = Object.freeze({ w: 0.58, bristle: 0.105, neck: 0.16, r: 0.0128 });      // m
export const COLLAR = BROOM.bristle + 0.045;      // m : départ du manche au-dessus du sol
const TUFTS = Object.freeze({ n: 42, rows: 4, splay: 0.16 });
const RAG = Object.freeze({ w: 0.165, d: 0.15, n: 30, thick: 0.016 });

// Boîte aux arêtes arrondies de rayon r : les points des bords sont ramenés sur la courbe.
function rounded(w, h, d, r) {
  const g = new THREE.BoxGeometry(1, 1, 1, 6, 6, 6); const { position, normal } = g.attributes; const p = new THREE.Vector3(); const c = new THREE.Vector3(); const half = new THREE.Vector3(w, h, d).multiplyScalar(0.5); const n = new THREE.Vector3(); const spread = (t, l) => { const k = Math.abs(t) * 2; return Math.sign(t) * (k < 0.34 ? 3 * k * (l - r) : l - r + r * (k - 1 / 3) * 1.5); };
  for (let i = 0; i < position.count; i += 1) { p.fromBufferAttribute(position, i); p.set(spread(p.x, half.x), spread(p.y, half.y), spread(p.z, half.z)); c.copy(p).clamp(half.clone().subScalar(r).negate(), half.clone().subScalar(r)); n.subVectors(p, c).normalize(); c.addScaledVector(n, r); position.setXYZ(i, c.x, c.y, c.z); normal.setXYZ(i, n.x, n.y, n.z); }
  return g;
}

// Poils : touffes serrées, plus évasées et plus claires au bout. Une seule géométrie.
function bristles() {
  const rnd = lottery(3301); const tufts = []; const root = new THREE.Color(0x15181d); const tip = new THREE.Color(0x4a5563); const c = new THREE.Color();
  for (let r = 0; r < TUFTS.rows; r += 1) for (let i = 0; i < TUFTS.n; i += 1) {
    const g = new THREE.CylinderGeometry(0.0055, 0.0088, BROOM.bristle * (0.95 + 0.1 * rnd()), 5, 2, true); const u = (i + 0.5) / TUFTS.n - 0.5; const v = (r + 0.5) / TUFTS.rows - 0.5; const { position } = g.attributes; const color = new Float32Array(position.count * 3); const h = g.parameters.height; const lean = [(rnd() - 0.5) * 0.008, (rnd() - 0.5) * 0.008];
    for (let k = 0; k < position.count; k += 1) { const t = 0.5 - position.getY(k) / h; position.setXYZ(k, position.getX(k) + u * BROOM.w * 0.96 * (1 + TUFTS.splay * 0.35 * t) + lean[0] * t, position.getY(k) - h / 2, position.getZ(k) + v * 0.05 * (1 + TUFTS.splay * 4 * t) + lean[1] * t); c.copy(root).lerp(tip, t * t * (0.8 + 0.4 * rnd())).toArray(color, k * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(color, 3)); tufts.push(g);
  }
  const all = mergeGeometries(tufts); tufts.forEach((g) => g.dispose()); all.computeVertexNormals(); return all;
}

// Renvoie { group, bend(x, z) } : le manche a une seule longueur, celle d'un vrai balai (fp/broom.js) ; les poils plient.
export function buildBroom(pbr) {
  const group = new THREE.Group(); group.name = 'balai'; const head = new THREE.Group(); const y = BROOM.bristle; const hair = new THREE.Mesh(bristles(), new THREE.MeshStandardMaterial({ name: 'poils', roughness: 0.82, vertexColors: true, side: THREE.DoubleSide })); hair.position.y = y; hair.matrixAutoUpdate = false; hair.updateMatrix();
  const body = new THREE.Mesh(rounded(BROOM.w + 0.012, 0.036, 0.066, 0.012), std(0xd9591b, { roughness: 0.46 })); body.position.y = y + 0.014; const ridge = new THREE.Mesh(rounded(0.13, 0.026, 0.046, 0.01), body.material); ridge.position.y = y + 0.04; head.add(hair, body, ridge);
  const stick = new THREE.Group(); const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0225, BROOM.neck, 20), std(0x24272c, { roughness: 0.55 })); collar.position.y = BROOM.neck / 2; const wood = new THREE.Mesh(cylinderUv(new THREE.CylinderGeometry(BROOM.r, BROOM.r, 1, 20), 'bois-comptoir', BROOM.r, 1), pbr.get('bois-comptoir')); const cap = new THREE.Mesh(new THREE.SphereGeometry(BROOM.r * 1.12, 16, 10), collar.material); stick.add(collar, wood, cap); stick.position.y = COLLAR; group.add(head, stick);
  const own = [body.material, collar.material, hair.material]; for (const o of [hair, body, ridge, collar, wood]) o.castShadow = true;
  const n = STICK - BROOM.neck; wood.scale.y = n; wood.position.y = BROOM.neck + n / 2 - 0.01; cap.position.y = BROOM.neck + n - 0.01;
  return {
    group, head, stick,
    bend(x, z) { hair.matrix.set(1, -x, 0, 0, 0, 1, 0, y, 0, -z, 1, 0, 0, 0, 0, 1); hair.matrixWorldNeedsUpdate = true; },
    dispose() { group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); own.forEach((mt) => mt.dispose()); },
  };
}

// Microfibre : relief de boucles et bord surpiqué, dessinés dans un petit canevas.
function fibre() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d'); const rnd = lottery(811); g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i += 1) { const v = Math.round(70 + 150 * rnd()); g.strokeStyle = `rgba(${v},${v},${v},0.5)`; g.lineWidth = 1.4; g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 1.2 + 1.8 * rnd(), rnd() * 6, 3 + rnd() * 3); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); return t;
}
export function buildRag() {
  const { w, d, n, thick } = RAG; const g = new THREE.PlaneGeometry(w, d, n, n).rotateX(-Math.PI / 2); const { position } = g.attributes;
  // Creusé sous les doigts, relevé et plissé vers le poignet et sur les côtés.
  for (let i = 0; i < position.count; i += 1) { const [x, z] = [position.getX(i), position.getZ(i)]; const [u, v] = [x / (w / 2), z / (d / 2)]; const rim = Math.max(0, Math.abs(u) - 0.45) / 0.55; const heel = Math.max(0, v - 0.25) / 0.75; const waves = Math.sin(u * 8 + v * 2.6) * 0.0062 * (0.3 + rim + heel) + Math.sin(v * 10 - u * 4 + 1) * 0.0052 * (0.2 + rim) + Math.sin((u + v) * 15) * 0.0022; const lift = 0.024 * rim * rim + 0.036 * heel * heel; position.setXYZ(i, x * (1 - 0.1 * heel) + Math.sin(v * 7) * 0.004 * rim, thick * 0.5 + waves + lift, z * (1 - 0.06 * rim) + Math.sin(u * 6) * 0.005); }
  g.computeVertexNormals(); const bump = fibre(); const top = new THREE.MeshStandardMaterial({ name: 'microfibre', color: 0x2b6a92, roughness: 0.96, bumpMap: bump, bumpScale: 0.9, side: THREE.DoubleSide }); const cloth = new THREE.Mesh(g, top); cloth.castShadow = true;
  // Second pli, dessous : le chiffon est plié en deux, il a une épaisseur.
  const under = new THREE.Mesh(g.clone().scale(1.04, 0.35, 1.05).rotateY(0.09), top); under.position.y = -0.002; const group = new THREE.Group(); group.name = 'chiffon'; group.add(cloth, under);
  return { group, dispose() { g.dispose(); under.geometry.dispose(); top.dispose(); bump.dispose(); } };
}
