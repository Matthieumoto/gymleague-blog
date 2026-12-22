// Objets partagés par toute l'image 3D, créés une seule fois : moteur, matières (pbr), modèles (assets), lots de dessin (batch), écrans
// allumés (screens), personnages (people3d), environnement photo. render.js y pose la salle, les machines et les gens.
// Ordre d'une image : les gens et les machines bougent, puis settle(), puis la rue et les ombres (room.live), puis render().
import * as THREE from 'three';
import { createPbr, qualityOf } from './pbr.js';
import { loadEnvironment, standInEnvironment } from './pbr-env.js';
import { createAssets } from './assets.js';
import { createBatch } from './batch.js';
import { createScreens } from './screens.js';
import { createPeople3d } from './people3d.js';
import { ENV_TURN, TONE } from './room-lights.js';

// Sans carte graphique, le navigateur calcule l'image lui-même, très lentement : qualité basse imposée, demi-définition, ni miroir ni
// reflet de la salle dans la vitrine.
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
const SOFT_SCALE = 0.5;
const LATE_BODY = 12;                 // s : un client dont le corps tarde reste invisible, puis une silhouette simple le remplace
const POLL_MS = 10; const COMPILE_MS = 15000;            // au-delà, la partie s'ouvre et les programmes se finissent au premier dessin
export function isSoftware(gl) { const info = gl.getExtension('WEBGL_debug_renderer_info'); return SOFTWARE.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '')); }

// Le calcul des bords lisses coûte très cher sans carte graphique : il faut le savoir avant de créer le moteur.
function probe() { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false; const soft = isSoftware(gl); gl.getExtension('WEBGL_lose_context')?.loseContext(); return soft; }

// Prépare les programmes de rendu : une fois pour l'écran, une fois pour les images intermédiaires (miroir, reflet de la vitrine). La cible
// n'est prise que le temps de les lancer : la partie, si elle tourne déjà, continue de se dessiner à l'écran. Attend qu'ils soient tous prêts.
export async function compileAll(renderer, scene, camera, { soft = false, lost = () => false, most = COMPILE_MS } = {}) {
  renderer.compile(scene, camera);
  if (!soft) { const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); const before = renderer.getRenderTarget(); renderer.setRenderTarget(target); try { renderer.compile(scene, camera); } finally { renderer.setRenderTarget(before); target.dispose(); } }
  const end = performance.now() + most; while (!lost() && performance.now() < end && renderer.info.programs.some((p) => !p.isReady())) await new Promise((ok) => { setTimeout(ok, POLL_MS); });
}

// canvas : toile du jeu ; quality : « bas », « moyen » ou « haut » ; onError(texte, erreur) : fichier manquant, signalé une fois par la page.
export function createStage(canvas, { quality = 'moyen', onError = () => {} } = {}) {
  const soft = probe(); const renderer = new THREE.WebGLRenderer({ canvas, antialias: !soft, powerPreference: 'high-performance' }); const levelOf = (id) => qualityOf(soft ? 'bas' : id); let asked = quality; let q = levelOf(quality);
  renderer.localClippingEnabled = true;                                                      // animation de fabrication
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;            // PCFSoftShadowMap n'existe plus dans three r187
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = TONE;
  renderer.info.autoReset = false;                                                           // ombres, miroir et salle comptés ensemble
  const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false; const world = new THREE.Group(); world.name = 'monde'; scene.add(world);
  const pbr = createPbr(renderer, { quality: q.id, onError }); const assets = createAssets(pbr, { onError }); const batch = createBatch(pbr); const screens = createScreens();
  // La finesse des personnages est choisie à l'ouverture : la changer redemanderait tous leurs fichiers.
  const people3d = createPeople3d({ assets, batch, renderer, quality: q.id === 'bas' ? 'bas' : 'moyen', anisotropy: 8, slow: LATE_BODY, onError });
  world.add(batch.group, people3d.shade.mesh); let environment = null;

  const compile = (camera) => compileAll(renderer, scene, camera, { soft, lost: () => lost });

  // Le système peut reprendre la carte graphique (veille, pilote relancé, trop de pages en 3D) : toutes les images calculées sont alors perdues.
  let lost = false; let told = () => {}; const onLost = () => { lost = true; told('lost'); }; const onBack = () => { lost = false; told('back'); };
  canvas.addEventListener('webglcontextlost', onLost); canvas.addEventListener('webglcontextrestored', onBack);      // après celles de Three.js, qui refait d'abord son moteur
  let turn = 0; const light = (next) => { const old = environment; environment = next; scene.environment = next.texture; scene.environmentRotation.y = ENV_TURN; old?.dispose(); };
  return {
    renderer, scene, world, pbr, assets, batch, screens, people3d, compile,
    soft,
    // Qualité demandée, puis qualité réellement appliquée (basse sans carte graphique).
    get quality() { return asked; }, get level() { return q.id; },
    async loadEnvironment() { turn += 1; const mine = turn; const next = await loadEnvironment(renderer, { onError }); if (mine === turn) light(next); else next.dispose(); },
    // Photo en retard : la petite pièce éclaire en attendant, puis lui cède la place.
    async standIn() { if (environment) return; const next = await standInEnvironment(renderer); if (environment) next.dispose(); else light(next); },
    // Carte graphique reprise ('lost') puis rendue ('back') : une seule écoute, celle de render.js.
    get lost() { return lost; }, onContext(f) { told = f; },
    // La photo a-t-elle pu être lue ? Sinon, le petit studio de repli éclaire la salle.
    get photo() { return Boolean(environment?.photo); },
    // Taille de la page en pixels CSS ; renvoie la taille réelle de l'image.
    resize(width, height) { renderer.setPixelRatio(Math.min(q.pixelRatio, window.devicePixelRatio || 1) * (soft ? SOFT_SCALE : 1)); renderer.setSize(width, height, false); return renderer.domElement; },
    // Les images déjà chargées sont remplacées quand les nouvelles sont prêtes : les matières gardent leur identité.
    setQuality(id) { asked = id; q = levelOf(id); return pbr.setQuality(q.id); },
    // Après les déplacements de l'image, avant le dessin.
    settle(dt, eye) { people3d.setEye(eye); people3d.settle(dt); screens.update(dt); scene.updateMatrixWorld(); batch.update(); },
    render(camera) { renderer.info.reset(); renderer.render(scene, camera); },
    // Octets de mémoire vidéo des textures (calcul, pas mesure).
    memory: () => ({ matieres: pbr.memory(), gens: people3d.memory(), ecrans: screens.memory }),
    async dispose() { canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onBack); environment?.dispose(); screens.dispose(); batch.dispose(); assets.dispose(); await people3d.dispose(); pbr.dispose(); renderer.dispose(); },
  };
}
