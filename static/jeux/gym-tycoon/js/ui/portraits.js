// Portraits et vignettes pris avec le moteur du jeu : mêmes modèles, mêmes corps, mêmes matières que dans la salle. La prise de vue se
// fait dans une image à part, avec autant de lampes que la salle : les programmes de rendu déjà prêts servent, rien n'est compilé, et aucun
// second moteur ne garde une deuxième copie des textures. Employé par thumbs.js, une image à la fois.
import * as THREE from 'three';
import { createBatch } from './batch.js';
import { bodyOfClient } from './people-look.js';

const FACE = Object.freeze({ fov: 14, eye: Object.freeze([-0.52, 0.16, -1.72]), look: Object.freeze([-0.02, 0.004, 0]), back: 0xdfe4e8 });      // m autour du milieu des yeux
const KEY = Object.freeze({ color: 0xfffaf3, power: 2.5, at: Object.freeze([-3, 6, -4.5]) }); const FILL = Object.freeze({ color: 0xffffff, power: 1.3, at: Object.freeze([5, 3, -2]) });
const AMBIENT = 0.95; const REACH = 2.4; const GAZE_STEPS = 24;

const FULL = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
// L'image du rendu est linéaire et prémultipliée : même tonalité que la salle (Neutral), puis sRGB, opacité rendue à part.
const DEVELOP = `uniform sampler2D map; varying vec2 vUv;
  vec3 neutre( vec3 c ) { const float start = 0.8 - 0.04; float x = min( c.r, min( c.g, c.b ) ); c -= x < 0.08 ? x - 6.25 * x * x : 0.04; float peak = max( c.r, max( c.g, c.b ) ); if ( peak < start ) return c;
    float d = 1.0 - start; float top = 1.0 - d * d / ( peak + d - start ); c *= top / peak; float g = 1.0 - 1.0 / ( 0.15 * ( peak - top ) + 1.0 ); return mix( c, vec3( top ), g ); }
  void main() { vec4 t = texture2D( map, vUv ); float a = clamp( t.a, 0.0, 1.0 ); vec3 c = neutre( max( t.rgb / max( a, 1e-4 ), 0.0 ) ); gl_FragColor = vec4( mix( 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, c * 12.92, lessThanEqual( c, vec3( 0.0031308 ) ) ), a ); }`;

