// Ombre de contact : l'assombrissement du sol sous un objet, là où la lumière du plafond n'arrive pas. Sans elle, les machines
// flottent. L'objet est photographié une seule fois par-dessous, l'image est floutée puis posée au sol. Une petite texture et un
// appel de dessin par modèle ; la même texture sert à toutes ses copies.
import * as THREE from 'three';

const SIZE = 256;                    // pixels
export const MARGIN = 0.35;                 // m ajoutés autour de l'objet : place du flou
export const LIFT = 0.003;                  // m au-dessus du sol
// Deux passes : large et douce (volume), courte et marquée (pieds). height : m pris en compte ; blur : m ; dark : force.
export const PASSES = Object.freeze([Object.freeze({ height: 0.9, blur: 0.16, dark: 0.75 }), Object.freeze({ height: 0.12, blur: 0.022, dark: 0.85 })]);

// Objet posé sur un meuble : la passe courte seule, et une marge assez étroite pour ne pas dépasser du plateau.
export const TOP = Object.freeze({ margin: 0.05, blur: 0.016 });

export function depthMaterial(dark) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  m.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );', `gl_FragColor = vec4( vec3( 0.0 ), ( 1.0 - fragCoordZ ) * ${dark.toFixed(3)} );`); };
  m.customProgramCacheKey = () => `gl-contact-${dark}`;
  return m;
}
const FULL = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;
export const blurMaterial = () => new THREE.ShaderMaterial({ uniforms: { map: { value: null }, step: { value: new THREE.Vector2() } }, vertexShader: FULL, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  fragmentShader: `uniform sampler2D map; uniform vec2 step; varying vec2 vUv; void main() { float s = 0.0; float w = 0.0;
    for ( int i = -8; i <= 8; i ++ ) { float k = exp( - float( i * i ) / 24.0 ); s += texture2D( map, vUv + step * float( i ) ).a * k; w += k; } gl_FragColor = vec4( 0.0, 0.0, 0.0, s / w ); }` });
// Assemble deux ombres : 1 - (1 - a)(1 - b).
export const sumMaterial = () => new THREE.ShaderMaterial({ uniforms: { map: { value: null } }, vertexShader: FULL, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = vec4( 0.0, 0.0, 0.0, texture2D( map, vUv ).a ); }' });

// object : modèle posé sur le sol, hors de la scène. Renvoie { create(), dispose() } ; create() donne un plan à ajouter à l'objet.
// area : { box: Box3, size: pixels par mètre } pour une salle entière, toutes ses machines dans une seule image et un seul appel.
export function makeContact(renderer, object, { strength = 1, area = null } = {}) {
  const box = area?.box ?? new THREE.Box3().setFromObject(object); const margin = area ? 0 : MARGIN; const w = box.max.x - box.min.x + margin * 2; const d = box.max.z - box.min.z + margin * 2;
  const cx = (box.min.x + box.max.x) / 2; const cz = (box.min.z + box.max.z) / 2; const [pw, pd] = area ? [w, d].map((v) => Math.min(renderer.capabilities.maxTextureSize, Math.round(v * area.size))) : [SIZE, SIZE];
  const make = () => new THREE.WebGLRenderTarget(pw, pd, { generateMipmaps: false }); const [shot, half, out] = [make(), make(), make()];
  const scene = new THREE.Scene(); const parent = object.parent; scene.add(object);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); const quadScene = new THREE.Scene().add(quad); const quadCam = new THREE.Camera(); const blur = blurMaterial(); const sum = sumMaterial();
  const before = { target: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), color: renderer.getClearColor(new THREE.Color()), auto: renderer.shadowMap.autoUpdate, tone: renderer.toneMapping };
  renderer.setClearColor(0x000000, 0); renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping;
  const draw = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); };
  renderer.setRenderTarget(out); renderer.clear();
  for (const { height, blur: soft, dark } of PASSES) {
    // Vue de dessous, sol vers le haut : x vers la droite, profondeur vers le bas de l'image.
    const cam = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 0, height); cam.position.set(cx, 0, cz); cam.up.set(0, 0, 1); cam.lookAt(cx, 1, cz);
    const depth = depthMaterial(dark * strength); scene.overrideMaterial = depth; renderer.setRenderTarget(shot); renderer.clear(); renderer.render(scene, cam); depth.dispose();
    blur.uniforms.map.value = shot.texture; blur.uniforms.step.value.set(soft / w / 4, 0); draw(blur, half);
    blur.uniforms.map.value = half.texture; blur.uniforms.step.value.set(0, soft / d / 4); draw(blur, shot);
    const auto = renderer.autoClear; renderer.autoClear = false; sum.uniforms.map.value = shot.texture; draw(sum, out); renderer.autoClear = auto;
  }
  renderer.setRenderTarget(before.target); renderer.setClearColor(before.color, before.alpha); renderer.shadowMap.autoUpdate = before.auto; renderer.toneMapping = before.tone;
  scene.remove(object); if (parent) parent.add(object);
  for (const x of [shot, half, blur, sum, quad.geometry]) x.dispose();

  const geometry = new THREE.PlaneGeometry(w, d); geometry.rotateX(-Math.PI / 2); geometry.translate(cx, LIFT, cz);
  // L'image est prise par-dessous : sa profondeur est retournée.
  const uv = geometry.attributes.uv; for (let i = 0; i < uv.count; i += 1) uv.setY(i, 1 - uv.getY(i));
  const material = new THREE.MeshBasicMaterial({ name: 'ombre-contact', map: out.texture, transparent: true, depthWrite: false });
  return {
    memory: pw * pd * 4,
    create() { const o = new THREE.Mesh(geometry, material); o.name = 'ombre-contact'; o.renderOrder = 1; return o; },
    dispose() { geometry.dispose(); material.dispose(); out.dispose(); },
  };
}
