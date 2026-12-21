// Rendu 3D de la salle : vue de dessus inclinée, tout vient de l'état du jeu. Aucune règle ici.
import * as THREE from 'three';
import { DEFS } from '../data/catalog.js';
import { ROOM, DOOR, FIXED, footprint, snap } from '../sim/geometry.js';

const P = (x, z, y = 0) => new THREE.Vector3(x, y, -z); // le jeu pousse z vers le fond ; la scène l'inverse pour garder +x à droite
const HEIGHT = { bench: 0.5, dumbbell_rack: 0.9, bike_upright: 1.1, kettlebell_rack: 0.8, carry_lane: 0.02, treadmill: 1.2, lockers: 1.9, wc: 2.1 };
const WALL_H = 1.3;
const hue = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setClearColor(0xf5f5f7);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xf0f0f3, 2.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.1); sun.position.set(-4, 12, 6); scene.add(sun);

  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0, ...o });
  const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  const world = new THREE.Group(); scene.add(world);

  // Sol, murs bas, porte.
  const floor = box(ROOM.w, 0.1, ROOM.d, mat(0xffffff)); floor.position.copy(P(ROOM.w / 2, ROOM.d / 2, -0.05)); world.add(floor);
  const grid = new THREE.GridHelper(Math.max(ROOM.w, ROOM.d), Math.max(ROOM.w, ROOM.d), 0xd2d2d7, 0xdcdce1); grid.scale.set(ROOM.w / Math.max(ROOM.w, ROOM.d), 1, ROOM.d / Math.max(ROOM.w, ROOM.d)); grid.position.copy(P(ROOM.w / 2, ROOM.d / 2, 0.005)); world.add(grid);
  const wallM = mat(0xffffff);
  const wall = (x0, x1, z0, z1) => { const m = box(x1 - x0, WALL_H, z1 - z0, wallM); m.position.copy(P((x0 + x1) / 2, (z0 + z1) / 2, WALL_H / 2)); world.add(m); };
  wall(0, DOOR.x0, -0.12, 0); wall(DOOR.x1, ROOM.w, -0.12, 0); wall(0, ROOM.w, ROOM.d, ROOM.d + 0.12); wall(-0.12, 0, 0, ROOM.d); wall(ROOM.w, ROOM.w + 0.12, 0, ROOM.d);
  const doorMat = mat(0xd2d2d7); const doorStrip = box(DOOR.x1 - DOOR.x0, 0.02, 0.5, doorMat); doorStrip.position.copy(P((DOOR.x0 + DOOR.x1) / 2, -0.1, 0.01)); world.add(doorStrip);
  const sign = box(1.9, 0.5, 0.08, mat(0xff6a13)); sign.position.copy(P((DOOR.x0 + DOOR.x1) / 2, -0.1, 2.2)); world.add(sign);

  // Éléments fixes : comptoir, réserve, bureau.
  const fixedMeshes = [];
  for (const f of FIXED) {
    const h = f.id === 'counter' ? 1.05 : f.id === 'reserve' ? 0.2 : 0.75;
    const m = box(f.x1 - f.x0, h, f.z1 - f.z0, mat(f.id === 'counter' ? 0x1d1d1f : f.id === 'reserve' ? 0xc9ccd2 : 0xb7bbc3));
    m.position.copy(P((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2, h / 2)); world.add(m); fixedMeshes.push(m);
  }

  const itemsGroup = new THREE.Group(); const peopleGroup = new THREE.Group(); world.add(itemsGroup, peopleGroup);
  const itemMeshes = new Map(); const peopleMeshes = new Map();
  const ghost = { mesh: null, def: null };

  function itemMesh(it) {
    const def = DEFS[it.def]; const h = HEIGHT[it.def] ?? 0.8;
    const g = new THREE.Group();
    const body = box(def.w, h, def.d, mat(def.color, { roughness: 0.6 })); body.position.y = h / 2; g.add(body);
    if (it.def === 'bench') { const pad = box(def.w * 0.7, 0.12, def.d * 0.9, mat(0x1b3f95)); pad.position.y = h + 0.06; g.add(pad); }
    if (it.def === 'treadmill') { const belt = box(def.w * 0.8, 0.06, def.d * 0.7, mat(0x15181d)); belt.position.set(0, h + 0.03, 0.1); g.add(belt); }
    g.userData.sig = '';
    return g;
  }
  function syncItems(state, accent) {
    const live = new Set();
    for (const it of state.items) {
      const def = DEFS[it.def]; if (!def) continue; live.add(it.id);
      let g = itemMeshes.get(it.id); if (!g) { g = itemMesh(it); itemMeshes.set(it.id, g); itemsGroup.add(g); }
      const pos = it.stored ? { x: 0.75, z: 2.0, rot: 1 } : it;
      const swapped = pos.rot % 2 !== 0; void swapped;
      g.position.copy(P(pos.x, pos.z)); g.rotation.y = -pos.rot * Math.PI / 2 + (it.stored ? 0 : 0);
      g.scale.setScalar(it.stored ? 0.7 : 1);
      g.visible = !(it.def === 'bench' && it.stored && state.quests.flags.chassisOut) || true;
      g.traverse((o) => { if (o.material && o.userData.dirt === undefined) o.userData.dirt = true; });
      const dirty = it.def === 'wc' && it.dirt > 0.5; const closed = Boolean(it.closed); const broken = it.status === 'broken';
      g.children[0].material.color.setHex(closed ? 0xb54040 : dirty ? 0x9a8a5a : broken ? 0x8a2a2a : def.color);
      g.children[0].material.opacity = it.serviceable === false ? 0.45 : 1; g.children[0].material.transparent = it.serviceable === false;
    }
    for (const [id, g] of itemMeshes) if (!live.has(id)) { itemsGroup.remove(g); itemMeshes.delete(id); }
    sign.material.color.set(accent);
  }
  function syncPeople(state) {
    const live = new Set();
    for (const v of Object.values(state.visitors)) {
      if (v.state === 'gone') continue; live.add(v.id);
      let m = peopleMeshes.get(v.id);
      if (!m) {
        m = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.0, 16), mat(new THREE.Color(`hsl(${hue(v.personId)} 55% 52%)`)));
        body.position.y = 0.5; const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), mat(0xf0c8a8)); head.position.y = 1.2; m.add(body, head);
        peopleMeshes.set(v.id, m); peopleGroup.add(m);
      }
      m.position.copy(P(v.x, v.z));
    }
    for (const [id, m] of peopleMeshes) if (!live.has(id)) { peopleGroup.remove(m); peopleMeshes.delete(id); }
  }

  function setGhost(defId, x, z, rot, ok) {
    if (!defId) { if (ghost.mesh) { world.remove(ghost.mesh); ghost.mesh = null; ghost.def = null; } return; }
    if (ghost.def !== defId) {
      if (ghost.mesh) world.remove(ghost.mesh);
      const def = DEFS[defId]; const h = HEIGHT[defId] ?? 0.8;
      ghost.mesh = box(def.w, h, def.d, new THREE.MeshStandardMaterial({ color: 0x30c46b, transparent: true, opacity: 0.6 }));
      ghost.def = defId; world.add(ghost.mesh);
    }
    const h = HEIGHT[defId] ?? 0.8;
    ghost.mesh.position.copy(P(x, z, h / 2)); ghost.mesh.rotation.y = -rot * Math.PI / 2;
    ghost.mesh.material.color.setHex(ok ? 0x30c46b : 0xe5484d);
  }

  const ray = new THREE.Raycaster(); const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); const hit = new THREE.Vector3();
  function floorPoint(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), cam);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return { x: snap(hit.x), z: snap(-hit.z) };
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
  return { sync(state, accent) { syncItems(state, accent); syncPeople(state); }, draw() { renderer.render(scene, cam); }, resize, floorPoint, screenOf, setGhost, footprint, dispose() { renderer.dispose(); } };
}
