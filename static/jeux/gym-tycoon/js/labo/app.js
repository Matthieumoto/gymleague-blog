// Labo : assemble la salle réaliste et ses habitants, la version « avant », la visite et les mesures.
import * as THREE from 'three';
import { cameraEuler } from '../fp/controls.js';
import { createPbr, qualityOf } from '../ui/pbr.js';
import { loadEnvironment } from '../ui/pbr-env.js';
import { createAssets } from '../ui/assets.js';
import { MODELS } from '../ui/assets-data.js';
import { createBatch } from '../ui/batch.js';
import { createMirror } from '../ui/mirror.js';
import { createPlayerReflection } from '../ui/mirror-player.js';
import { createPeople3d } from '../ui/people3d.js';
import { createScreens } from '../ui/screens.js';
import { roomDaylight } from '../ui/street.js';
import { MACHINES, PLACES, ROOM } from './plan.js';
import { MACHINE_VIEWS, VIEWS, findView } from './views.js';
import { P } from './shapes.js';
import { buildShell } from './shell.js';
import { buildOutside } from './outside.js';
import { furnish } from './furnish.js';
import { buildSamples } from './samples.js';
import { buildLights, AMBIENT, ENV_TURN, TONE, TONES } from './lights.js';
import { buildBefore } from './before.js';
import { COUNTS } from './cast.js';
import { createCrowd } from './crowd.js';
import { createWalker } from './walker.js';
import { createHud } from './hud.js';

const NEAR = 0.05; const FAR = 90; const MB = 1024 * 1024; const REFLECT = 20;   // s : le reflet de la salle dans la vitre est repris de temps en temps

