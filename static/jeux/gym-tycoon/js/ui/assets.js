// Modèles .glb : chargement unique, matières partagées par nom (pbr.js), pièces fixes fusionnées par matière pour limiter les
// appels de dessin, haltères instanciés sur le râtelier. Le chargement est asynchrone : précharger, puis create() est synchrone.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ASSETS_BASE } from './pbr.js';
import { createEngraving } from './engraving.js';
import { MODELS, SLOT, dumbbellSize, isModel, kettlebellScale, modelUrl } from './assets-data.js';
import { stackPlates } from './assets-machines.js';
import { insist } from './insist.js';

const KEPT = ['position', 'normal', 'uv'];   // uv1 (saleté) n'est pas encore utilisé : on n'envoie pas ses octets à la carte
const STOCK = 'halteres';                   // nom du groupe posé par stockRack()
const BELLS = 'kettlebells';                // et par stockKettlebells()
const meshesOf = (root) => { const list = []; root.traverse((o) => { if (o.isMesh) list.push(o); }); return list; };

// Attributs compressés (entiers normalisés) → nombres à virgule, pour pouvoir déplacer et fusionner sans perte.
function plain(geometry) {
  const g = new THREE.BufferGeometry(); g.setIndex(geometry.index ? geometry.index.clone() : [...Array(geometry.attributes.position.count).keys()]);
  for (const name of KEPT) {
    const a = geometry.attributes[name]; const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i += 1) for (let k = 0; k < a.itemSize; k += 1) out[i * a.itemSize + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  return g;
}

// Géométrie d'une pièce dans le repère de son porteur ; une symétrie retourne aussi le sens des triangles.
function inFrameOf(mesh, inverse) {
  const m = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld); const g = plain(mesh.geometry).applyMatrix4(m);
  if (m.determinant() < 0) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]]; }
  return g;
}

// Zone polie par les mains : 0 sous la première hauteur, 1 au-dessus de la seconde.
function markPolished(root, [low, high]) {
  root.updateMatrixWorld(true); const p = new THREE.Vector3();
  for (const mesh of meshesOf(root)) {
    const { position } = mesh.geometry.attributes; const worn = new Float32Array(position.count);
    for (let i = 0; i < position.count; i += 1) worn[i] = THREE.MathUtils.smoothstep(p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).y, low, high);
    mesh.geometry.setAttribute('usure', new THREE.BufferAttribute(worn, 1));
  }
}

function mergeUnder(host, own) {
  const inverse = host.matrixWorld.clone().invert(); const groups = new Map();
  for (const mesh of own) { if (!groups.has(mesh.material)) groups.set(mesh.material, []); groups.get(mesh.material).push(inFrameOf(mesh, inverse)); }
  for (const mesh of own) { mesh.parent.remove(mesh); mesh.geometry.dispose(); }
  for (const [material, list] of groups) {
    const o = new THREE.Mesh(mergeGeometries(list), material); o.name = `${host.name || 'fixe'}:${material.name}`; host.add(o);
    list.forEach((g) => g.dispose());
  }
}

// Une pièce animée qui est elle-même un maillage partirait dans la fusion avec son pivot : un nœud vide prend sa place et la porte.
function keepPivot(node) {
  if (!node.isMesh) return node;
  const pivot = new THREE.Group(); pivot.name = node.name; pivot.userData = node.userData; pivot.position.copy(node.position); pivot.quaternion.copy(node.quaternion); pivot.scale.copy(node.scale);
  node.parent.add(pivot); pivot.add(...node.children, node); node.name = `${pivot.name}:maille`; node.position.set(0, 0, 0); node.quaternion.identity(); node.scale.set(1, 1, 1); node.updateMatrix(); pivot.updateMatrixWorld(true);
  return pivot;
}

// Une pièce par matière dans la partie fixe, puis dans chaque partie animée.
function mergeByMaterial(root, moving) {
  root.updateMatrixWorld(true); const movers = moving.map((n) => root.getObjectByName(n)).filter(Boolean).map(keepPivot);
  const hostOf = (o) => { let p = o; while (p && !movers.includes(p)) p = p.parent; return p ?? root; };
  const all = meshesOf(root); for (const host of [root, ...movers]) mergeUnder(host, all.filter((m) => hostOf(m) === host));
}

