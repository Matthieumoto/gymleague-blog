// Rideau métallique devant la porte : lames bombées qui montent une à une dans leur coffre. Il se lit de l'intérieur, à travers la porte
// vitrée. Une seule géométrie pour toutes les lames ; les lots de dessin (batch.js) les réunissent en un appel.
import * as THREE from 'three';
import { DOOR_HEAD } from '../fp/room-plan.js';
import { tileUv } from './pbr.js';
import { P } from './materials.js';
import { block } from './shapes.js';

const SLAT = Object.freeze({ h: 0.1, bulge: 0.016, steps: 6 });
const DEPTH = 0.16;                  // m : écart entre la façade et le tablier
const RATE = 1.2;                    // vitesse du rideau (1/s)
const BOX = Object.freeze({ low: 0.08, high: 0.36, near: 0.12, far: 0.36 });
const STEEL = 0x9da1a6;              // tôle galvanisée : lisible même à contre-jour, courant coupé
export const SHUTTER = Object.freeze({ down: 0, half: 1.1, up: DOOR_HEAD + SLAT.h });

// Lame bombée de w mètres, son bas à l'origine ; elle se voit des deux côtés.
function slatGeometry(w) {
  const at = []; const { h, bulge, steps } = SLAT;
  const point = (i) => { const t = i / steps; return [t * h, bulge * Math.sin(Math.PI * t)]; };
  for (let i = 0; i < steps; i += 1) {
    const [y0, d0] = point(i); const [y1, d1] = point(i + 1); const a = [-w / 2, y0, d0]; const b = [w / 2, y0, d0]; const c = [w / 2, y1, d1]; const e = [-w / 2, y1, d1];
    at.push(a, b, c, a, c, e, a, c, b, a, e, c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at.flat(), 3)); g.computeVertexNormals();
  return tileUv(g, 'metal-peint');
}

// Renvoie { group, trims, update(hauteur ouverte voulue, dt) }.
export function buildShutter(world, { pbr, plan }) {
  const { door } = plan; const width = door.x1 - door.x0; const group = new THREE.Group(); group.name = 'rideau'; const use = { color: STEEL }; const steel = pbr.get('metal-peint', use); const geometry = slatGeometry(width); const count = Math.ceil((DOOR_HEAD + BOX.low) / SLAT.h);
  const slats = Array.from({ length: count }, (_, i) => { const o = new THREE.Mesh(geometry, steel); o.position.copy(P((door.x0 + door.x1) / 2, -DEPTH, i * SLAT.h)); o.castShadow = true; o.receiveShadow = true; group.add(o); return o; });
  group.add(block(pbr, 'metal-peint', door.x0 - 0.08, door.x1 + 0.08, -BOX.far, -BOX.near, DOOR_HEAD + BOX.low, DOOR_HEAD + BOX.high, { use }));
  for (const x of [door.x0 - 0.06, door.x1 + 0.06]) group.add(block(pbr, 'metal-peint', x - 0.03, x + 0.03, -0.2, -0.12, 0, DOOR_HEAD + BOX.low, { use }));
  world.add(group); let open = null;
  return { group, get open() { return open ?? 0; },
    update(target, dt) {
      open = open === null ? target : open + (target - open) * (1 - Math.exp(-dt * RATE)); if (Math.abs(target - open) < 0.002) open = target;
      slats.forEach((o, i) => { const y = i * SLAT.h + open; o.position.y = y; o.visible = y < DOOR_HEAD + BOX.low; });
    } };
}
