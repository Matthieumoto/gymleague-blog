// Rue vue par la vitrine : une vraie photo à 360 degrés (assets/env/rue.webp, CC0), projetée sur un sol plat et des
// façades verticales : la perspective reste juste quand on marche dans la salle.
// Un seul appel de dessin, aucune lumière à calculer. Cadre de la photo : voir tools/textures/rue.py.
import * as THREE from 'three';
import { ASSETS_BASE } from './pbr.js';

export const STREET_URL = `${ASSETS_BASE}env/rue.webp`;
const PHOTO = Object.freeze({ width: 190, up: 60, down: 35 });   // degrés couverts par l'image
const COLUMNS = 96; const ROWS = 48; const FOLD = 16;             // FOLD : degrés de chaussée repris en va-et-vient sous le cadre
const AXIS = 34.7; const AXIS_WIDE = 13; const FAR = 24;           // la rue s'enfonce dans cette direction (degrés), jusqu'à FAR mètres
const BEHIND = 60;                   // m : derrière l'objectif, les deux côtés filent tout droit, sans jamais entrer dans la salle
const FALLBACK = 0xaebfd0;           // image absente : ciel uni
const rad = THREE.MathUtils.degToRad;

// Décor vu de l'intérieur, centré sur l'objectif : azimut 0 vers la rue (+z de la scène), positif à droite. height : hauteur de
// l'objectif au-dessus de la chaussée ; near : distance des façades. Le sol est plat jusqu'aux façades, qui montent à la verticale :
// voitures et balustrades restent debout. Au-delà du cadre, l'image est reprise en miroir ; sous l'objectif, seule la bande de
// chaussée est reprise, sinon les façades s'y verraient à l'envers.
const photoRow = (el) => { const under = -PHOTO.down - el; if (under <= 0) return el; const t = under % (2 * FOLD); return -PHOTO.down + (t < FOLD ? t : 2 * FOLD - t); };
function backdrop(height, near) {
  const position = []; const uv = []; const index = []; const top = PHOTO.up;
  for (let j = 0; j <= ROWS; j += 1) for (let i = 0; i <= COLUMNS; i += 1) {
    const k = j / ROWS; const el = -89.9 + 179.8 * (k < 0.5 ? 0.5 - 0.5 * (1 - 2 * k) ** 1.5 : 0.5 + 0.5 * (2 * k - 1) ** 1.5); const az = -180 + (360 * i) / COLUMNS;   // rangées serrées près de l'horizon
    const front = near + (FAR - near) * Math.exp(-(((az - AXIS) / AXIS_WIDE) ** 2)); const wall = Math.abs(az) > 90 ? Math.min(BEHIND, near / Math.abs(Math.sin(rad(az)))) : front; const lid = el > top ? (90 - el) / (90 - top) : 1;
    const reach = el < 0 ? Math.min(wall, height / Math.tan(rad(-el))) : wall * lid;
    position.push(-Math.sin(rad(az)) * reach, height + Math.tan(rad(Math.min(el, top))) * (el < 0 ? reach : Math.min(wall, FAR)), Math.cos(rad(az)) * reach);
    uv.push(0.5 + az / PHOTO.width, (photoRow(el) + PHOTO.down) / (PHOTO.up + PHOTO.down));
  }
  const line = COLUMNS + 1; for (let j = 0; j < ROWS; j += 1) for (let i = 0; i < COLUMNS; i += 1) { const a = j * line + i; index.push(a, a + 1, a + line, a + 1, a + line + 1, a + line); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  return g;
}

// Renvoie { mesh, ready, memory, setDay, dispose }. Poser mesh au niveau de la chaussée, devant la vitrine. day : clarté de la rue (1 = photo).
export function createStreet(renderer, { url = STREET_URL, height = 1.6, near = 8, day = 1, onError = () => {} } = {}) {
  const material = new THREE.MeshBasicMaterial({ name: 'rue', color: FALLBACK, side: THREE.DoubleSide, fog: false }); const tint = new THREE.Color(); let photo = false; let light = [day, 0xffffff];
  const mesh = new THREE.Mesh(backdrop(height, near), material); mesh.name = 'rue'; mesh.renderOrder = -1;
  const paint = () => { material.color.set(photo ? 0xffffff : FALLBACK).multiply(tint.set(light[1])).multiplyScalar(light[0]); }; paint();
  const ready = new THREE.TextureLoader().loadAsync(url).then((t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.MirroredRepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    renderer.initTexture(t); material.map = t; photo = true; paint(); material.needsUpdate = true;
  }).catch((error) => { onError(`Photo de la rue illisible : ${url}`, error); });
  return {
    mesh, ready,
    // Octets en mémoire vidéo (calcul) : une seule image, sans réductions.
    get memory() { const i = material.map?.image; return i ? i.width * i.height * 4 : 0; },
    // Soir : setDay(0.25, 0x8fa4d0). Jour : setDay(1).
    setDay(k, color = 0xffffff) { light = [k, color]; paint(); },
    dispose() { material.map?.dispose(); material.dispose(); mesh.geometry.dispose(); },
  };
}
