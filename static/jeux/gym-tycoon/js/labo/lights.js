// Lumières du labo : jour par la vitrine (seule lampe à ombre), quatre néons, environnement photo pour les reflets et l'ambiance.
import * as THREE from 'three';
import { qualityOf } from '../ui/pbr-data.js';
import { ROOM } from './plan.js';
import { FIXTURES } from './shell.js';
import { P } from './shapes.js';

export const TONES = Object.freeze({ aces: [THREE.ACESFilmicToneMapping, 1.05], agx: [THREE.AgXToneMapping, 1.25], neutral: [THREE.NeutralToneMapping, 1] });
// Tonalités comparées sur la même vue (?ton=aces, agx ou neutral). ACES délave le bois et fait virer l'orange ; AgX rend le cuir et
// le bleu gris pastel ; Neutral garde les vraies couleurs des matières et ne brûle pas les murs blancs.
export const TONE = 'neutral';
export const AMBIENT = 0.54;         // intensité de l'environnement photo
export const ENV_TURN = -1;           // radians : place la fenêtre de la photo du côté de la vitrine

// Cadre la carte d'ombre au plus juste sur la salle : plus elle est serrée, plus l'ombre est nette.
function fitShadow(light) {
  light.updateMatrixWorld(); light.target.updateMatrixWorld(); const cam = light.shadow.camera; cam.position.copy(light.position); cam.lookAt(light.target.position); cam.updateMatrixWorld();
  const box = new THREE.Box3(); const inverse = cam.matrixWorld.clone().invert(); for (const x of [-0.3, ROOM.w + 0.3]) for (const z of [-0.2, ROOM.d + 0.3]) for (const y of [-0.05, ROOM.h + 0.15]) box.expandByPoint(P(x, z, y).applyMatrix4(inverse));
  Object.assign(cam, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: Math.max(0.1, -box.max.z), far: -box.min.z }); cam.updateProjectionMatrix();
}

export function buildLights(quality) {
  const g = new THREE.Group(); g.name = 'lumieres';
  const sun = new THREE.DirectionalLight(0xfff1de, 2.2); sun.position.copy(P(0.6, -4.2, 5)); sun.target.position.copy(P(3.4, 2.4, 0)); sun.castShadow = true;
  const size = qualityOf(quality).shadow; sun.shadow.mapSize.set(size, size); sun.shadow.radius = 3; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012;
  fitShadow(sun);
  const lamps = FIXTURES.map((f) => { const s = new THREE.SpotLight(0xfff8ee, 11, 0, 1.45, 0.75, 2); s.position.copy(P(f.x, f.z, ROOM.h - 0.1)); s.target.position.copy(P(f.x, f.z, 0)); return s; });
  // Projecteur sur le panneau d'échantillons : les noirs se lisent.
  const wash = new THREE.SpotLight(0xfff6ea, 9, 0, 0.85, 0.9, 2); wash.position.copy(P(3.9, 2.3, ROOM.h - 0.25)); wash.target.position.copy(P(ROOM.w, 2.27, 1.35));
  const bounce = new THREE.HemisphereLight(0xffffff, 0xb9b2a8, 0.3);
  g.add(sun, sun.target, bounce, wash, wash.target, ...lamps, ...lamps.map((l) => l.target));
  return { group: g, sun, lamps, bounce,
    setQuality(id) { const s = qualityOf(id).shadow; if (sun.shadow.mapSize.x === s) return; sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); sun.shadow.map = null; } };
}
