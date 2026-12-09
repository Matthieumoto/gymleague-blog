// Moteur : rendu WebGL, caméra 3/4, environnement de studio, éclairage principal, nettoyage mémoire.
import * as THREE from '../vendor/three/three.module.js';
import { CAM_DIR, CAM_DISTANCE, BASE_TARGET, computeFraming } from './scene-framing.js';

export { THREE };

const PIXEL_RATIO_MAX = 2;

// Renvoie null si WebGL est indisponible.
export function createRenderer() {
  try {
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping; // blancs qui restent blancs, couleurs fidèles
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PIXEL_RATIO_MAX));
    return renderer;
  } catch (err) {
    return null;
  }
}

// Caméra 3/4 côté proche, légèrement en hauteur. Le fov et la cible viennent de scene-framing.js
// (tout l'essentiel reste visible du ratio 1,2 à 2,6). `factor` = distance animée (1 = repos).
export function createCameraRig() {
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 80);
  const dir = new THREE.Vector3(...CAM_DIR);
  const state = { aspect: 16 / 9, factor: 1, target: new THREE.Vector3(...BASE_TARGET) };
  const place = () => {
    camera.position.copy(state.target).addScaledVector(dir, CAM_DISTANCE * state.factor);
    camera.lookAt(state.target);
    camera.updateMatrixWorld();
  };
  return {
    camera,
    setAspect(aspect) {
      state.aspect = aspect;
      const framing = computeFraming(aspect);
      camera.fov = framing.fov;
      camera.aspect = aspect;
      state.target.set(...framing.target);
      camera.updateProjectionMatrix();
      place();
    },
    setFactor(f) { if (f !== state.factor) { state.factor = f; place(); } },
    place,
  };
}

// Ciel de studio procédural → reflets des métaux (chrome, or) sans fichier HDR.
export function buildEnvironment(renderer) {
  const env = new THREE.Scene();
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#e9eaee'); grad.addColorStop(0.5, '#f4f4f6'); grad.addColorStop(0.55, '#8d8c8a'); grad.addColorStop(1, '#3b3a39');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  env.add(new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide })));
  const panel = (x, y, z, w, h, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 0.95), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
  };
  panel(8, 10, 8, 9, 5, 7); panel(-10, 5, 4, 4, 8, 4); panel(0, 4, -12, 12, 3, 3);
  const pm = new THREE.PMREMGenerator(renderer);
  const target = pm.fromScene(env, 0.03);
  pm.dispose();
  tex.dispose();
  env.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return target.texture;
}

// Lumière principale : seule source qui projette des ombres, cadrée serré autour du banc.
export function createKeyLight() {
  const light = new THREE.DirectionalLight('#fff6ea', 2.4);
  light.position.set(1.2, 4.6, 2.8);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  const cam = light.shadow.camera;
  cam.left = -2.4; cam.right = 2.4; cam.top = 2.4; cam.bottom = -2.4; cam.near = 1; cam.far = 12;
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.025;
  light.shadow.radius = 4;
  light.target.position.set(0, 0.4, -0.2);
  return light;
}

// Libère géométries, matériaux et textures d'un sous-arbre.
export function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    mats.forEach((m) => {
      Object.values(m).forEach((v) => { if (v && v.isTexture) v.dispose(); });
      m.dispose();
    });
  });
}
