// Dehors en formes simples : trottoir, chaussée et façade d'en face. Montré en vue plan, où la rue réaliste est coupée, et à la place de
// cette rue si ses fichiers manquent.
import * as THREE from 'three';
import { buildingTexture, std, slab, P } from './materials.js';
import { WALL_T } from './room-shell.js';

export function buildSimpleOutside(world, plan) {
  const { w, d } = plan.room; const group = new THREE.Group(); group.name = 'dehors-simple'; group.visible = false; world.add(group); const flat = { cast: false };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), std(0x8f9296)); ground.rotation.x = -Math.PI / 2; ground.position.copy(P(w / 2, d / 2, -0.06)); ground.receiveShadow = true;
  group.add(ground, slab(-6, w + 18, -3.4, -WALL_T, -0.06, -0.02, std(0xa9abb0, { roughness: 0.95 }), flat), slab(-30, w + 30, -3.55, -3.4, -0.06, 0, std(0xb9babd), flat), slab(-30, w + 30, -10.5, -3.55, -0.07, -0.045, std(0x4a4d52, { roughness: 0.9 }), flat), slab(-30, w + 30, -12.5, -10.5, -0.06, -0.02, std(0xbfc1c5), flat));
  const paint = std(0xf0f0ec); for (let i = -5; i < 9; i += 1) group.add(slab(w / 2 + i * 3 - 0.7, w / 2 + i * 3 + 0.7, -7.1, -6.95, -0.045, -0.04, paint, flat));
  const tex = buildingTexture(); tex.repeat.set(4, 1); const opposite = slab(-30, w + 30, -16, -12.5, 0, 11, std(0xffffff, { map: tex, roughness: 0.9 }), { cast: false, receive: false }); group.add(opposite);
  return group;
}
