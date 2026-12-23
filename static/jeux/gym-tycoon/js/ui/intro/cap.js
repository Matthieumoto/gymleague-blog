// Le bonnet du joueur : maille grise à grosses côtes, un revers, couché à plat comme un bonnet vide, son ouverture vers l'avant (−x). Fait en code,
// 600 triangles au plus. La même pièce sert deux fois : dans la rue, éclairée par les lampadaires, et le lendemain, sur le paillasson de la
// salle (ui/story-props.js).
import * as THREE from 'three';
import { FINISH_GLSL, NIGHT_GLSL, lampUniform } from './night-light.js';

const TURNS = 24; const WOOL = 0x85888e; const WOOL_INSIDE = 0x868a91;      // même gris, sous les néons ; assez clair pour se voir sur le paillasson
// Du bout de la calotte vers l'ouverture : [place le long du bonnet, demi-largeur, épaisseur] en mètres. Les cinq derniers : le revers, en
// surépaisseur, puis l'intérieur.
const PROFILE = Object.freeze([[0.232, 0, 0.018], [0.226, 0.03, 0.03], [0.208, 0.067, 0.043], [0.176, 0.098, 0.053], [0.132, 0.114, 0.057], [0.086, 0.118, 0.055], [0.082, 0.127, 0.066], [0.044, 0.13, 0.066], [0.006, 0.128, 0.06], [0, 0.12, 0.05], [0.012, 0.112, 0.042], [0.07, 0.104, 0.034]]);
const RIBS = 58; const ROWS = 7;      // côtes autour, rangs de maille d'un bout à l'autre

