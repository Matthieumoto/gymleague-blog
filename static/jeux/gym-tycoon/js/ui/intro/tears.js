// Les larmes : une seule passe après l'image. L'image finie est recopiée dans une texture, ses versions réduites servent de flou, et deux ou trois
// coulées lentes la déforment. Le centre reste lisible. Le geste « Essuyer tes yeux » passe une manche sombre de gauche à droite : derrière elle,
// tout est net. Aucune seconde image de la salle, les bords lissés sont gardés. Force 0 : la passe n'existe pas.
import * as THREE from 'three';

const LEAST = 0.004;                 // en dessous, rien à voir : la passe est sautée
const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const FRAGMENT = `
  uniform sampler2D uImage; uniform float uTime; uniform float uForce; uniform float uWipe; varying vec2 vUv;
  float grain( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 24634.6345 ); }
  float cloud( vec2 p ) { vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( grain( i ), grain( i + vec2( 1.0, 0.0 ) ), f.x ), mix( grain( i + vec2( 0.0, 1.0 ) ), grain( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
  float water( vec2 p ) { return cloud( vec2( p.x * 5.0, p.y * 1.7 + uTime * 0.10 ) ) * 0.65 + cloud( vec2( p.x * 11.0 + 3.0, p.y * 3.1 + uTime * 0.16 ) ) * 0.35; }
  void main() {
    // L'eau s'amasse en bas et sur les bords, comme au bord des cils.
    vec2 q = vUv - vec2( 0.5, 0.56 ); float rim = smoothstep( 0.10, 0.62, length( q * vec2( 0.95, 1.15 ) ) + 0.22 * smoothstep( 0.0, -0.5, q.y ) );
    float sleeve = mix( -0.45, 1.45, uWipe ) + ( vUv.y - 0.5 ) * 0.30; float wet = uWipe > 0.0 ? smoothstep( sleeve - 0.05, sleeve + 0.16, vUv.x ) : 1.0; float k = uForce * wet * ( 0.22 + 0.78 * rim );
    vec2 e = vec2( 0.012, 0.0 ); float h = water( vUv ); vec2 bend = vec2( water( vUv + e.xy ) - h, water( vUv + e.yx ) - h ) / e.x; vec2 at = vUv + bend * 0.0065 * k; float soft = 3.6 * k * ( 0.55 + 0.45 * h );
    vec3 c = textureLod( uImage, at, soft ).rgb * 0.5 + 0.25 * ( textureLod( uImage, at + vec2( 0.0035, 0.002 ) * k, soft + 0.6 * k ).rgb + textureLod( uImage, at - vec2( 0.0025, 0.0035 ) * k, soft + 0.6 * k ).rgb );
    c *= 1.0 - 0.42 * uForce * wet * smoothstep( 0.35, 0.85, length( q ) );
    // La manche, trop près de l'œil pour être nette.
    float passing = uWipe > 0.0 && uWipe < 1.0 ? exp( -pow( ( vUv.x - sleeve ) / 0.17, 2.0 ) ) : 0.0; c *= 1.0 - 0.93 * passing;
    gl_FragColor = vec4( c, 1.0 );
  }`;

export function createTears(renderer) {
  let copy = null; const size = new THREE.Vector2(); const uniforms = { uImage: { value: null }, uTime: { value: 0 }, uForce: { value: 0 }, uWipe: { value: 0 } };
  const material = new THREE.ShaderMaterial({ name: 'larmes', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, depthTest: false, depthWrite: false, toneMapped: false }); const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material); quad.frustumCulled = false; const sheet = new THREE.Scene().add(quad); const flat = new THREE.Camera();
  // Three.js r187 réserve les versions réduites d'une image recopiée mais ne les calcule pas : à demander soi-même, sinon l'écran devient noir.
  function reduce() { const gl = renderer.getContext(); renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(copy).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); renderer.state.unbindTexture(); }
  function fit() {
    renderer.getDrawingBufferSize(size); if (copy && copy.image.width === size.x && copy.image.height === size.y) return; copy?.dispose(); copy = new THREE.FramebufferTexture(size.x, size.y); Object.assign(copy, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping }); uniforms.uImage.value = copy;
  }
  return {
    // Octets en mémoire vidéo (calcul).
    get bytes() { return copy ? Math.round((size.x * size.y * 4 * 4) / 3) : 0; },
    // Après stage.render. force : 0 à 1 ; wipe : part du geste faite ; time : s.
    draw({ force, wipe, time }) {
      if (!(force > LEAST) && !(wipe > 0 && wipe < 1)) return; fit(); Object.assign(uniforms.uTime, { value: time % 1000 }); uniforms.uForce.value = force; uniforms.uWipe.value = wipe;
      renderer.copyFramebufferToTexture(copy); reduce(); const auto = renderer.autoClear; renderer.autoClear = false; renderer.render(sheet, flat); renderer.autoClear = auto;
    },
    // Prépare le programme et la mémoire avant la première image.
    rehearse() { fit(); renderer.compile(sheet, flat); },
    // Fin de l'intro : la copie de l'écran est rendue à la carte graphique (11 Mo en 1080p).
    release() { copy?.dispose(); copy = null; uniforms.uImage.value = null; },
    dispose() { this.release(); material.dispose(); quad.geometry.dispose(); },
  };
}
