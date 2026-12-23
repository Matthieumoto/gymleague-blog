// Lots de dessin : toutes les pièces de la salle qui ont la même finition partent en un seul appel, qu'elles soient fixes, animées,
// répétées ou de teintes différentes (BatchedMesh). La scène garde ses objets et ses pivots : seul le dessin change de main.
// Emploi : add(objet) après l'avoir posé, puis à chaque image scene.updateMatrixWorld() et update(). Un objet rendu transparent
// (pose, vente) se retire du lot avec remove(), et redevient dessiné tout seul.
// cut(objet, hauteur) ne dessine que le bas de l'objet, bande bleue en haut (batch-cut.js) : c'est l'animation de fabrication. soil(objet, k)
// montre sa saleté.
import * as THREE from 'three';
import { CUT, cuttable } from './batch-cut.js';

const KEPT = Object.freeze([['position', 3], ['normal', 3], ['uv', 2], ['usure', 1]]);
const WHITE = new THREE.Color(0xffffff);
// Un lot d'ombre ne se dessine que dans les cartes d'ombre : à l'écran, on lui donne une caméra qui ne voit rien.
const NOWHERE = new THREE.OrthographicCamera(-0.001, 0.001, 0.001, -0.001, 0, 0.001); NOWHERE.position.set(0, -1e6, 0); NOWHERE.updateMatrixWorld();

// Position seule, pour l'ombre : elle n'a besoin ni de couleur ni de relief.
function bare(geometry) { const g = new THREE.BufferGeometry(); g.setAttribute('position', geometry.attributes.position); g.setIndex(geometry.index); g.boundingBox = geometry.boundingBox; g.boundingSphere = geometry.boundingSphere; return g; }

// Mêmes colonnes pour toutes les pièces : nombres à virgule, index présent, « usure » à zéro si la pièce n'en a pas. flip retourne
// les triangles d'une pièce posée en miroir.
function uniform(geometry, flip) {
  const g = new THREE.BufferGeometry(); const { count } = geometry.attributes.position;
  for (const [name, size] of KEPT) {
    const a = geometry.attributes[name]; const out = new Float32Array(count * size);
    if (a) for (let i = 0; i < count; i += 1) for (let k = 0; k < size; k += 1) out[i * size + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(out, size));
  }
  const index = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: count }, (_, i) => i);
  if (flip) for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
  g.setIndex(index); g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

