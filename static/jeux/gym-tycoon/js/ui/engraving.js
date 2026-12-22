// Poids gravé sur les têtes d'haltère : chiffres en creux, fond noirci, sans marque. Une seule image pour tous les poids (une case
// par poids) et un seul appel de dessin par râtelier : tous les chiffres sont réunis dans une même géométrie.
import * as THREE from 'three';
import { ENGRAVING, cellOf, weightLabel } from './assets-data.js';

const DEPTH = 0.0011;                // m : profondeur de la gravure
const { cell: CELL, columns: COLUMNS, x: FACE_X, size: SIZE } = ENGRAVING;

// Case d'un poids : chiffres blancs sur noir. Le blanc sert à la fois d'opacité et de creux ; le flou fait le chanfrein.
function drawCell(g, [cx, cy], text) {
  g.save(); g.beginPath(); g.rect(cx * CELL, cy * CELL, CELL, CELL); g.clip();
  g.filter = `blur(${CELL / 110}px)`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let px = Math.round(CELL * 0.6); const font = () => { g.font = `700 ${px}px "Helvetica Neue", Arial, "Liberation Sans", sans-serif`; };
  font(); const width = g.measureText(text).width; if (width > CELL * 0.86) { px = Math.floor((px * CELL * 0.86) / width); font(); }
  g.fillText(text, (cx + 0.5) * CELL, (cy + 0.53) * CELL); g.restore();
}

export function createEngraving() {
  const canvas = document.createElement('canvas'); canvas.width = CELL * COLUMNS; canvas.height = CELL * COLUMNS;
  const g = canvas.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas); texture.anisotropy = 8; const known = [];   // poids dans l'ordre des cases
  const material = new THREE.MeshStandardMaterial({ name: 'gravure', color: 0x17181a, roughness: 0.6, metalness: 0.4, alphaMap: texture, bumpMap: texture, bumpScale: -DEPTH, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

  function place(kg) {
    const text = weightLabel(kg); let i = known.indexOf(text);
    if (i < 0) { if (known.length >= COLUMNS * COLUMNS) return null; i = known.push(text) - 1; drawCell(g, cellOf(i), text); texture.needsUpdate = true; }
    return cellOf(i);
  }

  return {
    // plates : [{ matrix, kg }], matrix = pose d'une tête dans le repère du porteur. Renvoie un Mesh, ou null sans poids connu.
    create(plates) {
      const position = []; const normal = []; const uv = []; const index = []; const firsts = []; const p = new THREE.Vector3(); const n = new THREE.Vector3();
      for (const { matrix, kg } of plates) {
        const at = Number.isFinite(kg) ? place(kg) : null; firsts.push(at ? position.length / 3 : null); if (!at) continue; const first = position.length / 3;
        // Face vers +x, chiffres droits quand y monte.
        for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          p.set(FACE_X, (b - 0.5) * SIZE, (0.5 - a) * SIZE).applyMatrix4(matrix); position.push(p.x, p.y, p.z); n.set(1, 0, 0).transformDirection(matrix); normal.push(n.x, n.y, n.z);
          uv.push((at[0] + a) / COLUMNS, 1 - (at[1] + 1 - b) / COLUMNS);
        }
        index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
      if (!index.length) return null;
      const geometry = new THREE.BufferGeometry(); for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
      geometry.setIndex(index); const o = new THREE.Mesh(geometry, material); o.name = 'poids'; o.renderOrder = 1; o.receiveShadow = true; o.userData.firsts = firsts;      // premier point de chaque plaque, pour en cacher une (assets.js, lend)
      return o;
    },
    dispose() { texture.dispose(); material.dispose(); },
  };
}
