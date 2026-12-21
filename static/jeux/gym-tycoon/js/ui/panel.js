// Grand pan plat (sol, mur, plafond) : UV à l'échelle réelle et ombre douce près des angles de la pièce, portée par les sommets.
// Quelques centaines de triangles suffisent : les sommets sont serrés près des bords, là où l'ombre varie.
import * as THREE from 'three';
import { surfaceOf } from './pbr-data.js';
import { cornerShade } from './pbr-uv.js';

const NEAR = [0, 0.05, 0.12, 0.22, 0.36, 0.55, 0.85, 1.3];

// Positions des sommets sur une longueur, serrées aux deux bouts ; cell : pas maximal au milieu (0 = libre).
export function gradedSteps(length, cell = 0) {
  const half = NEAR.filter((v) => v < length / 2 - 0.02); const last = half[half.length - 1]; const gap = length - 2 * last; const n = Math.max(2, cell > 0 ? Math.ceil(gap / cell) : 2);
  return [...half, ...Array.from({ length: n - 1 }, (_, i) => last + (gap * (i + 1)) / n), ...half.map((v) => length - v).reverse()];
}

// origin : coin bas gauche ; u, v : directions unitaires (Vector3) ; w, h : mètres. La face visible regarde vers u × v.
// name : surface, pour l'échelle. start : [m, m] du premier carreau. dark : bords qui touchent une autre paroi, parmi « u0 u1 v0 v1 ».
// light : (a, b) → facteur de lumière en ce point (1 = neutre), pour la lumière rebondie que les lampes ne calculent pas ; cell : pas des sommets.
export function panelGeometry({ name, origin, u, v, w, h, start = [0, 0], dark = ['u0', 'u1', 'v0', 'v1'], turn = false, light = () => 1, cell = 0 }) {
  const { tile } = surfaceOf(name); const us = gradedSteps(w, cell); const vs = gradedSteps(h, cell); const n = new THREE.Vector3().crossVectors(u, v).normalize();
  const position = []; const normal = []; const uv = []; const color = []; const index = []; const p = new THREE.Vector3();
  for (const b of vs) for (const a of us) {
    p.copy(origin).addScaledVector(u, a).addScaledVector(v, b); position.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z);
    const s = (a + start[0]) / tile; const t = (b + start[1]) / tile; uv.push(turn ? t : s, turn ? -s : t);
    const near = { u0: a, u1: w - a, v0: b, v1: h - b }; const k = cornerShade(dark.map((e) => near[e])) * light(a, b); color.push(k, k, k);
  }
  for (let j = 0; j < vs.length - 1; j += 1) for (let i = 0; i < us.length - 1; i += 1) { const a = j * us.length + i; const c = a + us.length; index.push(a, a + 1, c + 1, a, c + 1, c); }
  const g = new THREE.BufferGeometry();
  for (const [k, list, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', color, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(list, size));
  g.setIndex(index);
  return g;
}

export function makePanel(pbr, spec, options = {}) {
  const o = new THREE.Mesh(panelGeometry(spec), pbr.get(spec.name, { ...options, shade: true })); o.receiveShadow = true;
  return o;
}
