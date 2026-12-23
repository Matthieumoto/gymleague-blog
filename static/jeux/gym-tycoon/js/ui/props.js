// Mobilier fixe et commandes : comptoir face à la salle (clochette, caisse, terminal), portillon, bureau (table, chaise, écran
// du PC, clavier, téléphone, interrupteur général), réserve (étagère, cartons, chariot, vanne d'eau), commande du rideau,
// borne de badge (kiosk.js), horaires et ticket. Positions lues dans le plan du local (Game.plan()) et dans data/hotspots.js : aucune coordonnée
// recopiée. Aucune règle : l'état du jeu ne fait que montrer ou cacher (horaires posés, ticket accroché, drap du châssis :
// storedsheet.js). Dans le jeu, les modèles réalistes de furniture.js prennent leur place, groupe par groupe ; ces formes simples servent
// quand un fichier manque.
import * as THREE from 'three';
import { HOTSPOTS } from '../data/hotspots.js';
import { bellSpot, tillSpot, phoneSpot, storedSpot, doorLeaf } from '../fp/layout.js';
import { std, slab, P, createScreen } from './materials.js';
import { buildKiosk } from './kiosk.js';
import { createStoredSheet } from './storedsheet.js';
import { buildTrolleyReal, createFurniture } from './furniture.js';
import { HUNG, furnishing } from '../fp/furnishing.js';

const byId = (list, id) => list.find((e) => e.id === id);
const DARK = 0x24262b;

function mesh(geo, m, at, { cast = true } = {}) {
  const o = new THREE.Mesh(geo, m); o.position.copy(at); o.castShadow = cast; o.receiveShadow = true;
  return o;
}

// Le comptoir est long selon z : les clients sont côté +x (salle), le personnel côté −x (passage).
function buildCounter(g, plan) {
  const c = plan.counter; const top = c.y1;
  g.add(slab(c.x0 + 0.03, c.x1 - 0.03, c.z0 + 0.03, c.z1 - 0.03, 0, top - 0.04, std(0x2e3035, { roughness: 0.6 })));
  g.add(slab(c.x0 - 0.02, c.x1 + 0.04, c.z0 - 0.03, c.z1 + 0.03, top - 0.04, top, std(0xe8e2d8, { roughness: 0.3 })));
  g.add(slab(c.x1 - 0.03, c.x1 - 0.02, c.z0 + 0.03, c.z1 - 0.03, 0.12, top - 0.1, std(0xb9a27c, { roughness: 0.55 })));   // façade bois côté clients
  const b = bellSpot(plan); const brass = std(0xc9a447, { roughness: 0.25, metalness: 0.9 });
  g.add(mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.015, 20), std(DARK), P(b.x, b.z, b.y + 0.007)));
  g.add(mesh(new THREE.SphereGeometry(0.04, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), brass, P(b.x, b.z, b.y + 0.015)));
  const t = tillSpot(plan);
  g.add(slab(t.x - 0.12, t.x + 0.16, t.z - 0.2, t.z + 0.2, t.y, t.y + 0.09, std(0x1c1d20, { roughness: 0.5 })));
  const screen = slab(t.x - 0.01, t.x + 0.01, t.z - 0.13, t.z + 0.13, t.y + 0.11, t.y + 0.29, std(0x0f1012, { emissive: 0x1b3a6a, emissiveIntensity: 0.7 }));
  screen.rotation.z = -0.35; g.add(screen);                                                                          // incliné vers le personnel
  g.add(slab(c.x1 - 0.3, c.x1 - 0.12, t.z - 0.62, t.z - 0.52, top, top + 0.035, std(0x141518)));                    // terminal de carte, à portée du client
}

