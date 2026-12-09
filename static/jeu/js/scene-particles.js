// Réserve de particules (Points + shader) : taille fixe en mémoire, aucune allocation par image.
import { THREE } from './three-setup.js';

const VERT = `
attribute float aSize; attribute float aAlpha; attribute vec3 aColor; attribute float aShape;
varying float vAlpha; varying vec3 vColor; varying float vShape; uniform float uScale;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(0.0, aSize * uScale / -mv.z);
  vAlpha = aAlpha; vColor = aColor; vShape = aShape;
}`;
const FRAG = `
varying float vAlpha; varying vec3 vColor; varying float vShape;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float a = vShape > 0.5 ? step(max(abs(c.x), abs(c.y)), 0.46) : smoothstep(0.5, 0.05, length(c));
  gl_FragColor = vec4(vColor, a * vAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createPool(parent, cap, additive) {
  const pos = new Float32Array(cap * 3);
  const vel = new Float32Array(cap * 3);
  const col = new Float32Array(cap * 3);
  const size = new Float32Array(cap);
  const size0 = new Float32Array(cap);
  const alpha = new Float32Array(cap);
  const shape = new Float32Array(cap);
  const life = new Float32Array(cap);
  const maxLife = new Float32Array(cap);
  const grav = new Float32Array(cap);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aShape', new THREE.BufferAttribute(shape, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 600 } }, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  parent.add(points);
  let head = 0;
  let live = 0;

  return {
    points, material,
    get live() { return live; },
    // Écrit une particule dans l'anneau (écrase la plus ancienne si la réserve est pleine).
    spawn(x, y, z, vx, vy, vz, lifeS, sz, r, g, b, g2 = -6, sq = 0) {
      const i = head;
      head = (head + 1) % cap;
      const k = i * 3;
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
      vel[k] = vx; vel[k + 1] = vy; vel[k + 2] = vz;
      col[k] = r; col[k + 1] = g; col[k + 2] = b;
      life[i] = lifeS; maxLife[i] = lifeS; size0[i] = sz; size[i] = sz; alpha[i] = 1; grav[i] = g2; shape[i] = sq;
    },
    update(dt) {
      live = 0;
      for (let i = 0; i < cap; i += 1) {
        if (life[i] <= 0) { if (alpha[i] !== 0) { alpha[i] = 0; size[i] = 0; } continue; }
        life[i] -= dt;
        live += 1;
        const k = i * 3;
        vel[k + 1] += grav[i] * dt;
        const drag = 1 - Math.min(0.9, 1.4 * dt);
        vel[k] *= drag; vel[k + 2] *= drag;
        pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt;
        const u = Math.max(0, life[i] / maxLife[i]);
        alpha[i] = Math.min(1, u * 2.2);
        size[i] = size0[i] * (0.4 + 0.6 * Math.min(1, u * 1.6));
      }
      const a = geo.attributes;
      a.position.needsUpdate = true; a.aColor.needsUpdate = true; a.aSize.needsUpdate = true; a.aAlpha.needsUpdate = true;
      a.aShape.needsUpdate = true;
    },
    setScale(v) { material.uniforms.uScale.value = v; },
    clear() { life.fill(0); },
    dispose() { geo.dispose(); material.dispose(); points.removeFromParent(); },
  };
}
