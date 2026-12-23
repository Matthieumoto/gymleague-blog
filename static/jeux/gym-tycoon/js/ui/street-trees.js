// Platanes de la rue : formes de street-tree-shape.js, planche de street-tree-paint.js, matière de la rue (street-shader.js). Trois arbres devant la
// salle, deux au loin. Deux appels de dessin : les arbres, puis l'ombre au pied de ceux du trottoir. Le vent est dans le programme de rendu.
import * as THREE from 'three';
import { TREES, growTrees } from './street-tree-shape.js';
import { paintTrees, treeBytes } from './street-tree-paint.js';

const SHARE = Object.freeze({ bas: 0.6, moyen: 1, haut: 1 });      // part des rameaux dessinés
const SHADE = Object.freeze({ y: -0.004, x: 2.3, z0: 0.12, z1: 3.24 });      // m : ombre sur le trottoir, du mur de la salle à la bordure
const SHADE_VERTEX = 'attribute vec2 foot; varying vec2 vFoot; void main() { vFoot = foot; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
// Tache douce au pied du tronc, et ombre trouée de la couronne, plus légère le soir.
const SHADE_FRAGMENT = `uniform vec3 uSky; varying vec2 vFoot;
  float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float soft( vec2 p ) { vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1.0, 0.0 ) ), f.x ), mix( h2( i + vec2( 0.0, 1.0 ) ), h2( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
  void main() {
    float d = length( vFoot ); float foot = 0.5 * exp( - max( 0.0, d - 0.14 ) * 6.5 ); float leaves = soft( vFoot * 1.7 + 7.0 ) * 0.6 + soft( vFoot * 4.3 ) * 0.4; float crown = ( 1.0 - smoothstep( 0.5, 2.25, d ) ) * mix( 0.14, 0.3, smoothstep( 0.2, 0.75, leaves ) ) * clamp( uSky.g * 1.3, 0.35, 1.0 );
    gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 - ( 1.0 - foot ) * ( 1.0 - crown ) );
  }`;

function shadeGeometry() {
  const position = []; const foot = []; const index = []; const feet = TREES.filter((t) => t.grate);
  feet.forEach((t, k) => { for (const [x, z] of [[-SHADE.x, SHADE.z0], [SHADE.x, SHADE.z0], [SHADE.x, SHADE.z1], [-SHADE.x, SHADE.z1]]) { position.push(t.x + x, SHADE.y, z); foot.push(x, z - t.z); } index.push(...[0, 2, 1, 0, 3, 2].map((i) => i + k * 4)); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('foot', new THREE.Float32BufferAttribute(foot, 2)); g.setIndex(index); return g;
}

// make, track, cut : outils de street.js (matière aux réglages partagés, suivi de l'œil, options du feuillage) ; lamps : lanternes. Null sans canvas.
export function createTrees({ make, track, cut, lamps, quality, anisotropy }) {
  let level = quality; let sheet = paintTrees({ small: level === 'bas', anisotropy }); if (!sheet) return null;
  const { arrays, solid, total } = growTrees({ lamps }); const geometry = new THREE.BufferGeometry();
  for (const [name, [data, n]] of Object.entries(arrays)) if (name === 'index') geometry.setIndex(new THREE.BufferAttribute(data, 1)); else geometry.setAttribute(name, new THREE.BufferAttribute(data, n));
  const material = make('rue-arbres', cut.vertex, cut.fragment, { uCut: { value: sheet }, uUv: { value: 1 }, uFull: { value: new THREE.Vector4(1, 1, 1, 1) } }, cut.options);
  const trees = track(new THREE.Mesh(geometry, material)); trees.name = 'rue-arbres'; const shade = track(new THREE.Mesh(shadeGeometry(), make('rue-arbres-ombre', SHADE_VERTEX, SHADE_FRAGMENT, {}, { transparent: true, depthWrite: false }))); shade.name = 'rue-arbres-ombre'; shade.renderOrder = 1;
  const show = () => geometry.setDrawRange(0, solid + Math.floor((total - solid) / 12 * SHARE[level]) * 12); show();
  return {
    meshes: [shade, trees], materials: [material, shade.material], get memory() { return treeBytes(level === 'bas'); }, get triangles() { return geometry.drawRange.count / 3; },
    setQuality(q) { if (q === level) return; const small = q === 'bas'; if (small !== (level === 'bas')) { const old = sheet; sheet = paintTrees({ small, anisotropy }); material.uniforms.uCut.value = sheet; old.dispose(); } level = q; show(); },
    dispose() { sheet.dispose(); },
  };
}
