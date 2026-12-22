// Sommets d'un modèle .glb, dans son repère (nœuds appliqués), pour comparer des boîtes écrites en données au vrai modèle.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lisGlb } from '../../../tools/assets-check.mjs';

const MODELES = join(resolve(dirname(fileURLToPath(import.meta.url)), '../../..'), 'static/jeux/gym-tycoon/assets/models');
const LECTURE = Object.freeze({ 5120: ['getInt8', 1, 127], 5121: ['getUint8', 1, 255], 5122: ['getInt16', 2, 32767], 5123: ['getUint16', 2, 65535], 5126: ['getFloat32', 4, 1] });      // type → lecture, octets, échelle si normalisé
const IDENTITE = Object.freeze([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

function positions({ doc, bin }, i) {
  const a = doc.accessors[i]; const v = doc.bufferViews[a.bufferView]; const [lire, octets, echelle] = LECTURE[a.componentType]; const pas = v.byteStride ?? 3 * octets;
  const vue = new DataView(bin.buffer, bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0));
  return Array.from({ length: a.count }, (_, k) => [0, 1, 2].map((c) => vue[lire](k * pas + c * octets, true) / (a.normalized ? echelle : 1)));
}
const produit = (a, b) => Array.from({ length: 16 }, (_, n) => { const c = n >> 2; const l = n & 3; return [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + l] * b[c * 4 + k], 0); });
function matrice({ matrix, rotation: [x, y, z, w] = [0, 0, 0, 1], scale: [a, b, c] = [1, 1, 1], translation: [p, q, r] = [0, 0, 0] }) {
  return matrix ?? [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0,
    2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, p, q, r, 1];
}
const place = (m, [x, y, z]) => [0, 1, 2].map((k) => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]);

export function sommets(def) {
  const g = lisGlb(join(MODELES, `${def}.glb`)); const { doc } = g;
  const noeud = (i, parent) => {
    const n = doc.nodes[i]; const m = produit(parent, matrice(n)); const prims = n.mesh === undefined ? [] : doc.meshes[n.mesh].primitives;
    return [...prims.flatMap((p) => positions(g, p.attributes.POSITION).map((v) => place(m, v))), ...(n.children ?? []).flatMap((e) => noeud(e, m))];
  };
  return doc.scenes[doc.scene ?? 0].nodes.flatMap((i) => noeud(i, IDENTITE));
}
