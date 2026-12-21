// Décor de la salle : sol en dalles, murs, miroirs, affiche, enseigne, comptoir, bureau, plantes. Aucune règle de jeu ici.
// Repère de la scène : x vers la droite, y vertical, la salle s'enfonce vers -z (le jeu pousse z vers le fond, P() l'inverse).
import * as THREE from 'three';
import { ROOM, DOOR, FIXED } from '../sim/geometry.js';

const P = (x, z, y = 0) => new THREE.Vector3(x, y, -z);
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0, ...o });
const box = (w, h, d, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.castShadow = true; o.receiveShadow = true; return o; };
const canvasTex = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};

function tileTexture() {
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#d9dce1'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2200; i += 1) { g.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${Math.random() * 0.06})` : `rgba(0,0,0,${Math.random() * 0.04})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.strokeStyle = '#c3c7ce'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(ROOM.w, ROOM.d); return t;
}

function posterTexture() {
  return canvasTex(512, 300, (g, w, h) => {
    g.fillStyle = '#17191d'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ff6a13'; g.fillRect(0, 0, 14, h);
    g.fillStyle = '#fff'; g.font = '700 74px -apple-system, "Inter", Arial, sans-serif'; g.textBaseline = 'middle';
    g.fillText('GYM', 48, 92); g.fillStyle = '#ff6a13'; g.fillText('LEAGUE', 48, 168);
    g.fillStyle = '#9aa0aa'; g.font = '500 26px -apple-system, "Inter", Arial, sans-serif'; g.fillText('Chaque séance compte.', 48, 240);
  });
}

function signTexture(name, accent) {
  return canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = accent; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 28); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 58; g.font = `700 ${size}px -apple-system, "Inter", Arial, sans-serif`;
    const text = (name || 'Gym Tycoon').toUpperCase();
    while (g.measureText(text).width > w - 60 && size > 20) { size -= 2; g.font = `700 ${size}px -apple-system, "Inter", Arial, sans-serif`; }
    g.fillText(text, w / 2, h / 2 + 3);
  });
}

function plant(x, z) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.4, 20), mat(0xb5835a, { roughness: 0.7 })); pot.position.y = 0.2; pot.castShadow = true; g.add(pot);
  const leaf = [[0, 0.75, 0, 0.3], [0.14, 0.62, 0.08, 0.2], [-0.15, 0.66, -0.05, 0.22], [0.02, 1.0, 0.04, 0.2], [-0.08, 0.5, 0.15, 0.16]];
  leaf.forEach(([lx, ly, lz, r], i) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mat(i % 2 ? 0x3f9d5a : 0x2f8a4b, { roughness: 0.9 })); m.position.set(lx, ly, lz); m.castShadow = true; g.add(m); });
  g.position.copy(P(x, z)); return g;
}