// Portillon du personnel, ouvert à 90° vers le passage, contre le muret du fond.
function buildGate(g, plan) {
  const o = byId(plan.openings, 'staff_gate'); const wall = byId(plan.walls, 'wing_low'); const x1 = o.x1 - 0.04;
  g.add(slab(x1 - o.width + 0.08, x1, wall.z0 - 0.05, wall.z0 - 0.01, 0.1, o.y1 - 0.08, std(0x2e3035, { roughness: 0.6 })));
}

// Renvoie l'écran du PC (materials.js createScreen).
function buildOffice(g, plan) {
  const desk = byId(plan.furniture, 'desk'); const chair = byId(plan.furniture, 'chair'); const pc = plan.pc;
  const wood = std(0xe2d6c2, { roughness: 0.45 }); const metal = std(0x3a3d43, { roughness: 0.4, metalness: 0.6 });
  g.add(slab(desk.x0, desk.x1, desk.z0, desk.z1, desk.y1 - 0.035, desk.y1, wood));
  for (const x of [desk.x0 + 0.02, desk.x1 - 0.05]) g.add(slab(x, x + 0.03, desk.z0 + 0.04, desk.z1 - 0.04, 0, desk.y1 - 0.035, metal));
  g.add(slab(desk.x0 + 0.05, desk.x1 - 0.05, desk.z1 - 0.06, desk.z1 - 0.04, 0.3, desk.y1 - 0.035, metal));
  // Écran du PC : la face lumineuse regarde la chaise. Elle s'éclaire elle-même : la couleur ne dépend pas des lampes.
  const screen = createScreen(); const cx = (pc.x0 + pc.x1) / 2;
  g.add(slab(pc.x0, pc.x1, pc.z0, pc.z1, pc.y0, pc.y1, std(0x15161a, { roughness: 0.4 })));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(pc.x1 - pc.x0 - 0.03, pc.y1 - pc.y0 - 0.03), new THREE.MeshBasicMaterial({ map: screen.map, toneMapped: false }));
  face.position.copy(P(cx, pc.z0 - 0.002, (pc.y0 + pc.y1) / 2)); g.add(face);
  g.add(slab(cx - 0.025, cx + 0.025, pc.z1, pc.z1 + 0.03, desk.y1, pc.y0 + 0.05, metal), slab(cx - 0.11, cx + 0.11, pc.z0 - 0.04, pc.z1 + 0.06, desk.y1, desk.y1 + 0.012, metal));
  g.add(slab(cx - 0.22, cx + 0.22, pc.z0 - 0.42, pc.z0 - 0.28, desk.y1, desk.y1 + 0.018, std(0x2a2c30, { roughness: 0.7 })));      // clavier
  g.add(slab(cx + 0.3, cx + 0.36, pc.z0 - 0.38, pc.z0 - 0.28, desk.y1, desk.y1 + 0.02, std(0x2a2c30)));                              // souris
  const ph = phoneSpot(plan);
  g.add(slab(ph.x - 0.08, ph.x + 0.08, ph.z - 0.1, ph.z + 0.1, desk.y1, desk.y1 + 0.05, std(0x1e1f23, { roughness: 0.5 })));
  g.add(slab(ph.x - 0.085, ph.x - 0.035, ph.z - 0.1, ph.z + 0.1, desk.y1 + 0.05, desk.y1 + 0.08, std(0x1e1f23, { roughness: 0.5 })));
  // Chaise de bureau tournée vers la table.
  const ccx = (chair.x0 + chair.x1) / 2; const ccz = (chair.z0 + chair.z1) / 2; const fabric = std(0x30343b, { roughness: 0.9 });
  g.add(slab(chair.x0, chair.x1, chair.z0, chair.z1, 0.44, 0.5, fabric));
  g.add(slab(chair.x0 + 0.02, chair.x1 - 0.02, chair.z0, chair.z0 + 0.05, 0.55, chair.y1, fabric));
  g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 10), metal, P(ccx, ccz, 0.26)));
  g.add(mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.03, 5), metal, P(ccx, ccz, 0.06)));
  g.add(slab(chair.x0 + 0.03, chair.x0 + 0.06, chair.z0 + 0.1, chair.z1 - 0.12, 0.55, 0.62, metal), slab(chair.x1 - 0.06, chair.x1 - 0.03, chair.z0 + 0.1, chair.z1 - 0.12, 0.55, 0.62, metal));
  return screen;
}