export function createAssets(pbr, { base = ASSETS_BASE, onError = () => {} } = {}) {
  const loader = new GLTFLoader(); const loading = new Map(); const ready = new Map(); const reported = new Set(); let engraving = null;

  function prepare(name, scene) {
    scene.name = name;
    for (const mesh of meshesOf(scene)) { const from = mesh.material; const other = MODELS[name].dress?.[from.name]; mesh.material = other ? pbr.get(other) : pbr.get(from.name, { color: from.color }); from.dispose(); }
    if (MODELS[name].merge) mergeByMaterial(scene, MODELS[name].moving);
    if (MODELS[name].polished) markPolished(scene, MODELS[name].polished);
    for (const mesh of meshesOf(scene)) { mesh.castShadow = true; mesh.receiveShadow = true; }
    scene.updateMatrixWorld(true); scene.userData.height = new THREE.Box3().setFromObject(scene).max.y;
    return scene;
  }

  // Promesse unique par modèle. Un fichier absent ou abîmé donne null et prévient une fois : l'appelant garde la machine en formes simples.
  // L'échec n'est pas gardé : le prochain load() redemande le fichier.
  function load(name) {
    if (!isModel(name)) return Promise.reject(new Error(`Modèle inconnu : ${name}`));
    if (!loading.has(name)) {
      const url = modelUrl(base, name);
      loading.set(name, insist(() => loader.loadAsync(url)).then((g) => { const t = prepare(name, g.scene); ready.set(name, t); return t; }).catch((error) => { loading.delete(name); if (!reported.has(url)) { reported.add(url); onError(`Modèle illisible : ${url}`, error); } return null; }));
    }
    return loading.get(name);
  }
  // Copie d'un modèle déjà chargé, ou null. Géométries et matières restent partagées.
  const create = (name) => { const t = ready.get(name); return t ? t.clone(true) : null; };

  // Chiffres gravés : plates = [{ matrix, kg }] dans le repère de host.
  function engrave(host, plates) { engraving ??= createEngraving(); const o = engraving.create(plates); if (o) host.add(o); }

  // Plaque gravée d'essai, pour préparer la matière des chiffres avant l'arrivée du premier râtelier.
  function sample() { const g = new THREE.Group(); engrave(g, [{ matrix: new THREE.Matrix4(), kg: 10 }]); return g; }

  // Haltère seul : size = { diametre, epaisseur, kg } comme la fiche d'un emplacement. Posé au sol, axe selon x. Sans kg, têtes nues.
  function createDumbbell(size) {
    const g = create('dumbbell'); if (!g) return null; const { head, y } = dumbbellSize(size);
    const plates = []; for (const part of g.children) { part.position.y = y; if (!part.name.startsWith('tete')) continue; part.scale.set(...head); part.updateMatrix(); plates.push({ matrix: part.matrix.clone(), kg: size?.kg }); }
    engrave(g, plates);
    return g;
  }
  function createKettlebell(kg) { const g = create('kettlebell'); if (g) g.scale.setScalar(kettlebellScale(kg)); return g; }

  // Retire les haltères d'un râtelier et libère leurs tampons. À appeler aussi quand le râtelier est vendu.
  function clearStock(rack) {
    const old = rack.children.filter((o) => o.name === STOCK);
    for (const stock of old) { rack.remove(stock); for (const o of stock.children) { if (o.isInstancedMesh) o.dispose(); else o.geometry.dispose(); } }
  }

  // Garnit un râtelier créé par create('dumbbell_rack') : un InstancedMesh par pièce d'haltère, plus les poids gravés. keep choisit les
  // emplacements garnis. Un second appel remplace le premier stock.
  function stockRack(rack, keep = () => true) {
    const model = ready.get('dumbbell'); if (!model || !rack) return null; clearStock(rack);
    rack.updateMatrixWorld(true); const toRack = rack.matrixWorld.clone().invert(); const slots = [];
    rack.traverse((o) => { if (SLOT.test(o.name) && keep(o.userData, o.name)) slots.push(o); });
    const byPart = new Map();
    for (const mesh of meshesOf(model)) { const key = `${mesh.geometry.uuid}|${mesh.material.uuid}`; if (!byPart.has(key)) byPart.set(key, []); byPart.get(key).push(mesh); }
    const stock = new THREE.Group(); stock.name = STOCK; const plates = []; const m = new THREE.Matrix4(); const one = new THREE.Vector3(1, 1, 1);
    for (const meshes of byPart.values()) {
      const im = new THREE.InstancedMesh(meshes[0].geometry, meshes[0].material, slots.length * meshes.length); im.castShadow = true; im.receiveShadow = true;
      let at = 0;
      for (const slot of slots) for (const mesh of meshes) {
        const { head, y } = dumbbellSize(slot.userData); const isHead = mesh.name.startsWith('tete'); const node = isHead ? mesh : mesh.parent;
        m.compose(new THREE.Vector3(node.position.x, y, 0), node.quaternion, isHead ? new THREE.Vector3(...head) : one);
        im.setMatrixAt(at, m.premultiply(slot.matrixWorld).premultiply(toRack)); at += 1; if (isHead) plates.push({ matrix: m.clone(), kg: slot.userData.kg });
      }
      im.computeBoundingSphere(); stock.add(im);
    }
    engrave(stock, plates); stock.userData.kgs = slots.map((slot) => slot.userData.kg); rack.add(stock);
    return stock;
  }

  // Même pièce posée plusieurs fois : un InstancedMesh par maillage du modèle. poses : matrices dans le repère du porteur.
  function repeat(meshes, poses) {
    return meshes.map(({ mesh, local }) => {
      const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, poses.length); im.castShadow = true; im.receiveShadow = true; const m = new THREE.Matrix4();
      poses.forEach((pose, i) => im.setMatrixAt(i, m.multiplyMatrices(pose, local))); im.computeBoundingSphere(); return im;
    });
  }

  // Garnit une étagère à kettlebells. keep(fiche, nom) choisit les emplacements garnis ; un second appel remplace le premier.
  function stockKettlebells(rack, keep = () => true) {
    const model = ready.get('kettlebell'); if (!model || !rack) return null;
    for (const old of rack.children.filter((o) => o.name === BELLS)) { rack.remove(old); old.children.forEach((o) => o.dispose()); }
    rack.updateMatrixWorld(true); const toRack = rack.matrixWorld.clone().invert(); const poses = []; const kgs = []; const size = new THREE.Matrix4();
    rack.traverse((o) => { if (SLOT.test(o.name) && keep(o.userData, o.name)) { const k = kettlebellScale(o.userData.kg); kgs.push(o.userData.kg); poses.push(toRack.clone().multiply(o.matrixWorld).multiply(size.makeScale(k, k, k))); } });
    const stock = new THREE.Group(); stock.name = BELLS; stock.userData.kgs = kgs; if (poses.length) stock.add(...repeat(meshesOf(model).map((mesh) => ({ mesh, local: mesh.matrixWorld })), poses)); rack.add(stock);
    return stock;
  }

  // Charges qu'un client tient : retirées du support, une matrice nulle par pièce. taken : { kg, count }, ou null quand il a tout rendu.
  // Rien n'est créé ni refait : les lots de dessin relisent ces matrices à chaque image.
  function lend(rack, taken) {
    const stock = rack?.children.find((o) => o.name === STOCK || o.name === BELLS); const kgs = stock?.userData.kgs; if (!kgs?.length) return; const out = [];
    if (taken) out.push(...kgs.map((kg, i) => [Math.abs(kg - taken.kg), i]).sort((a, b) => a[0] - b[0]).slice(0, taken.count).map(([, i]) => i));      // au plus près : un 7,5 kg part de la place du 8
    const key = out.join(); if (key === (stock.userData.out ?? '')) return; stock.userData.out = key;
    for (const o of stock.children) {
      const data = o.isInstancedMesh ? o.instanceMatrix : o.geometry.attributes.position; o.userData.home ??= data.array.slice(); data.array.set(o.userData.home); data.needsUpdate = true;
      if (o.isInstancedMesh) { const each = o.count / kgs.length; for (const i of out) data.array.fill(0, i * each * 16, (i + 1) * each * 16); for (const i of out) for (let k = 0; k < each; k += 1) data.array[(i * each + k) * 16 + 15] = 1; continue; }
      const { firsts } = o.userData; const heads = firsts.length / kgs.length; for (const i of out) for (let k = 0; k < heads; k += 1) { const first = firsts[i * heads + k]; if (first !== null) data.array.fill(0, first * 3, (first + 4) * 3); }
    }
  }

  // Disques : list = [{ kg, matrix }], matrix = pose du centre du disque, axe selon x. Un InstancedMesh par pièce, quel que soit leur nombre.
  function createPlates(list) {
    const model = ready.get('plate'); if (!model) return null; const disc = model.getObjectByName('disque'); const back = disc.matrixWorld.clone().invert(); const group = new THREE.Group(); group.name = 'disques';
    for (const mesh of meshesOf(model)) {
      const some = mesh.name === 'marquage' ? list.filter((p) => p.kg === 20) : list; if (!some.length) continue;      // le chiffre peint est un 20
      const poses = some.map((p) => p.matrix.clone().scale(new THREE.Vector3(...stackPlates([p.kg])[0].scale))); group.add(...repeat([{ mesh, local: back.clone().multiply(mesh.matrixWorld) }], poses));
    }
    return group;
  }

  // Barre chargée, posée au sol sur ses disques : kgs = disques d'un côté, du plus près de la bague vers le bout.
  function createBarbell(kgs = []) {
    const g = create('barbell'); if (!g) return null; const plates = stackPlates(kgs); const bar = plates.length ? Math.max(...plates.map((p) => p.d)) / 2 : null; g.updateMatrixWorld(true); const [right, left] = ['manchon_d', 'manchon_g'].map((n) => g.getObjectByName(n)); const list = [];
    for (const side of [right, left]) for (const p of plates) list.push({ kg: p.kg, matrix: side.matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(p.x, 0, 0)) });
    const discs = list.length ? createPlates(list) : null; if (discs) g.add(discs); if (bar === null) return g;
    const low = right.getWorldPosition(new THREE.Vector3()).y; const holder = new THREE.Group(); holder.name = 'barre-chargee'; g.position.y = bar - low; holder.add(g);
    return holder;
  }

  return {
    load, create, sample, has: (name) => ready.has(name), createDumbbell, createKettlebell, stockRack, clearStock, stockKettlebells, lend, createPlates, createBarbell,
    ownMaterials: (object) => ownMaterials(pbr, object),
    // names : liste obligatoire, tirée de la partie (assets-start.js). Tout charger d'un coup ferait dépasser 15 Mo au premier chargement.
    preload(names) { if (!Array.isArray(names)) throw new TypeError('preload : donner la liste des modèles (startFiles)'); return Promise.all(names.map(load)).then(() => undefined); },
    dispose() { for (const t of ready.values()) for (const mesh of meshesOf(t)) mesh.geometry.dispose(); engraving?.dispose(); engraving = null; ready.clear(); loading.clear(); },
  };
}

// Donne à un objet ses propres copies de matières, pour le rendre transparent ou le découper sans toucher aux autres objets. Les copies
// sont suivies par la bibliothèque (pbr.own) : elles s'habillent et changent de qualité comme les originaux. Renvoie de quoi annuler.
export function ownMaterials(pbr, object) {
  const copies = new Map(); const undo = [];
  for (const mesh of meshesOf(object)) {
    const shared = mesh.material; if (!copies.has(shared)) copies.set(shared, pbr.own(shared));
    mesh.material = copies.get(shared).material; undo.push(() => { mesh.material = shared; });
  }
  return () => { undo.forEach((f) => f()); undo.length = 0; copies.forEach((c) => c.release()); copies.clear(); };
}
