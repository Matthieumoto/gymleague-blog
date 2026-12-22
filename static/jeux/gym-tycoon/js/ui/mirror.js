// Vrai miroir : la scène est rendue une seconde fois, vue de l'autre côté de la glace (addon Reflector de Three.js).
// Économies : aucun rendu si le miroir est hors champ, vu de dos ou trop loin ; seule la zone visible de la glace est dessinée ;
// définition réglable (0,5 = demi-résolution). Qualité basse : 40 % de la définition, une image sur deux.
// Miroir coupé : une image fixe de la salle, prise une seule fois devant la glace, sans second rendu ensuite.
// Couleurs : l'image du reflet reste linéaire et en haute dynamique, la tonalité et la conversion sRGB ne sont appliquées qu'une
// fois, à l'affichage de la glace.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { qualityOf } from './pbr-data.js';
import { screenRect } from './mirror-rect.js';

const MAX_SIDE = 1600;               // pixels : côté le plus long de l'image du reflet
const MAX_DISTANCE = 14;             // m : au-delà, le reflet n'est plus recalculé
const FRAME = 0.018;                 // m : largeur du profilé
const GLASS_FRONT = 0.012;           // m : la glace est posée 12 mm devant le mur
const FRAME_DEPTH = 0.016;
const OVERLAP = 0.0015;              // m : le profilé recouvre le bord de la glace, sans jour entre les deux
const CLIP_BIAS = 0.003;
const STILL = Object.freeze({ size: 256, ahead: 0.7, near: 0.05, far: 60 });   // image fixe : pixels par face, recul devant la glace (m)
export const VIEWER_LAYER = 1;       // couche vue seulement par la caméra du reflet : le joueur s'y voit, sans gêner sa propre vue

