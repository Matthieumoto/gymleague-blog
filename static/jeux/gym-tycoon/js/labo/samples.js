// Panneau d'échantillons : une plaque bombée par matière, étiquetée, sur le mur de droite. Le bombé montre le reflet autant que le motif.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SURFACES, surfaceOf, tileUv } from '../ui/pbr.js';
import { ROOM, sampleSpots } from './plan.js';
import { P, labels } from './shapes.js';

const BULGE = 0.034; const EDGE = 0.012; const GRID = 28; const BOARD = 0.014; const LABEL = Object.freeze({ w: 0.36, h: 0.062 });
// Rangées par famille : souples, métaux, bâtiment. « metal-peint.orange » montre la teinte du club.
const ORDER = Object.freeze(['cuir-noir', 'cuir-use', 'caoutchouc', 'mousse-grip', 'tapis-entree', 'acier-brosse', 'chrome-molete', 'fonte', 'metal-peint.orange', 'metal-use',
  'mur-peint', 'mur-abime', 'beton', 'brique', 'dalle-plafond', 'parquet', 'bois-comptoir', 'drap', 'verre', 'metal-peint.bleu']);
const NAMES = Object.freeze({ verre: 'Verre', 'metal-peint.orange': 'Métal peint orange', 'metal-peint.bleu': 'Métal peint bleu' });

// Plaque carrée bombée, face vers +z, motif à l'échelle réelle.
function pillow(size, tile) {
  const g = new THREE.PlaneGeometry(size, size, GRID, GRID); const p = g.attributes.position; const uv = g.attributes.uv; const rise = (t) => 1 - Math.abs(t * 2) ** 5;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i); const y = p.getY(i); const border = Math.max(Math.abs(x), Math.abs(y)) > size / 2 - 1e-6;
    p.setZ(i, border ? 0 : EDGE + BULGE * rise(x / size) * rise(y / size)); uv.setXY(i, x / tile, y / tile);
  }
  g.computeVertexNormals();
  return g;
}

// Carton rayé placé derrière l'échantillon de verre : on juge la transparence et le reflet.
function stripes(pbr, size) {
  const g = new THREE.Group(); const n = 6; for (let i = 0; i < n; i += 1) { const o = new THREE.Mesh(tileUv(new THREE.BoxGeometry(size / n, size, 0.004), 'metal-peint'), pbr.get(i % 2 ? 'metal-peint.orange' : 'metal-peint.blanc')); o.position.set(-size / 2 + (size * (i + 0.5)) / n, 0, BOARD); o.receiveShadow = true; g.add(o); }
  return g;
}

export function buildSamples(pbr) {
  const g = new THREE.Group(); g.name = 'echantillons'; const spots = sampleSpots(ORDER.length); const boards = []; const tags = [];
  ORDER.forEach((name, i) => {
    const s = spots[i]; const holder = new THREE.Group(); holder.position.copy(P(ROOM.w, s.z, s.y)); holder.rotation.y = -Math.PI / 2; g.add(holder);
    const board = tileUv(new THREE.BoxGeometry(s.size + 0.024, s.size + 0.024, BOARD), 'metal-peint'); board.applyMatrix4(new THREE.Matrix4().compose(P(ROOM.w - BOARD / 2, s.z, s.y), holder.quaternion, new THREE.Vector3(1, 1, 1))); boards.push(board);
    const glass = name === 'verre'; const face = new THREE.Mesh(glass ? new THREE.BoxGeometry(s.size, s.size, 0.01) : pillow(s.size, surfaceOf(name).tile), pbr.get(name));
    if (glass) holder.add(stripes(pbr, s.size)); face.position.z = glass ? 0.06 : BOARD; face.castShadow = !glass; face.receiveShadow = true; if (glass) face.renderOrder = 3; holder.add(face);
    holder.updateMatrix(); tags.push({ text: NAMES[name] ?? SURFACES[name].label, matrix: holder.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(0, -s.size / 2 - LABEL.h / 2 - 0.022, 0.004)) });
  });
  const back = new THREE.Mesh(mergeGeometries(boards), pbr.get('metal-peint.noir')); back.castShadow = true; back.receiveShadow = true; g.add(back, labels(tags, LABEL.w, LABEL.h));
  return g;
}
