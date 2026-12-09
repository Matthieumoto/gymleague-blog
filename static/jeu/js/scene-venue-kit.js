// Petit kit réutilisable pour construire les lieux : matériaux, boîtes, instances, textures canvas, faisceaux.
import { THREE } from './three-setup.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 20);

export const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...o });
export const metal = (color, rough = 0.28, o = {}) => mat(color, { metalness: 1, roughness: rough, ...o });
function flag(mesh, o) {
  mesh.castShadow = o.cast ?? false; // seuls les objets proches du banc projettent une ombre (économie d'appels)
  mesh.receiveShadow = o.recv ?? true;
  return mesh;
}

// Boîte de taille (w,h,d) centrée en (x,y,z).
export function box(parent, w, h, d, m, x = 0, y = 0, z = 0, o = {}) {
  const mesh = flag(new THREE.Mesh(BOX, m), o);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// Cylindre vertical (axe y) ; rx, ry pour aplatir.
export function cyl(parent, r, h, m, x = 0, y = 0, z = 0, o = {}) {
  const mesh = flag(new THREE.Mesh(CYL, m), o);
  mesh.scale.set(r, h, r);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// Rectangle plat (texture non étirée), orienté par rotY.
export function panel(parent, w, h, m, x, y, z, rotY = 0, o = {}) {
  const mesh = flag(new THREE.Mesh(new THREE.PlaneGeometry(w, h), m), { cast: false, ...o });
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  parent.add(mesh);
  return mesh;
}


const _dummy = new THREE.Object3D();
// Une seule série d'instances (un appel de dessin). items : { p:[x,y,z], s:[sx,sy,sz], r:[rx,ry,rz] }.
export function instanced(parent, geo, material, items, o = {}) {
  const mesh = new THREE.InstancedMesh(geo, material, items.length);
  items.forEach((it, k) => {
    _dummy.position.set(...it.p);
    _dummy.rotation.set(...(it.r || [0, 0, 0]));
    _dummy.scale.set(...(it.s || [1, 1, 1]));
    _dummy.updateMatrix();
    mesh.setMatrixAt(k, _dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = o.cast ?? false;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
export const UNIT_BOX = BOX;
export const UNIT_CYL = CYL;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTex(w, h, draw, { repeat = null, srgb = true, filter = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (!filter) { t.magFilter = THREE.NearestFilter; }
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

let spriteTex = null;
export function softSprite() {
  if (spriteTex) return spriteTex;
  spriteTex = canvasTex(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,255,255,0.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  });
  return spriteTex;
}

// Faisceau lumineux visible (cône additif) de `from` vers `to`.
export function beam(parent, from, to, r0, r1, color, opacity = 0.12) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const len = a.distanceTo(b);
  const geo = new THREE.CylinderGeometry(r1, r0, len, 20, 1, true);
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vU; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); vU = uv.y; gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'varying vec3 vN; varying vec3 vV; varying float vU; uniform vec3 uColor; uniform float uOpacity; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(uColor, uOpacity*f*(1.0-0.75*vU)); \n#include <tonemapping_fragment>\n #include <colorspace_fragment>\n }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  Object.defineProperty(m, 'opacity', { get() { return m.uniforms.uOpacity.value; }, set(v) { m.uniforms.uOpacity.value = v; } });
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  mesh.renderOrder = 2;
  parent.add(mesh);
  return mesh;
}

// Coque de la pièce : sol, mur du fond (z = back), mur de gauche (x = left).
export function roomShell(parent, room, floorMat, wallMat, extra = {}) {
  const width = 16;
  const depth = 16;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(room.left + width / 2, 0, room.back + depth / 2);
  floor.receiveShadow = true;
  parent.add(floor);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(width, room.height), extra.backMat || wallMat);
  back.position.set(room.left + width / 2, room.height / 2, room.back);
  back.receiveShadow = true;
  parent.add(back);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(depth, room.height), extra.leftMat || wallMat);
  left.rotation.y = Math.PI / 2;
  left.position.set(room.left, room.height / 2, room.back + depth / 2);
  left.receiveShadow = true;
  parent.add(left);
  return { floor, back, left };
}

export function setTile(tex, w, h, tile) {
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(w / tile, h / tile);
  return tex;
}
