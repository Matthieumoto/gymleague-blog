// Cartons du stock, dans la réserve : le modèle du décor, une étiquette au nom de l'article, à la place donnée par sim/storage.js. Tout est créé
// d'avance, en nombre fixe : ensuite on déplace et on montre. Les cartons partent dans les lots ; les étiquettes tiennent en un seul appel de dessin.
import * as THREE from 'three';
import { DEFS } from '../data/catalog.js';
import { CARTON, SLOTS } from '../sim/storage.js';
import { P, slab, std } from './materials.js';

const QUARTER = Math.PI / 2;
const LABEL = Object.freeze({ w: 0.27, h: 0.135, y: 0.09, out: 0.0035 });      // m : étiquette, son milieu, et son décollement du carton
const CELL = Object.freeze({ w: 512, h: 256 }); const COLS = 2;                // pixels d'une étiquette dans la planche
const FONT = '"Helvetica Neue", Arial, sans-serif'; const INK = '#1d1d1f'; const PAPER = '#fbfaf6'; const ACCENT = '#ff6a13';
const NAMES = Object.keys(DEFS);

// Coupe un nom en deux lignes au plus, au mot près.
export function twoLines(name, fits) {
  const words = name.split(' '); if (fits(name)) return [name]; let k = 1; while (k < words.length - 1 && fits(words.slice(0, k + 1).join(' '))) k += 1;
  return [words.slice(0, k).join(' '), words.slice(k).join(' ')];
}
// Planche : une étiquette par article du catalogue, et une dernière case pour « + 3 autres ».
function sheet() {
  const rows = Math.ceil((NAMES.length + 1) / COLS); const c = document.createElement('canvas'); c.width = CELL.w * COLS; c.height = CELL.h * rows; const g = c.getContext('2d');
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const corner = (i) => [(i % COLS) * CELL.w, Math.floor(i / COLS) * CELL.h];
  function draw(i, name, foot) {
    const [x, y] = corner(i); g.fillStyle = PAPER; g.fillRect(x, y, CELL.w, CELL.h); g.fillStyle = ACCENT; g.fillRect(x, y, CELL.w, 18); g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `700 46px ${FONT}`;
    const lines = twoLines(name, (t) => (g.measureText?.(t)?.width ?? 0) < CELL.w - 56); lines.forEach((t, k) => g.fillText(t, x + 28, y + (lines.length > 1 ? 72 + k * 54 : 96), CELL.w - 56));
    g.font = `500 28px ${FONT}`; g.fillText(foot, x + 28, y + 206, 250); for (let k = 0; k < 26; k += 1) g.fillRect(x + 300 + k * 7, y + 178, k % 3 ? 2 : 4, 52);      // code-barres
  }
  NAMES.forEach((id, i) => draw(i, DEFS[id].name, 'Livraison')); map.needsUpdate = true;
  // uv d'une case : [u0, v0, u1, v1], v vers le haut.
  const uv = (i) => { const [x, y] = corner(i); return [x / c.width, 1 - (y + CELL.h) / c.height, (x + CELL.w) / c.width, 1 - y / c.height]; };
  return { map, uv, more(n) { draw(NAMES.length, `+ ${n} autre${n > 1 ? 's' : ''}`, 'Liste au PC'); map.needsUpdate = true; return uv(NAMES.length); }, of: (def) => uv(NAMES.indexOf(def)) };
}

// stage : objets partagés (stage.js). Renvoie { group, sync(liste de Game.parcels()), hold(uid ou null), dispose }.
export function createParcels(world, { stage }) {
  const group = new THREE.Group(); group.name = 'cartons'; world.add(group); const paper = sheet(); const real = stage.assets.has('carton');
  const plain = real ? null : std(0xc49a62, { roughness: 0.95 });      // sans le fichier du modèle : une boîte
  const boxes = SLOTS.map((s) => {
    const o = new THREE.Group(); o.add(real ? stage.assets.create('carton') : slab(-CARTON.w / 2, CARTON.w / 2, -CARTON.d / 2, CARTON.d / 2, 0, CARTON.h, plain));
    o.position.copy(P(s.x, s.z, s.y)); o.rotation.y = s.rot * QUARTER; o.visible = false; group.add(o); o.updateMatrixWorld(true); stage.batch.add(o); return o;
  });
  const n = SLOTS.length * 2;      // deux étiquettes par carton : la sienne, et « + n autres » sur le dernier
  const quad = new THREE.BufferGeometry(); const at = new THREE.BufferAttribute(new Float32Array(n * 12), 3); const normal = new THREE.BufferAttribute(new Float32Array(n * 12), 3); const uv = new THREE.BufferAttribute(new Float32Array(n * 8), 2);
  quad.setAttribute('position', at); quad.setAttribute('normal', normal); quad.setAttribute('uv', uv); quad.setIndex(Array.from({ length: n }, (_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)).flat()); quad.setDrawRange(0, 0);
  const labels = new THREE.Mesh(quad, new THREE.MeshStandardMaterial({ name: 'etiquettes-stock', map: paper.map, roughness: 0.85 })); labels.name = 'etiquettes-stock'; labels.frustumCulled = false; labels.receiveShadow = true; group.add(labels);
  let list = []; let held = null; let count = 0;

  // Étiquette k d'un carton : quatre coins sur sa face avant, vers la pièce. dy : plus bas, pour la seconde.
  function stick({ slot }, [u0, v0, u1, v1], dy = 0) {
    const a = slot.rot * QUARTER; const right = [-Math.cos(a), Math.sin(a)]; const front = [-Math.sin(a), -Math.cos(a)]; const c = P(slot.x, slot.z, slot.y + LABEL.y + dy); const off = CARTON.d / 2 + LABEL.out;
    [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]].forEach(([sx, sy, u, v], k) => {
      const i = count * 4 + k; at.setXYZ(i, c.x + front[0] * off + right[0] * sx * (LABEL.w / 2), c.y + sy * (LABEL.h / 2), c.z + front[1] * off + right[1] * sx * (LABEL.w / 2)); normal.setXYZ(i, front[0], 0, front[1]); uv.setXY(i, u, v);
    });
    count += 1;
  }
  function paint() {
    const shown = list.filter((p) => p.uid !== held); const used = new Set(shown.map((p) => p.slot.id)); boxes.forEach((o, i) => { o.visible = used.has(SLOTS[i].id); });
    count = 0; for (const p of shown) { stick(p, paper.of(p.def)); if (p.more) stick(p, paper.more(p.more), -0.07); }
    quad.setDrawRange(0, count * 6); for (const a of [at, normal, uv]) a.needsUpdate = true;
  }
  paint();
  return {
    group, get shown() { return boxes.filter((o) => o.visible).length; },
    sync(next) { if (next !== list) { list = next; paint(); } },
    hold(uid) { if (uid !== held) { held = uid; paint(); } },
    dispose() { for (const o of boxes) { stage.batch.remove(o); if (!real) o.traverse((m) => m.geometry?.dispose()); } plain?.dispose(); quad.dispose(); paper.map.dispose(); labels.material.dispose(); group.removeFromParent(); },
  };
}
