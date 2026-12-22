// Coque de la salle : sols, murs extérieurs, façade vitrée pleine hauteur et porte, plafond et luminaires, murs intérieurs
// et portes du bureau et de la réserve, rue, enseigne, rideau métallique, éclairage. Tout vient du plan du local
// (Game.plan() : exports de sim/geometry.js) : aucune coordonnée recopiée. Aucune règle ici.
// Vue plan : plafond masqué, murs face à la caméra abaissés, murs intérieurs coupés à mi-hauteur. Première personne : tout en place.
import * as THREE from 'three';
import { parquetZones, exteriorWalls, facadeSpans, facadePiers, facadePanels, mullionXs, ceilingFixtures, roomLights, doorLeaf } from '../fp/layout.js';
import { duskOf, lampsOf, shutterLevel } from '../fp/closing.js';
import { hoursNotice } from './props.js';
import { rubberTexture, woodTexture, concreteTexture, ceilingTexture, slatTexture, buildingTexture, frostTexture, std, slab, P } from './materials.js';

const WALL_T = 0.15;                 // épaisseur des murs extérieurs (m)
const DOOR_HEAD = 2.3;               // hauteur sous traverse de la porte de façade
const KICK = 0.1;                    // soubassement de la façade
const PROFILE = 0.06;                // largeur des montants en aluminium
const PLAN_MID = 2.6;                // vue plan : hauteur des murs extérieurs (m)
const PLAN_LOW = 0.45;               // vue plan : hauteur d'un mur face à la caméra
const PLAN_INNER = 1.1;              // vue plan : hauteur des murs intérieurs
const DECO_MIN_K = 0.6;              // en deçà, les décors d'un mur abaissé sont masqués
const SHUTTER_H = DOOR_HEAD;         // rideau baissé : toute la hauteur de la porte
const SHUTTER = Object.freeze({ down: 0, half: 1.1, up: SHUTTER_H });      // m ouverts (fp/closing.js shutterLevel)
const HOURS_Y = 1.5;                 // horaires collés à hauteur des yeux
const LEAF_RATE = 4;                 // vitesse de coulissement des vantaux (1/s)
const SHUTTER_RATE = 1.2;            // vitesse du rideau métallique (1/s)
const LAMP_IDLE = 0.08;              // luminaire éteint : diffuseur à peine visible
const FILM_DAY = 0.3; const FILM_DUSK = 0.06;   // lumière du jour à travers le film du bureau, de jour puis le soir
const lerp = (a, b, t) => a + (b - a) * t;

function buildOutside(world, plan) {
  const { w, d } = plan.room;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), std(0x9a9da2)); ground.rotation.x = -Math.PI / 2; ground.position.copy(P(w / 2, d / 2, -0.06)); ground.receiveShadow = true;
  const walk = slab(-6, w + 6, -3.4, -WALL_T, -0.06, -0.02, std(0xc3c5ca, { roughness: 0.95 }), { cast: false });
  const curb = slab(-30, w + 30, -3.55, -3.4, -0.06, 0.0, std(0xd7d8da), { cast: false });
  const road = slab(-30, w + 30, -10.5, -3.55, -0.07, -0.045, std(0x4a4d52, { roughness: 0.9 }), { cast: false });
  const front = new THREE.Group(); front.add(ground, walk, curb, road);
  for (let i = -5; i < 9; i += 1) front.add(slab(w / 2 + i * 3 - 0.7, w / 2 + i * 3 + 0.7, -7.1, -6.95, -0.045, -0.04, std(0xf0f0ec), { cast: false }));
  const tex = buildingTexture(); tex.repeat.set(4, 1);
  const opposite = slab(-30, w + 30, -16, -12.5, 0, 11, std(0xffffff, { map: tex, roughness: 0.9 }), { cast: false, receive: false });
  front.add(opposite, slab(-30, w + 30, -12.5, -10.5, -0.06, -0.02, std(0xbfc1c5), { cast: false }));
  world.add(front);
}

