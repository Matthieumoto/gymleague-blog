// Rendu 3D de la salle : première personne (par défaut) et vue plan inclinée, orientable. Tout vient de l'état du jeu
// et du plan du local (Game.plan()) ; aucune règle ici. Moteur et objets partagés : stage.js. Coque de la salle, rue, miroir et
// lumières : room.js. Mobilier fixe : props.js. Machines : items.js. Clients : crowd.js. Fantôme de pose et grille : ghost.js.
// Avant la première image, attendre load() : fichiers, puis pose de tout ce que la partie contient, puis programmes de rendu.
import * as THREE from 'three';
import { BELL, footprint } from '../sim/geometry.js';
import { modelRot } from '../data/facing.js';
import { storedSpot, tillSpot } from '../fp/layout.js';
import { cameraEuler } from '../fp/controls.js';
import { buildMachine } from './machines.js';
import { buildRoom, mirrorGlass } from './room.js';
import { buildProps } from './props.js';
import { P } from './materials.js';
import { createGuideView } from './guideview.js';
import { CHASSIS, STORED_Y, STORED_SCALE } from './storedsheet.js';
import { createStage } from './stage.js';
import { atMost, loadStage } from './stage-load.js';
import { createFloorShade } from './floor-shade.js';
import { createItems } from './items.js';
import { createParcels } from './parcels.js';
import { createCrowd } from './crowd.js';
import { createCourier } from './courier.js';
import { createStaff } from './staff.js';
import { createGhost } from './ghost.js';
import { BASE, siteOf } from '../sim/terrain.js';
import { zoneColor } from '../sim/decor.js';
import { HERO } from './people-data.js';
import { bodyOfClient } from './people-look.js';
import { startFiles } from './assets-start.js';
import { createPlayerReflection } from './mirror-player.js';
import { START_LOOK, lookOf } from '../sim/body.js';
import { createStill } from './motion.js';
import { createFloorDust } from './dirt-floor.js';
import { createDirtView } from './dirtview.js';
import { createTool } from './tool.js';
import { createLiftBody } from './liftbody.js';
import { createGifts } from './gifts.js';
import { createStoryProps } from './story-props.js';
import { createScenery } from './intro/scenery.js';
import { phoneHour } from '../fp/evening.js';

const DOOR_SENSOR = 2.2;             // m : la porte automatique s'ouvre quand quelqu'un s'en approche
const FP_NEAR = 0.05;
const SIGNS_LAYER = 2;               // repères du jeu (chevrons, colonne) : vus par le joueur, pas dans le miroir
const STUDIO_GAIN = 0.35;            // environnement de repli : plus lumineux que la photo
const MAX_LATE = 0.25;               // s : une image plus longue compte pour cela, comme dans Game.advance
const WAIT = Object.freeze({ photo: 3, again: 10, hero: 2, present: 6, stroll: 30 });      // s : patience pour la lumière de secours, la photo relue, le héros, les clients présents ; passants appelés au plus tard

