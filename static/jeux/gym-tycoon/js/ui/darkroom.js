// Développement d'une prise de vue : le rendu se fait dans une image à part, linéaire et en haute dynamique, puis reçoit la tonalité de la
// salle (Neutral) et le sRGB. L'état du moteur est rendu tel quel. Partagé par les portraits (portraits.js) et la photo de la salle (photo.js).
import * as THREE from 'three';

const FULL = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
// L'image du rendu est linéaire et prémultipliée : l'opacité est rendue à part.
const DEVELOP = `uniform sampler2D map; varying vec2 vUv;
  vec3 neutre( vec3 c ) { const float start = 0.8 - 0.04; float x = min( c.r, min( c.g, c.b ) ); c -= x < 0.08 ? x - 6.25 * x * x : 0.04; float peak = max( c.r, max( c.g, c.b ) ); if ( peak < start ) return c;
    float d = 1.0 - start; float top = 1.0 - d * d / ( peak + d - start ); c *= top / peak; float g = 1.0 - 1.0 / ( 0.15 * ( peak - top ) + 1.0 ); return mix( c, vec3( top ), g ); }
  void main() { vec4 t = texture2D( map, vUv ); float a = clamp( t.a, 0.0, 1.0 ); vec3 c = neutre( max( t.rgb / max( a, 1e-4 ), 0.0 ) ); gl_FragColor = vec4( mix( 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, c * 12.92, lessThanEqual( c, vec3( 0.0031308 ) ) ), a ); }`;

export function createDarkroom(renderer) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { map: { value: null } }, vertexShader: FULL, fragmentShader: DEVELOP, depthTest: false, depthWrite: false, blending: THREE.NoBlending })); const sheet = new THREE.Scene().add(quad); const flat = new THREE.Camera();
  return {
    // Dessine scene vue par cam dans une image de w × h pixels. back : couleur du fond (absente : transparent). shadows : ombres refaites pour
    // cette prise. Rend une ImageData à l'endroit.
    async shoot(scene, cam, { w, h }, { back, shadows = true } = {}) {
      const raw = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }); const out = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
      const before = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.shadowMap.autoUpdate };
      try {
        renderer.shadowMap.autoUpdate = shadows; renderer.setClearColor(back ?? 0x000000, back === undefined ? 0 : 1); renderer.setRenderTarget(raw); renderer.clear(); renderer.render(scene, cam); quad.material.uniforms.map.value = raw.texture; renderer.setRenderTarget(out); renderer.render(sheet, flat);
      } finally { renderer.setRenderTarget(before.target); renderer.setClearColor(before.color, before.alpha); renderer.shadowMap.autoUpdate = before.auto; }
      const px = new Uint8ClampedArray(w * h * 4); try { await renderer.readRenderTargetPixelsAsync(out, 0, 0, w, h, px); } finally { raw.dispose(); out.dispose(); }
      // La carte rend l'image du bas vers le haut.
      const image = new ImageData(w, h); const row = w * 4; for (let y = 0; y < h; y += 1) image.data.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row); return image;
    },
    dispose() { quad.geometry.dispose(); quad.material.dispose(); },
  };
}
