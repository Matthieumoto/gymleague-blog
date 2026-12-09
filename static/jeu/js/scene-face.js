// Visages carrés dessinés pixel par pixel sur un canvas : repos, effort, huss (bouche ouverte).
import { THREE } from './three-setup.js';

const GRID = 16;
const PX = 8; // taille d'un pixel logique
const INK = '#2a1a14';

export const FACE_STATES = Object.freeze(['rest', 'effort', 'huss']);

export function faceStateFor(effort) {
  if (effort < 0.08) return 'rest';
  return effort < 0.5 ? 'effort' : 'huss';
}

function px(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(x * PX, y * PX, w * PX, h * PX);
}

function eyes(g, state) {
  for (const x of [3, 10]) {
    px(g, x, 6, 3, state === 'rest' ? 3 : 2, '#fbfbf6');
    px(g, x + (x < 8 ? 1 : 1), state === 'rest' ? 7 : 6, 1, state === 'rest' ? 2 : 2, '#1b2433');
  }
}

function brows(g, state) {
  if (state === 'rest') { px(g, 3, 4, 3, 1, INK); px(g, 10, 4, 3, 1, INK); return; }
  px(g, 3, 4, 2, 1, INK); px(g, 5, 5, 1, 1, INK); // descendus vers le centre
  px(g, 11, 4, 2, 1, INK); px(g, 10, 5, 1, 1, INK);
}

function mouth(g, state, coach) {
  if (state === 'huss') {
    px(g, 5, 10, 6, 3, '#2a0f10'); px(g, 5, 10, 6, 1, '#fbfbf6'); px(g, 6, 12, 4, 1, '#c4524a');
  } else if (state === 'effort') {
    px(g, 5, 11, 6, 2, '#fbfbf6'); px(g, 5, 11, 6, 1, INK); px(g, 5, 13, 6, 1, INK); px(g, 8, 11, 1, 2, INK);
  } else if (coach) {
    px(g, 5, 11, 6, 1, INK); px(g, 4, 10, 1, 1, INK); px(g, 11, 10, 1, 1, INK);
  } else {
    px(g, 5, 11, 6, 1, INK); px(g, 11, 10, 1, 1, INK);
  }
}

export function drawFace(g, state, skin, { coach = false } = {}) {
  px(g, 0, 0, GRID, GRID, skin);
  px(g, 0, 13, GRID, 3, 'rgba(0,0,0,0.06)');
  eyes(g, state);
  brows(g, state);
  px(g, 7, 8, 2, 2, 'rgba(120,60,30,0.28)'); // nez
  mouth(g, state, coach);
  if (state !== 'rest') { px(g, 1, 9, 2, 1, 'rgba(255,90,70,0.25)'); px(g, 13, 9, 2, 1, 'rgba(255,90,70,0.25)'); }
}

// Texture de visage mise à jour seulement quand l'état change.
export function createFaceTexture(skin, opts = {}) {
  const c = document.createElement('canvas');
  c.width = GRID * PX; c.height = GRID * PX;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  let current = null;
  return {
    tex,
    set(state) {
      if (state === current) return;
      current = state;
      drawFace(g, state, skin, opts);
      tex.needsUpdate = true;
    },
  };
}
