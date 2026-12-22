// Labo personnages : les personnages du jeu dans le coin de salle réaliste, avec sa lumière. Sert aux contrôles visuels.
// ?gens=id,id… personnages ; ?pose=nom mouvement ; ?temps=s instant figé ; ?cam=x,y,z,cx,cy,cz,champ caméra (repère Three).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ASSETS_BASE, createPbr, isKnown, qualityOf } from '../ui/pbr.js';
import { loadEnvironment } from '../ui/pbr-env.js';
import { createPeople } from '../ui/people-model.js';
import { CLIENTS, HERO } from '../ui/people-data.js';
import { MOVE_OF, syncMachine } from '../ui/people-machines.js';
import { P } from './shapes.js';
import { buildShell } from './shell.js';
import { buildLights, AMBIENT, ENV_TURN, TONE, TONES } from './lights.js';

const STEP = 1 / 60;
const ROW = 4.8;                      // m : largeur de la rangée de personnages

export async function start() {
  const query = new URLSearchParams(window.location.search); const canvas = document.getElementById('scene'); const problems = [];
  const onError = (text, error) => { problems.push(error ? `${text} (${error.message})` : text); };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
  document.body.classList.add('pret'); const pbr = createPbr(renderer, { quality: 'haut', onError }); const env = await loadEnvironment(renderer, { onError });
  const scene = new THREE.Scene(); const lights = buildLights('haut'); const shell = buildShell(pbr); scene.add(shell.group, lights.group); scene.background = new THREE.Color(0xaab4bd);
  scene.environment = env.texture; scene.environmentIntensity = AMBIENT; scene.environmentRotation.y = ENV_TURN; [renderer.toneMapping, renderer.toneMappingExposure] = TONES[TONE];
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 60); const people = createPeople({ onError, anisotropy: 8, quality: query.get('qualite') ?? 'haut' }); const cast = [];

  async function place(id, { x = 3, z = 2.6, yaw = 0, pose = null, look = {}, at = 0 } = {}) {
    const person = await people.create(id, look); person.group.position.copy(P(x, z)); person.group.rotation.y = yaw; scene.add(person.group); if (pose) person.play(pose, { fade: 0, at }); person.update(0); cast.push(person);
    return person;
  }
  // Machine du jeu, pour contrôler les contacts : pièces nommées accessibles, matières de la bibliothèque quand le nom est connu.
  const clothe = (root) => root.traverse((o) => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; if (isKnown(o.material.name)) o.material = pbr.get(o.material.name); });
  const loader = new GLTFLoader(); const machines = [];
  async function machine(name, { x = 3, z = 2.6, yaw = 0, user = null } = {}) {
    const { scene: g } = await loader.loadAsync(`${ASSETS_BASE}models/${name}.glb`); clothe(g); g.position.copy(P(x, z)); g.rotation.y = yaw; scene.add(g); machines.push({ group: g, user }); if (user) { const [px, py, pz, py2] = user.moves.place(MOVE_OF[name], user.sex); g.updateMatrixWorld(true); user.group.position.set(px, py, pz).applyMatrix4(g.matrixWorld); user.group.rotation.y = yaw + py2; user.play(MOVE_OF[name], { fade: 0 }); }
    return g;
  }
  function resize() { const w = Math.max(1, canvas.parentElement.clientWidth); const h = Math.max(1, canvas.parentElement.clientHeight); renderer.setPixelRatio(Math.min(qualityOf('haut').pixelRatio, window.devicePixelRatio || 1)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  function look([x, y, z], [cx, cy, cz], fov = 50) { camera.position.set(x, y, z); camera.lookAt(cx, cy, cz); camera.fov = fov; camera.updateProjectionMatrix(); }
  function sync() { for (const m of machines) if (m.user) syncMachine(m.user.move, m.group, m.user.part); }
  async function prop(name, person, side, at, { scale = 1 } = {}) { const { scene: g } = await loader.loadAsync(`${ASSETS_BASE}models/${name}.glb`); g.scale.setScalar(scale); clothe(g); return person.hold(side, g, at.map((v) => v * scale)); }
  function draw() { sync(); renderer.info.reset(); renderer.render(scene, camera); }
  function advance(seconds) { for (const p of cast) p.update(0, p.group.position.distanceTo(camera.position)); for (let t = 0; t < seconds; t += STEP) for (const p of cast) p.update(STEP, p.group.position.distanceTo(camera.position)); }
  function clear() { for (const p of cast.splice(0)) p.dispose(); for (const m of machines.splice(0)) m.group.removeFromParent(); }

  window.addEventListener('resize', resize); resize();
  const ids = (query.get('gens') ?? [...CLIENTS, HERO].join(',')).split(',').filter(Boolean); const width = ROW;
  await Promise.all(ids.map((id, i) => place(id, { x: 0.6 + (ids.length > 1 ? (width * i) / (ids.length - 1) : width / 2), z: 3.4, yaw: Math.PI, pose: query.get('pose') })));
  const cam = (query.get('cam') ?? '3,1.5,-0.4,3,0.95,-3.4,62').split(',').map(Number); look(cam.slice(0, 3), cam.slice(3, 6), cam[6]); await pbr.ready(); await renderer.compileAsync(scene, camera);
  let last = performance.now(); let live = !query.has('temps'); if (!live) advance(Number(query.get('temps')));
  renderer.setAnimationLoop((now) => { const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; if (live) for (const p of cast) p.update(dt, p.group.position.distanceTo(camera.position)); draw(); });
  window.gens = Object.freeze({ THREE, renderer, scene, camera, people, cast, lights, problems, place, machine, machines, prop, sync, ready: () => pbr.ready(), look, draw, advance, clear, freeze: (v) => { live = !v; } });
  document.documentElement.dataset.etat = 'pret';
}