function buildFloors(world, plan) {
  const { w, d } = plan.room;
  const rub = rubberTexture(); rub.repeat.set(w, d);
  world.add(slab(0, w, 0, d, -0.1, 0, std(0xffffff, { map: rub, roughness: 0.95 }), { cast: false }));
  const woodM = std(0xffffff, { map: woodTexture(), roughness: 0.55 });
  for (const z of parquetZones(plan)) {
    const m = woodM.clone(); m.map = woodM.map.clone(); m.map.repeat.set((z.x1 - z.x0) / 1.3, (z.z1 - z.z0) / 1.3); m.map.needsUpdate = true;
    world.add(slab(z.x0, z.x1, z.z0, z.z1, 0, 0.008, m, { cast: false }));
  }
  const reserve = plan.rooms.find((r) => r.id === 'reserve'); const con = concreteTexture(); con.repeat.set(2, 3);
  world.add(slab(reserve.x0, reserve.x1, reserve.z0, reserve.z1, 0, 0.008, std(0xffffff, { map: con, roughness: 0.8 }), { cast: false }));
  const door = plan.door;
  world.add(slab(door.x0 + 0.1, door.x1 - 0.1, 0.05, 1.0, 0, 0.012, std(0x23252a, { roughness: 1 }), { cast: false }));   // tapis d'entrée
}

// Mur extérieur : un groupe ancré au sol (sa hauteur se règle par scale.y en vue plan), plinthe et décors.
function buildWalls(world, plan, wallM) {
  const out = [];
  const plinthM = std(0x55595f, { roughness: 0.7 });
  for (const w of exteriorWalls(plan, WALL_T)) {
    const g = new THREE.Group(); g.add(slab(w.x0, w.x1, w.z0, w.z1, w.y0, w.y1, wallM));
    const ix = w.n.x < 0 ? w.x1 : w.n.x > 0 ? w.x0 : null;
    if (ix !== null) g.add(slab(ix - w.n.x * 0.012 - 0.006, ix - w.n.x * 0.012 + 0.006, 0, plan.room.d, 0, 0.09, plinthM, { cast: false }));
    else g.add(slab(0, plan.room.w, w.z0 - 0.018, w.z0 - 0.006, 0, 0.09, plinthM, { cast: false }));
    world.add(g); out.push({ group: g, n: { x: w.n.x, z: -w.n.z }, k: 1, deco: [], id: w.id });
  }
  return out;
}

function buildStripes(walls, plan) {
  const { w, d } = plan.room;
  const stripeM = std(0xff6a13, { roughness: 0.6 });
  const back = walls.find((x) => x.id === 'wall_back'); const left = walls.find((x) => x.id === 'wall_left');
  const stripe = slab(left ? 0 : 0, w, d - 0.02, d, 1.45, 1.67, stripeM, { cast: false });
  const mirror = slab(5.2, 10.4, d - 0.035, d - 0.005, 0.45, 2.05, new THREE.MeshStandardMaterial({ color: 0xf2f6f8, roughness: 0.08, metalness: 0.75, envMapIntensity: 2.2 }), { cast: false });
  const leftStripe = slab(0, 0.02, plan.rooms.find((r) => r.id === 'reserve').z1 + 0.1, d, 1.45, 1.67, stripeM, { cast: false });
  back.group.add(stripe, mirror); back.deco.push(stripe, mirror);
  left.group.add(leftStripe); left.deco.push(leftStripe);
  return stripeM;
}

