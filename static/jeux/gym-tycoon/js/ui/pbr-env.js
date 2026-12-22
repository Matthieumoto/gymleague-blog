// Environnement lumineux : photo HDR d'une pièce vide, codée sur 8 bits (assets/env/interieur.webp), décodée puis préfiltrée.
// Sans ce décodage, les métaux paraissent laiteux. Repli : la petite pièce lumineuse fournie avec Three.js.
import * as THREE from 'three';
import { decodeEnvByte } from './pbr-data.js';
import { ASSETS_BASE } from './pbr.js';

export const ENV_URL = `${ASSETS_BASE}env/interieur.webp`;
const FALLBACK_BLUR = 0.04;

async function readPixels(url) {
  const answer = await fetch(url); if (!answer.ok) throw new Error(`réponse ${answer.status}`);
  const image = await createImageBitmap(await answer.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const { width, height } = image; const c = document.createElement('canvas'); c.width = width; c.height = height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(image, 0, 0); image.close();
  return { width, height, bytes: g.getImageData(0, 0, width, height).data };
}

// Octets → demi-flottants, lignes retournées (une DataTexture commence en bas).
function toHalfFloat({ width, height, bytes }) {
  const table = Uint16Array.from({ length: 256 }, (_, i) => THREE.DataUtils.toHalfFloat(decodeEnvByte(i))); const one = THREE.DataUtils.toHalfFloat(1);
  const data = new Uint16Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const from = (y * width + x) * 4; const to = ((height - 1 - y) * width + x) * 4;
      data[to] = table[bytes[from]]; data[to + 1] = table[bytes[from + 1]]; data[to + 2] = table[bytes[from + 2]]; data[to + 3] = one;
    }
  }
  return data;
}

async function fromPhoto(pmrem, url) {
  const px = await readPixels(url);
  const t = new THREE.DataTexture(toHalfFloat(px), px.width, px.height, THREE.RGBAFormat, THREE.HalfFloatType);
  t.colorSpace = THREE.LinearSRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  const target = pmrem.fromEquirectangular(t); t.dispose();
  return target;
}

async function fromSmallRoom(pmrem) {
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
  const room = new RoomEnvironment(); const target = pmrem.fromScene(room, FALLBACK_BLUR); room.dispose();
  return target;
}

// La petite pièce seule, sans attendre la photo : même taille d'image, donc aucune matière n'est à recompiler quand la photo la remplace.
export async function standInEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer); try { const target = await fromSmallRoom(pmrem); return { texture: target.texture, photo: false, dispose: () => target.dispose() }; } finally { pmrem.dispose(); }
}

// Renvoie { texture, photo, dispose }. texture va dans scene.environment ; photo vaut false si le repli a servi.
export async function loadEnvironment(renderer, { url = ENV_URL, onError = () => {} } = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer); let target; let photo = true;
  try { target = await fromPhoto(pmrem, url); } catch (error) { onError(`Environnement illisible : ${url}`, error); photo = false; target = await fromSmallRoom(pmrem); }
  pmrem.dispose();
  return { texture: target.texture, photo, dispose: () => target.dispose() };
}
