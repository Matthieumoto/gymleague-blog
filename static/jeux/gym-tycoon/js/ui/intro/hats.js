// Ce que porte l'un des deux garçons sur la tête, modelé en code : une casquette sous sa capuche. Posée dans le
// repère du corps au repos (m), l'avant vers −z, puis accrochée à l'os de la tête.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FINISH_GLSL, NIGHT_GLSL, lampUniform } from './night-light.js';

// Calotte : centre et rayons. Elle ne perce pas la capuche, et son devant remplit le haut de l'ouverture.
const CROWN = Object.freeze({ at: [0, 1.698, -0.034], r: [0.09, 0.108, 0.136] });
const BRIM = Object.freeze({ at: [0, 1.738, -0.128], wide: 0.086, long: 0.076, bow: 0.022, drop: 0.018, thick: 0.004 });
const HATS = Object.freeze({ 'under-hood': { crown: CROWN, color: 0x343c49 } });

// Visière : une demi-lune bombée, qui descend un peu vers l'avant. Deux faces.
function brim() {
  const { at, wide, long, bow, drop, thick } = BRIM; const [nx, nz] = [14, 5]; const pos = []; const idx = [];
  for (const lift of [0, -thick]) for (let j = 0; j <= nz; j += 1) for (let i = 0; i <= nx; i += 1) { const u = (i / nx) * 2 - 1; const t = j / nz; const reach = Math.sqrt(Math.max(0, 1 - u * u)) ** 0.7; pos.push(at[0] + u * wide * (1 + 0.06 * t), at[1] + lift - bow * u * u - drop * t * t, at[2] + 0.03 * (1 - reach) * (1 - t) - long * t * reach); }
  const row = nx + 1; const half = row * (nz + 1); for (let j = 0; j < nz; j += 1) for (let i = 0; i < nx; i += 1) { const a = j * row + i; idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1); const b = half + a; idx.push(b, b + 1, b + row, b + 1, b + row + 1, b + row); }
  for (let i = 0; i < nx; i += 1) { const a = nz * row + i; const b = half + a; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function crown({ at, r }) { const g = new THREE.SphereGeometry(1, 22, 9, 0, Math.PI * 2, 0, Math.PI * 0.52); g.scale(...r); g.translate(...at); g.deleteAttribute('uv'); return g; }

const VERTEX = 'uniform mat3 uTurn; uniform mat4 uPlace; centroid varying vec3 vAt; centroid varying vec3 vNormal; void main() { vAt = ( uPlace * vec4( position, 1.0 ) ).xyz; vNormal = uTurn * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
const FRAGMENT = `
  uniform vec3 uCloth; centroid varying vec3 vAt; centroid varying vec3 vNormal;
  ${NIGHT_GLSL}
  void main() { vec3 v = normalize( uEye - vAt ); vec3 n = normalize( vNormal ); if ( dot( n, v ) < 0.0 ) n = -n; gl_FragColor = vec4( guard( glass( haze( uCloth * night( n, v, vAt, 0.12, 0.45 ), vAt ) * uGain, vAt ) ), 1.0 );${FINISH_GLSL}
  }`;
// name : 'under-hood'. parts : street.js. Renvoie { mesh, dispose }.
export function hatOf(name, { parts, lamps }) {
  const { crown: shape, color } = HATS[name]; const pieces = [brim(), crown(shape)]; const geometry = mergeGeometries(pieces); pieces.forEach((g) => g.dispose()); const c = new THREE.Color(color);
  const material = new THREE.ShaderMaterial({ name: 'casquette', vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, fog: false, lights: false, uniforms: { ...parts.shared, uTurn: { value: new THREE.Matrix3() }, uPlace: { value: new THREE.Matrix4() }, uLampsAt: lampUniform(lamps), uCloth: { value: new THREE.Vector3(c.r, c.g, c.b) } } });
  const mesh = parts.track(new THREE.Mesh(geometry, material)); mesh.name = `coiffe-${name}`; mesh.frustumCulled = false; mesh.castShadow = true; return { mesh, dispose() { geometry.dispose(); material.dispose(); mesh.removeFromParent(); } };
}