// Façade vitrée pleine hauteur : soubassement, montants, traverse au niveau de la porte, vitrages, porte ouverte.
function buildFacade(world, plan) {
  const g = new THREE.Group(); const h = plan.room.h;
  const alu = std(0x2d3136, { roughness: 0.35, metalness: 0.7 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xcfe3ea, transparent: true, opacity: 0.14, roughness: 0.04, metalness: 0, depthWrite: false, envMapIntensity: 1.2 });
  const post = (x) => g.add(slab(x - PROFILE / 2, x + PROFILE / 2, -0.09, 0, 0, h, alu));
  const wallM = std(0xf2f1ec, { roughness: 0.92 });
  const piers = facadePiers(plan);
  for (const p of piers) g.add(slab(p.x0, p.x1, -0.12, 0.012, 0, h, wallM));   // 12 mm devant les montants : pas de scintillement
  // Film dépoli côté bureau : le jour passe (matière lumineuse, moins le soir), on ne voit pas dedans depuis la rue.
  const frost = frostTexture(); const film = std(0xffffff, { map: frost, roughness: 0.9, emissive: 0xffffff, emissiveMap: frost, emissiveIntensity: FILM_DAY });
  for (const s of facadePanels(plan, facadeSpans(plan, piers))) {
    g.add(slab(s.x0, s.x1, -0.08, 0, 0, KICK, alu));
    g.add(slab(s.x0, s.x1, -0.08, 0, DOOR_HEAD, DOOR_HEAD + PROFILE, alu));
    const pane = slab(s.x0, s.x1, -0.05, -0.038, KICK, h, glass, { cast: false, receive: false }); pane.renderOrder = 2; g.add(pane);
    if (s.frosted) g.add(slab(s.x0, s.x1, -0.036, -0.032, KICK, h, film, { cast: false }));
    [s.x0, s.x1, ...mullionXs(s)].forEach(post);
  }
  const door = plan.door;
  g.add(slab(door.x0, door.x1, -0.1, 0, DOOR_HEAD, DOOR_HEAD + 0.1, alu));
  const transom = slab(door.x0, door.x1, -0.05, -0.038, DOOR_HEAD + 0.1, h, glass, { cast: false, receive: false }); transom.renderOrder = 2; g.add(transom);
  g.add(slab(door.x0, door.x1, -0.12, 0.02, 0, 0.012, std(0x9aa0a8, { metalness: 0.6, roughness: 0.3 }), { cast: false }));
  g.add(slab(0, plan.room.w, -0.11, -0.09, h - 0.12, h, alu));
  world.add(g);
  return { group: g, n: { x: 0, z: 1 }, k: 1, deco: [], id: 'facade', film, leaves: buildLeaves(g, plan, alu, glass) };
}

// Porte automatique : deux vantaux vitrés qui coulissent quand quelqu'un approche ; horaires collés sur le vantail droit.
function buildLeaves(g, plan, alu, glass) {
  const door = plan.door; const half = (door.x1 - door.x0) / 2;
  const leaf = (x0) => {
    const l = new THREE.Group();
    l.add(slab(x0, x0 + half, -0.035, -0.015, 0.02, DOOR_HEAD - 0.02, glass, { cast: false, receive: false }));
    for (const [a, b] of [[x0, x0 + 0.04], [x0 + half - 0.04, x0 + half]]) l.add(slab(a, b, -0.04, -0.01, 0.02, DOOR_HEAD - 0.02, alu));
    l.add(slab(x0, x0 + half, -0.04, -0.01, 0.02, 0.1, alu), slab(x0, x0 + half, -0.04, -0.01, DOOR_HEAD - 0.08, DOOR_HEAD - 0.02, alu));
    return l;
  };
  const group = new THREE.Group(); g.add(group);
  const left = leaf(door.x0); const right = leaf(door.x0 + half); group.add(left, right);
  const notice = hoursNotice(); notice.position.copy(P(door.x0 + half + 0.24, -0.009, HOURS_Y)); right.add(notice);
  let open = 0;
  return {
    group,
    update(target, hours, dt) {
      open += (target - open) * Math.min(1, dt * LEAF_RATE);
      left.position.x = -open * (half - 0.05); right.position.x = open * (half - 0.05); notice.visible = hours;
    },
  };
}