export async function start() {
  const query = new URLSearchParams(window.location.search); const canvas = document.getElementById('scene'); const problems = []; const number = (name, fallback) => { const v = Number(query.get(name) ?? fallback); return Number.isFinite(v) ? v : fallback; };
  const state = { quality: qualityOf(query.get('qualite') ?? 'haut').id, before: query.has('avant'), mirror: query.get('miroir') !== 'non', people: COUNTS.includes(number('clients', 13)) ? number('clients', 13) : 13, machine: -1, frozen: query.has('fige') };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
  document.body.classList.add('pret'); const onError = (text) => { problems.push(text); hud.say(problems.join(' ')); };
  const hud = createHud(document.getElementById('commandes'), { onView: goTo, onMachine: nextMachine, onCompare: compare, onQuality: setQuality, onHour: setHour, onPeople: setPeople, onMirror: () => { state.mirror = !state.mirror; mirror.setEnabled(state.mirror); hud.setMirror(state.mirror); } });
  hud.say('Chargement de la salle…');

  const pbr = createPbr(renderer, { quality: state.quality, onError }); const assets = createAssets(pbr, { onError });
  const [env] = await Promise.all([loadEnvironment(renderer, { onError }), assets.preload(Object.keys(MODELS))]);
  const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false; const after = new THREE.Group(); const lights = buildLights(state.quality); const batch = createBatch(pbr); const screens = createScreens();
  const room = furnish({ renderer, pbr, assets, batch, screens, quality: state.quality }); const shell = buildShell(pbr); const samples = buildSamples(pbr);
  const people = createPeople3d({ assets, batch, renderer, quality: query.get('gens') ?? (state.quality === 'bas' ? 'bas' : 'moyen'), anisotropy: 8, onError });
  const mirror = createMirror({ width: PLACES.mirror.w, height: PLACES.mirror.h, frame: pbr.get('acier-brosse'), quality: state.quality }); mirror.group.position.copy(P(PLACES.mirror.x, ROOM.d, PLACES.mirror.y));
  // Héros du miroir : ?forme=0 à 1, ?tenue=, ?coupe=.
  const figure = (k) => ({ ...Object.fromEntries(['forme', 'posture', 'ventre', 'epaules', 'bras', 'jambes', 'visage'].map((n) => [n, k])), palier: 0, tenue: query.get('tenue') ?? 'sweat', coupe: query.get('coupe') ?? 'origine' });
  const outside = buildOutside(renderer, { quality: state.quality, hour: number('heure', 17), onError }); const player = createPlayerReflection(renderer, { people3d: people, corps: figure(number('forme', 0)) });
  after.add(outside.group, shell.group, room.group, samples, mirror.group, player.group, people.shade.mesh, lights.group, batch.group); after.updateMatrixWorld(true); batch.add(shell.trims); batch.add(samples);
  const old = buildBefore(renderer); old.group.add(old.lights); scene.add(after, old.group);
  const camera = new THREE.PerspectiveCamera(70, 1, NEAR, FAR); camera.rotation.order = 'YXZ'; scene.add(camera);
  const walker = createWalker(canvas, findView(query.get('vue') ?? VIEWS[0].id), { onView: goTo, count: VIEWS.length }); const crowd = createCrowd({ scene: after, people, stations: room.stations, screens: room.screens });

  function goTo(i) { state.machine = -1; walker.goTo(VIEWS[i]); hud.setView(i); }
  function nextMachine(step = 1) { const n = MACHINES.length; state.machine = state.machine < 0 && step < 0 ? n - 1 : (state.machine + step + n) % n; walker.goTo(MACHINE_VIEWS[state.machine]); hud.setMachine(MACHINE_VIEWS[state.machine].label); }
  function compare(isBefore) {
    state.before = isBefore; after.visible = !isBefore; old.group.visible = isBefore; hud.setCompare(isBefore); const [tone, exposure] = TONES[query.get('ton')] ?? TONES[TONE];
    renderer.toneMapping = isBefore ? old.tone : tone; renderer.toneMappingExposure = isBefore ? old.exposure : exposure * number('expo', 1);
    scene.environment = isBefore ? old.environment : env.texture; scene.environmentIntensity = isBefore ? old.intensity : AMBIENT; scene.environmentRotation.y = isBefore ? 0 : number('tour', ENV_TURN); scene.background = isBefore ? old.background : null; lights.renew();
  }
  async function setQuality(id) { state.quality = id; hud.setQuality(id); mirror.setQuality(id); lights.setQuality(id); outside.street.setQuality(id); resize(); await pbr.setQuality(id); }
  async function setPeople(n) { state.people = n; hud.setPeople(n); await crowd.resize(n); outside.street.renewReflection(); }
  function resize() {
    const w = Math.max(1, canvas.parentElement.clientWidth); const h = Math.max(1, canvas.parentElement.clientHeight); renderer.setPixelRatio(Math.min(qualityOf(state.quality).pixelRatio, window.devicePixelRatio || 1)); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix(); mirror.resize(renderer.domElement.width, renderer.domElement.height);
  }
  function aim(p) { camera.position.copy(P(p.x, p.z, p.y)); const e = cameraEuler(p.yaw, p.pitch); camera.rotation.set(e.x, e.y, e.z, e.order); if (camera.fov !== p.fov) { camera.fov = p.fov; camera.updateProjectionMatrix(); } }
  // Heure du soir : la rue, le jour qui entre par la vitrine, le reflet de la salle dans la vitre et l'horloge suivent.
  function setHour(h) { outside.setHour(h); lights.setDaylight(roomDaylight(h)); outside.street.renewReflection(); room.setHour(h); hud.setHour(h); }

  // Reflet dans la vitrine : la salle est photographiée sans ses clients, qui sinon y resteraient figés entre deux prises.
  function emptyRoom() { const back = people.hide(); batch.update(); return () => { back(); batch.update(); }; }

  // Avance la vie de la salle de dt secondes. Ordre : les gens, puis les places de tous les objets, puis les lots de dessin.
  let shine = REFLECT;
  function live(dt, pose) {
    if (state.before) { old.update(dt); scene.updateMatrixWorld(); return; }
    people.setEye(camera.position); crowd.update(dt); player.update(pose, dt); people.settle(dt); screens.update(dt); shine -= dt; if (shine < 0) { shine = REFLECT; outside.street.renewReflection(); }
    scene.updateMatrixWorld(); batch.update(); outside.street.update(dt); lights.tick();
  }
  function draw() { renderer.info.reset(); renderer.render(scene, camera); }
  function step(dt) { const pose = walker.update(dt); aim(pose); live(dt, pose); }

  window.addEventListener('resize', resize); window.addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'KeyB') compare(!state.before); if (e.key.toLowerCase() === 'm') nextMachine(e.shiftKey ? -1 : 1); });
  resize(); compare(state.before); hud.setQuality(state.quality); hud.setMirror(state.mirror); mirror.setEnabled(state.mirror); hud.setPeople(state.people); hud.setView(VIEWS.findIndex((v) => v.id === (query.get('vue') ?? VIEWS[0].id))); aim(walker.pose);
  await Promise.all([pbr.ready(), outside.street.ready, setPeople(state.people), outside.street.setPeople(people.people)]);
  outside.street.setRoom({ scene, box: new THREE.Box3(P(0, ROOM.d, 0), P(ROOM.w, 0, ROOM.h)), eye: P(ROOM.w / 2, ROOM.d / 2, 1.5), prepare: emptyRoom }); setHour(outside.street.hour); step(0); step(1 / 60);
  await renderer.compileAsync(scene, camera);   // programmes prêts avant la première image : pas de blocage au premier regard
  hud.say(problems.join(' '));

  const memory = () => ({ matieres: pbr.memory(), gens: people.memory(), rue: outside.street.memory, reflet: mirror.memory, ombres: 2 * lights.sun.shadow.mapSize.x ** 2 * 4, sol: room.contactBytes, ecrans: screens.memory });
  let last = performance.now(); let frames = 0; let since = last;
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; if (!state.frozen) step(dt); draw(); frames += 1; if (now - since < 500) return;
    const { calls, triangles } = renderer.info.render; hud.setStats(`${Math.round((frames * 1000) / (now - since))} images/s · ${calls} appels · ${Math.round(triangles / 1000)} k triangles · textures ${Math.round(Object.values(memory()).reduce((a, b) => a + b, 0) / MB)} Mo`); frames = 0; since = now;
  });
  // Accès pour les captures et les mesures automatiques.
  window.labo = Object.freeze({ THREE, renderer, scene, camera, pbr, assets, batch, mirror, street: outside.street, lights, people, crowd, player, room, screens, problems, memory, setHour, setPeople, setQuality, compare, draw, aim, step, nextMachine,
    freeze: (on) => { state.frozen = Boolean(on); }, goTo: (id) => { const v = typeof id === 'string' ? findView(id) : id; walker.goTo(v); aim(v); camera.updateMatrixWorld(); }, setAmbient: (v) => { scene.environmentIntensity = v; } });
  document.documentElement.dataset.etat = 'pret';
}
