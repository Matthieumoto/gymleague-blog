// Étincelles d'une pièce ou d'une zone finie : un seul lot de points pour tout le jeu, créé au chargement, dessiné seulement pendant
// l'effet. Suite de nombres fixe : rien n'est tiré du hasard de la partie.
import * as THREE from 'three';

const COUNT = 160; const LIFE = 0.95; const FALL = 0.9;      // points ; s ; m/s² : elles montent, ralentissent et retombent à peine
const BURST = Object.freeze({ small: 26, strong: 64 });

function glintTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'); const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  f.addColorStop(0, 'rgba(255,255,255,1)'); f.addColorStop(0.16, 'rgba(255,248,224,0.9)'); f.addColorStop(0.42, 'rgba(255,236,190,0.22)'); f.addColorStop(1, 'rgba(255,230,170,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(255,250,235,0.8)'; for (const [w, h] of [[52, 1.6], [1.6, 52]]) { g.beginPath(); g.ellipse(32, 32, w / 2, h / 2, 0, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createSparks({ still = () => false } = {}) {
  const pos = new Float32Array(COUNT * 3); const col = new Float32Array(COUNT * 4); const vel = new Float32Array(COUNT * 3); const age = new Float32Array(COUNT).fill(1); const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geometry.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const map = glintTexture(); const material = new THREE.PointsMaterial({ name: 'etincelles', size: 0.05, map, transparent: true, depthWrite: false, vertexColors: true, blending: THREE.AdditiveBlending }); const points = new THREE.Points(geometry, material); points.name = 'etincelles'; points.frustumCulled = false; points.visible = false; points.renderOrder = 5;
  let next = 0; let live = false; let seed = 5003; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  return {
    points,
    // at : { x, y, z } (repère du rendu) ; strong : zone entière, ou dernière pièce ; spread : m autour du point.
    burst(at, { strong = false, spread = strong ? 0.5 : 0.18 } = {}) {
      if (still()) return; for (let i = 0; i < (strong ? BURST.strong : BURST.small); i += 1) {
        const k = next; next = (next + 1) % COUNT; const a = k * 3; for (let c = 0; c < 3; c += 1) pos[a + c] = [at.x, at.y, at.z][c] + (rnd() - 0.5) * 2 * spread * (c === 1 ? 0.35 : 1);
        vel[a] = (rnd() - 0.5) * 0.7; vel[a + 1] = 0.25 + rnd() * (strong ? 1 : 0.7); vel[a + 2] = (rnd() - 0.5) * 0.7; age[k] = -0.12 * rnd(); col.set([1, 0.93, 0.76, 0], k * 4);
      } live = true; points.visible = true;
    },
    update(dt) {
      if (!live) return; live = false;
      for (let k = 0; k < COUNT; k += 1) {
        if (age[k] >= 1) continue; age[k] += dt / LIFE; live = true; if (age[k] < 0) continue; const a = k * 3; vel[a + 1] -= FALL * dt; for (let c = 0; c < 3; c += 1) { vel[a + c] *= Math.exp(-1.8 * dt); pos[a + c] += vel[a + c] * dt; }
        col[k * 4 + 3] = Math.max(0, Math.min(1, age[k] * 9) * (1 - age[k]) ** 1.3);
      }
      geometry.attributes.position.needsUpdate = true; geometry.attributes.color.needsUpdate = true; points.visible = live;
    },
    get live() { return live; },
    dispose() { points.removeFromParent(); geometry.dispose(); material.dispose(); map.dispose(); },
  };
}