// Étagère métallique et cartons de la réserve.
function buildReserve(g, plan) {
  const s = byId(plan.furniture, 'shelves'); const metal = std(0x8c9097, { roughness: 0.45, metalness: 0.5 });
  const cardboard = [0xc49a62, 0xb88d55, 0xd0a874];
  for (const z of [s.z0 + 0.02, (s.z0 + s.z1) / 2 - 0.02, s.z1 - 0.06]) for (const x of [s.x0 + 0.02, s.x1 - 0.06]) g.add(slab(x, x + 0.04, z, z + 0.04, 0, s.y1, metal));
  const levels = [0.12, 0.62, 1.12, 1.62];
  levels.forEach((y, li) => {
    g.add(slab(s.x0 + 0.02, s.x1 - 0.02, s.z0 + 0.02, s.z1 - 0.02, y, y + 0.025, metal));
    let z = s.z0 + 0.08;
    for (let k = 0; z < s.z1 - 0.4; k += 1) {
      const d = 0.3 + ((li * 3 + k) % 3) * 0.08; const h = 0.22 + ((li + k * 2) % 3) * 0.06;
      g.add(slab(s.x0 + 0.05, s.x1 - 0.06, z, z + d, y + 0.025, y + 0.025 + h, std(cardboard[(li + k) % 3], { roughness: 0.95 })));
      z += d + 0.07;
    }
  });
}
// Chariot du châssis. Renvoie son plateau et sa poignée, sur lesquels le drap se pose ; g absent : ces deux formes seulement.
function buildTrolley(g) {
  const t = storedSpot(); const deck = std(0x3d6fb0, { roughness: 0.55 }); const metal = std(0x8c9097, { roughness: 0.45, metalness: 0.5 });
  const cart = [slab(t.x - 0.32, t.x + 0.32, t.z - 0.48, t.z + 0.48, 0.12, 0.16, deck), slab(t.x - 0.3, t.x + 0.3, t.z + 0.44, t.z + 0.48, 0.16, 0.95, metal)];
  if (!g) return cart; g.add(...cart);
  for (const [dx, dz] of [[-0.25, -0.4], [0.25, -0.4], [-0.25, 0.4], [0.25, 0.4]]) g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 14), std(DARK), P(t.x + dx, t.z + dz, 0.06)));
  return cart;
}
// Drap simulé du châssis : créé au premier besoin (partie où il n'est pas encore sorti), rendu à la carte une fois ramassé.
function createSheetKeeper(g, plan, cart, real) {
  const room = byId(plan.rooms, 'reserve'); const leaf = doorLeaf(plan, byId(plan.openings, 'reserve_door')); let sheet = null;
  const around = [byId(plan.furniture, 'shelves'), { ...leaf, y1: 2 }];
  return {
    get sheet() { return sheet; },
    update(out, dt, camera) {
      if (!out && !sheet?.drape.covered) { sheet?.dispose(); sheet = createStoredSheet(g, { at: storedSpot(), room, trolley: cart, around, real }); }
      sheet?.update(dt, out, camera);
      if (sheet?.gone) sheet = null;
    },
  };
}