// frame(model, id) : caméra qui cadre une machine (thumbs.js).
export function createPortraits(stage, { frame }) {
  const { renderer, scene, assets, pbr, people3d } = stage; let studio = null;

  // Autant de lampes, de chaque genre, que la salle : sinon toutes les matières seraient à recompiler.
  function open() {
    const s = new THREE.Scene(); s.environment = scene.environment; s.environmentIntensity = AMBIENT; s.environmentRotation.copy(scene.environmentRotation); const main = [];
    scene.traverse((o) => {
      if (!o.isLight) return; const l = new o.constructor(0xffffff); l.intensity = 0; l.castShadow = o.castShadow; s.add(l); if (l.target) s.add(l.target); if (!l.castShadow) return;
      l.shadow.mapSize.set(1024, 1024); Object.assign(l.shadow, { bias: -0.0006, normalBias: 0.015, radius: 5 }); Object.assign(l.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH }); main.push(l);
    });
    [KEY, FILL].forEach((k, i) => { const l = main[i]; if (!l) return; l.color.set(k.color); l.intensity = k.power; l.position.set(...k.at); });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.16 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; s.add(ground);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { map: { value: null } }, vertexShader: FULL, fragmentShader: DEVELOP, depthTest: false, depthWrite: false, blending: THREE.NoBlending })); const batch = createBatch(pbr); s.add(batch.group);
    return { s, ground, quad, sheet: new THREE.Scene().add(quad), flat: new THREE.Camera(), batch, lights: main };
  }

  async function develop(cam, size, back) {
    const { s, quad, sheet, flat } = studio; s.environment = scene.environment; const raw = new THREE.WebGLRenderTarget(size.w, size.h, { type: THREE.HalfFloatType, samples: 4 }); const out = new THREE.WebGLRenderTarget(size.w, size.h, { depthBuffer: false });
    const before = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.shadowMap.autoUpdate };
    try {
      renderer.shadowMap.autoUpdate = true; renderer.setClearColor(back ?? 0x000000, back === undefined ? 0 : 1); renderer.setRenderTarget(raw); renderer.clear(); renderer.render(s, cam); quad.material.uniforms.map.value = raw.texture; renderer.setRenderTarget(out); renderer.render(sheet, flat);
    } finally { renderer.setRenderTarget(before.target); renderer.setClearColor(before.color, before.alpha); renderer.shadowMap.autoUpdate = before.auto; }
    const px = new Uint8ClampedArray(size.w * size.h * 4); try { await renderer.readRenderTargetPixelsAsync(out, 0, 0, size.w, size.h, px); } finally { raw.dispose(); out.dispose(); }
    // La carte rend l'image du bas vers le haut.
    const image = new ImageData(size.w, size.h); const row = size.w * 4; for (let y = 0; y < size.h; y += 1) image.data.set(px.subarray((size.h - 1 - y) * row, (size.h - y) * row), y * row);
    const c = document.createElement('canvas'); c.width = size.w; c.height = size.h; c.getContext('2d').putImageData(image, 0, 0); return c;
  }

  async function machine(id, size, order) {
    if (!await assets.load(id)) return null; for (const more of { dumbbell_rack: ['dumbbell'], kettlebell_rack: ['kettlebell'] }[id] ?? []) await assets.load(more); if (order.cancelled) return null; const o = assets.create(id); if (id === 'dumbbell_rack') assets.stockRack(o); if (id === 'kettlebell_rack') assets.stockKettlebells(o);
    const { s, ground, batch } = studio; const cam = frame(o, id); ground.visible = true; s.add(o); batch.add(o); s.updateMatrixWorld(true); batch.update();
    try { return await develop(cam, size); } finally { batch.remove(o); batch.update(); s.remove(o); if (id === 'dumbbell_rack') assets.clearStock(o); }
  }
  async function face(id, name, size, order) {
    const m = people3d.createPerson(id, { name, model: bodyOfClient(id, name), shadow: false }); await m.userData.ready; const { person, glasses } = m.userData;
    if (!person || order.cancelled) { people3d.disposePerson(m); return null; }
    const { s, ground, batch } = studio; ground.visible = false; s.add(m); people3d.updatePerson(m, { x: 0, z: 0, heading: 0 }, 0); if (glasses) { glasses.object.visible = true; batch.add(glasses.object); }
    person.update(0); s.updateMatrixWorld(true); const { LEye, REye } = person.bones; const [eyes, v] = [new THREE.Vector3(), new THREE.Vector3()]; LEye.getWorldPosition(eyes).add(REye.getWorldPosition(v)).multiplyScalar(0.5);
    const cam = new THREE.PerspectiveCamera(FACE.fov, size.w / size.h, 0.1, 12); cam.position.copy(eyes).add(v.set(...FACE.eye)); cam.lookAt(eyes.add(v.set(...FACE.look))); cam.updateMatrixWorld();
    // Quelques images pour rien : le regard et la tête viennent vers l'objectif.
    person.lookAt(cam.position); for (let i = 0; i < GAZE_STEPS; i += 1) person.update(1 / 30); s.updateMatrixWorld(true); batch.update();
    try { return await develop(cam, size, FACE.back); } finally { if (glasses) { batch.remove(glasses.object); batch.update(); } people3d.disposePerson(m); }
  }

  return {
    // kind : 'face' ou 'machine' ; size : { w, h }. Renvoie un canevas, ou null si le modèle manque (l'appelant a son repli). order.cancelled :
    // l'appelant n'attend plus ; un fichier arrivé trop tard ne vient pas se mêler à la prise de vue suivante.
    async shoot(kind, id, name, size, order = {}) { studio ??= open(); return kind === 'face' ? face(id, name, size, order) : machine(id, size, order); },
    dispose() { if (!studio) return; const { ground, quad, batch, lights } = studio; batch.dispose(); for (const o of [ground, quad]) { o.geometry.dispose(); o.material.dispose(); } for (const l of lights) l.dispose(); studio = null; },
  };
}