export function createBatch(pbr) {
  const group = new THREE.Group(); group.name = 'lots'; group.matrixAutoUpdate = false;
  const lots = new Map();          // matière commune → { material, pieces, mesh, dirty }
  const roots = new Map();         // objet ajouté → pièces
  const shapes = new WeakMap();    // géométrie → { false: géométrie uniforme, true: retournée }
  const tint = new THREE.Vector4(); const m = new THREE.Matrix4(); const dark = new THREE.MeshBasicMaterial({ name: 'ombre-des-lots' }); let shade = null; let shadeDirty = false;

  function shapeOf(geometry, flip) {
    if (!shapes.has(geometry)) shapes.set(geometry, {}); const known = shapes.get(geometry); known[flip] ??= uniform(geometry, flip);
    return known[flip];
  }
  // Une matière extérieure à la bibliothèque peut entrer dans un lot si elle porte userData.batch (planche des écrans).
  const familyOf = (material) => { if (Array.isArray(material) || material.transparent) return null; return pbr.common(material) ?? (material.userData.batch ? { material, color: WHITE } : null); };
  const place = (p) => (p.index === null ? p.source.matrixWorld : m.fromArray(p.source.instanceMatrix.array, p.index * 16).premultiply(p.source.matrixWorld));
  // Visible seulement si tous ses porteurs le sont : l'haltère d'une personne cachée ne flotte pas dans le vide.
  function shown(p) { for (let o = p.source; o; o = o.parent) if (!o.visible) return false; return true; }

  function add(root) {
    if (!root || roots.has(root)) return root; const pieces = []; root.updateWorldMatrix(true, true);
    root.traverse((source) => {
      if (!source.isMesh || source.isSkinnedMesh || source.userData.solo) return; const family = familyOf(source.material); if (!family) return;
      if (!lots.has(family.material)) lots.set(family.material, { material: cuttable(family.material), pieces: new Set(), mesh: null, dirty: true });
      const lot = lots.get(family.material); lot.dirty = true; const n = source.isInstancedMesh ? source.count : 1;
      for (let i = 0; i < n; i += 1) { const p = { source, root, lot, index: source.isInstancedMesh ? i : null, color: family.color, cut: null, dirt: 0, shape: null, id: -1, shadeId: -1, at: new Float32Array(16), on: true, layers: source.layers.mask }; lot.pieces.add(p); pieces.push(p); }
    });
    for (const p of pieces) p.source.layers.disableAll();        // l'objet garde ses enfants et ses pivots, il n'est plus dessiné seul
    roots.set(root, pieces);
    return root;
  }
  function remove(root) {
    for (const p of roots.get(root) ?? []) { p.lot.pieces.delete(p); p.lot.dirty = true; p.source.layers.mask = p.layers; }
    roots.delete(root);
  }

  const paint = (p) => p.lot.mesh.setColorAt(p.id, tint.set(p.color.r, p.color.g, p.color.b, p.cut === null ? CUT.off - CUT.dirt * p.dirt : CUT.base + p.cut));
  // height : m dans la scène au-dessus desquels l'objet n'est pas dessiné ; null : objet entier. Coupé, il ne fait pas d'ombre.
  function cut(root, height) {
    for (const p of roots.get(root) ?? []) { if (p.cut === height) continue; p.cut = height; if (p.id >= 0 && p.lot.mesh && !p.lot.dirty) paint(p); if (p.shadeId >= 0 && !shadeDirty) shade.setVisibleAt(p.shadeId, p.on && height === null); }
  }

  // k : saleté montrée, de 0 (propre) à 1. Une découpe en cours passe avant, la saleté revient quand la machine est entière.
  function soil(root, k) { const dirt = Math.min(1, Math.max(0, k)); for (const p of roots.get(root) ?? []) { if (p.dirt === dirt) continue; p.dirt = dirt; if (p.id >= 0 && p.lot.mesh && !p.lot.dirty) paint(p); } }

  // Autre teinte pour les pièces d'une matière (nom → THREE.Color), sans rien compiler ; null rend la leur.
  function recolor(root, colors) { for (const p of roots.get(root) ?? []) { p.own ??= p.color; p.color = colors?.[p.source.material.name] ?? p.own; if (p.id >= 0 && p.lot.mesh && !p.lot.dirty) paint(p); } }

  // Réunit des pièces dans un BatchedMesh, posées à leur place actuelle. Pièces identiques à la suite : la carte les répète d'un coup.
  function gather(pieces, shapeFor, material) {
    const used = new Map(); for (const p of pieces) used.set(shapeFor(p), -1); let vertices = 0; let indices = 0; for (const g of used.keys()) { vertices += g.attributes.position.count; indices += g.index.count; }
    const mesh = new THREE.BatchedMesh(pieces.length, vertices, indices, material); mesh.frustumCulled = false; mesh.sortObjects = false; mesh.matrixAutoUpdate = false; for (const g of used.keys()) used.set(g, mesh.addGeometry(g));
    const ids = new Map(); for (const p of [...pieces].sort((a, b) => used.get(shapeFor(a)) - used.get(shapeFor(b)))) { const id = mesh.addInstance(used.get(shapeFor(p))); mesh.setMatrixAt(id, m.fromArray(p.at)); mesh.setVisibleAt(id, p.on); ids.set(p, id); }
    return { mesh, ids };
  }
  const drop = (mesh) => { if (!mesh) return; group.remove(mesh); mesh.dispose(); };

  // Un lot est refait en entier quand on ajoute ou retire un objet : quelques millisecondes, rarement.
  function build(lot) {
    lot.dirty = false; shadeDirty = true; drop(lot.mesh); lot.mesh = null; if (!lot.pieces.size) return;
    const list = [...lot.pieces]; for (const p of list) { const at = place(p); p.shape = shapeOf(p.source.geometry, at.determinant() < 0); p.at.set(at.elements); p.on = shown(p); }
    const { mesh, ids } = gather(list, (p) => p.shape, lot.material); for (const [p, id] of ids) p.id = id; lot.mesh = mesh; list.forEach(paint);
    mesh.name = `lot:${lot.material.name}`; mesh.castShadow = false; mesh.receiveShadow = true; group.add(mesh);
  }
  // Ombres de toutes les pièces : un seul appel par carte d'ombre, quelles que soient les finitions.
  function buildShade() {
    shadeDirty = false; drop(shade); shade = null; const list = [...lots.values()].flatMap((l) => [...l.pieces]).filter((p) => p.source.castShadow); if (!list.length) return;
    const thin = new Map(); const shapeFor = (p) => { if (!thin.has(p.shape)) thin.set(p.shape, bare(p.shape)); return thin.get(p.shape); };
    const { mesh, ids } = gather(list, shapeFor, dark); for (const p of list) { p.shadeId = ids.get(p); if (p.cut !== null) mesh.setVisibleAt(p.shadeId, false); } mesh.name = 'lot:ombre'; mesh.castShadow = true;
    const cull = THREE.BatchedMesh.prototype.onBeforeRender; mesh.onBeforeRender = (r, scene, camera, geometry, material) => cull.call(mesh, r, scene, NOWHERE, geometry, material); mesh.onBeforeShadow = (r, o, camera, shadowCamera, geometry, material) => cull.call(mesh, r, null, shadowCamera, geometry, material);
    shade = mesh; group.add(mesh);
  }

  return {
    group, add, remove, cut, soil, recolor,
    has: (root) => roots.has(root),
    // Reporte les pièces qui ont bougé ou changé de visibilité depuis la dernière image.
    update() {
      for (const lot of lots.values()) if (lot.dirty) build(lot);
      if (shadeDirty) buildShade();
      for (const lot of lots.values()) {
        for (const p of lot.pieces) {
          const e = place(p).elements; let same = true; for (let i = 0; i < 16 && same; i += 1) same = p.at[i] === Math.fround(e[i]);
          if (!same) { p.at.set(e); m.fromArray(p.at); lot.mesh.setMatrixAt(p.id, m); if (p.shadeId >= 0) shade.setMatrixAt(p.shadeId, m); }
          const on = shown(p); if (on !== p.on) { p.on = on; lot.mesh.setVisibleAt(p.id, on); if (p.shadeId >= 0) shade.setVisibleAt(p.shadeId, on && p.cut === null); }
        }
      }
    },
    get stats() { return { lots: [...lots.values()].filter((l) => l.mesh).length, pieces: [...lots.values()].reduce((n, l) => n + l.pieces.size, 0) }; },
    dispose() { for (const root of [...roots.keys()]) remove(root); for (const lot of lots.values()) drop(lot.mesh); drop(shade); shade = null; dark.dispose(); lots.clear(); },
  };
}
