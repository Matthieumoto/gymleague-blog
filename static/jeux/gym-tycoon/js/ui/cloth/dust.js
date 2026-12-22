// Poussière soulevée par le drap : quelques dizaines de volutes douces, presque transparentes, qui montent, s'étalent et
// retombent. Tableaux créés une fois ; invisible et sans calcul quand plus rien ne vole.
import * as THREE from 'three';

const COUNT = 320;
const LIFE = 1.9;                    // s, à peu près
const ALPHA = 0.045;                 // une volute est à peine visible, c'est leur nombre qui fait le nuage
const LIFT_SPEED = 0.5;              // m/s : le tissu qui se soulève moins vite garde sa poussière
const PER_SEC = 270;
const DRAG = 2.4;
const COLOR = Object.freeze([0.80, 0.77, 0.71]);

function puffTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let k = 0; k <= 8; k += 1) { const r = k / 8; grad.addColorStop(r, `rgba(255,255,255,${(Math.exp(-5.5 * r * r) * (1 - r)).toFixed(3)})`); }
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createDust(parent) {
  const pos = new Float32Array(COUNT * 3); const col = new Float32Array(COUNT * 4); const vel = new Float32Array(COUNT * 3); const age = new Float32Array(COUNT).fill(LIFE); const life = new Float32Array(COUNT).fill(LIFE);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const mat = new THREE.PointsMaterial({ size: 0.62, map: puffTexture(), transparent: true, depthWrite: false, vertexColors: true });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.visible = false; parent.add(points);
  let next = 0; let debt = 0; let live = 0; let seed = 4099;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  function spawn(x, y, z, vx, vy, vz) {
    const k = next; next = (next + 1) % COUNT; const a = k * 3;
    pos[a] = x; pos[a + 1] = y + 0.01; pos[a + 2] = z;
    vel[a] = vx * 0.35 + (rnd() - 0.5) * 0.3; vel[a + 1] = Math.max(0, vy) * 0.3 + rnd() * 0.22; vel[a + 2] = vz * 0.35 + (rnd() - 0.5) * 0.3;
    age[k] = 0; life[k] = LIFE * (0.6 + 0.6 * rnd()); col.set(COLOR, k * 4); col[k * 4 + 3] = 0;
  }
  return {
    // Volutes parties des points du tissu qui montent assez vite.
    lift(cloth, dt) {
      debt += PER_SEC * dt * Math.min(1, cloth.maxSpeed / 2);
      for (let guard = 0; debt >= 1 && guard < 40; guard += 1) {
        const i = Math.floor(rnd() * cloth.count) * 3; const { pos: p, prev: q } = cloth; const inv = 480;
        const vy = (p[i + 1] - q[i + 1]) * inv; if (vy < LIFT_SPEED) continue;
        spawn(p[i], p[i + 1], p[i + 2], (p[i] - q[i]) * inv, vy, (p[i + 2] - q[i + 2]) * inv); debt -= 1; live = 1;
      }
      if (debt > 2) debt = 2;
    },
    update(dt) {
      if (!live) return;
      live = 0; const keep = Math.exp(-DRAG * dt);
      for (let k = 0; k < COUNT; k += 1) {
        const a = k * 3; age[k] += dt; const t = age[k] / life[k];
        if (t >= 1) { col[k * 4 + 3] = 0; continue; }
        live += 1;
        for (let c = 0; c < 3; c += 1) { vel[a + c] *= keep; pos[a + c] += vel[a + c] * dt; }
        pos[a + 1] -= 0.03 * dt * t;
        col[k * 4 + 3] = ALPHA * Math.min(1, t * 8) * (1 - t) ** 1.4;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; points.visible = live > 0;
    },
    get live() { return live; },
    dispose() { live = 0; parent.remove(points); geo.dispose(); mat.map.dispose(); mat.dispose(); },
  };
}
