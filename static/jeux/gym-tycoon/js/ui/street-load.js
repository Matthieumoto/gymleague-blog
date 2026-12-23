// Fichiers de la rue (assets/rue/) → géométries et textures. rue.glb est un conteneur (tools/rue-glb.mjs) autour du fichier écrit par tools/blender/rue_export.py : en-tête JSON puis
// tableaux rangés par colonnes, le tout en gzip. Les images sont rangées dans les formats les plus légers que la carte accepte.
import * as THREE from 'three';

const LAYERS = 10; const LAYER = 512;             // couches de matieres.webp et leur côté
const TYPES = { u8: Uint8Array, u16: Uint16Array, u32: Uint32Array };
const GZIP = [0x1f, 0x8b]; const GLTF = 0x46546c67;

// Bloc binaire d'un conteneur .glb : 12 octets d'en-tête, puis un bloc JSON et un bloc binaire, chacun précédé de sa longueur et de son type.
function unwrap(file) {
  const view = new DataView(file); if (view.getUint32(0, true) !== GLTF) throw new Error('conteneur illisible');
  const size = view.getUint32(12, true); const json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, size))); const at = 20 + size + 8; return file.slice(at, at + json.buffers[0].byteLength);
}
async function fetchBytes(url) {
  const answer = await fetch(url); if (!answer.ok) throw new Error(`réponse ${answer.status}`);
  const raw = unwrap(await answer.arrayBuffer()); const head = new Uint8Array(raw, 0, 2);
  if (head[0] !== GZIP[0] || head[1] !== GZIP[1]) return raw;      // contenu rangé sans compression
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
async function loadImage(url) { const img = new Image(); img.decoding = 'async'; img.src = url; await img.decode(); return img; }

// Colonnes → sommets : [x x x…, y y y…, z z z…] devient [x y z, x y z…].
function weave(source, n, make) {
  const count = source.length / n; const out = make(source.length);
  for (let c = 0; c < n; c += 1) for (let i = 0, at = c, from = c * count; i < count; i += 1, at += n) out[at] = source[from + i];
  return out;
}

function toGeometry(entry, buffer, start) {
  const read = (name) => { const t = entry.tableaux[name]; const n = name === 'index' ? entry.triangles * 3 : entry.sommets * t.n; return [new TYPES[t.type](buffer, start + t.a, n), t.n]; };
  const g = new THREE.BufferGeometry(); const [raw, three] = read('position'); const at = weave(raw, three, (l) => new Float32Array(l));
  for (let i = 0; i < at.length; i += 1) at[i] = entry.bas[i % 3] + at[i] * entry.pas[i % 3];
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const add = (name, make, normalized, signed) => { const [a, n] = read(name); const w = weave(a, n, make); g.setAttribute(name, new THREE.BufferAttribute(signed ? new signed(w.buffer) : w, n, normalized)); };
  const u8 = (l) => new Uint8Array(l); const u16 = (l) => new Uint16Array(l);
  add('uv', u16, false); add('uv1', u16, true, Int16Array); add('normal', u8, true, Int8Array); add('teinte', u8, true); add('lumiere', u8, true); add('mat', u8, false);
  if (entry.tableaux.membre) add('membre', u8, false);
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(read('index')[0]), 1)); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

function pixels(image, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, w, h); return g.getImageData(0, 0, w, h).data;
}