// Commandes fixées aux murs, aux points d'action de data/hotspots.js. Chacune dans son groupe : en vue plan, elle
// disparaît avec le mur abaissé qui la porte.
function buildControls() {
  // Interrupteur général : coffret au mur gauche du bureau, manette rouge sur fond jaune, gaine qui monte au plafond.
  const b = HOTSPOTS.breaker; const grey = std(0xd9dadc, { roughness: 0.5 });
  const breaker = new THREE.Group();
  breaker.add(slab(0, 0.09, b.z - 0.2, b.z + 0.2, b.y - 0.28, b.y + 0.28, grey));
  breaker.add(slab(0.09, 0.1, b.z - 0.16, b.z + 0.16, b.y - 0.22, b.y + 0.22, std(0xc4c6c9, { roughness: 0.4 })));
  breaker.add(slab(0.1, 0.106, b.z - 0.07, b.z + 0.07, b.y - 0.1, b.y + 0.1, std(0xe1b12c, { roughness: 0.5 })));
  breaker.add(slab(0.106, 0.15, b.z - 0.02, b.z + 0.02, b.y - 0.06, b.y + 0.06, std(0xc8312f, { roughness: 0.45 })));
  breaker.add(slab(0, 0.035, b.z - 0.02, b.z + 0.02, b.y + 0.28, 2.5, grey));
  // Treuil du rideau : boîtier, bras de manivelle, poignée.
  const c = HOTSPOTS.curtain; const curtain = new THREE.Group(); const steel = std(0xb7bbc2, { metalness: 0.8, roughness: 0.3 });
  curtain.add(slab(c.x - 0.055, c.x + 0.055, 0, 0.07, c.y - 0.12, c.y + 0.13, std(0x3a3d43, { roughness: 0.5 })), slab(c.x - 0.011, c.x + 0.011, 0.07, 0.095, c.y - 0.16, c.y + 0.016, steel));
  curtain.add(mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.095, 16), std(0x9a7448, { roughness: 0.6 }), P(c.x, 0.14, c.y - 0.15)).rotateX(Math.PI / 2));
  const w = HOTSPOTS.water; const pipe = std(0xb8bcc2, { roughness: 0.3, metalness: 0.8 }); const water = new THREE.Group();
  // Vanne d'eau : colonne au mur gauche de la réserve, volant rouge tourné vers la pièce, étiquette bleue.
  water.add(slab(0.01, 0.05, w.z - 0.02, w.z + 0.02, 0, 2.4, pipe), slab(0, 0.06, w.z - 0.035, w.z + 0.035, w.y - 0.06, w.y + 0.06, pipe));
  const wheel = mesh(new THREE.TorusGeometry(0.075, 0.013, 8, 24), std(0xc8312f, { roughness: 0.5 }), P(w.x + 0.08, w.z, w.y));
  wheel.rotation.y = Math.PI / 2; water.add(wheel);
  for (const turn of [0, Math.PI / 2]) { const spoke = mesh(new THREE.BoxGeometry(0.012, 0.14, 0.014), std(0xc8312f, { roughness: 0.5 }), P(w.x + 0.08, w.z, w.y)); spoke.rotation.x = turn; water.add(spoke); }
  water.add(slab(0.05, w.x + 0.08, w.z - 0.012, w.z + 0.012, w.y - 0.012, w.y + 0.012, pipe), slab(0, 0.008, w.z + 0.09, w.z + 0.27, w.y + 0.12, w.y + 0.22, std(0x2f6fb8, { roughness: 0.6 })));
  return { breaker, curtain, water };
}

// Affiches dessinées dans un canvas (horaires, ticket) : simples lignes, aucun texte de marque.
function paper(w, h, lines, { color = '#fbfaf7', ink = '#2b2d31', side = THREE.FrontSide } = {}) {
  const c = document.createElement('canvas'); c.width = 128; c.height = Math.round((128 * h) / w); const x = c.getContext('2d');
  x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); x.fillStyle = ink;
  lines.forEach(([y, len, thick]) => x.fillRect(12, y * c.height, len * (c.width - 24), thick));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), std(0xffffff, { map: t, roughness: 0.9, side }));
}

