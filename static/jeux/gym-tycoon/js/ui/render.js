// Rendu 3D de la salle : vue de dessus inclinée, orientable. Tout vient de l'état du jeu, aucune règle ici.
import * as THREE from 'three';
import { DEFS } from '../data/catalog.js';
import { ROOM, DOOR, FIXED, footprint, useZone } from '../sim/geometry.js';
import { buildMachine, startBuild } from './machines.js';
import { createPerson, updatePerson } from './people.js';

const P = (x, z, y = 0) => new THREE.Vector3(x, y, -z); // le jeu pousse z vers le fond ; la scène l'inverse pour garder +x à droite
const WALL_H = 2.6;
const FRONT_H = 0.45; // façade basse : on voit l'intérieur par-dessus
const lerp = (a, b, t) => a + (b - a) * t;

// Dalles de sol caoutchouc (1 m), dessinées une fois dans un canvas.
function rubberTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#4a4e55'; g.fillRect(0, 0, 256, 256);
  let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 2600; i += 1) { const v = 60 + rnd() * 40; g.fillStyle = `rgba(${v},${v + 2},${v + 6},${0.25 + rnd() * 0.35})`; g.fillRect(rnd() * 256, rnd() * 256, 1.4, 1.4); }
  g.strokeStyle = 'rgba(20,22,25,0.9)'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function woodTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  for (let i = 0; i < 8; i += 1) { const l = 66 + (i * 37) % 14; g.fillStyle = `hsl(32 38% ${l}%)`; g.fillRect(0, i * 32, 256, 32); g.fillStyle = 'rgba(90,60,30,0.25)'; g.fillRect(0, i * 32 + 31, 256, 1); g.fillRect(((i * 97) % 200) + 20, i * 32, 1, 32); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createRenderer(canvas) {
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
    const env = new THREE.Scene(); const room = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), new THREE.MeshBasicMaterial({ color: 0x8a8d93, side: THREE.BackSide })); env.add(room);
    for (const [x, y, z, w, h, d] of [[0, 2.9, 0, 6, 0.1, 2], [-4.9, 1.5, 0, 0.1, 2, 5], [4.9, 1.8, 2, 0.1, 1.5, 3]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: 0xffffff })); l.position.set(x, y, z); env.add(l); }
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, 0.04).texture; scene.environmentIntensity = 0.55; pm.dispose();
  }
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd8d4cc, 1.1); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e6, 2.2); sun.position.set(-5, 14, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  sun.target.position.copy(P(ROOM.w / 2, ROOM.d / 2)); scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.5); fill.position.set(8, 6, -6); scene.add(fill);

  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0, ...o });
  const box = (w, h, d, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.castShadow = true; o.receiveShadow = true; return o; };
  const world = new THREE.Group(); scene.add(world);

  // Dehors : trottoir et rue, pour que la porte donne quelque part.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), mat(0xd9dbe0)); ground.rotation.x = -Math.PI / 2; ground.position.copy(P(ROOM.w / 2, ROOM.d / 2, -0.06)); ground.receiveShadow = true; world.add(ground);
  const walk = box(ROOM.w + 6, 0.04, 3.2, mat(0xc8cad0)); walk.position.copy(P(ROOM.w / 2, -1.9, -0.04)); world.add(walk);
  const road = box(ROOM.w + 30, 0.02, 6, mat(0x55585e)); road.position.copy(P(ROOM.w / 2, -6.6, -0.05)); world.add(road);
  for (let i = -6; i < 9; i += 1) { const l = box(1.2, 0.01, 0.14, mat(0xf2f2f2)); l.position.copy(P(ROOM.w / 2 + i * 2.6, -6.6, -0.035)); world.add(l); }

  // Sol : caoutchouc côté entraînement, parquet côté accueil.
  const rub = rubberTexture(); rub.repeat.set(ROOM.w, ROOM.d);
  const floor = box(ROOM.w, 0.1, ROOM.d, mat(0xffffff, { map: rub, roughness: 0.95 })); floor.position.copy(P(ROOM.w / 2, ROOM.d / 2, -0.05)); floor.castShadow = false; world.add(floor);
  const wood = woodTexture(); wood.repeat.set(4.2 / 2, 3 / 2);
  const lobby = box(4.2, 0.012, 3.0, mat(0xffffff, { map: wood, roughness: 0.7 })); lobby.position.copy(P(2.1, 1.5, 0.006)); lobby.castShadow = false; world.add(lobby);
  const mat2 = box(2, 0.015, 0.9, mat(0x2a2c31, { roughness: 1 })); mat2.position.copy(P(6, 0.55, 0.008)); mat2.castShadow = false; world.add(mat2); // tapis d'entrée

  // Murs : hauts au fond et sur les côtés, façade basse vitrée.
  const wallM = mat(0xf7f7f5, { roughness: 0.95 });
  const wall = (x0, x1, z0, z1, h = WALL_H, m = wallM) => { const o = box(x1 - x0, h, z1 - z0, m); o.position.copy(P((x0 + x1) / 2, (z0 + z1) / 2, h / 2)); world.add(o); return o; };
  // Murs coupés : celui qui fait face à la caméra s'abaisse pour laisser voir la salle (n = normale extérieure, repère scène).
  const tallWalls = [
    { o: wall(0, ROOM.w, ROOM.d, ROOM.d + 0.15), n: [0, -1] },
    { o: wall(-0.15, 0, 0, ROOM.d + 0.15), n: [-1, 0] },
    { o: wall(ROOM.w, ROOM.w + 0.15, 0, ROOM.d + 0.15), n: [1, 0] },
  ];
  for (const w of tallWalls) { w.k = 1; }
  wall(-0.15, DOOR.x0, -0.15, 0, FRONT_H); wall(DOOR.x1, ROOM.w + 0.15, -0.15, 0, FRONT_H);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xbfd8ea, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0 });
  for (const [a, b] of [[-0.15, DOOR.x0], [DOOR.x1, ROOM.w + 0.15]]) { const g = new THREE.Mesh(new THREE.BoxGeometry(b - a, 0.5, 0.03), glass); g.position.copy(P((a + b) / 2, -0.07, FRONT_H + 0.25)); world.add(g); }
  // Bande de couleur du club et miroir au fond.
  const stripeM = mat(0xff6a13, { roughness: 0.6 });
  const stripe = box(ROOM.w, 0.22, 0.02, stripeM); stripe.position.copy(P(ROOM.w / 2, ROOM.d - 0.01, 1.55)); stripe.castShadow = false; world.add(stripe); tallWalls[0].deco = [stripe];
  const stripeL = box(0.02, 0.22, ROOM.d, stripeM); stripeL.position.copy(P(0.01, ROOM.d / 2, 1.55)); stripeL.castShadow = false; world.add(stripeL); tallWalls[1].deco = [stripeL]; tallWalls[2].deco = [];
  const mirror = box(5.2, 1.5, 0.03, new THREE.MeshStandardMaterial({ color: 0xe8eef3, roughness: 0.08, metalness: 0.85 })); mirror.position.copy(P(7.6, ROOM.d - 0.02, 1.25 - 0.75 + 0.75)); mirror.castShadow = false; world.add(mirror); tallWalls[0].deco.push(mirror);
  // Porte vitrée ouverte et enseigne.
  const doorStrip = box(DOOR.x1 - DOOR.x0, 0.02, 0.3, mat(0x9aa0a8, { metalness: 0.6, roughness: 0.3 })); doorStrip.position.copy(P((DOOR.x0 + DOOR.x1) / 2, -0.07, 0.01)); world.add(doorStrip);
  for (const x of [DOOR.x0, DOOR.x1]) { const post = box(0.08, 2.3, 0.1, mat(0x2b2e33, { metalness: 0.5, roughness: 0.4 })); post.position.copy(P(x, -0.07, 1.15)); world.add(post); }
  const lintel = box(DOOR.x1 - DOOR.x0 + 0.08, 0.1, 0.1, mat(0x2b2e33)); lintel.position.copy(P(6, -0.07, 2.3)); world.add(lintel);
  const signM = mat(0xff6a13, { roughness: 0.5, emissive: 0x000000 });
  const sign = box(2.3, 0.44, 0.1, signM); sign.position.copy(P(6, -0.15, 2.6)); world.add(sign);
  const signTex = document.createElement('canvas'); signTex.width = 512; signTex.height = 96;
  const signTexture = new THREE.CanvasTexture(signTex); signTexture.colorSpace = THREE.SRGBColorSpace;
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.4), new THREE.MeshBasicMaterial({ map: signTexture, transparent: true })); signFace.position.copy(P(6, -0.21, 2.6)); signFace.rotation.y = 0; world.add(signFace);
  let signKey = '';
  function paintSign(name, color) {
    const key = `${name}|${color}`; if (key === signKey) return; signKey = key;
    const g = signTex.getContext('2d'); g.clearRect(0, 0, 512, 96); g.fillStyle = '#fff'; g.font = '700 46px -apple-system, "SF Pro Display", "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText((name || 'Ma salle').toUpperCase().slice(0, 18), 256, 50); signTexture.needsUpdate = true;
    signM.color.set(color); stripeM.color.set(color);
  }

  // Éléments fixes : comptoir d'accueil, réserve, bureau avec le PC.
  for (const f of FIXED) {
    const w = f.x1 - f.x0; const d = f.z1 - f.z0; const cx = (f.x0 + f.x1) / 2; const cz = (f.z0 + f.z1) / 2;
    if (f.id === 'counter') {
      const body = box(w, 1.0, d, mat(0x1d1d1f, { roughness: 0.5 })); body.position.copy(P(cx, cz, 0.5)); world.add(body);
      const top = box(w + 0.08, 0.05, d + 0.08, mat(0xe9e4dc, { roughness: 0.35 })); top.position.copy(P(cx, cz, 1.03)); world.add(top);
      const tpe = box(0.12, 0.04, 0.18, mat(0x111111)); tpe.position.copy(P(cx - 0.5, cz, 1.07)); world.add(tpe);
      const till = box(0.35, 0.22, 0.04, mat(0x111111, { emissive: 0x1a3a7a, emissiveIntensity: 0.6 })); till.position.copy(P(cx + 0.4, cz + 0.1, 1.2)); till.rotation.x = 0.3; world.add(till);
      const plant = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), mat(0x3f7d4a)); plant.position.copy(P(f.x1 - 0.15, cz, 1.25)); plant.castShadow = true; world.add(plant);
    } else if (f.id === 'reserve') {
      const shelf = box(w - 0.1, 1.8, 0.4, mat(0x8b8f96, { metalness: 0.4, roughness: 0.5 })); shelf.position.copy(P(cx, f.z1 - 0.22, 0.9)); world.add(shelf);
      for (let i = 0; i < 3; i += 1) { const c = box(0.4, 0.3, 0.3, mat(0xc9a36b)); c.position.copy(P(f.x0 + 0.35 + i * 0.42, f.z0 + 0.4 + (i % 2) * 0.3, 0.15)); world.add(c); }
    } else {
      const desk = box(1.3, 0.05, 0.6, mat(0xe9e4dc, { roughness: 0.4 })); desk.position.copy(P(f.x0 + 0.9, f.z1 - 0.35, 0.74)); world.add(desk);
      for (const sx of [-0.6, 0.6]) { const leg = box(0.04, 0.72, 0.55, mat(0x2b2e33)); leg.position.copy(P(f.x0 + 0.9 + sx, f.z1 - 0.35, 0.36)); world.add(leg); }
      const screen = box(0.55, 0.34, 0.03, mat(0x111111, { emissive: 0x2b5fd9, emissiveIntensity: 0.5 })); screen.position.copy(P(f.x0 + 0.9, f.z1 - 0.15, 1.0)); world.add(screen);
      const chair = box(0.45, 0.08, 0.45, mat(0x23262b)); chair.position.copy(P(f.x0 + 0.9, f.z1 - 0.95, 0.48)); world.add(chair);
    }
  }

  // Rideau métallique de la façade : baissé au début, levé à moitié puis en entier quand le club tourne.
  const shutter = new THREE.Group(); world.add(shutter);
  {
    const sc = document.createElement('canvas'); sc.width = 64; sc.height = 64; const g = sc.getContext('2d');
    g.fillStyle = '#9ea3aa'; g.fillRect(0, 0, 64, 64); for (let y = 0; y < 64; y += 8) { g.fillStyle = '#7d828a'; g.fillRect(0, y, 64, 2); g.fillStyle = '#b8bcc2'; g.fillRect(0, y + 2, 64, 1); }
    const tx = new THREE.CanvasTexture(sc); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(1, 6); tx.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.5, metalness: 0.5 });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(DOOR.x1 - DOOR.x0, 2.25, 0.05), sm); panel.position.y = 2.25 / 2; panel.castShadow = true; shutter.add(panel);
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.35), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0 })); shutter.add(tag);
    shutter.position.copy(P(6, -0.12, 0)); shutter.userData.panel = panel;
  }
  // Drap blanc sur le châssis du banc tant qu'il dort dans la réserve.
  const sheetCloth = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 1 }));
  sheetCloth.scale.set(1.1, 0.95, 0.75); sheetCloth.position.copy(P(0.75, 2.0, 0)); sheetCloth.castShadow = true; world.add(sheetCloth);
  // Néons du plafond (visibles comme lignes lumineuses en haut des murs) : éteints tant que le courant n'est pas rétabli.
  const neonMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0 });
  for (const z of [3, 6, 9]) { const n = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 1.6), neonMat); n.position.copy(P(0.12, z, 2.3)); world.add(n); const n2 = n.clone(); n2.position.copy(P(ROOM.w - 0.12, z, 2.3)); world.add(n2); tallWalls[1].deco.push(n); tallWalls[2].deco.push(n2); }
  const roomLight = new THREE.PointLight(0xf1f5ff, 0, 22, 1.4); roomLight.position.copy(P(ROOM.w / 2, ROOM.d / 2, 3.4)); scene.add(roomLight);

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
      const pos = it.stored ? { x: 0.75, z: 2.0, rot: 1 } : it;
      const moved = g.userData.sig && g.userData.sig !== `${pos.x},${pos.z},${pos.rot}`;
      g.position.copy(P(pos.x, pos.z)); g.rotation.y = pos.rot * Math.PI / 2;
      g.scale.setScalar(it.stored ? 0.55 : 1); g.visible = !it.stored || it.def === 'bench';
      // Nouvelle pose (achat posé, sortie de réserve, déplacement) : la machine s'imprime du bas vers le haut.
      if (primed && !it.stored && (!g.userData.sig || wasStored || moved)) { const b = startBuild(g.userData.model); b.group = g; builds.add(b); }
      g.userData.sig = `${pos.x},${pos.z},${pos.rot}`; g.userData.stored = Boolean(it.stored);
      const dirty = it.def === 'wc' && it.dirt > 0.5; const closed = Boolean(it.closed); const broken = it.status === 'broken';
      const mk = g.userData.marker; mk.visible = closed || dirty || broken;
      if (mk.visible) { mk.material.color.setHex(broken ? 0xe5484d : closed ? 0xff9f0a : 0xb08a3a); const s = Math.max(def.w, def.d) * 1.05; mk.scale.set(s, 1, s); }
      if (g.userData.led) g.userData.led.material.color.setHex(broken || closed ? LED.broken : it.occ ? LED.busy : LED.free);
      const half = it.serviceable === false ? 0.45 : 1; if (g.userData.alpha !== half) { setOpacity(g.userData.model, half); g.userData.alpha = half; }
    }
    for (const [id, g] of itemMeshes) if (!live.has(id)) { itemsGroup.remove(g); itemMeshes.delete(id); }
    primed = true;
  }

  // Clients : silhouettes articulées (people.js). En séance, la personne prend place sur la machine et joue le mouvement.
  let clock = 0;
  function syncPeople(state, dt) {
    clock += dt; const live = new Set();
    for (const v of Object.values(state.visitors)) {
      if (v.state === 'gone') continue; live.add(v.id);
      let m = peopleMeshes.get(v.id); if (!m) { m = createPerson(v.personId); m.userData.vid = v.id; peopleMeshes.set(v.id, m); peopleGroup.add(m); }
      const g = v.stationId ? itemMeshes.get(v.stationId) : null;
      updatePerson(m, v, dt, clock, g ? { group: g, defId: g.userData.defId } : null);
    }
    for (const [id, m] of peopleMeshes) if (!live.has(id)) { peopleGroup.remove(m); peopleMeshes.delete(id); }
  }

  // Fantôme de pose : le vrai modèle en transparence, son emprise et sa zone d'usage au sol.
  const ghostMat = new THREE.MeshStandardMaterial({ color: 0x30c46b, transparent: true, opacity: 0.45, roughness: 0.6, depthWrite: false });
  const footMat = new THREE.MeshBasicMaterial({ color: 0x30c46b, transparent: true, opacity: 0.35, depthWrite: false });
  const zoneMat = new THREE.MeshBasicMaterial({ color: 0x30c46b, transparent: true, opacity: 0.12, depthWrite: false });
  const flat = (m) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); o.rotation.x = -Math.PI / 2; return o; };
  function setGhost(defId, x, z, rot, ok) {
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
  }
  let gridForced = false;
  function setGrid(on, step) { gridForced = on; if (step) buildGrid(step); if (!ghost.group) grid.visible = on; }

  // Caméra orientable : Q/E tournent de 45°, la molette zoome. Tout est lissé.
  const view = { yaw: 0, yawT: 0, zoom: 0.9, zoomT: 0.9, aspect: 1.5 };
  const center = P(ROOM.w / 2, ROOM.d / 2 - 0.3);
  function placeCamera() {
    const base = Math.max(15.5, 15.5 * (1.5 / Math.min(1.5, view.aspect))); const dist = base * view.zoom;
    const back = 2.2 + dist * 0.5 + ROOM.d / 2 - 0.3; // recul horizontal depuis le centre
    cam.position.set(center.x + Math.sin(view.yaw) * back, dist * 0.78, center.z + Math.cos(view.yaw) * back);
    cam.lookAt(center); cam.updateProjectionMatrix();
    const cx = Math.sin(view.yaw); const cz = Math.cos(view.yaw);
    for (const w of tallWalls) {
      const facing = w.n[0] * cx + w.n[1] * cz; const target = facing > 0.35 ? 0.16 : 1; w.k += (target - w.k) * 0.15;
      w.o.scale.y = w.k; w.o.position.y = (WALL_H * w.k) / 2; for (const d of w.deco ?? []) d.visible = w.k > 0.7;
    }
  }
  function rotate(step) { view.yawT += step * Math.PI / 4; }
  function zoom(f) { view.zoomT = Math.min(1.25, Math.max(0.45, view.zoomT * f)); }

  const ray = new THREE.Raycaster(); const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); const hit = new THREE.Vector3();
  function floorPoint(clientX, clientY, step = 0.25) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), cam);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    const sn = (v) => Math.round(v / step) * step;
    return { x: sn(hit.x), z: sn(-hit.z) };
  }
  // Clic sur un client : on renvoie son identifiant de visite.
  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), cam);
    const hits = ray.intersectObjects(peopleGroup.children, true);
    for (const h of hits) { let o = h.object; while (o && !o.userData.vid) o = o.parent; if (o) return o.userData.vid; }
    return null;
  }
  // Survol d'une machine : on renvoie son identifiant.
  function pickItem(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), cam);
    for (const h of ray.intersectObjects(itemsGroup.children, true)) { let o = h.object; while (o && !o.userData.itemId) o = o.parent; if (o && o.visible) return { id: o.userData.itemId }; }
    return null;
  }
  const tmp = new THREE.Vector3();
  function screenOf(x, z, y = 0.8) {
    tmp.copy(P(x, z, y)).project(cam); const r = canvas.getBoundingClientRect();
    return { x: (tmp.x * 0.5 + 0.5) * r.width, y: (-tmp.y * 0.5 + 0.5) * r.height, visible: tmp.z < 1 && tmp.z > -1 };
  }
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect(); const w = Math.max(320, r.width); const h = Math.max(260, r.height);
    renderer.setSize(w, h, false); cam.aspect = w / h; view.aspect = cam.aspect; placeCamera();
  }

  // Lumière selon l'heure : plus chaude et plus basse en soirée, salle éclairée la nuit.
  let powerT = -1; let shutterY = 0;
  function light(state) {
    const F = state.quests.flags;
    // Courant : les néons battent deux fois puis restent allumés.
    if (F.power && powerT < 0) powerT = 0;
    const on = powerT < 0 ? 0 : powerT < 0.15 ? 1 : powerT < 0.3 ? 0.1 : powerT < 0.45 ? 1 : powerT < 0.6 ? 0.2 : 1;
    neonMat.emissiveIntensity = on * 1.6; roomLight.intensity = on * 18;
    // Rideau : position cible selon l'avancée.
    const target = !F.curtain && state.day === 1 ? 0 : F.clockRunning || state.day > 1 ? 2.4 : 1.1; shutterY += (target - shutterY) * 0.06;
    shutter.position.y = shutterY; shutter.visible = shutterY < 2.3;
    sheetCloth.visible = !F.chassisOut;
    const dark = F.power ? 0 : 1;
    const evening = state.phase === 'closing' || state.phase === 'closed';
    const k = evening ? 1 : 0; const cur = light.k ?? k; const nk = cur + (k - cur) * 0.04; light.k = nk;
    sun.intensity = lerp(2.2, 0.7, nk); sun.color.setHSL(lerp(0.09, 0.07, nk), lerp(0.4, 0.8, nk), lerp(0.95, 0.75, nk));
    hemi.intensity = lerp(1.1, 0.8, nk) * (dark ? 0.3 : 1); sun.intensity *= dark ? 0.3 : 1; scene.environmentIntensity = dark ? 0.2 : 0.55; renderer.setClearColor(new THREE.Color().setHSL(lerp(0.6, 0.62, nk), lerp(0.12, 0.25, nk), lerp(0.93, 0.32, nk)));
    ground.material.color.setHSL(0.6, 0.05, lerp(0.86, 0.35, nk));
  }

  let last = performance.now();
  function draw() {
    const now = performance.now(); const dt = Math.min(0.1, (now - last) / 1000); last = now;
    view.yaw += (view.yawT - view.yaw) * (1 - Math.exp(-dt * 8)); view.zoom += (view.zoomT - view.zoom) * (1 - Math.exp(-dt * 8)); placeCamera();
    for (const b of builds) { b.update(dt, 0); if (b.done) builds.delete(b); }
    if (powerT >= 0 && powerT < 1) powerT += dt;
    if (draw.state) syncPeople(draw.state, dt);
    renderer.render(scene, cam);
  }
  return {
    sync(state) { syncItems(state); paintSign(state.paint.name || state.clubName, state.paint.color); light(state); draw.state = state; },
    draw, resize, floorPoint, screenOf, setGhost, setGrid, rotate, zoom, pick, pickItem, footprint,
    // Position affichée d'un client (il peut être assis sur une machine) : sert aux pastilles de nom.
    anchorOf(vid) { const m = peopleMeshes.get(vid); return m ? { x: m.position.x, z: -m.position.z } : null; },
    get building() { return builds.size; },
    dispose() { renderer.dispose(); },
  };
}
