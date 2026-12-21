// Rendu 3D de la salle : vue de dessus inclinée, tout vient de l'état du jeu. Aucune règle ici.
// Décor : scenery.js. Machines : machines.js. Personnages : people.js.
import * as THREE from 'three';
import { DEFS } from '../data/catalog.js';
import { ROOM, footprint, useZone, snap } from '../sim/geometry.js';
import { buildMachine, startBuild } from './machines.js';
import { buildRoom } from './scenery.js';
import { createPerson, updatePerson } from './people.js';

const P = (x, z, y = 0) => new THREE.Vector3(x, y, -z); // le jeu pousse z vers le fond ; la scène l'inverse pour garder +x à droite
const NO_LED = new Set(['lockers', 'wc', 'carry_lane']);
const LED = { free: 0x30c46b, busy: 0xffa31a, broken: 0xe5484d };

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setClearColor(0xf5f5f7);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.localClippingEnabled = true; // animation de fabrication (machines.js)
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 90);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe3e5ea, 1.9));
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.2); sun.position.set(-3, 13, -1); sun.target.position.copy(P(ROOM.w / 2, ROOM.d / 2));
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025;
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 9, bottom: -9, near: 1, far: 40 }); sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  const world = new THREE.Group(); scene.add(world);
  const room = buildRoom(world, '#ff6a13');
  const itemsGroup = new THREE.Group(); const peopleGroup = new THREE.Group(); world.add(itemsGroup, peopleGroup);
  const itemMeshes = new Map(); const peopleMeshes = new Map(); const builds = new Set();
  let booted = false; let clock = 0; let lastNow = 0;
  const ghost = { mesh: null, def: null, zone: null };

  function makeItem(it) {
    const g = buildMachine(it.def); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.userData.itemId = it.id; g.userData.defId = it.def;
    if (!NO_LED.has(it.def)) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: LED.free, toneMapped: false })); l.name = 'led'; l.position.y = g.userData.height + 0.16;
      g.add(l); g.userData.led = l;
    }
    return g;
  }
  // Teinte (panne, fermé, sale) et estompage (pas encore utilisable) : chaque machine a ses propres matériaux.
  function look(g, tint, faded) {
    g.traverse((o) => {
      if (!o.isMesh || o.name === 'led') return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m.isMeshStandardMaterial) continue;
        m.userData.base ??= { e: m.emissive.getHex(), t: m.transparent, o: m.opacity };
        if (tint) { m.emissive.setHex(tint); m.emissiveIntensity = 0.55; } else { m.emissive.setHex(m.userData.base.e); m.emissiveIntensity = 1; }
        m.transparent = faded || m.userData.base.t; m.opacity = faded ? 0.5 : m.userData.base.o;
      }
    });
  }
  const isBuilding = (g) => [...builds].some((e) => e.g === g);
  function syncItems(state, accent) {
    const live = new Set();
    for (const it of state.items) {
      const def = DEFS[it.def]; if (!def) continue; live.add(it.id);
      let g = itemMeshes.get(it.id);
      if (!g) {
        g = makeItem(it); itemMeshes.set(it.id, g); itemsGroup.add(g);
        if (booted && !it.stored) builds.add({ g, b: startBuild(g) });
      }
      const pos = it.stored ? { x: 0.75, z: 2.0, rot: 1 } : it;
      g.position.copy(P(pos.x, pos.z)); g.rotation.y = pos.rot * Math.PI / 2; g.scale.setScalar(it.stored ? 0.7 : 1); g.updateMatrixWorld(true);
      if (!isBuilding(g)) {
        const dirty = it.def === 'wc' && it.dirt > 0.5; const broken = it.status === 'broken'; const closed = Boolean(it.closed);
        look(g, closed ? 0xb54040 : broken ? 0xb02020 : dirty ? 0x7a6a2a : 0, it.serviceable === false);
      }
      const l = g.userData.led;
      if (l) l.material.color.setHex(it.status === 'broken' || it.closed ? LED.broken : it.occ ? LED.busy : LED.free);
    }
    for (const [id, g] of itemMeshes) if (!live.has(id)) { itemsGroup.remove(g); itemMeshes.delete(id); }
    room.setLook(state.clubName, accent);
    booted = true;
  }
  function syncPeople(state, dt) {
    const live = new Set();
    for (const v of Object.values(state.visitors)) {
      if (v.state === 'gone') continue; live.add(v.id);
      let m = peopleMeshes.get(v.id);
      if (!m) { m = createPerson(v.personId); peopleMeshes.set(v.id, m); peopleGroup.add(m); }
      const g = v.stationId ? itemMeshes.get(v.stationId) : null;
      updatePerson(m, v, dt, clock, g ? { group: g, defId: g.userData.defId } : null);
    }
    for (const [id, m] of peopleMeshes) if (!live.has(id)) { peopleGroup.remove(m); peopleMeshes.delete(id); }
  }

  function setGhost(defId, x, z, rot, ok) {
    if (!defId) { if (ghost.mesh) { world.remove(ghost.mesh); ghost.mesh = null; ghost.def = null; } if (ghost.zone) ghost.zone.visible = false; return; }
    const def = DEFS[defId];
    if (ghost.def !== defId) {
      if (ghost.mesh) world.remove(ghost.mesh);
      ghost.mesh = buildMachine(defId);
      ghost.mesh.traverse((o) => { if (o.isMesh) { o.material = new THREE.MeshBasicMaterial({ color: 0x30c46b, transparent: true, opacity: 0.55, depthWrite: false }); o.castShadow = false; } });
      ghost.def = defId; world.add(ghost.mesh);
    }
    ghost.mesh.position.copy(P(x, z)); ghost.mesh.rotation.y = rot * Math.PI / 2;
    ghost.mesh.traverse((o) => { if (o.isMesh) o.material.color.setHex(ok ? 0x30c46b : 0xe5484d); });
    // Zone d'usage : l'espace libre devant la machine, là où se placera la personne.
    if (!ghost.zone) { ghost.zone = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xff6a13, transparent: true, opacity: 0.2, depthWrite: false })); ghost.zone.rotation.x = -Math.PI / 2; world.add(ghost.zone); }
    const u = useZone(def, x, z, rot); ghost.zone.visible = true; ghost.zone.scale.set(u.x1 - u.x0, u.z1 - u.z0, 1); ghost.zone.position.copy(P((u.x0 + u.x1) / 2, (u.z0 + u.z1) / 2, 0.03));
    ghost.zone.material.color.setHex(ok ? 0xff6a13 : 0xe5484d);
  }

  const ray = new THREE.Raycaster(); const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); const hit = new THREE.Vector3();
  const ndc = (clientX, clientY) => { const r = canvas.getBoundingClientRect(); return new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1); };
  function floorPoint(clientX, clientY) {
    ray.setFromCamera(ndc(clientX, clientY), cam);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return { x: snap(hit.x), z: snap(-hit.z) };
  }
  // Machine sous le pointeur : sert à l'infobulle.
  function pickItem(clientX, clientY) {
    ray.setFromCamera(ndc(clientX, clientY), cam);
    for (const h of ray.intersectObjects(itemsGroup.children, true)) { let o = h.object; while (o && !o.userData.itemId) o = o.parent; if (o) return { id: o.userData.itemId, def: o.userData.defId }; }
    return null;
  }
  const tmp = new THREE.Vector3();
  function screenOf(x, z, y = 0.8) {
    tmp.copy(P(x, z, y)).project(cam); const r = canvas.getBoundingClientRect();
    return { x: (tmp.x * 0.5 + 0.5) * r.width, y: (-tmp.y * 0.5 + 0.5) * r.height, visible: tmp.z < 1 };
  }
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect(); const w = Math.max(320, r.width); const h = Math.max(260, r.height);
    renderer.setSize(w, h, false); cam.aspect = w / h;
    // Le local entier doit tenir : on recule la caméra selon le rapport de la fenêtre.
    const dist = Math.max(15.5, 15.5 * (1.5 / Math.min(1.5, cam.aspect)));
    cam.position.set(ROOM.w / 2, dist * 0.78, 2.2 + dist * 0.5); cam.lookAt(P(ROOM.w / 2, ROOM.d / 2 - 0.3)); cam.updateProjectionMatrix();
  }
  function draw() {
    const now = performance.now(); const dt = Math.min(0.1, lastNow ? (now - lastNow) / 1000 : 0.016); lastNow = now; clock += dt;
    for (const e of [...builds]) { e.b.update(dt, 0); if (e.b.done) { builds.delete(e); look(e.g, 0, false); } }
    renderer.render(scene, cam);
  }
  return { sync(state, accent) { syncItems(state, accent); syncPeople(state, 1 / 60); }, draw, resize, floorPoint, pickItem, screenOf, setGhost, footprint, dispose() { renderer.dispose(); } };
}