// Couches de matière en 5-6-5 bits, avec un tramage : le grain des photos cache la perte, la mémoire est divisée par deux.
function toLayers(image, side, anisotropy) {
  const px = pixels(image, side, side * LAYERS); const out = new Uint8Array(side * side * LAYERS * 3); const size = side * side * 4;
  for (let l = 0; l < LAYERS; l += 1) for (let y = 0; y < side; y += 1) for (let x = 0; x < side; x += 1) {
    const from = l * size + ((side - 1 - y) * side + x) * 4; const to = (l * side * side + y * side + x) * 3; const noise = ((x * 7 + y * 13 + ((x * y) % 5) * 3) % 16) / 16 - 0.5;
    out[to] = Math.max(0, Math.min(255, px[from] + noise * 8)); out[to + 1] = Math.max(0, Math.min(255, px[from + 1] + noise * 4)); out[to + 2] = Math.max(0, Math.min(255, px[from + 2] + noise * 8));
  }
  const t = new THREE.DataArrayTexture(out, side, side, LAYERS); t.format = THREE.RGBFormat; t.internalFormat = 'RGB565'; t.unpackAlignment = 1;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = anisotropy; t.needsUpdate = true;
  return t;
}
// Lumière précalculée : quatre cartes grises en carré → une texture à quatre canaux (ciel, soleil, lampes, vitrines).
function toLight(image, side) {
  const px = pixels(image, side * 2, side * 2); const out = new Uint8Array(side * side * 4); const line = side * 2;
  for (let c = 0; c < 4; c += 1) { const ox = (c % 2) * side; const oy = c > 1 ? side : 0; for (let y = 0; y < side; y += 1) for (let x = 0; x < side; x += 1) out[(y * side + x) * 4 + c] = px[((oy + side - 1 - y) * line + ox + x) * 4]; }
  const t = new THREE.DataTexture(out, side, side); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
function toPicture(image, { mipmaps, anisotropy = 1, side }) {
  let source = image; if (side && side < image.naturalWidth) { source = document.createElement('canvas'); source.width = side; source.height = side; source.getContext('2d').drawImage(image, 0, 0, side, side); }
  const t = new THREE.Texture(source); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = mipmaps; t.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.anisotropy = anisotropy; t.needsUpdate = true;
  return t;
}

export const LEVELS = Object.freeze({
  bas: Object.freeze({ layer: LAYER / 2, light: 512, cut: 256, anisotropy: 2 }), moyen: Object.freeze({ layer: LAYER, light: 1024, cut: 512, anisotropy: 4 }), haut: Object.freeze({ layer: LAYER, light: 1024, cut: 512, anisotropy: 8 }),
});
const SKY = Object.freeze([1024, 512]);
// Octets en mémoire vidéo (calcul) : 2 par pixel de matière, 4 pour la lumière, les découpes et les ciels ; mipmaps comprises.
export const streetBytes = (id) => { const l = LEVELS[id]; return Math.round((l.layer ** 2 * LAYERS * 2 * 4) / 3 + l.light ** 2 * 4 + (l.cut ** 2 * 4 * 4) / 3 + SKY[0] * SKY[1] * 4); };

export async function loadShapes(base, file = 'rue.glb') {
  const buffer = await fetchBytes(`${base}${file}`); const length = new DataView(buffer).getUint32(0, true); const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  return { head, geometries: Object.fromEntries(Object.entries(head.maillages).map(([name, entry]) => [name, toGeometry(entry, buffer, 4 + length)])) };
}
// Garde les images en mémoire centrale : un changement de qualité ne les redemande pas au serveur.
export async function loadPictures(base) { const names = ['matieres', 'lumiere', 'decoupes', 'ciels']; const all = await Promise.all(names.map((n) => loadImage(`${base}${n}.webp`))); return Object.fromEntries(names.map((n, i) => [n, all[i]])); }
export function makeTextures(renderer, pictures, id) {
  const l = LEVELS[id]; const anisotropy = Math.min(l.anisotropy, renderer.capabilities.getMaxAnisotropy());
  const out = { layers: toLayers(pictures.matieres, l.layer, anisotropy), light: toLight(pictures.lumiere, l.light), cut: toPicture(pictures.decoupes, { mipmaps: true, anisotropy, side: l.cut }), skies: toPicture(pictures.ciels, { mipmaps: false }) };
  for (const t of Object.values(out)) renderer.initTexture(t);
  return out;
}
