// « Avant » : la même salle avec le rendu actuel du jeu. Machines de ui/machines.js, silhouettes de ui/people.js, textures dessinées de
// ui/materials.js, faux miroir, bandeau, lumières et environnement recopiés de ui/room.js et ui/render.js (salle allumée, de jour).
import * as THREE from 'three';
import { buildMachine } from '../ui/machines.js';
import { createPerson, updatePerson } from '../ui/people.js';
import { rubberTexture, woodTexture, concreteTexture, ceilingTexture, std, slab } from '../ui/materials.js';
import { ROOM, RAW, ENTRY, DESK, BAY, MACHINES, FURNITURE, PLACES } from './plan.js';
import { CAST, onRoute } from './cast.js';
import { FIXTURES } from './shell.js';
import { P } from './shapes.js';

const PEOPLE = 13;

function floor(texture, x0, x1, z0, z1, y = 0) {
  const t = texture; t.repeat.set(x1 - x0, z1 - z0); const o = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), std(0xffffff, { map: t, roughness: 0.95 })); o.rotation.x = -Math.PI / 2; o.position.copy(P((x0 + x1) / 2, (z0 + z1) / 2, y)); o.receiveShadow = true;
  return o;
}

function shell() {
  const g = new THREE.Group(); const { w, d, h } = ROOM; const wall = std(0xf2f1ec, { roughness: 0.92 }); const stripe = std(0xff6a13, { roughness: 0.6 }); const alu = std(0x2d3136, { roughness: 0.35, metalness: 0.7 });
  g.add(floor(concreteTexture(), 0, RAW.x, 0, RAW.z), floor(woodTexture(), RAW.x, w, 0, ENTRY), floor(woodTexture(), RAW.x, DESK.x, ENTRY, RAW.z), floor(woodTexture(), 0, DESK.x, RAW.z, DESK.z), floor(rubberTexture(), DESK.x, w, ENTRY, DESK.z), floor(rubberTexture(), 0, w, DESK.z, d));
  g.add(slab(0, w, d, d + 0.15, 0, h, wall), slab(-0.15, 0, 0, d, 0, h, wall), slab(w, w + 0.15, 0, d, 0, h, wall), slab(0, BAY.x0, -0.12, 0, 0, h, wall), slab(BAY.x1, w, -0.12, 0, 0, h, wall));
  g.add(slab(0, w, d - 0.02, d, 1.45, 1.67, stripe, { cast: false }), slab(0, 0.02, RAW.z, d, 1.45, 1.67, stripe, { cast: false }));
  const { mirror: m } = PLACES; g.add(slab(m.x - m.w / 2, m.x + m.w / 2, d - 0.035, d - 0.005, m.y - m.h / 2, m.y + m.h / 2, new THREE.MeshStandardMaterial({ color: 0xf2f6f8, roughness: 0.08, metalness: 0.75, envMapIntensity: 2.2 }), { cast: false }));
  const tex = ceilingTexture(); tex.repeat.set(w / 0.6, d / 0.6); const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), std(0xffffff, { map: tex, roughness: 0.95 })); ceil.rotation.x = Math.PI / 2; ceil.position.copy(P(w / 2, d / 2, h)); g.add(ceil);
  const lamp = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, emissive: 0xfff6e8, emissiveIntensity: 2.38, roughness: 0.4 }); for (const f of FIXTURES) g.add(slab(f.x - 0.6, f.x + 0.6, f.z - 0.12, f.z + 0.12, h - 0.03, h - 0.01, lamp, { cast: false, receive: false }));
  g.add(slab(BAY.x0, BAY.x1, -0.08, 0, 0, 0.1, alu)); for (let i = 0; i <= 8; i += 1) { const x = BAY.x0 + ((BAY.x1 - BAY.x0) * i) / 8; g.add(slab(x - 0.03, x + 0.03, -0.09, 0, 0, h, alu)); }
  g.add(slab(-10, 22, -9.3, -9, 0, 9, std(0xc9c2b6, { roughness: 0.95 })), slab(-10, 22, -9, -0.1, -0.2, -0.02, std(0x9c9c9a, { roughness: 1 })));
  const desk = FURNITURE.find((f) => f.id === 'comptoir'); g.add(slab(desk.x - 1, desk.x + 1, desk.z - 0.3, desk.z + 0.3, 0, 1.05, std(0xb98a5a, { roughness: 0.7 })));
  return g;
}

function machine({ model, x, z, rot }) { const o = buildMachine(model); o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); o.position.copy(P(x, z)); o.rotation.y = rot * Math.PI / 2; return o; }

// Anciennes silhouettes aux mêmes postes, avec leurs animations d'origine.
function crowd(group, machines) {
  const people = CAST.slice(0, PEOPLE).map((p) => { const mesh = createPerson(p.id); group.add(mesh); return { ...p, mesh }; }); let time = 0;
  return (dt) => {
    time += dt; people.forEach((p, i) => {
      const station = machines.get(p.station) ?? null; const r = p.route ? onRoute(p.route, time + i * 1.7) : null; const at = station?.group.position;
      updatePerson(p.mesh, { x: r?.x ?? p.x ?? at.x, z: r?.z ?? p.z ?? -at.z, heading: r?.heading ?? p.heading, state: station && !r ? 'use' : 'walk' }, dt, time, r ? null : station);
    });
  };
}

export function buildBefore(renderer) {
  const group = new THREE.Group(); group.name = 'avant'; const machines = new Map(MACHINES.map((m) => [m.id, { group: machine(m), defId: m.model }])); group.add(shell(), ...[...machines.values()].map((m) => m.group)); const update = crowd(group, machines);
  const lights = new THREE.Group(); const { w, d, h } = ROOM; const key = new THREE.DirectionalLight(0xfff4e6, 1.5); key.position.copy(P(w / 2 + 2.5, d / 2 - 3, 14)); key.target.position.copy(P(w / 2, d / 2)); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 2, far: 30 }); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.03;
  const sun = new THREE.DirectionalLight(0xffe2bf, 1.3); sun.position.copy(P(w / 2 - 7, -14, 7)); sun.target.position.copy(P(w / 2, d / 2)); lights.add(new THREE.HemisphereLight(0xf3f5ff, 0x8f8a82, 0.85), key, key.target, sun, sun.target);
  for (const x of [3, 9]) { const p = new THREE.PointLight(0xfff1df, 9, 11, 1.6); p.position.copy(P(x, d / 2, h - 0.35)); lights.add(p); }
  const env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), new THREE.MeshBasicMaterial({ color: 0x8a8d93, side: THREE.BackSide })));
  for (const [x, y, z, ew, eh, ed] of [[0, 2.9, 0, 6, 0.1, 2], [-4.9, 1.5, 0, 0.1, 2, 5], [4.9, 1.8, 2, 0.1, 1.5, 3]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(ew, eh, ed), new THREE.MeshBasicMaterial({ color: 0xffffff })); l.position.set(x, y, z); env.add(l); }
  const pm = new THREE.PMREMGenerator(renderer); const environment = pm.fromScene(env, 0.04).texture; pm.dispose();
  return { group, update, lights, environment, intensity: 0.55, tone: THREE.ACESFilmicToneMapping, exposure: 1.05, background: new THREE.Color(0xcfdbe8) };
}
