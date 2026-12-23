// Camionnette de livraison : un véhicule de la rue de plus (assets/livraison/, fait par tools/blender/rue_camionnette.py), peint et éclairé comme la
// voiture qui passe. Chargée après l'ouverture. Deux appels de dessin, seulement quand elle est là. Où et quand : fp/delivery.js.
import * as THREE from 'three';
import { ASSETS_BASE } from './pbr.js';
import { GLSL } from './street-shader.js';
import { loadShapes } from './street-load.js';

export const VAN_URL = `${ASSETS_BASE}livraison/`;
const PAINT = Object.freeze([1.25, 1.24, 1.2]);        // blanc de fourgon : au-delà de 1, la lumière des objets mobiles de la rue est basse
const WHEEL = 0.305;                                    // m : rayon des roues
const FLOOR = Object.freeze({ w: 26, d: 9.6, x: -4 });  // m : plan de l'ombre et des phares

// street : createStreet(). Renvoie { ready, place(null ou { x, d, run }), dispose }. place : milieu, dans le repère de la rue ; run : mètres roulés.
export function createStreetVan(street, { url = VAN_URL, onError = () => {} } = {}) {
  const { group, track, make, trail, road } = street.parts; const holder = new THREE.Group(); holder.name = 'camionnette'; holder.visible = false; holder.rotation.y = Math.PI; group.add(holder);
  const paint = make('rue-voiture', GLSL.VERTEX, GLSL.FRAGMENT, {}, { defines: { PAINTED: '' } }); paint.uniforms.uPaint.value.set(...PAINT); let dead = false; let there = false; const own = [];
  const ready = loadShapes(url, 'camionnette.glb').then(({ geometries }) => {
    const body = geometries.camionnette; if (dead) { body.dispose(); return false; }
    const floor = new THREE.PlaneGeometry(FLOOR.w, FLOOR.d); floor.rotateX(-Math.PI / 2); floor.translate(FLOOR.x, 0.018, 0); own.push(body, floor); const ground = track(new THREE.Mesh(floor, trail)); ground.renderOrder = 2; ground.scale.set(1.18, 1, 1.18);
    holder.add(track(new THREE.Mesh(body, paint)), ground); there = true; return true;
  }).catch((error) => { onError(`Camionnette illisible : ${url}`, error); return false; });
  return {
    ready,
    place(at) { holder.visible = there && Boolean(at); if (!at) return; holder.position.set(at.x, road, at.d); paint.uniforms.uWheel.value = at.run / WHEEL; },
    dispose() { dead = true; holder.removeFromParent(); for (const g of own) g.dispose(); paint.dispose(); },
  };
}