function buildTicket() {
  const k = HOTSPOTS.ticket;
  const ticket = new THREE.Group();
  ticket.add(slab(k.x - 0.03, k.x - 0.01, k.z - 0.1, k.z + 0.1, k.y - 0.14, k.y + 0.14, std(0x3b2f25, { roughness: 0.6 })));
  const sheet = paper(0.16, 0.24, [[0.15, 0.7, 4], [0.32, 0.9, 2], [0.42, 0.6, 2], [0.62, 0.8, 2]], { color: '#f3ecd9' });
  sheet.position.copy(P(k.x - 0.005, k.z, k.y)); sheet.rotation.y = Math.PI / 2; ticket.add(sheet);
  const mount = new THREE.Group(); mount.add(ticket);   // mount : vue plan ; ticket : accroché ou non
  return { mount, ticket };
}
// Horaires collés sur le vantail droit de la porte automatique (room.js le fait coulisser).
export function hoursNotice() {
  return paper(0.24, 0.32, [[0.12, 0.8, 6], [0.3, 0.9, 3], [0.42, 0.7, 3], [0.54, 0.9, 3], [0.66, 0.6, 3]], { side: THREE.DoubleSide });
}

// tools : { stage, floor } une fois les fichiers chargés ; sans eux, tout est en formes simples (tests, fichiers absents).
// Renvoie update(state, dt, camera, { hour, phone, shutter, hello }) et mounts : objets accrochés à un mur extérieur (id du mur → objets), pour room.addDeco.
// realBench : le banc rangé au chariot est-il le vrai modèle ? still, onCue : voir furniture.js.
export function buildProps(world, plan, { stage = null, floor = null, realBench = false, still, onCue } = {}) {
  const g = new THREE.Group(); world.add(g); const real = stage ? createFurniture(g, plan, { stage, floor, still, onCue }) : null; const has = (name) => Boolean(real?.groups[name]);
  if (!has('comptoir')) buildCounter(g, plan); const screen = has('bureau') ? null : buildOffice(g, plan); if (!real) buildGate(g, plan);
  const { mount, ticket } = buildTicket(); g.add(mount); const facade = []; const left = [mount];
  if (!has('commandes') || !real) { const { breaker, curtain, water } = buildControls(); if (!has('commandes')) { g.add(breaker, water); left.unshift(breaker, water); } if (!real) { g.add(curtain); facade.push(curtain); } }
  if (real) { facade.push(real.curtain); left.push(...HUNG.wall_left.map(real.object).filter(Boolean)); }
  if (!has('reserve')) buildReserve(g, plan); const cartReal = real ? buildTrolleyReal(stage.pbr) : null; if (cartReal) { g.add(cartReal); stage.batch.add(cartReal); }
  const keeper = createSheetKeeper(g, plan, buildTrolley(real ? null : g), realBench); const kiosk = has('borne') ? null : buildKiosk(g, plan);
  return {
    mounts: { facade, wall_left: left }, floor: () => real?.floorList() ?? [],
    get storedSheet() { return keeper.sheet; }, setView: (v) => real?.setView(v), press: () => real?.press(),
    update(state, dt = 0, camera = null, { hour, phone, shutter, hello, dry } = {}) {
      const F = state.quests.flags; keeper.update(Boolean(F.chassisOut), dt, camera);
      ticket.visible = Boolean(F.ticketHung); kiosk?.update(state); real?.update(state, dt, { hour, phone, shutter, hello, dry });
      screen?.show({ name: state.clubName, color: state.paint?.color ?? '#ff6a13', on: Boolean(F.power) });
    },
    // Un coin en formes simples dont les fichiers sont tous arrivés depuis : tout est à refaire.
    get stale() { return Boolean(real) && Object.entries(furnishing(plan)).some(([name, list]) => !real.groups[name] && list.every((f) => stage.assets.has(f.model))); },
    dispose() { keeper.sheet?.dispose(); real?.dispose(); if (cartReal) stage.batch.remove(cartReal); g.traverse((o) => { if (!o.isMesh || o === cartReal || o.parent === cartReal) return; o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); }); g.removeFromParent(); },
  };
}