// Glace argentée : 92 % de réflexion, dominante vert-gris très légère, voile de poussière et traces de chiffon, liseré poli au bord.
const SHADER = {
  name: 'MiroirGymLeague',
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, size: { value: new THREE.Vector2(1, 1) }, veil: { value: 0.012 } },
  vertexShader: `
    uniform mat4 textureMatrix; varying vec4 vProj; varying vec2 vPos;
    void main() { vProj = textureMatrix * vec4( position, 1.0 ); vPos = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
  fragmentShader: `
    uniform vec3 color; uniform sampler2D tDiffuse; uniform vec2 size; uniform float veil; varying vec4 vProj; varying vec2 vPos;
    float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
    float noise( vec2 p ) { vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
      return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
    void main() {
      vec2 uv = vProj.xy / vProj.w; vec2 edge = size * 0.5 - abs( vPos ); float rim = 1.0 - smoothstep( 0.0, 0.012, min( edge.x, edge.y ) );
      uv += rim * 0.004 * sign( vPos ) * vec2( step( edge.x, edge.y ), step( edge.y, edge.x ) );
      vec3 seen = texture2D( tDiffuse, uv ).rgb * color;
      float wipe = noise( vPos * vec2( 3.1, 1.7 ) + noise( vPos * 5.0 ) ) * 0.7 + noise( vPos * vec2( 38.0, 9.0 ) ) * 0.3;
      float dust = veil * ( 0.5 + 1.5 * wipe ) + rim * 0.03;
      gl_FragColor = vec4( mix( seen, vec3( 0.62, 0.66, 0.67 ), dust ), 1.0 );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

// La glace regarde +z local, son centre est à l'origine du groupe. frame : matière du profilé (acier brossé de la bibliothèque).
// definition : { qualité: part de l'écran }, pour un miroir plus net que la table des qualités.
export function createMirror({ width, height, frame, quality = 'moyen', color = 0xf3f8f6, definition = {} } = {}) {
  const group = new THREE.Group(); group.name = 'miroir';
  const plane = new THREE.PlaneGeometry(width, height);
  const matte = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ name: 'miroir-coupe', color: 0xe4eae8, roughness: 0.04, metalness: 1 }));
  matte.position.z = GLASS_FRONT; group.add(matte);
  // Prise de vue unique, à la première image où la glace coupée est visible ; renewStill() la redemande (travaux, nouvelle machine).
  let still = null; let stale = true;
  matte.onBeforeRender = (renderer, scene) => {
    if (!stale) return; stale = false;
    still ??= new THREE.WebGLCubeRenderTarget(STILL.size, { type: THREE.HalfFloatType }); const eye = new THREE.CubeCamera(STILL.near, STILL.far, still);
    eye.position.set(0, 0, STILL.ahead).applyMatrix4(matte.matrixWorld); eye.updateMatrixWorld();
    const { autoUpdate } = renderer.shadowMap; const tone = renderer.toneMapping; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping; matte.visible = false; border.visible = false;
    eye.update(renderer, scene); renderer.shadowMap.autoUpdate = autoUpdate; renderer.toneMapping = tone; matte.visible = true; border.visible = true;
    matte.material.envMap = still.texture; matte.material.needsUpdate = true;
  };
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector3(x * width / 2, y * height / 2, 0));
  const border = new THREE.Group(); group.add(border);
  let glass = null; let q = qualityOf(quality); let screen = { width: 1280, height: 720 }; let renders = 0; let enabled = true; let turn = 0; let lastSeen = -Infinity;

  if (frame) {
    const bar = (w, h, x, y) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, FRAME_DEPTH), frame); o.position.set(x, y, FRAME_DEPTH / 2); o.castShadow = false; o.receiveShadow = true; border.add(o); };
    const [ox, oy] = [(width + FRAME) / 2 - OVERLAP, (height + FRAME) / 2 - OVERLAP]; const inner = height - 2 * OVERLAP;
    bar(width + (FRAME - OVERLAP) * 2, FRAME, 0, oy); bar(width + (FRAME - OVERLAP) * 2, FRAME, 0, -oy); bar(FRAME, inner, -ox, 0); bar(FRAME, inner, ox, 0);
  }

  function targetSize() {
    const k = Math.min(definition[q.id] ?? q.mirror, MAX_SIDE / Math.max(screen.width, screen.height));
    return [Math.max(64, Math.round(screen.width * k)), Math.max(64, Math.round(screen.height * k))];
  }

  // Rendu seulement si la glace est à l'écran, et seulement dans le rectangle qu'elle occupe.
  function guard(reflector) {
    const render = reflector.onBeforeRender; const world = new THREE.Vector3(); const eye = new THREE.Vector3(); const points = corners.map(() => new THREE.Vector4());
    reflector.onBeforeRender = function onBeforeRender(renderer, scene, camera) {
      points.forEach((p, i) => p.set(corners[i].x, corners[i].y, 0, 1).applyMatrix4(reflector.matrixWorld).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix));
      const rect = screenRect(points); const target = reflector.getRenderTarget();
      const far = world.setFromMatrixPosition(reflector.matrixWorld).distanceTo(eye.setFromMatrixPosition(camera.matrixWorld)) > MAX_DISTANCE;
      if (!rect || far) return;
      // Prise de vue en cube (reflet de la salle dans la vitrine) : le reflet est refait pour elle, puis pour le joueur dès sa prochaine image.
      const cube = camera.parent?.type === 'CubeCamera';
      // Reflet calculé une image sur n ; toujours recalculé s'il vient d'entrer dans le champ (l'ancienne image serait fausse).
      const now = renderer.info.render.frame; const fresh = now - lastSeen > q.mirrorEvery + 2; lastSeen = cube ? -Infinity : now; if (!cube) turn = fresh ? 0 : (turn + 1) % q.mirrorEvery;
      if (!cube && turn !== 0) return;
      const { layers } = reflector.getReflectionCamera(camera); layers.set(0); layers.enable(VIEWER_LAYER);      // les repères du jeu, sur leur couche, ne se reflètent pas
      // L'image du reflet est retournée de gauche à droite.
      const x0 = Math.floor((1 - rect.x1) * target.width); const y0 = Math.floor(rect.y0 * target.height);
      target.scissor.set(x0, y0, Math.ceil((1 - rect.x0) * target.width) - x0, Math.ceil(rect.y1 * target.height) - y0); target.scissorTest = true;
      // Le profilé n'est pas dans son propre reflet : son arête éclairée y ferait une ligne de points blancs.
      renders += 1; border.visible = false; render.call(reflector, renderer, scene, camera); border.visible = true;
    };
  }

  function drop() { if (!glass) return; group.remove(glass); glass.dispose(); glass = null; }
  // Glace réfléchissante, ou glace coupée selon le choix gardé dans enabled : son image de reflet est alors rendue à la carte.
  function build() {
    drop(); lastSeen = -Infinity; matte.visible = !enabled || q.mirror === 0; if (matte.visible) return;
    const [textureWidth, textureHeight] = targetSize();
    glass = new Reflector(plane, { textureWidth, textureHeight, clipBias: CLIP_BIAS, color, multisample: q.mirrorSamples, shader: SHADER });
    glass.material.uniforms.size.value.set(width, height); glass.position.z = GLASS_FRONT; glass.name = 'glace'; guard(glass); group.add(glass);
  }
  build();

  return {
    group,
    // Change la définition. Un miroir coupé le reste.
    setQuality(id) { const next = qualityOf(id); if (next === q) return; q = next; build(); },
    // Taille de l'image à l'écran, en pixels réels : à appeler à chaque changement de taille de la fenêtre.
    resize(w, h) { screen = { width: Math.max(1, w), height: Math.max(1, h) }; if (glass) glass.getRenderTarget().setSize(...targetSize()); lastSeen = -Infinity; },
    // Coupe le second rendu (réglage du joueur, écran de pause). Le choix survit aux changements de qualité.
    setEnabled(on) { if (enabled === Boolean(on)) return; enabled = Boolean(on); build(); },
    get enabled() { return enabled; },
    // Reprend l'image fixe du miroir coupé, à la prochaine image.
    renewStill() { stale = true; },
    // Rend un objet visible dans le reflet seulement : la silhouette du joueur (mirror-player.js).
    setViewer(object) { object.traverse((o) => o.layers.set(VIEWER_LAYER)); },
    get size() { return glass ? targetSize() : [0, 0]; },
    // Mémoire vidéo de l'image du reflet (calcul) : couleur en demi-flottants et profondeur, par échantillon, plus l'image résolue.
    get memory() { if (!glass) return 0; const [w, h] = targetSize(); return w * h * (8 + q.mirrorSamples * (8 + 4)); },
    get renders() { return renders; },
    dispose() { drop(); still?.dispose(); plane.dispose(); matte.material.dispose(); group.traverse((o) => { if (o.isMesh && o.geometry !== plane) o.geometry.dispose(); }); },
  };
}