// Enseigne au-dessus de la porte, côté rue, et la même à l'accueil, sur la cloison derrière le comptoir (première personne).
function buildSign(world, plan, fpOnly) {
  const cx = (plan.door.x0 + plan.door.x1) / 2;
  const signM = std(0xff6a13, { roughness: 0.5 });
  world.add(slab(cx - 1.15, cx + 1.15, -0.32, -0.2, 2.86, 3.3, signM, { cast: false }));
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.4), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  face.position.copy(P(cx, -0.325, 3.08)); world.add(face);
  const passage = plan.rooms.find((r) => r.id === 'passage'); const cz = (plan.counter.z0 + plan.counter.z1) / 2;
  fpOnly.add(slab(passage.x0, passage.x0 + 0.04, cz - 1.45, cz + 1.45, 2.5, 3.12, signM, { cast: false }));
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.51), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  inner.position.copy(P(passage.x0 + 0.045, cz, 2.82)); inner.rotation.y = Math.PI / 2; fpOnly.add(inner);
  let key = '';
  return (name, color, stripeM) => {
    const k = `${name}|${color}`; if (k === key) return; key = k;
    const g = c.getContext('2d'); g.clearRect(0, 0, 512, 96); g.fillStyle = '#fff'; g.font = '700 46px -apple-system, "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText((name || 'Ma salle').toUpperCase().slice(0, 18), 256, 50); tex.needsUpdate = true;
    signM.color.set(color); stripeM.color.set(color);
  };
}

// Rideau métallique devant la porte, enroulé dans son coffre : il se lit de l'intérieur à travers la porte vitrée.
function buildShutter(world, plan) {
  const door = plan.door; const cx = (door.x0 + door.x1) / 2; const wd = door.x1 - door.x0;
  const tex = slatTexture(); tex.repeat.set(1, 7);
  const geo = new THREE.BoxGeometry(wd, SHUTTER_H, 0.04); geo.translate(0, -SHUTTER_H / 2, 0);
  const panel = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.55 }));
  panel.position.copy(P(cx, -0.16, DOOR_HEAD + 0.08)); panel.castShadow = true;
  const group = new THREE.Group(); group.add(panel); world.add(group);
  group.add(slab(door.x0 - 0.08, door.x1 + 0.08, -0.36, -0.12, DOOR_HEAD + 0.08, DOOR_HEAD + 0.36, std(0x6c7178, { metalness: 0.5, roughness: 0.4 })));
  for (const x of [door.x0 - 0.06, door.x1 + 0.06]) group.add(slab(x - 0.03, x + 0.03, -0.2, -0.12, 0, DOOR_HEAD + 0.08, std(0x5d6168, { metalness: 0.5, roughness: 0.4 })));
  let y = 0;
  return { group, update: (target, dt) => {
    y += (target - y) * (1 - Math.exp(-dt * SHUTTER_RATE)); const left = Math.max(0.02, SHUTTER_H - y);
    panel.scale.y = left / SHUTTER_H; tex.repeat.y = 7 * (left / SHUTTER_H);
  } };
}