export function buildRoom(world, accent) {
  const accentMats = [];
  const accentMat = (o = {}) => { const m = mat(accent, o); accentMats.push(m); return m; };
  const WALL_H = 3.0; const FRONT_H = 0.6; const T = 0.2;

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), mat(0xe9eaee)); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03; ground.receiveShadow = true; world.add(ground);
  const pave = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.6), mat(0xcfd2d8)); pave.rotation.x = -Math.PI / 2; pave.position.copy(P(ROOM.w / 2, -1.8, -0.02)); pave.receiveShadow = true; world.add(pave);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), new THREE.MeshStandardMaterial({ map: tileTexture(), roughness: 0.75, metalness: 0.02 }));
  floor.rotation.x = -Math.PI / 2; floor.position.copy(P(ROOM.w / 2, ROOM.d / 2, 0)); floor.receiveShadow = true; world.add(floor);

  const wallM = mat(0xe9ebef, { roughness: 0.95 });
  const wall = (x0, x1, z0, z1, h) => { const m = box(x1 - x0, h, z1 - z0, wallM); m.position.copy(P((x0 + x1) / 2, (z0 + z1) / 2, h / 2)); world.add(m); return m; };
  wall(-T, ROOM.w + T, ROOM.d, ROOM.d + T, WALL_H);
  wall(-T, 0, 0, ROOM.d, WALL_H); wall(ROOM.w, ROOM.w + T, 0, ROOM.d, WALL_H);
  wall(0, DOOR.x0, -T, 0, FRONT_H); wall(DOOR.x1, ROOM.w, -T, 0, FRONT_H);
  for (const x of [DOOR.x0, DOOR.x1]) { const post = box(0.1, 2.2, 0.1, mat(0x2a2d33, { metalness: 0.3, roughness: 0.5 })); post.position.copy(P(x, -0.06, 1.1)); world.add(post); }

  // Bandeau de couleur du club sur les murs, miroirs et affiche au fond.
  const band = box(ROOM.w, 0.14, 0.02, accentMat()); band.position.copy(P(ROOM.w / 2, ROOM.d - 0.011, 1.05)); world.add(band);
  for (const side of [0, ROOM.w]) { const b = box(0.02, 0.14, ROOM.d, accentMat()); b.position.copy(P(side + (side ? -0.011 : 0.011), ROOM.d / 2, 1.05)); world.add(b); }
  const glass = mat(0xb9d4e8, { roughness: 0.12, metalness: 0.1, emissive: 0x6fa6cf, emissiveIntensity: 0.35 });
  for (const x of [2.7, 9.3]) { const m = box(3.0, 1.9, 0.03, glass); m.castShadow = false; m.position.copy(P(x, ROOM.d - 0.02, 1.55)); world.add(m); }
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.29), new THREE.MeshStandardMaterial({ map: posterTexture(), roughness: 0.9 })); poster.position.copy(P(ROOM.w / 2, ROOM.d - 0.015, 1.7)); world.add(poster);

  // Tapis d'entrée et enseigne inclinée vers la caméra.
  const doorMat = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.x1 - DOOR.x0 - 0.2, 1.0), mat(0x2f3238, { roughness: 1 })); doorMat.rotation.x = -Math.PI / 2; doorMat.position.copy(P((DOOR.x0 + DOOR.x1) / 2, 0.7, 0.012)); doorMat.receiveShadow = true; world.add(doorMat);
  const signBoard = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false })); signBoard.position.copy(P((DOOR.x0 + DOOR.x1) / 2, -0.15, 2.45)); signBoard.rotation.x = -0.6; world.add(signBoard);

  // Éléments fixes : comptoir, réserve, bureau.
  for (const f of FIXED) {
    const h = f.id === 'counter' ? 1.05 : f.id === 'reserve' ? 0.08 : 0.75;
    const color = f.id === 'counter' ? 0x23262c : f.id === 'reserve' ? 0xb8bcc4 : 0xb7bbc3;
    const m = box(f.x1 - f.x0, h, f.z1 - f.z0, mat(color, { roughness: f.id === 'counter' ? 0.5 : 0.85 })); m.position.copy(P((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2, h / 2)); world.add(m);
  }
  const counter = FIXED.find((f) => f.id === 'counter'); const desk = FIXED.find((f) => f.id === 'staff'); const reserve = FIXED.find((f) => f.id === 'reserve');
  const strip = box(counter.x1 - counter.x0 - 0.2, 0.16, 0.02, accentMat({ roughness: 0.4 })); strip.position.copy(P((counter.x0 + counter.x1) / 2, counter.z0 - 0.011, 0.62)); world.add(strip);
  const reader = box(0.16, 0.05, 0.2, mat(0x0f1114)); reader.position.copy(P(counter.x1 - 0.5, 1.8, 1.075)); world.add(reader);
  const tablet = box(0.34, 0.03, 0.24, mat(0x0f1114)); tablet.position.copy(P(counter.x0 + 0.6, 1.8, 1.07)); tablet.rotation.x = 0.35; world.add(tablet);
  const monitor = box(0.62, 0.38, 0.04, mat(0x0f1114)); monitor.position.copy(P((desk.x0 + desk.x1) / 2, desk.z1 - 0.2, 0.96)); world.add(monitor);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.32), new THREE.MeshBasicMaterial({ color: 0x4aa3ff, toneMapped: false })); screen.position.copy(P((desk.x0 + desk.x1) / 2, desk.z1 - 0.2 - 0.025, 0.96)); world.add(screen);
  const outline = new THREE.Mesh(new THREE.PlaneGeometry(reserve.x1 - reserve.x0 - 0.1, reserve.z1 - reserve.z0 - 0.1), new THREE.MeshBasicMaterial({ color: 0xe6b422, transparent: true, opacity: 0.18 })); outline.rotation.x = -Math.PI / 2; outline.position.copy(P((reserve.x0 + reserve.x1) / 2, (reserve.z0 + reserve.z1) / 2, 0.09)); world.add(outline);

  world.add(plant(11.45, 9.2), plant(0.55, 9.3), plant(11.4, 3.7));

  let lastKey = '';
  const refreshSign = (name, color) => {
    const key = `${name}|${color}`; if (key === lastKey) return; lastKey = key;
    signBoard.material.map?.dispose(); signBoard.material.map = signTexture(name, color); signBoard.material.needsUpdate = true;
  };
  return {
    setLook(name, color) { const c = new THREE.Color(color); for (const m of accentMats) m.color.copy(c); refreshSign(name, color); },
  };
}