// Côtes : deux par carreau, chacune faite de V empilés, séparées par un creux sombre. Rouge : clarté ; vert : hauteur, pour le relief.
function knit() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'); g.fillStyle = 'rgb(58,30,0)'; g.fillRect(0, 0, 64, 64); g.lineCap = 'round';
  for (let y = -16; y < 80; y += 16) for (const x of [16, 48]) for (const s of [-1, 1]) for (const [w, tone] of [[12, 'rgb(140,120,0)'], [7, 'rgb(205,200,0)'], [2.5, 'rgb(250,250,0)']]) { g.strokeStyle = tone; g.lineWidth = w; g.beginPath(); g.moveTo(x + s * 7, y); g.lineTo(x + s * 2, y + 12); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.repeat.set(RIBS / 2, ROWS); t.anisotropy = 8; return t;
}
// Un bonnet posé : le dessous est plat, le dessus garde deux ou trois plis mous, la calotte part un peu de travers.
export function capGeometry() {
  const at = []; const uv = []; const index = []; const n = PROFILE.length;
  PROFILE.forEach(([x, half, high], j) => { for (let i = 0; i <= TURNS; i += 1) {
    const a = (i / TURNS) * Math.PI * 2; const [c, s] = [Math.cos(a), Math.sin(a)]; const soft = j < 6 ? 1 : 0.35; const fold = soft * (0.009 * Math.sin(c * 5.2 + x * 26 + 0.6) + 0.006 * Math.sin(c * 11 - x * 40)); const up = s > 0 ? high * s ** 0.72 + fold * s : high * 0.04 * s;
    at.push(x + 0.006 * Math.sin(c * 4 + 1) * soft, Math.max(0.0015, up + 0.0015), half * c * (Math.abs(c) ** -0.12 || 0) + 0.05 * Math.max(0, x - 0.09) * (x > 0.09 ? 2.2 * (x - 0.09) / 0.14 : 0)); uv.push(i / TURNS, x / 0.232);
  } });
  for (let j = 0; j < n - 1; j += 1) for (let i = 0; i < TURNS; i += 1) { const a = j * (TURNS + 1) + i; const b = a + TURNS + 1; if (j > 0) index.push(a, a + 1, b); index.push(a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.translate(-0.11, 0, 0); g.computeVertexNormals();
  // La couture du tour : les deux bords partagent leur normale.
  const nrm = g.attributes.normal; for (let j = 0; j < n; j += 1) { const [a, b] = [j * (TURNS + 1), j * (TURNS + 1) + TURNS]; const v = new THREE.Vector3().fromBufferAttribute(nrm, a).add(new THREE.Vector3().fromBufferAttribute(nrm, b)).normalize(); nrm.setXYZ(a, v.x, v.y, v.z); nrm.setXYZ(b, v.x, v.y, v.z); }
  return g;
}

// Bonnet de la salle : la lumière des lampes. Renvoie { mesh, dispose }.
export function createIndoorCap() {
  const geometry = capGeometry(); const map = knit(); const material = new THREE.MeshStandardMaterial({ name: 'bonnet', color: WOOL_INSIDE, roughness: 0.95, metalness: 0, bumpMap: map, bumpScale: 1.6, side: THREE.DoubleSide });
  // Les creux de la maille sont plus sombres : la même image sert de clarté, lue dans son canal rouge.
  material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= 0.18 + 0.82 * texture2D( bumpMap, vBumpMapUv ).r;'); }; material.customProgramCacheKey = () => 'gl-bonnet';
  const mesh = new THREE.Mesh(geometry, material); mesh.name = 'bonnet'; mesh.castShadow = true; mesh.receiveShadow = true; return { mesh, dispose() { geometry.dispose(); material.dispose(); map.dispose(); mesh.removeFromParent(); } };
}

const VERTEX = 'uniform mat3 uTurn; uniform mat4 uPlace; varying vec2 vKnit; varying vec3 vAt; varying vec3 vNormal; void main() { vKnit = uv * vec2( REPEAT ); vAt = ( uPlace * vec4( position, 1.0 ) ).xyz; vNormal = uTurn * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
const FRAGMENT = `
  uniform sampler2D map; uniform vec3 uWool; varying vec2 vKnit; varying vec3 vAt; varying vec3 vNormal;
  ${NIGHT_GLSL}
  void main() {
    vec2 step2 = vec2( 1.0 / 64.0, 0.0 ); vec4 seen = texture2D( map, vKnit ); float up = texture2D( map, vKnit + step2.yx ).g; float side = texture2D( map, vKnit + step2.xy ).g; float near = 1.0 - smoothstep( 0.30, 0.95, fwidth( vKnit.x ) );
    vec3 v = normalize( uEye - vAt ); vec3 n = normalize( vNormal ); if ( dot( n, v ) < 0.0 ) n = -n; n = relief( n, vAt, vKnit, vec2( seen.g - side, seen.g - up ) * 2.6 * near );
    vec3 tint = uWool * mix( 0.62, 0.16 + 0.84 * seen.r, near ); gl_FragColor = vec4( guard( glass( haze( tint * night( n, v, vAt, 0.5, 1.0 ), vAt ) * uGain, vAt ) ), 1.0 );${FINISH_GLSL}
  }`;
// Bonnet de la rue. parts : ui/street.js. Renvoie { mesh, place(scène), dispose }.
export function createStreetCap({ track, shared, lamps, ground }) {
  const geometry = capGeometry(); const map = knit(); const wool = new THREE.Color(WOOL); const material = new THREE.ShaderMaterial({ name: 'bonnet-rue', vertexShader: VERTEX.replace('REPEAT', `${RIBS / 2}.0, ${ROWS}.0`), fragmentShader: FRAGMENT, side: THREE.DoubleSide, fog: false, lights: false, uniforms: { ...shared, uTurn: { value: new THREE.Matrix3() }, uPlace: { value: new THREE.Matrix4() }, map: { value: map }, uLampsAt: lampUniform(lamps), uWool: { value: new THREE.Vector3(wool.r, wool.g, wool.b) } } });
  const mesh = track(new THREE.Mesh(geometry, material)); mesh.name = 'bonnet-rue'; mesh.frustumCulled = false; mesh.visible = false; const FLAT = 0.16;
  // Contact au sol : une tache sombre, sans quoi il flotte.
  const spot = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ name: 'bonnet-sol', transparent: true, depthWrite: false, vertexShader: 'varying vec2 vSpot; void main() { vSpot = position.xz * 5.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'uniform float uDeep; varying vec2 vSpot; void main() { float r = 1.0 - min( 1.0, length( vSpot * vec2( 0.95, 1.0 ) ) ); gl_FragColor = vec4( 0.0, 0.0, 0.0, uDeep * r * r * ( 3.0 - 2.0 * r ) ); }', uniforms: { uDeep: { value: 0 } } })); spot.name = 'bonnet-sol'; spot.renderOrder = 2; spot.visible = false;
  return {
    mesh, spot,
    // cap : fp/intro.js sceneAt().cap. Écrasé, il s'étale.
    place(cap) { mesh.visible = cap.shown; const low = cap.shown ? Math.min(1, Math.max(0, 1 - cap.y / 0.5)) : 0; spot.visible = low > 0; spot.material.uniforms.uDeep.value = 0.85 * low; spot.position.set(cap.x - 6, ground + Math.min(0, cap.y - 0.02) + 0.008, -cap.z); if (!cap.shown) return; const wide = 1 + (1 - cap.flat) * FLAT; mesh.position.set(cap.x - 6, ground + cap.y - 0.02, -cap.z); mesh.rotation.set(0, -cap.spin, cap.tilt, 'YXZ'); mesh.scale.set(wide, cap.flat, wide); },
    dispose() { for (const o of [geometry, material, map, spot.geometry, spot.material]) o.dispose(); mesh.removeFromParent(); spot.removeFromParent(); },
  };
}