// Murs intérieurs (bureau, passage, réserve) d'après WALLS ; linteaux, chambranles et portes ouvertes (première personne).
function buildInterior(world, plan, wallM, fpOnly) {
  const inner = new THREE.Group(); world.add(inner);
  const capM = std(0xe8e2d8, { roughness: 0.3 });
  for (const w of plan.walls) {
    const low = w.y1 < plan.room.h;                // murets du passage : leur hauteur ne change pas en vue plan
    const [ox, oz] = w.x1 - w.x0 < w.z1 - w.z0 ? [0.02, 0] : [0, 0.02];   // le chant déborde des deux faces
    (w.y0 > 0 ? fpOnly : low ? world : inner).add(slab(w.x0, w.x1, w.z0, w.z1, w.y0, low ? w.y1 - 0.04 : w.y1, wallM));
    if (low) world.add(slab(w.x0 - ox, w.x1 + ox, w.z0 - oz, w.z1 + oz, w.y1 - 0.04, w.y1, capM));
  }
  const trim = std(0xf7f6f2, { roughness: 0.5 }); const leafM = std(0xd9cdb8, { roughness: 0.55 }); const greyM = std(0x83898f, { roughness: 0.5, metalness: 0.25 }); const handle = std(0xb9bec6, { roughness: 0.3, metalness: 0.8 });
  for (const o of plan.openings.filter((x) => x.y1 > 2)) {
    const t = 0.025; const x0 = o.x0 - t; const x1 = o.x1 + t;
    fpOnly.add(slab(x0, x1, o.z0 - 0.05, o.z0, 0, o.y1, trim), slab(x0, x1, o.z1, o.z1 + 0.05, 0, o.y1, trim), slab(x0, x1, o.z0 - 0.05, o.z1 + 0.05, o.y1, o.y1 + 0.06, trim));
    // Porte ouverte à 90° dans la pièce, du côté où le battant ne cache aucun meuble (fp/layout.js).
    const lf = doorLeaf(plan, o); const hd = lf.handle;
    fpOnly.add(slab(lf.x0, lf.x1, lf.z0, lf.z1, 0.01, o.y1 - 0.03, o.room === 'reserve' ? greyM : leafM));   // la « porte grise » des appels de Marc
    fpOnly.add(slab(hd.x - 0.03, hd.x + 0.03, hd.z - 0.02, hd.z + 0.02, 1.0, 1.03, handle, { cast: false }));
  }
  return inner;
}

// Plafond (dalles de 60 cm) et luminaires encastrés ; matière lumineuse partagée (allumée avec le courant).
function buildCeiling(plan, fpOnly) {
  const { w, d, h } = plan.room;
  const tex = ceilingTexture(); tex.repeat.set(w / 0.6, d / 0.6);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), std(0xffffff, { map: tex, roughness: 0.95 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.copy(P(w / 2, d / 2, h)); fpOnly.add(ceil);
  const lampM = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, emissive: 0xfff6e8, emissiveIntensity: 0, roughness: 0.4 });
  const frameM = std(0xd7d8d4, { roughness: 0.4, metalness: 0.3 });
  for (const f of ceilingFixtures(plan)) {
    const [lx, lz] = f.room === 'hall' ? [0.24, 1.2] : [0.6, 0.6];
    fpOnly.add(slab(f.x - lx / 2 - 0.02, f.x + lx / 2 + 0.02, f.z - lz / 2 - 0.02, f.z + lz / 2 + 0.02, h - 0.02, h - 0.004, frameM, { cast: false }));
    fpOnly.add(slab(f.x - lx / 2, f.x + lx / 2, f.z - lz / 2, f.z + lz / 2, h - 0.03, h - 0.01, lampM, { cast: false, receive: false }));
  }
  return lampM;
}

function buildLights(world, plan) {
  const { w, d, h } = plan.room;
  const hemi = new THREE.HemisphereLight(0xf3f5ff, 0x8f8a82, 0.9);
  const key = new THREE.DirectionalLight(0xfff4e6, 1.6); key.position.copy(P(w / 2 + 2.5, d / 2 - 3, 14)); key.target.position.copy(P(w / 2, d / 2)); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 2, far: 30 }); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.03;
  const sun = new THREE.DirectionalLight(0xffe2bf, 1.1); sun.position.copy(P(w / 2 - 7, -14, 7)); sun.target.position.copy(P(w / 2, d / 2));
  const points = roomLights(plan).map((l) => { const p = new THREE.PointLight(0xfff1df, 0, l.room === 'hall' ? 11 : 4.5, 1.6); p.position.copy(P(l.x, l.z, h - 0.35)); p.userData.room = l.room; return p; });
  world.add(hemi, key, key.target, sun, sun.target, ...points);
  return { hemi, key, sun, points };
}