// options : { quality, onError } (stage.js) ; intro : la partie est vierge, le décor de l'intro se prépare avec le reste (ui/intro/).
export function createRenderer(canvas, plan, { quality, onError, intro = false } = {}) {
  const ROOM = plan.room; const DOOR = plan.door; const glass = mirrorGlass(plan);
  const stage = createStage(canvas, { quality, onError }); const { renderer, scene, world } = stage;
  const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 120);
  const still = createStill(); const dust = createFloorDust(plan, { still }); const room = buildRoom(world, plan, { renderer, scene, pbr: stage.pbr, batch: stage.batch, quality: stage.level, reflections: !stage.soft, onError, still, dust });
  const player = createPlayerReflection(renderer, { people3d: stage.people3d, glass, pbr: stage.pbr }); world.add(player.group);     // le héros, visible dans le miroir seulement
  const guide = createGuideView(world, { layer: SIGNS_LAYER });   // chevrons au sol et colonne de l'objectif (ui/guidectl.js)
  const fpCam = new THREE.PerspectiveCamera(75, 1, FP_NEAR, 140); fpCam.rotation.order = 'YXZ'; for (const c of [fpCam, cam]) c.layers.enable(SIGNS_LAYER);
  let active = 'fp';

  // Posés par load(), une fois leurs fichiers reçus : mobilier, machines, clients, fantôme de pose, ombres de contact.
  let props = null; let story = null; let items = null; let parcels = null; let courier = null; let staff = null; let hand = null; let dirt = null; let tool = null; let lift = null; let gifts = null; let crowd = null; let ghost = null; let floor = null; let motion = new Map(); let blend = 0; let asked = null; let realBench = false;
  // Châssis rangé au chariot de la réserve : le banc seulement, les autres objets rangés ne se voient pas.
  const storedAt = (it) => { if (it.def !== 'bench') return null; const at = storedSpot(); return realBench ? { x: at.x, z: at.z + CHASSIS.z, y: STORED_Y, rot: 0, scale: CHASSIS.scale } : { x: at.x, z: at.z, y: STORED_Y, rot: 0, scale: STORED_SCALE }; };
  // Copie d'une machine pour le fantôme, dans le sens où elle sera posée : avec ses charges, ou en formes simples si son fichier n'est pas là.
  const facing = (object, def) => { object.rotation.y = (modelRot({ def, rot: 0 }) * Math.PI) / 2; return object; };
  function modelOf(def) { const object = stage.assets.create(def); items.want(def); if (!object) return { object: facing(buildMachine(def), def), real: false }; if (def === 'dumbbell_rack') stage.assets.stockRack(object); if (def === 'kettlebell_rack') stage.assets.stockKettlebells(object); return { object: facing(object, def), real: true }; }
  function fit() { realBench = stage.assets.has('bench'); props = buildProps(world, plan, { stage, floor, realBench, still, onCue: () => cue('drawer', tillSpot(plan)) }); for (const [wallId, objs] of Object.entries(props.mounts)) room.addDeco(wallId, objs); }
  function furnish() {
    floor = createFloorShade(renderer); world.add(floor.mesh); fit();
    dirt = createDirtView(world, plan, { stage, camera: fpCam, dust, coverMirror: room.coverMirror, still, onChange: () => room.renewReflection() }); tool = createTool(world, { stage, layer: SIGNS_LAYER, still });
    story = createStoryProps(world, { stage, room }); items = createItems(world, { stage, floor, plan, storedAt, dirtOf: dirt.itemDirt, onChange: () => room.renewReflection() }); items.setFixed(props.floor()); gifts = createGifts(world, plan, { stage, room, still }); lift = createLiftBody({ player, items, layer: SIGNS_LAYER, still, late: () => stage.people3d?.people.loadLate?.() }); parcels = createParcels(world, { stage }); courier = createCourier(world, { stage, room, onError }); staff = createStaff(world, stage); crowd = createCrowd(world, plan, { stage, items, layer: SIGNS_LAYER, onEnter: (...o) => welcome(...o) }); ghost = createGhost(world, { room: ROOM, layer: SIGNS_LAYER, hasModel: stage.assets.has, modelOf });
    const engraved = stage.assets.sample(); engraved.visible = false; world.add(engraved);      // chiffres des haltères : leur matière est prête avant le premier râtelier
    setView(active);
  }

  // Machine ou carton en main : l'original s'efface le temps de la pose ; annulée, il reparaît à sa place. p : { itemId } ou { uid }, ou null.
  function carry(p) { const show = (on) => { const g = hand?.itemId ? items?.station(hand.itemId)?.group : null; if (g) g.visible = on; }; show(true); hand = p; show(false); items?.hold(p?.itemId ?? null); parcels?.hold(p?.uid ?? null); }

  // Fichiers arrivés après l'ouverture : la photo reprend sa place d'éclairage, un coin en formes simples devient réaliste.
  function catchUp(kind) {
    if (kind === 'env') room.lights.setAmbient(stage.photo ? 1 : STUDIO_GAIN);
    if (kind === 'model' && props.stale) { for (const [wallId, objs] of Object.entries(props.mounts)) room.dropDeco(wallId, objs); props.dispose(); fit(); items.setFixed(props.floor()); setView(active); }
    room.renewReflection(); stage.compile(fpCam);
  }

  // Vue plan : caméra orientable (Q/E tournent de 45°, la molette zoome), lissée.
  const view = { yaw: 0, yawT: 0, zoom: 0.9, zoomT: 0.9, aspect: 1.5 };
  const center = P(ROOM.w / 2, ROOM.d / 2 - 0.3); let site = BASE; let lots = 'base';
  // Parcelle achetée ou mur posé : décor, grille et côtés des machines suivent.
  function follow(next, murs = []) {
    if (next === site) return; site = next; items?.setSite(site); const now = site.lots.map((l) => l.id).join();
    if (now !== lots) { lots = now; center.copy(P(site.w / 2, site.d / 2 - 0.3)); room.setSite(site); ghost?.setSite(site); setView(active); room.renewReflection(); }
    room.setWalls(site, murs);
  }
  function placeCamera() {
    const base = Math.max(15.5, 15.5 * (1.5 / Math.min(1.5, view.aspect))); const dist = base * view.zoom * Math.max(site.w / ROOM.w, site.d / ROOM.d);
    const back = 2.2 + dist * 0.5 + site.d / 2 - 0.3; // recul horizontal depuis le centre
    cam.position.set(center.x + Math.sin(view.yaw) * back, dist * 0.78, center.z + Math.cos(view.yaw) * back);
    cam.lookAt(center); cam.updateProjectionMatrix();
  }
  function rotate(step) { view.yawT += step * Math.PI / 4; }
  function zoom(f) { view.zoomT = Math.min(1.25, Math.max(0.45, view.zoomT * f)); }
  // Première personne : œil du joueur (position hors sauvegarde, fournie par l'interface).
  const eyeAt = { x: plan.spawn.x, y: plan.player.eyeHeight, z: plan.spawn.z, yaw: plan.spawn.yaw ?? 0 };
  function setFp({ x, z, y, yaw, pitch, fov }) {
    Object.assign(eyeAt, { x, y, z, yaw }); fpCam.position.copy(P(x, z, y)); const e = cameraEuler(yaw, pitch); fpCam.rotation.set(e.x, e.y, e.z, e.order);
    if (fpCam.fov !== fov) { fpCam.fov = fov; fpCam.updateProjectionMatrix(); }
  }
  function setView(v) { active = v; for (const o of [room, props, story, gifts, items, dirt, tool]) o?.setView(v); player.person.visible = v !== 'plan'; }
  const camera = () => (active === 'plan' ? cam : fpCam);

  const ray = new THREE.Raycaster(); const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); const hit = new THREE.Vector3();
  function aimRay(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), cam);
  }
  function floorPoint(clientX, clientY) {
    aimRay(clientX, clientY);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return { x: hit.x, z: -hit.z };
  }
  // Rayon de la souris dans le repère du jeu : le clic vise des capsules et des boîtes, jamais les corps articulés (fp/pick.js).
  function gameRay(clientX, clientY) { aimRay(clientX, clientY); const { origin: o, direction: d } = ray.ray; return [{ x: o.x, y: o.y, z: -o.z }, { x: d.x, y: d.y, z: -d.z }]; }
  // Clic sur un client (vue plan) : on renvoie son identifiant de visite. Survol d'une machine : son identifiant.
  const pick = (clientX, clientY) => crowd?.pick(...gameRay(clientX, clientY)) ?? null;
  function pickItem(clientX, clientY) { const id = items?.pick(...gameRay(clientX, clientY)) ?? null; return id ? { id } : null; }
  const tmp = new THREE.Vector3();
  function screenOf(x, z, y = 0.8) {
    tmp.copy(P(x, z, y)).project(camera()); const r = canvas.getBoundingClientRect();
    return { x: (tmp.x * 0.5 + 0.5) * r.width, y: (-tmp.y * 0.5 + 0.5) * r.height, visible: tmp.z < 1 && tmp.z > -1 };
  }
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect(); const w = Math.max(320, r.width); const h = Math.max(260, r.height);
    const image = stage.resize(w, h); room.resize(image.width, image.height); cam.aspect = w / h; fpCam.aspect = w / h; fpCam.updateProjectionMatrix(); view.aspect = cam.aspect; placeCamera();
  }

  const scenery = createScenery({ stage, room, camera: fpCam, pose: ({ x, y, z, yaw, pitch }) => setFp({ x, y, z, yaw, pitch, fov: fpCam.fov }), hand: () => tool, shade: (two) => dirt?.glass.shade(two), empty: emptyRoom });
  // Porte automatique : quelqu'un s'approche (positions affichées) → elle s'ouvre.
  const doorCx = (DOOR.x0 + DOOR.x1) / 2;
  let last = performance.now(); let current = null; let rush = 1; let ready = false; let opened = 0; let settled = false; let strolling = false; let watchCard = () => {}; let welcome = () => {}; let cue = () => {};
  function draw() {
    if (!ready || stage.lost) return;               // avant la fin de load(), une image compilerait tout d'un coup et bloquerait la page
    const now = performance.now(); const late = (now - last) / 1000; const dt = Math.min(0.1, late); last = now;
    view.yaw += (view.yawT - view.yaw) * (1 - Math.exp(-dt * 8)); view.zoom += (view.zoomT - view.zoom) * (1 - Math.exp(-dt * 8)); placeCamera();
    room.planWalls(view.yaw, dt); stroll(now);
    advance(dt, Math.min(MAX_LATE, late)); picture();
  }
  function picture() { scenery.before(); tool.night(room.night ? 1 - Math.max(0, room.power) : 0, renderer.toneMappingExposure); stage.render(camera()); scenery.after(); }
  // Le corps du héros a changé (une série, une tenue) : miroir, bras et ombre suivent. L'état garde un nouvel objet à chaque changement.
  let figure;
  function dressHero({ body }) { if (body === figure) return; figure = body; const look = body ? lookOf(body) : START_LOOK; player.wear(look); tool.wear(look); }
  // Une image sans la dessiner : machines, gens, salle, mobilier, puis places de tous les objets, puis rue et ombres.
  // walked : même durée que celle donnée à la simulation, pour que les corps ne prennent pas de retard sur un ordinateur lent.
  function advance(dt, walked = dt) {
    if (current) {
      dressHero(current); dirt.sync(current, dt, { hour: room.sky ?? undefined }); tool.update(dt, { camera: fpCam }); items.sync(current, dt); crowd.update(current, walked * rush, { poses: motion, k: blend, asked, kept: lift.itemId }); courier.update(walked); staff.update(current, dt, walked * rush); if (lift.borrowed) items.lend(lift.borrowed.id, lift.borrowed.taken);
      renderer.setClearColor(room.update(current, dt, { doorOpen: crowd.near(doorCx, 0, DOOR_SENSOR) || courier.near(doorCx, 0, DOOR_SENSOR) })); stage.screens.setPower(room.power);
      props.update(current, dt, fpCam, { hour: room.clock, phone: phoneHour(current), shutter: room.shutter.open, hello: crowd.badged, dry: room.abandoned }); story.update(current, dt); gifts.update(current, dt);
    }
    // Pendant une série, le corps du miroir est sur la machine, et la caméra dans ses yeux.
    const seen = lift?.update(dt); if (seen) { if (active !== 'plan') setFp({ ...seen, fov: fpCam.fov }); } else if (active !== 'plan') player.update(eyeAt, dt, tool?.pose ?? null);
    stage.settle(walked, camera().position); room.live(dt);
  }
  // Vrais passants : jamais la nuit de l'intro, la rue est vide ; ensuite, appelés au premier regard vers la rue, ou après un moment, une fois les clients présents arrivés. En qualité basse, jamais ;
  // si le joueur la monte en cours de partie, ils viennent alors.
  function stroll(now) {
    if (strolling || !settled || room.night || stage.level === 'bas' || active === 'plan' || !room.outside || !(room.facesStreet(eyeAt.yaw) || now - opened > WAIT.stroll * 1000)) return;
    strolling = true; room.street.setPeople(stage.people3d.people, () => stage.compile(fpCam));
  }
  // Carte graphique rendue par le système : toutes les images calculées sont refaites avant de reprendre.
  async function revive() {
    ready = false; await atMost(stage.loadEnvironment(), WAIT.again); room.lights.setAmbient(stage.photo ? 1 : STUDIO_GAIN); floor.renew(stage.assets.create); room.renew(); await stage.compile(fpCam); if (stage.lost) return;
    ready = true; last = performance.now(); watchCard('back');
  }
  let hurt = false;                  // perdue puis rendue pendant l'écran de chargement
  stage.onContext((what) => { if (!opened) { hurt = what === 'back'; return; } if (what === 'lost') watchCard('lost'); else revive(); });
  // Reflet de la salle dans la vitrine : elle est photographiée sans ses clients, qui sinon y resteraient figés.
  function emptyRoom() { const back = stage.people3d.hide(); stage.batch.update(); return () => { back(); stage.batch.update(); }; }
  // Fichiers reçus : tout est posé, puis les programmes de rendu sont préparés, y compris ceux d'un client et du fantôme. Rien n'est à
  // compiler ensuite. Le héros, chargé pour le miroir, sert de modèle : aucun corps de plus avant l'ouverture. Aucune attente n'est sans fin.
  async function prepare(state) {
    if (!stage.photo) { await atMost(stage.standIn(), WAIT.photo); room.lights.setAmbient(stage.photo ? 1 : STUDIO_GAIN); } furnish(); story.prepare(); if (intro) await scenery.prepare(); await dirt.prepare(state); await tool.prepare(); await atMost(lift.prepare(), WAIT.hero); api.sync(state); room.watch(emptyRoom); advance(0);
    await stage.people3d.warm({ scene, camera: fpCam, client: { model: HERO }, compile: stage.compile, patience: WAIT.hero }); await stage.compile(fpCam); advance(0); stage.render(fpCam); dirt.rehearse(stage.render); tool.stow(); if (intro) { scenery.rehearse(redraw); setFp(home); advance(0); }
  }
  // Une image entière hors de la boucle, pendant qu'un noir ou l'écran de chargement couvre la page.
  function redraw() { advance(0.05); picture(); }
  let present = Promise.resolve(); const home = Object.freeze({ x: plan.spawn.x, z: plan.spawn.z, yaw: plan.spawn.yaw ?? 0, y: plan.player.eyeHeight, pitch: 0, fov: fpCam.fov });
  // Attend les fichiers de la partie, pose ses machines, prépare les programmes de rendu. progress(0 à 1).
  async function load(state, progress) {
    resize(); setFp(home); if (intro) scenery.fetch();
    const complete = await loadStage({ stage, state, street: room.ready, prepare: () => prepare(state), late: catchUp }, progress);
    ready = true; opened = performance.now(); last = opened; room.opened(() => stage.compile(fpCam)); if (hurt) revive();
    // Les clients présents d'abord ; les visages et les passants attendent leur arrivée, ou quelques secondes.
    present = atMost(stage.people3d.preload(startFiles(state).after.map((c) => ({ ...c, model: bodyOfClient(c.personId, c.name) }))), WAIT.present).then(() => { settled = true; });
    return complete;
  }
  async function setQuality(id) {
    if (id === stage.quality) return; const done = stage.setQuality(id); room.setQuality(stage.level); resize(); await done; room.renewReflection();
  }
  const api = {
    load, setQuality, stage, room, dust, glass, get dirt() { return dirt; }, get tool() { return tool; }, get lift() { return lift; }, get gifts() { return gifts; },
    get quality() { return stage.quality; },
    // Promesse : les clients présents à l'ouverture sont là, le reste peut se charger. onCard(f) : f('lost') carte graphique reprise, f('back') rendue.
    get present() { return present; }, onCard(f) { watchCard = f; },
    // onEnter(f) : f(personne, prénom) quand le corps d'un client est chargé et posé.
    onEnter(f) { welcome = f; },
    // onCue(f) : f(nom, lieu, façon) pour un bruit que le rendu fait naître : « drawer », « van », « van_door », « parcel » (fp/audio.js SOUNDS).
    onCue(f) { cue = f; }, cue: (...o) => cue(...o), get courier() { return courier; }, get staff() { return staff; },
    // opts.poses / opts.k : Game.visitorPoses() et Game.interpolation(), pour des clients qui glissent entre deux pas ;
    // opts.answering : client à qui le joueur répond (cercle ouvert), son « ! » s'efface.
    // opts.parcels : Game.parcels(), les cartons de la réserve ; opts.haste : allure du temps, les clients vivent aussi vite que lui (pas et gestes accordés).
    sync(state, { poses = [], k = 0, answering = null, parcels: stock = null, haste = 1 } = {}) { follow(siteOf(state), state.terrain?.murs); asked = answering; rush = haste; if (stock) parcels?.sync(stock); room.paintSign(state.paint.name || state.clubName, state.paint.color); room.paintPans({ murs: zoneColor(state, 'murs'), sol: zoneColor(state, 'sol'), accueil: zoneColor(state, 'accueil') }); motion = new Map(poses.map((p) => [p.id, p])); blend = k; current = state; },
    // Fantôme de pose : setGhost(null) l'enlève. opts.hatched : pose refusée (hachures sur l'emprise).
    carry, get parcels() { return parcels; },
    previewWall: (...o) => room.previewWall(...o), setGhost: (...o) => ghost?.set(...o), setGrid: (on, step) => ghost?.setGrid(on, step),
    draw, resize, floorPoint, screenOf, rotate, zoom, pick, pickItem, footprint, setFp, setView,
    guide,
    // Intro (ui/intro/intro.js) : start() rend une promesse, vraie quand son décor est prêt ; set(scène, dt) à chaque image, avant draw() ; stop() rend la salle.
    intro: { get ready() { return scenery.ready; }, start: () => scenery.start(redraw), set: scenery.set, stop: scenery.stop, asleep: scenery.asleep, get parts() { return scenery.parts; } },
    // Première nuit et lendemain (ui/story.js) : garde la nuit même si Q01 est finie, puis la relâche sous un noir ; bonnet du paillasson ; ruban du carnet ; tas de draps.
    holdNight: room.holdNight, story: { cap: (visible) => story?.cap(visible), page: (fresh) => story?.page(fresh), get window() { return story?.window ?? null; } }, clearDrapes: () => dirt?.drapes.clear(),
    // La clochette sonne : son bouton s'enfonce, les gens proches tournent la tête vers elle.
    ringBell() { props?.press(); stage.people3d?.attract?.({ x: BELL.x, y: BELL.y, z: -BELL.z }); },
    get view() { return active; },
    // Position affichée d'un client (il peut être assis sur une machine) : sert aux pastilles de nom et à la visée.
    anchorOf: (vid) => crowd?.anchorOf(vid) ?? null,
    get building() { return items?.building ?? 0; }, get items() { return items; }, get crowd() { return crowd; }, get props() { return props; },
    dispose() { for (const o of [scenery, dirt, tool, lift, gifts, dust, courier, staff, crowd, items, parcels, story, props, ghost, floor, room, player]) o?.dispose(); return stage.dispose(); },
  };
  return api;
}
