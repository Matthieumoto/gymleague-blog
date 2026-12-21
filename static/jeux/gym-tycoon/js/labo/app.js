// Labo matières : assemble la salle réaliste, la version « avant », la visite et les mesures.
import * as THREE from 'three';
import { cameraEuler } from '../fp/controls.js';
import { createPbr, qualityOf } from '../ui/pbr.js';
import { loadEnvironment } from '../ui/pbr-env.js';
import { createAssets } from '../ui/assets.js';
import { createMirror } from '../ui/mirror.js';
import { createPlayerReflection } from '../ui/mirror-player.js';
import { PLACES, ROOM, VIEWS, findView } from './plan.js';
import { P } from './shapes.js';
import { buildShell } from './shell.js';
import { buildOutside } from './outside.js';
import { buildObjects } from './objects.js';
import { buildSamples } from './samples.js';
import { buildLights, AMBIENT, ENV_TURN, TONE, TONES } from './lights.js';
import { buildBefore } from './before.js';
import { createWalker } from './walker.js';
import { createHud } from './hud.js';

const NEAR = 0.05; const FAR = 90; const MB = 1024 * 1024;

export async function start() {
  const query = new URLSearchParams(window.location.search); const canvas = document.getElementById('scene'); const problems = [];
  const state = { quality: qualityOf(query.get('qualite') ?? 'haut').id, before: query.has('avant'), mirror: query.get('miroir') !== 'non' };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
  document.body.classList.add('pret'); const hudRoot = document.getElementById('commandes');
  const onError = (text) => { problems.push(text); hud.say(problems.join(' ')); };
  const hud = createHud(hudRoot, { onView: goTo, onCompare: compare, onQuality: setQuality, onMirror: () => { state.mirror = !state.mirror; mirror.setEnabled(state.mirror); hud.setMirror(state.mirror); } });
  hud.say('Chargement des matières…');

  const pbr = createPbr(renderer, { quality: state.quality, onError }); const assets = createAssets(pbr, { onError });
  const [env] = await Promise.all([loadEnvironment(renderer, { onError }), assets.preload()]);
  const scene = new THREE.Scene(); const after = new THREE.Group(); const lights = buildLights(state.quality); const objects = buildObjects(pbr, assets, renderer);
  const mirror = createMirror({ width: PLACES.mirror.w, height: PLACES.mirror.h, frame: pbr.get('acier-brosse'), quality: state.quality }); mirror.group.position.copy(P(PLACES.mirror.x, ROOM.d, PLACES.mirror.y));
  const outside = buildOutside(pbr, renderer, { onError }); const player = createPlayerReflection(renderer); mirror.setViewer(player.group);
  after.add(outside.group, player.group, buildShell(pbr).group, objects.group, objects.machines, buildSamples(pbr), mirror.group, lights.group);
  const old = buildBefore(renderer); old.group.add(old.lights); scene.add(after, old.group);
  const camera = new THREE.PerspectiveCamera(70, 1, NEAR, FAR); camera.rotation.order = 'YXZ'; scene.add(camera);
  const walker = createWalker(canvas, findView(query.get('vue') ?? VIEWS[0].id), { onView: goTo });

  function goTo(i) { walker.goTo(VIEWS[i]); hud.setView(i); }
  function compare(isBefore) {
    state.before = isBefore; after.visible = !isBefore; old.group.visible = isBefore; hud.setCompare(isBefore);
    const [tone, exposure] = TONES[query.get('ton')] ?? TONES[TONE];
    renderer.toneMapping = isBefore ? old.tone : tone; renderer.toneMappingExposure = isBefore ? old.exposure : exposure * Number(query.get('expo') ?? 1);
    scene.environment = isBefore ? old.environment : env.texture; scene.environmentIntensity = isBefore ? old.intensity : AMBIENT; scene.environmentRotation.y = isBefore ? 0 : Number(query.get('tour') ?? ENV_TURN); scene.background = isBefore ? old.background : null;
  }
  async function setQuality(id) { state.quality = id; hud.setQuality(id); mirror.setQuality(id); lights.setQuality(id); resize(); await pbr.setQuality(id); }
  function resize() {
    const w = Math.max(1, canvas.parentElement.clientWidth); const h = Math.max(1, canvas.parentElement.clientHeight); renderer.setPixelRatio(Math.min(qualityOf(state.quality).pixelRatio, window.devicePixelRatio || 1)); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix(); mirror.resize(renderer.domElement.width, renderer.domElement.height);
  }
  function aim(p, dt = 1) { player.update(p, dt); camera.position.copy(P(p.x, p.z, p.y)); const e = cameraEuler(p.yaw, p.pitch); camera.rotation.set(e.x, e.y, e.z, e.order); if (camera.fov !== p.fov) { camera.fov = p.fov; camera.updateProjectionMatrix(); } }
  function draw() { renderer.info.reset(); renderer.render(scene, camera); }

  window.addEventListener('resize', resize); window.addEventListener('keydown', (e) => { if (e.code === 'KeyB' && !e.ctrlKey && !e.metaKey) compare(!state.before); });
  await Promise.all([pbr.ready(), outside.street.ready]); resize(); compare(state.before); hud.setQuality(state.quality); hud.setMirror(state.mirror); mirror.setEnabled(state.mirror); hud.setView(VIEWS.findIndex((v) => v.id === (query.get('vue') ?? VIEWS[0].id)));
  await renderer.compileAsync(scene, camera);   // programmes prêts avant la première image : pas de blocage au premier regard
  hud.say(problems.join(' '));

  let last = performance.now(); let frames = 0; let since = last;
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; aim(walker.update(dt), dt); draw(); frames += 1;
    if (now - since < 500) return;
    const { calls, triangles } = renderer.info.render; hud.setStats(`${Math.round((frames * 1000) / (now - since))} images/s · ${calls} appels · ${Math.round(triangles / 1000)} k triangles · textures ${Math.round((pbr.memory() + outside.street.memory) / MB)} Mo · reflet ${Math.round(mirror.memory / MB)} Mo`); frames = 0; since = now;
  });
  // Accès pour les captures et les mesures automatiques.
  window.labo = Object.freeze({ renderer, scene, camera, pbr, mirror, lights, assets, compare, setQuality, draw, aim, problems, goTo: (id) => { const v = findView(id); walker.goTo(v); aim(v); }, setAmbient: (v) => { scene.environmentIntensity = v; } });
  document.documentElement.dataset.etat = 'pret';
}
