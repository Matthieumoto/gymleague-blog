// Personnages : silhouette articulée (tête, cheveux, buste, bras, jambes) et animations simples (marche, course, développé couché, vélo…).
// Un client qui attend la décision du joueur lève la main, un disque « ! » flotte au-dessus de sa tête (caché par les murs).
// Tout vient de l'état du visiteur ; aucune règle ici. Repère local : l'avant de la personne regarde vers -z, comme les machines.
import * as THREE from 'three';
import { CFG } from '../data/config.js';
import { atKiosk } from '../sim/visits.js';

const SKIN = [0xf1c8a4, 0xe0ac84, 0xc58c63, 0x9a6a46, 0x6f4a31];
const HAIR = [0x1c1410, 0x3a2416, 0x6b4a2a, 0xb98a4b, 0x8a8f96, 0x2b2b2f];
const BOTTOM = [0x1d2230, 0x2a2d33, 0x23303f, 0x3a2a2a];
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const SHIRTS = [0x2f6fde, 0xe5484d, 0x30a46c, 0xf5a524, 0x8e4ec6, 0x12a594, 0xf76b15, 0x3e63dd, 0xd6409f, 0x1d1d1f, 0xf2f2f2, 0x6e56cf];
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, metalness: 0, ...o });
const caps = (r, len, m) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), m); o.castShadow = true; return o; };

// Place du corps sur chaque machine, dans le repère de la machine (l'avant est -z), et pose à jouer. Le corps a son origine aux pieds, hanches
// à 90 cm : assis, il est donc posé plus bas que l'assise. Hauteurs mesurées sur les modèles réalistes.
const HIPS = 0.9; const FLESH = 0.1;
const seat = (y) => Number((y + FLESH - HIPS).toFixed(3));
const SEATS = Object.freeze({
  bench: { pos: [0, 0.6, 0.32], pose: 'press' },
  treadmill: { pos: [0, 0.28, 0.12], pose: 'run' },
  bike_upright: { pos: [0, seat(0.95), 0.34], pose: 'bike' },
  pec_fly: { pos: [0, seat(0.5), -0.2], pose: 'fly' },
  lat_pulldown: { pos: [0, seat(0.5), -0.12], pose: 'pull' },
  cable_station: { pos: [0, 0, 0.48], pose: 'pull' },
  rower: { pos: [0, seat(0.4), 0.2], pose: 'bike' },
  pullup_bar: { pos: [0, 0.35, 0.05], pose: 'pull' },
  incline_bench: { pos: [0, 0.6, 0.3], pose: 'press' },
  leg_curl: { pos: [0, seat(0.59), 0.28], pose: 'legcurl' },
  dumbbell_rack: { pos: null, pose: 'curl' },
  kettlebell_rack: { pos: null, pose: 'swing' },
  carry_lane: { pos: null, pose: 'carry' },
});

