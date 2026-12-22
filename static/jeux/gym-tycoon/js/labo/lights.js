// Lumières du labo : jour par la vitrine, plafonniers, environnement photo pour les reflets et l'ambiance. Deux lampes portent une
// ombre : le jour (nette, rasante) et le plafond (douce, à la verticale). Leurs cartes sont refaites à tour de rôle, une par image.
import * as THREE from 'three';
import { qualityOf } from '../ui/pbr-data.js';
import { ROOM } from './plan.js';
import { LAMPS } from './shell.js';
import { P } from './shapes.js';

export const TONES = Object.freeze({ aces: [THREE.ACESFilmicToneMapping, 1.05], agx: [THREE.AgXToneMapping, 1.25], neutral: [THREE.NeutralToneMapping, 1] });
// Tonalités comparées sur la même vue (?ton=aces, agx ou neutral). ACES délave le bois et fait virer l'orange ; AgX rend le cuir et
// le bleu gris pastel ; Neutral garde les vraies couleurs des matières et ne brûle pas les murs blancs.
export const TONE = 'neutral';
export const AMBIENT = 0.5;          // intensité de l'environnement photo
export const ENV_TURN = -1;          // radians : place la fenêtre de la photo du côté de la vitrine
const LAMP = 17;                     // cd : une lampe pour deux réglettes
const DARK = 0.004;                  // en dessous, l'ombre du jour n'est plus recalculée
const OVERHEAD = 0.75;               // part des plafonniers qui porte une ombre

// Cadre la carte d'ombre au plus juste sur la salle : plus elle est serrée, plus l'ombre est nette.
function fitShadow(light, top = ROOM.h + 0.15) {
  light.updateMatrixWorld(); light.target.updateMatrixWorld(); const cam = light.shadow.camera; cam.position.copy(light.position); cam.lookAt(light.target.position); cam.updateMatrixWorld();
  const box = new THREE.Box3(); const inverse = cam.matrixWorld.clone().invert(); for (const x of [-0.3, ROOM.w + 0.3]) for (const z of [-0.2, ROOM.d + 0.3]) for (const y of [-0.05, top]) box.expandByPoint(P(x, z, y).applyMatrix4(inverse));
  Object.assign(cam, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: Math.max(0.1, -box.max.z), far: -box.min.z }); cam.updateProjectionMatrix();
}

export function buildLights(quality) {
  const g = new THREE.Group(); g.name = 'lumieres'; const { w, d, h } = ROOM; const size = qualityOf(quality).shadow;
  const sun = new THREE.DirectionalLight(0xfff1de, 2.2); sun.position.copy(P(w / 2 - 3.2, -6.4, 7)); sun.target.position.copy(P(w / 2 + 0.4, 2, 0)); sun.castShadow = true; sun.shadow.mapSize.set(size, size); sun.shadow.radius = 3; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; fitShadow(sun);
  // Plafonniers réunis : une lumière qui descend, à peine inclinée. Le champ de son ombre commence sous le plafond, qui sinon l'arrêterait.
  const overhead = new THREE.DirectionalLight(0xfff8ee, OVERHEAD); overhead.position.copy(P(w / 2 - 0.8, d / 2 - 0.9, 30)); overhead.target.position.copy(P(w / 2, d / 2, 0)); overhead.castShadow = true; overhead.shadow.mapSize.set(size, size); overhead.shadow.radius = 7; overhead.shadow.bias = -0.0006; overhead.shadow.normalBias = 0.02; fitShadow(overhead, h - 0.6);
  const lamps = LAMPS.map((f) => { const s = new THREE.SpotLight(0xfff8ee, LAMP, 0, 1.45, 0.8, 2); s.position.copy(P(f.x, f.z, h - 0.1)); s.target.position.copy(P(f.x, f.z, 0)); return s; });
  const bounce = new THREE.HemisphereLight(0xffffff, 0xb9b2a8, 0.3);
  g.add(sun, sun.target, overhead, overhead.target, bounce, ...lamps, ...lamps.map((l) => l.target));
  const noon = sun.intensity; const casters = [sun, overhead]; for (const l of casters) l.shadow.autoUpdate = false; let turn = 0;
  const renew = () => { for (const l of casters) l.shadow.needsUpdate = true; }; renew();
  return { group: g, sun, overhead, lamps, bounce, renew,
    // À chaque image : une seule carte d'ombre refaite. À 60 images par seconde, l'ombre des gens reste fluide.
    tick() { turn = (turn + 1) % casters.length; const l = casters[turn].intensity > DARK ? casters[turn] : overhead; l.shadow.needsUpdate = true; },
    // Lumière qui entre par la vitrine à l'heure du jeu : { intensity (part du plein jour), color }. La lampe reste allumée même à zéro :
    // l'éteindre changerait le nombre de lampes, et toutes les matières seraient recompilées en pleine partie.
    setDaylight({ intensity, color }) { sun.intensity = noon * intensity; sun.color.set(color); renew(); },
    setQuality(id) { const s = qualityOf(id).shadow; for (const l of casters) { if (l.shadow.mapSize.x === s) continue; l.shadow.mapSize.set(s, s); l.shadow.map?.dispose(); l.shadow.map = null; } renew(); } };
}
