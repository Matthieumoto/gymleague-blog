// Poussière soulevée par un drap ou un balai : des volutes douces qui montent, s'étalent et retombent, bien visibles dans la lumière. Chaque
// origine a la sienne : grand nuage du drap, petites bouffées au ras du balai, grains qui flottent dans le jour de la vitrine. Tableaux créés une
// fois ; invisible et sans calcul quand plus rien ne vole.
import * as THREE from 'three';

const COUNT = 320;
const LIFE = 1.9;                    // s, à peu près
// size : m, à la naissance (elle s'étale ensuite) ; alpha : opacité au plus fort. Beaucoup de volutes se superposent : chacune reste légère.
export const PUFFS = Object.freeze({ cloth: Object.freeze({ size: 0.55, alpha: 0.24 }), sweep: Object.freeze({ size: 0.38, alpha: 0.19 }), mote: Object.freeze({ size: 0.05, alpha: 0.6 }) });
const SPREAD = 1.5;                  // taille d'une volute à la fin de sa vie, en tailles de départ, en plus de la première
const LIFT_SPEED = 0.5;              // m/s : le tissu qui se soulève moins vite garde sa poussière
const PER_SEC = 270;
const DRAG = 2.4;
const ORIGIN = Object.freeze({ x: 0, y: 0, z: 0 });
const COLOR = Object.freeze([0.86, 0.80, 0.69]);      // la poussière du sol, prise par la lumière

function puffTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let k = 0; k <= 8; k += 1) { const r = k / 8; grad.addColorStop(r, `rgba(255,255,255,${(Math.exp(-5.5 * r * r) * (1 - r)).toFixed(3)})`); }
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createDust(parent) {
  const pos = new Float32Array(COUNT * 3); const col = new Float32Array(COUNT * 4); const vel = new Float32Array(COUNT * 3); const age = new Float32Array(COUNT).fill(LIFE); const life = new Float32Array(COUNT).fill(LIFE);
  const wide = new Float32Array(COUNT); const born = new Float32Array(COUNT); const peak = new Float32Array(COUNT);      // taille affichée, taille de départ, opacité au plus fort
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4)); geo.setAttribute('taille', new THREE.BufferAttribute(wide, 1));
  const mat = new THREE.PointsMaterial({ size: 1, map: puffTexture(), transparent: true, depthWrite: false, vertexColors: true });
  mat.onBeforeCompile = (shader) => { shader.vertexShader = `attribute float taille;\n${shader.vertexShader}`.replace('gl_PointSize = size;', 'gl_PointSize = size * taille;'); }; mat.customProgramCacheKey = () => 'volutes';
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.visible = false; parent.add(points);
  let next = 0; let debt = 0; let live = 0; let seed = 4099;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  function spawn(x, y, z, vx, vy, vz, { size, alpha }) {
    const k = next; next = (next + 1) % COUNT; const a = k * 3;
    pos[a] = x; pos[a + 1] = y + 0.01; pos[a + 2] = z;
    vel[a] = vx * 0.35 + (rnd() - 0.5) * 0.3; vel[a + 1] = Math.max(0, vy) * 0.3 + rnd() * 0.22; vel[a + 2] = vz * 0.35 + (rnd() - 0.5) * 0.3;
    age[k] = 0; life[k] = LIFE * (0.6 + 0.6 * rnd()); col.set(COLOR, k * 4); col[k * 4 + 3] = 0; born[k] = size * (0.7 + 0.6 * rnd()); wide[k] = born[k]; peak[k] = alpha;
  }
  return {
    // Volutes parties des points du tissu qui montent assez vite. at : place du drap dans le repère du nuage.
    lift(cloth, dt, at = ORIGIN) {
      debt += PER_SEC * dt * Math.min(1, cloth.maxSpeed / 2);
      for (let guard = 0; debt >= 1 && guard < 40; guard += 1) {
        const i = Math.floor(rnd() * cloth.count) * 3; const { pos: p, prev: q } = cloth; const inv = 480;
        const vy = (p[i + 1] - q[i + 1]) * inv; if (vy < LIFT_SPEED) continue;
        spawn(p[i] + at.x, p[i + 1] + at.y, p[i + 2] + at.z, (p[i] - q[i]) * inv, vy, (p[i + 2] - q[i + 2]) * inv, PUFFS.cloth); debt -= 1; live = 1;
      }
      if (debt > 2) debt = 2;
    },
    // n volutes autour d'un point { x, y, z }, poussées à la vitesse push (m/s) : balai, toile qui tombe, grains dans la lumière (kind).
    puff(at, push, n, spread = 0.12, kind = 'sweep') { for (let k = 0; k < n; k += 1) spawn(at.x + (rnd() - 0.5) * 2 * spread, at.y + rnd() * spread * 0.4, at.z + (rnd() - 0.5) * 2 * spread, push.x, push.y, push.z, PUFFS[kind]); if (n > 0) live = 1; },
    // Des années de poussière quittent un drap d'un coup : n volutes parties de toute l'étoffe.
    shake(cloth, n, at = ORIGIN) { for (let k = 0; k < n; k += 1) { const i = Math.floor(rnd() * cloth.count) * 3; const p = cloth.pos; spawn(p[i] + at.x, p[i + 1] + at.y, p[i + 2] + at.z, (rnd() - 0.5) * 1.2, 0.5 + rnd() * 0.9, (rnd() - 0.5) * 1.2, PUFFS.cloth); } live = 1; },
    // Lumière de la salle, de 0 à 1 : la poussière ne brille pas toute seule dans le noir.
    setLight(k) { mat.color.setScalar(k); },
    update(dt) {
      if (!live) return;
      live = 0; const keep = Math.exp(-DRAG * dt);
      for (let k = 0; k < COUNT; k += 1) {
        const a = k * 3; age[k] += dt; const t = age[k] / life[k];
        if (t >= 1) { col[k * 4 + 3] = 0; continue; }
        live += 1;
        for (let c = 0; c < 3; c += 1) { vel[a + c] *= keep; pos[a + c] += vel[a + c] * dt; }
        pos[a + 1] -= 0.03 * dt * t;
        col[k * 4 + 3] = peak[k] * Math.min(1, t * 8) * (1 - t) ** 1.4; wide[k] = born[k] * (1 + SPREAD * t);
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.attributes.taille.needsUpdate = true; points.visible = live > 0;
    },
    points, get live() { return live; },
    dispose() { live = 0; parent.remove(points); geo.dispose(); mat.map.dispose(); mat.dispose(); },
  };
}