export function createPerson(personId) {
  const h = hash(personId) >>> 0;   // non signé : un indice négatif donnait une couleur absente (personnage tout blanc)
  const skin = mat(SKIN[h % SKIN.length], { roughness: 0.7 });
  const shirt = mat(SHIRTS[(h >>> 7) % SHIRTS.length], { roughness: 0.75 });
  const pants = mat(BOTTOM[(h >>> 3) % BOTTOM.length]);
  const hairM = mat(HAIR[(h >>> 5) % HAIR.length], { roughness: 0.9 });
  const root = new THREE.Group(); const yaw = new THREE.Group(); const tilt = new THREE.Group(); const body = new THREE.Group();
  root.add(yaw); yaw.add(tilt); tilt.add(body);

  const torso = caps(0.15, 0.36, shirt); torso.scale.set(1.18, 1, 0.74); torso.position.y = 1.2; body.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), skin); head.position.y = 1.66; head.castShadow = true; body.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.122, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hairM); hair.position.set(0, 1.675, 0.012); hair.rotation.x = -0.15; body.add(hair);
  if (h % 5 === 0) { const tail = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), hairM); tail.position.set(0, 1.62, 0.13); body.add(tail); }
  for (const s of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), mat(0x15171b)); eye.position.set(s * 0.04, 1.675, -0.106); body.add(eye); }

  const limb = (x, y, r, len, m, cy) => { const g = new THREE.Group(); g.position.set(x, y, 0); const c = caps(r, len, m); c.position.y = cy; g.add(c); body.add(g); return g; };
  const legL = limb(-0.085, 0.9, 0.068, 0.62, pants, -0.44); const legR = limb(0.085, 0.9, 0.068, 0.62, pants, -0.44);
  for (const leg of [legL, legR]) { const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.2), mat(0xf4f4f6, { roughness: 0.6 })); shoe.position.set(0, -0.83, -0.04); shoe.castShadow = true; leg.add(shoe); }
  const armL = limb(-0.225, 1.42, 0.048, 0.46, skin, -0.3); const armR = limb(0.225, 1.42, 0.048, 0.46, skin, -0.3);
  const sleeveL = caps(0.056, 0.1, shirt); sleeveL.position.y = -0.08; armL.add(sleeveL); const sleeveR = sleeveL.clone(); armR.add(sleeveR);

  root.userData = { px: null, pz: null, phase: 0, heading: 0, rig: { yaw, tilt, body, legL, legR, armL, armR }, seed: (h % 628) / 100 };
  return root;
}

// Main levée : disque blanc avec « ! » et anneau orange du temps qui reste, toujours tourné vers la caméra. Dessiné sur un
// canevas par personne (aucune police : barre et point), redessiné une fois par seconde au plus.
const ALERT_Y = 2.12; const ALERT_SIZE = 0.36; const ALERT_PX = 128; const RING_W = 13;
function drawAlert(g, share) {
  const c = ALERT_PX / 2; const top = -Math.PI / 2;
  g.clearRect(0, 0, ALERT_PX, ALERT_PX);
  g.fillStyle = 'rgba(29,29,31,.35)'; g.beginPath(); g.arc(c, c, 63, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(c, c, 61, 0, Math.PI * 2); g.fill();
  g.lineWidth = RING_W; g.lineCap = 'round';
  g.strokeStyle = '#e3e3e8'; g.beginPath(); g.arc(c, c, 51, 0, Math.PI * 2); g.stroke();
  if (share > 0) { g.strokeStyle = '#ff6a13'; g.beginPath(); g.arc(c, c, 51, top, top + Math.PI * 2 * Math.min(1, share)); g.stroke(); }
  g.fillStyle = '#1d1d1f'; g.beginPath(); g.roundRect(57, 33, 14, 40, 7); g.fill(); g.beginPath(); g.arc(c, 88, 8, 0, Math.PI * 2); g.fill();
}
export function alertSprite() {
  const c = document.createElement('canvas'); c.width = ALERT_PX; c.height = ALERT_PX; const g = c.getContext('2d');
  const map = g ? new THREE.CanvasTexture(c) : null; if (map) map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial(map ? { map, toneMapped: false } : { color: 0xff6a13, toneMapped: false }));
  sprite.scale.set(ALERT_SIZE, ALERT_SIZE, 1); sprite.renderOrder = 8; sprite.userData = { g, map, second: null };
  return sprite;
}
// Montre ou cache l'icône (créée au premier besoin), avec un léger flottement. left : secondes de jeu avant la décision d'office.
export function setAlert(m, on, T, left) {
  const ud = m.userData;
  if (on && !ud.alert) { ud.alert = alertSprite(); m.add(ud.alert); }
  if (!ud.alert) return;
  ud.alert.visible = on;
  if (!on) return;
  ud.alert.position.set(0, ALERT_Y + Math.sin(T * 3 + ud.seed) * 0.04, 0);
  const a = ud.alert.userData; const second = Math.ceil((left ?? CFG.decisionTimeoutSec) / CFG.speeds.normal);
  if (a.g && a.second !== second) { a.second = second; drawAlert(a.g, (second * CFG.speeds.normal) / CFG.decisionTimeoutSec); a.map.needsUpdate = true; }
}

