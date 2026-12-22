// Rendu 3D de la salle : première personne (par défaut) et vue plan inclinée, orientable. Tout vient de l'état du jeu
// et du plan du local (Game.plan()) ; aucune règle ici. La coque est dans room.js, le mobilier fixe dans props.js.
import * as THREE from 'three';
import { DEFS } from '../data/catalog.js';
import { footprint, useZone } from '../sim/geometry.js';
import { storedSpot } from '../fp/layout.js';
import { cameraEuler } from '../fp/controls.js';
import { buildMachine, startBuild } from './machines.js';
import { createPerson, updatePerson } from './people.js';
import { buildRoom } from './room.js';
import { buildProps } from './props.js';
import { P } from './materials.js';
import { createDrapeBench } from './drapebench.js';
import { createGuideView } from './guideview.js';
import { STORED_Y, STORED_SCALE } from './storedsheet.js';

const lerp = (a, b, t) => a + (b - a) * t;
const DOOR_SENSOR = 2.2;             // m : la porte automatique s'ouvre quand quelqu'un s'en approche
const FP_NEAR = 0.05;
const PREVIEW_REACH = 2.2;           // m : le chiffon frotte le dessus du banc à portée de main

export function createRenderer(canvas, plan) {
  const ROOM = plan.room; const DOOR = plan.door;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setClearColor(0xeceef2);
  renderer.localClippingEnabled = true; // animation de fabrication
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;   // PCFSoftShadowMap n'existe plus dans three r187
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 120);
  // Reflets doux pour l'acier et les plastiques : une petite pièce lumineuse sert d'environnement.
  {
    const env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), new THREE.MeshBasicMaterial({ color: 0x8a8d93, side: THREE.BackSide })));
    for (const [x, y, z, w, h, d] of [[0, 2.9, 0, 6, 0.1, 2], [-4.9, 1.5, 0, 0.1, 2, 5], [4.9, 1.8, 2, 0.1, 1.5, 3]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: 0xffffff })); l.position.set(x, y, z); env.add(l); }
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, 0.04).texture; scene.environmentIntensity = 0.55; pm.dispose();
  }
  const world = new THREE.Group(); scene.add(world);
  const room = buildRoom(world, plan); const props = buildProps(world, plan);
  for (const [wallId, objs] of Object.entries(props.mounts)) room.addDeco(wallId, objs);
  const guide = createGuideView(world);   // chevrons au sol et colonne de l'objectif (ui/guidectl.js)
  const fpCam = new THREE.PerspectiveCamera(75, 1, FP_NEAR, 140); fpCam.rotation.order = 'YXZ';
  let active = 'fp';

  // Grille de pose : visible pendant la pose ou à la demande.
  const grid = new THREE.Group(); world.add(grid); grid.visible = false;
  const gridMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22 });
  const gridMajor = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 });
  function buildGrid(step) {
    grid.clear(); const pts = []; const maj = [];
    for (let x = 0; x <= ROOM.w + 1e-6; x += step) (Math.abs(x - Math.round(x)) < 1e-6 ? maj : pts).push(P(x, 0, 0.012), P(x, ROOM.d, 0.012));
    for (let z = 0; z <= ROOM.d + 1e-6; z += step) (Math.abs(z - Math.round(z)) < 1e-6 ? maj : pts).push(P(0, z, 0.012), P(ROOM.w, z, 0.012));
    grid.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), gridMat), new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(maj), gridMajor));
  }
  buildGrid(0.5);

  const itemsGroup = new THREE.Group(); const peopleGroup = new THREE.Group(); world.add(itemsGroup, peopleGroup);
  const itemMeshes = new Map(); const peopleMeshes = new Map(); const builds = new Set();
  const ghost = { group: null, def: null, foot: null, zone: null };
  let primed = false; // aucune animation au premier affichage : seules les nouvelles poses se construisent

  // Marqueur au sol : état d'une machine (fermée, sale, en panne).
  const LED = { free: 0x30c46b, busy: 0xffa31a, broken: 0xe5484d }; const NO_LED = new Set(['carry_lane', 'lockers', 'wc']);
  const markerGeo = new THREE.RingGeometry(0.42, 0.5, 40); markerGeo.rotateX(-Math.PI / 2);
  function itemGroup(it) {
    const g = new THREE.Group(); const model = buildMachine(it.def);
    model.traverse((o) => { if (o.isMesh) { o.castShadow = it.def !== 'carry_lane'; o.receiveShadow = true; } });
    g.add(model); g.userData.model = model; g.userData.defId = it.def; g.userData.itemId = it.id;
    if (!NO_LED.has(it.def)) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: LED.free, toneMapped: false })); l.position.y = model.userData.height + 0.16; g.add(l); g.userData.led = l; }
    const marker = new THREE.Mesh(markerGeo, new THREE.MeshBasicMaterial({ color: 0xe5484d, transparent: true, opacity: 0.9 })); marker.position.y = 0.02; marker.visible = false; g.add(marker); g.userData.marker = marker;
    return g;
  }
  function setOpacity(model, a) {
    model.traverse((o) => { if (!o.isMesh) return; const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { m.transparent = a < 1; m.opacity = a; } });
  }
  function syncItems(state) {
    const live = new Set();
    for (const it of state.items) {
      const def = DEFS[it.def]; if (!def) continue; live.add(it.id);
      let g = itemMeshes.get(it.id); const wasStored = g?.userData.stored;
      if (!g) { g = itemGroup(it); itemMeshes.set(it.id, g); itemsGroup.add(g); }
      const pos = it.stored ? { ...storedSpot(), rot: 0 } : it;
      const moved = g.userData.sig && g.userData.sig !== `${pos.x},${pos.z},${pos.rot}`;
      g.position.copy(P(pos.x, pos.z, it.stored ? STORED_Y : 0)); g.rotation.y = pos.rot * Math.PI / 2;
      g.scale.setScalar(it.stored ? STORED_SCALE : 1); g.visible = !it.stored || it.def === 'bench';
      // Nouvelle pose (achat posé, sortie de réserve, déplacement) : la machine s'imprime du bas vers le haut.
      if (primed && !it.stored && (!g.userData.sig || wasStored || moved)) { const b = startBuild(g.userData.model); b.group = g; builds.add(b); }
      g.userData.sig = `${pos.x},${pos.z},${pos.rot}`; g.userData.stored = Boolean(it.stored);
      const dirty = it.def === 'wc' && it.dirt > 0.5; const closed = Boolean(it.closed); const broken = it.status === 'broken';
      const mk = g.userData.marker; mk.visible = closed || dirty || broken;
      if (mk.visible) { mk.material.color.setHex(broken ? 0xe5484d : closed ? 0xff9f0a : 0xb08a3a); const s = Math.max(def.w, def.d) * 1.05; mk.scale.set(s, 1, s); }
      if (g.userData.led) g.userData.led.visible = !it.stored;     // rangé, il n'est ni libre ni pris
      if (g.userData.led) g.userData.led.material.color.setHex(broken || closed ? LED.broken : it.occ ? LED.busy : LED.free);
      const half = it.serviceable === false && !it.stored ? 0.45 : 1;   // au chariot, le banc est opaque (sous son drap, puis découvert)
      if (g.userData.alpha !== half) { setOpacity(g.userData.model, half); g.userData.alpha = half; }
    }
    for (const [id, g] of itemMeshes) if (!live.has(id)) { itemsGroup.remove(g); itemMeshes.delete(id); }
    primed = true;
  }

  // Clients : silhouettes articulées (people.js). En séance, la personne prend place sur la machine et joue le mouvement.
  // Position affichée : interpolée entre deux pas de la simulation (Game.visitorPoses, Game.interpolation), cap de la marche.
  let clock = 0; let motion = new Map(); let blend = 0; let asked = null;
  const shown = (v) => { const m = motion.get(v.id); return m ? { ...v, x: lerp(m.px, m.x, blend), z: lerp(m.pz, m.z, blend), heading: m.heading } : v; };
  function syncPeople(state, dt) {
    clock += dt; const live = new Set();
    for (const v of Object.values(state.visitors)) {
      if (v.state === 'gone') continue; live.add(v.id);
      let m = peopleMeshes.get(v.id); if (!m) { m = createPerson(v.personId); m.userData.vid = v.id; peopleMeshes.set(v.id, m); peopleGroup.add(m); }
      const g = v.stationId ? itemMeshes.get(v.stationId) : null;
      m.userData.quiet = v.id === asked;
      updatePerson(m, shown(v), dt, clock, g ? { group: g, defId: g.userData.defId } : null);
    }
    for (const [id, m] of peopleMeshes) if (!live.has(id)) { peopleGroup.remove(m); peopleMeshes.delete(id); }
  }

  // Fantôme de pose : le vrai modèle en transparence, son emprise et sa zone d'usage au sol.
  const ghostMat = new THREE.MeshStandardMaterial({ color: 0x30c46b, transparent: true, opacity: 0.45, roughness: 0.6, depthWrite: false });
  const footMat = new THREE.MeshBasicMaterial({ color: 0x30c46b, transparent: true, opacity: 0.35, depthWrite: false });
  const zoneMat = new THREE.MeshBasicMaterial({ color: 0x30c46b, transparent: true, opacity: 0.12, depthWrite: false });
  const flat = (m) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); o.rotation.x = -Math.PI / 2; return o; };
  // Hachures d'une pose refusée : rayures diagonales sur l'emprise au sol (le rouge seul ne suffit pas à tous les yeux).
  const hatch = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#3a0d09'; g.lineWidth = 10;
    for (let k = -64; k <= 128; k += 22) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k - 64, 64); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  // opts.hatched : pose refusée (hachures sur l'emprise, fantôme plus opaque).
  function setGhost(defId, x, z, rot, ok, { hatched = false } = {}) {
    if (!defId) { if (ghost.group) { world.remove(ghost.group, ghost.foot, ghost.zone); ghost.group = null; ghost.def = null; } grid.visible = gridForced; return; }
    grid.visible = true;
    if (ghost.def !== defId) {
      if (ghost.group) world.remove(ghost.group, ghost.foot, ghost.zone);
      ghost.group = buildMachine(defId); ghost.group.traverse((o) => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; } });
      ghost.foot = flat(footMat); ghost.zone = flat(zoneMat); ghost.def = defId; world.add(ghost.group, ghost.foot, ghost.zone);
    }
    const def = DEFS[defId];
    ghost.group.position.copy(P(x, z)); ghost.group.rotation.y = rot * Math.PI / 2;
    const f = footprint(def, x, z, rot); ghost.foot.scale.set(f.x1 - f.x0, f.z1 - f.z0, 1); ghost.foot.position.copy(P((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2, 0.015));
    const u = useZone(def, x, z, rot); ghost.zone.scale.set(u.x1 - u.x0, u.z1 - u.z0, 1); ghost.zone.position.copy(P((u.x0 + u.x1) / 2, (u.z0 + u.z1) / 2, 0.013));
    const c = ok ? 0x30c46b : 0xe5484d; ghostMat.color.setHex(c); footMat.color.setHex(c); zoneMat.color.setHex(c);
    const map = hatched ? hatch : null;
    if (footMat.map !== map) { footMat.map = map; footMat.opacity = hatched ? 0.6 : 0.35; footMat.needsUpdate = true; }
    if (map) map.repeat.set((f.x1 - f.x0) * 3, (f.z1 - f.z0) * 3);
  }
  let gridForced = false;
  function setGrid(on, step) { gridForced = on; if (step) buildGrid(step); if (!ghost.group) grid.visible = on; }

  // Vue plan : caméra orientable (Q/E tournent de 45°, la molette zoome), lissée.
  const view = { yaw: 0, yawT: 0, zoom: 0.9, zoomT: 0.9, aspect: 1.5 };
  const center = P(ROOM.w / 2, ROOM.d / 2 - 0.3);
  function placeCamera() {
    const base = Math.max(15.5, 15.5 * (1.5 / Math.min(1.5, view.aspect))); const dist = base * view.zoom;
    const back = 2.2 + dist * 0.5 + ROOM.d / 2 - 0.3; // recul horizontal depuis le centre
    cam.position.set(center.x + Math.sin(view.yaw) * back, dist * 0.78, center.z + Math.cos(view.yaw) * back);
    cam.lookAt(center); cam.updateProjectionMatrix();
  }
  function rotate(step) { view.yawT += step * Math.PI / 4; }
  function zoom(f) { view.zoomT = Math.min(1.25, Math.max(0.45, view.zoomT * f)); }
  // Première personne : œil du joueur (position hors sauvegarde, fournie par l'interface).
  function setFp({ x, z, y, yaw, pitch, fov }) {
    fpCam.position.copy(P(x, z, y)); const e = cameraEuler(yaw, pitch); fpCam.rotation.set(e.x, e.y, e.z, e.order);
    if (fpCam.fov !== fov) { fpCam.fov = fov; fpCam.updateProjectionMatrix(); }
  }
  function setView(v) { active = v; room.setView(v); }
  const camera = () => (active === 'plan' ? cam : fpCam);

  const ray = new THREE.Raycaster(); const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); const hit = new THREE.Vector3();
  function aimRay(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), cam);
  }
  function floorPoint(clientX, clientY, step = 0.25) {
    aimRay(clientX, clientY);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    const sn = (v) => Math.round(v / step) * step;
    return { x: sn(hit.x), z: sn(-hit.z) };
  }
  // Clic sur un client (vue plan) : on renvoie son identifiant de visite.
  function pick(clientX, clientY) {
    aimRay(clientX, clientY);
    for (const h of ray.intersectObjects(peopleGroup.children, true)) { let o = h.object; while (o && !o.userData.vid) o = o.parent; if (o) return o.userData.vid; }
    return null;
  }
  // Survol d'une machine (vue plan) : on renvoie son identifiant.
  function pickItem(clientX, clientY) {
    aimRay(clientX, clientY);
    for (const h of ray.intersectObjects(itemsGroup.children, true)) { let o = h.object; while (o && !o.userData.itemId) o = o.parent; if (o && o.visible) return { id: o.userData.itemId }; }
    return null;
  }
  const tmp = new THREE.Vector3();
  function screenOf(x, z, y = 0.8) {
    tmp.copy(P(x, z, y)).project(camera()); const r = canvas.getBoundingClientRect();
    return { x: (tmp.x * 0.5 + 0.5) * r.width, y: (-tmp.y * 0.5 + 0.5) * r.height, visible: tmp.z < 1 && tmp.z > -1 };
  }
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect(); const w = Math.max(320, r.width); const h = Math.max(260, r.height);
    renderer.setSize(w, h, false); cam.aspect = w / h; fpCam.aspect = w / h; fpCam.updateProjectionMatrix(); view.aspect = cam.aspect; placeCamera();
  }

  // Aperçu « drap et chiffon » (D10, mode local) : banc sous un drap, hors simulation ; rien n'est sauvegardé.
  let previewView = null; let previewSrc = null;
  function setPreview(preview) {
    previewView?.dispose(); previewSrc = preview ?? null;
    previewView = previewSrc ? createDrapeBench(world, previewSrc.bench, { room: ROOM, camera: fpCam }) : null;
    return previewView;
  }
  const screenCenter = new THREE.Vector2(0, 0);
  // Point du dessus du banc sous le réticule (première personne), à portée de main : { u, v } ou null.
  function previewHit() {
    if (!previewView || active !== 'fp') return null;
    fpCam.updateMatrixWorld(); ray.setFromCamera(screenCenter, fpCam);
    const h = ray.intersectObject(previewView.hitMesh, false)[0];
    return h && h.uv && h.distance <= PREVIEW_REACH ? { u: h.uv.x, v: h.uv.y } : null;
  }

  // Porte automatique : quelqu'un s'approche (positions affichées) → elle s'ouvre.
  const doorCx = (DOOR.x0 + DOOR.x1) / 2;
  const nearDoor = () => [...peopleMeshes.values()].some((m) => Math.hypot(m.position.x - doorCx, -m.position.z) < DOOR_SENSOR);
  let last = performance.now(); let current = null;
  function draw() {
    const now = performance.now(); const dt = Math.min(0.1, (now - last) / 1000); last = now;
    view.yaw += (view.yawT - view.yaw) * (1 - Math.exp(-dt * 8)); view.zoom += (view.zoomT - view.zoom) * (1 - Math.exp(-dt * 8)); placeCamera();
    room.planWalls(view.yaw, dt);
    for (const b of builds) { b.update(dt, 0); if (b.done) builds.delete(b); }
    previewView?.update(dt, previewSrc);
    if (current) {
      syncPeople(current, dt);
      renderer.setClearColor(room.update(current, dt, { doorOpen: nearDoor() }));
      props.update(current, dt, fpCam);
    }
    renderer.render(scene, camera());
  }
  return {
    // opts.poses / opts.k : Game.visitorPoses() et Game.interpolation(), pour des clients qui glissent entre deux pas ;
    // opts.answering : client à qui le joueur répond (cercle ouvert), son « ! » s'efface.
    sync(state, { poses = [], k = 0, answering = null } = {}) { asked = answering; syncItems(state); room.paintSign(state.paint.name || state.clubName, state.paint.color); motion = new Map(poses.map((p) => [p.id, p])); blend = k; current = state; },
    draw, resize, floorPoint, screenOf, setGhost, setGrid, rotate, zoom, pick, pickItem, footprint, setFp, setView, setPreview, previewHit,
    guide,
    get preview() { return previewView; },
    get view() { return active; },
    // Position affichée d'un client (il peut être assis sur une machine) : sert aux pastilles de nom et à la visée.
    anchorOf(vid) { const m = peopleMeshes.get(vid); return m ? { x: m.position.x, z: -m.position.z } : null; },
    get building() { return builds.size; },
    dispose() { renderer.dispose(); },
  };
}