export function buildRoom(world, plan) {
  const wallM = std(0xf2f1ec, { roughness: 0.92 });
  buildOutside(world, plan); buildFloors(world, plan);
  const fpOnly = new THREE.Group(); world.add(fpOnly);
  const walls = [...buildWalls(world, plan, wallM), buildFacade(world, plan)];
  const stripeM = buildStripes(walls, plan);
  const inner = buildInterior(world, plan, wallM, fpOnly);
  const lampM = buildCeiling(plan, fpOnly);
  const paint = buildSign(world, plan, fpOnly); const shutter = buildShutter(world, plan);
  const lights = buildLights(world, plan);
  let view = 'fp'; let powerT = -1; let dusk = 0; let calm = 1;
  const sky = new THREE.Color();

  function setView(v) {
    view = v; fpOnly.visible = v !== 'plan';
    inner.scale.y = v === 'plan' ? PLAN_INNER / plan.room.h : 1;
    if (v !== 'plan') for (const wl of walls) { wl.k = 1; wl.group.scale.y = 1; wl.deco.forEach((o) => { o.visible = true; }); }
  }
  // Vue plan : le mur qui fait face à la caméra s'abaisse pour laisser voir la salle (lissé).
  function planWalls(yaw, dt) {
    if (view !== 'plan') return;
    const cx = Math.sin(yaw); const cz = Math.cos(yaw); const a = 1 - Math.exp(-dt * 9);
    for (const wl of walls) {
      const target = (wl.n.x * cx + wl.n.z * cz > 0.35 ? PLAN_LOW : PLAN_MID) / plan.room.h;
      wl.k += (target - wl.k) * a; wl.group.scale.y = wl.k; wl.deco.forEach((o) => { o.visible = wl.k > DECO_MIN_K; });
    }
  }
  const facade = walls.find((w) => w.id === 'facade');
  facade.deco.push(shutter.group, facade.leaves.group);
  // Objet accroché à un mur extérieur (commande, affiche) : masqué en vue plan quand ce mur s'abaisse.
  function addDeco(wallId, objs) { const wl = walls.find((w) => w.id === wallId); if (wl) wl.deco.push(...objs); }
  // Courant, rideau, porte automatique, lumière du soir (fp/closing.js). Renvoie la couleur du ciel.
  function update(state, dt, { doorOpen = false } = {}) {
    const F = state.quests.flags;
    facade.leaves.update(doorOpen ? 1 : 0, Boolean(F.hours), dt);
    if (F.power && powerT < 0) powerT = 0;
    if (powerT >= 0 && powerT < 1) powerT += dt;
    const on = powerT < 0 ? 0 : powerT < 0.15 ? 1 : powerT < 0.3 ? 0.1 : powerT < 0.45 ? 1 : powerT < 0.6 ? 0.2 : 1;
    // Rideau baissé, la salle se calme : néons plus bas dans la salle, le bureau garde sa lumière.
    const ease = Math.min(1, dt * 0.8); calm += (lampsOf(state) - calm) * ease; dusk += (duskOf(state) - dusk) * ease;
    lampM.emissiveIntensity = LAMP_IDLE + on * 2.3 * calm;
    for (const p of lights.points) p.intensity = on * (p.userData.room === 'hall' ? 9 * calm : 2.2);
    shutter.update(SHUTTER[shutterLevel(state)], dt);
    facade.film.emissiveIntensity = lerp(FILM_DAY, FILM_DUSK, dusk);
    lights.key.intensity = lerp(0.45, 1.5, on) * lerp(0.5, 1, calm); lights.hemi.intensity = lerp(0.55, 0.85, on) * lerp(1, 0.8, dusk);
    lights.sun.intensity = lerp(1.3, 0.35, dusk); lights.sun.color.setHSL(lerp(0.09, 0.06, dusk), lerp(0.55, 0.85, dusk), lerp(0.86, 0.66, dusk));
    return sky.setHSL(lerp(0.58, 0.63, dusk), lerp(0.35, 0.3, dusk), lerp(0.82, 0.3, dusk));
  }
  return { setView, planWalls, update, addDeco, paintSign: (name, color) => paint(name, color, stripeM), lights };
}