const turn = (cur, target, k) => { let d = ((target - cur + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return cur + d * Math.min(1, k); };
const tmp = new THREE.Vector3(); const LEG = 0.86;      // m de la hanche à la semelle : en courant, le corps descend quand les jambes s'ouvrent

function reset(r) {
  r.yaw.rotation.set(0, 0, 0); r.tilt.rotation.set(0, 0, 0); r.body.position.set(0, 0, 0); r.body.rotation.set(0, 0, 0);
  for (const l of [r.legL, r.legR, r.armL, r.armR]) l.rotation.set(0, 0, 0);
}

function applyPose(r, pose, T, phase, seed) {
  const s = Math.sin; const a = T + seed;
  switch (pose) {
    case 'walk': { const sw = s(phase) * 0.75; r.legL.rotation.x = sw; r.legR.rotation.x = -sw; r.armL.rotation.x = -sw * 0.8; r.armR.rotation.x = sw * 0.8; r.body.position.y = Math.abs(s(phase)) * 0.025; break; }
    case 'carry': { const sw = s(phase) * 0.5; r.legL.rotation.x = sw; r.legR.rotation.x = -sw; r.armL.rotation.x = -0.9; r.armR.rotation.x = -0.9; r.armL.rotation.z = 0.2; r.armR.rotation.z = -0.2; r.body.position.y = Math.abs(s(phase)) * 0.02; break; }
    case 'run': { const sw = s(a * 11) * 0.75; r.legL.rotation.x = sw; r.legR.rotation.x = -sw; r.armL.rotation.x = -sw * 0.9 - 0.4; r.armR.rotation.x = sw * 0.9 - 0.4; r.body.position.y = LEG * (Math.cos(sw) - 1) + Math.abs(s(a * 11)) * 0.05; r.tilt.rotation.x = -0.12; break; }
    case 'press': { r.tilt.rotation.x = Math.PI / 2; r.yaw.rotation.y = Math.PI; const p = 1.15 + (s(a * 2.6) * 0.5 + 0.5) * 0.42; r.armL.rotation.x = p; r.armR.rotation.x = p; r.legL.rotation.x = -0.95; r.legR.rotation.x = -0.95; break; }
    case 'bike': { const sw = s(a * 6); r.legL.rotation.x = -1.15 + sw * 0.5; r.legR.rotation.x = -1.15 - sw * 0.5; r.armL.rotation.x = -0.95; r.armR.rotation.x = -0.95; r.tilt.rotation.x = -0.18; break; }
    case 'fly': { const o = (s(a * 2.4) * 0.5 + 0.5); r.legL.rotation.x = -1.45; r.legR.rotation.x = -1.45; r.legL.rotation.z = 0.12; r.legR.rotation.z = -0.12; r.armL.rotation.x = -1.35; r.armR.rotation.x = -1.35; r.armL.rotation.z = 0.15 + (1 - o) * 0.7; r.armR.rotation.z = -0.15 - (1 - o) * 0.7; break; }
    case 'pull': { const o = (s(a * 2.2) * 0.5 + 0.5); r.legL.rotation.x = -1.4; r.legR.rotation.x = -1.4; r.armL.rotation.x = -2.5 + o * 1.2; r.armR.rotation.x = -2.5 + o * 1.2; r.armL.rotation.z = 0.35; r.armR.rotation.z = -0.35; break; }
    case 'legcurl': { const o = (s(a * 2.2) * 0.5 + 0.5); r.legL.rotation.x = -1.4 + o * 0.9; r.legR.rotation.x = -1.4 + o * 0.9; r.armL.rotation.x = -0.5; r.armR.rotation.x = -0.5; break; }
    case 'curl': { const o = (s(a * 3.2) * 0.5 + 0.5); r.armL.rotation.x = -o * 1.9; r.armR.rotation.x = -(1 - o) * 1.9; break; }
    case 'swing': { const o = (s(a * 3) * 0.5 + 0.5); r.armL.rotation.x = -0.4 - o * 1.2; r.armR.rotation.x = -0.4 - o * 1.2; r.armL.rotation.z = 0.12; r.armR.rotation.z = -0.12; r.body.position.y = -o * 0.07; r.tilt.rotation.x = -0.25 + o * 0.35; break; }
    case 'raise': { const w = s(a * 5); r.armR.rotation.x = -2.85 + w * 0.06; r.armR.rotation.z = -0.3 + w * 0.22; r.armL.rotation.x = 0.06; r.body.position.y = s(a * 1.4) * 0.006; break; }
    case 'badge': { r.armR.rotation.x = 1.15 + s(a * 6) * 0.03; r.armR.rotation.z = -0.18; r.armL.rotation.x = 0.06; break; }
    case 'wait': { r.armL.rotation.x = 0.06 + s(a * 1.4) * 0.03; r.armR.rotation.x = 0.06 - s(a * 1.4) * 0.03; r.body.position.y = s(a * 1.4) * 0.006; break; }
    default: break;
  }
}

// `station` : { group, defId } du poste utilisé, ou null. Retourne rien : modifie le groupe.
export function updatePerson(m, v, dt, T, station) {
  const ud = m.userData; const r = ud.rig;
  const x = v.x; const z = -v.z;
  if (ud.px === null) { ud.px = x; ud.pz = z; }
  const dx = x - ud.px; const dz = z - ud.pz; const dist = Math.hypot(dx, dz); ud.px = x; ud.pz = z;
  reset(r);
  const asking = v.state === 'wait_decision' && Boolean(v.askPlayer);
  setAlert(m, asking && !ud.quiet, T, v.timer);
  const seat = v.state === 'use' && station ? SEATS[station.defId] : null;
  if (seat?.pos) {
    station.group.updateMatrixWorld(true);
    tmp.set(...seat.pos); station.group.localToWorld(tmp); m.position.copy(tmp);
    ud.heading = turn(ud.heading, station.group.rotation.y, 0.5); m.rotation.y = ud.heading;
    applyPose(r, seat.pose, T, 0, ud.seed); return;
  }
  m.position.set(x, 0, z);
  if (seat) {
    const c = new THREE.Vector3(); station.group.getWorldPosition(c);
    ud.heading = turn(ud.heading, Math.atan2(-(c.x - x), -(c.z - z)), 0.35); m.rotation.y = ud.heading;
    applyPose(r, seat.pose === 'carry' ? 'walk' : seat.pose, T, (ud.phase += 0.12), ud.seed); return;
  }
  // Cap de la marche : celui de la simulation s'il est fourni (scène : rotation.y = −cap), sinon le sens du déplacement.
  // Immobile, il se tourne vers ce que la simulation lui fait regarder (le joueur au comptoir, l'écran de la borne).
  const walkHeading = Number.isFinite(v.heading) ? -v.heading : Math.atan2(-dx, -dz);
  if (dist > 0.002) { ud.phase += dist * 4.6; ud.heading = turn(ud.heading, walkHeading, 0.3); m.rotation.y = ud.heading; applyPose(r, 'walk', T, ud.phase, ud.seed); } else { if (Number.isFinite(v.heading)) ud.heading = turn(ud.heading, walkHeading, Math.min(1, dt * 7)); m.rotation.y = ud.heading; applyPose(r, asking ? 'raise' : atKiosk(v) ? 'badge' : 'wait', T, 0, ud.seed); }
}
