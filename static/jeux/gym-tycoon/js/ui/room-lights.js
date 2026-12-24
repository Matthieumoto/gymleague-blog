// Lumières de la salle : jour par la vitrine, néons, environnement photo pour les reflets et l'ambiance. Deux lampes portent une ombre :
// le jour (nette, rasante) et le plafond (douce, à la verticale) ; leurs cartes sont refaites à tour de rôle, une par image.
// Règle dure : le nombre de lampes et celles qui portent une ombre ne changent jamais, sinon toutes les matières sont recompilées. On
// éteint donc une lampe par son intensité.
import * as THREE from 'three';
import { qualityOf } from './pbr-data.js';
import { roomDaylight } from './street-time.js';
import { lampSpots } from '../fp/room-plan.js';
import { P } from './materials.js';
import { BASE, outline } from '../sim/terrain.js';

// Tonalité Neutral : elle garde les vraies couleurs des matières et ne brûle pas les murs blancs.
export const TONE = THREE.NeutralToneMapping;
// Courant coupé, l'œil s'habitue à la pénombre : la salle garde ses détails et la rue paraît plus claire.
export const EXPOSURE = Object.freeze({ on: 1, off: 1.5 });
export const ENV_TURN = -1;          // radians : place la fenêtre de la photo du côté de la vitrine
const AMBIENT = Object.freeze({ on: 0.5, off: 0.15 });      // environnement photo, néons allumés puis coupés
const BOUNCE = Object.freeze({ on: 0.3, off: 0.08 });
const LAMP = 17;                     // cd : une lampe pour deux néons
const OVERHEAD = 0.75;               // part des plafonniers qui porte une ombre
const NOON = 2.2;                    // plein jour, avant l'heure
const SUN = Object.freeze({ high: 7, side: 3.2, out: -6.4 });      // m : hauteur, décalage à gauche du milieu, recul dans la rue
const DARK = 0.004;                  // en dessous, l'ombre d'une lampe n'est plus recalculée
const WARM = 0xfff8ee;
const mix = (a, b, t) => a + (b - a) * t;

// Cadre la carte d'ombre au plus juste sur la salle : plus elle est serrée, plus l'ombre est nette.
function fitShadow(light, { w, d }, top) {
  light.updateMatrixWorld(); light.target.updateMatrixWorld(); const cam = light.shadow.camera; cam.position.copy(light.position); cam.lookAt(light.target.position); cam.updateMatrixWorld();
  const box = new THREE.Box3(); const inverse = cam.matrixWorld.clone().invert(); for (const x of [-0.3, w + 0.3]) for (const z of [-0.2, d + 0.3]) for (const y of [-0.05, top]) box.expandByPoint(P(x, z, y).applyMatrix4(inverse));
  Object.assign(cam, { left: box.min.x, right: box.max.x, bottom: box.min.y, top: box.max.y, near: Math.max(0.1, -box.max.z), far: -box.min.z }); cam.updateProjectionMatrix();
}

// scene : reçoit l'intensité de l'environnement. power : { value } partagé avec les pans de la salle (room-surfaces.js).
export function createRoomLights(renderer, scene, plan, { quality, power }) {
  const g = new THREE.Group(); g.name = 'lumieres'; const { w, d, h } = plan.room; const size = qualityOf(quality).shadow;
  let bounds = plan.room; const caster = (color, from, to, { radius, bias, normalBias, top }) => {
    const l = new THREE.DirectionalLight(color, 0); l.position.copy(from); l.target.position.copy(to); l.castShadow = true; l.shadow.autoUpdate = false; l.shadow.mapSize.set(size, size); Object.assign(l.shadow, { radius, bias, normalBias }); fitShadow(l, plan.room, top); g.add(l, l.target); return l;
  };
  const sun = caster(0xfff1de, P(w / 2 - SUN.side, SUN.out, SUN.high), P(w / 2 + 0.4, 2, 0), { radius: 3, bias: -0.0004, normalBias: 0.012, top: h + 0.15 });
  // Plafonniers réunis : le champ de leur ombre commence sous le plafond, qui sinon l'arrêterait.
  const overhead = caster(WARM, P(w / 2 - 0.8, d / 2 - 0.9, 30), P(w / 2, d / 2, 0), { radius: 7, bias: -0.0006, normalBias: 0.02, top: h - 0.6 });
  const spots = lampSpots(plan); const lamps = spots.map((f) => { const s = new THREE.SpotLight(WARM, 0, 0, 1.45, 0.8, 2); s.position.copy(P(f.x, f.z, h - 0.1)); s.target.position.copy(P(f.x, f.z, 0)); g.add(s, s.target); return s; });
  const bounce = new THREE.HemisphereLight(0xffffff, 0xb9b2a8, 0); g.add(bounce); const casters = [sun, overhead]; let turn = 0;
  let level = 0; let hall = 1; let ambient = 1; let night = null; const renew = () => { for (const l of casters) l.shadow.needsUpdate = true; }; renew();
  // k : courant ; calm : part gardée par les néons de la salle en fin de soirée. Les pièces fermées restent à pleine lumière.
  function setPower(k, calm = hall) {
    level = k; hall = calm; const soft = k * calm; power.value = soft; lamps.forEach((l, i) => { l.intensity = LAMP * spots[i].power * (spots[i].room === 'hall' ? soft : k); }); overhead.intensity = OVERHEAD * soft; bounce.intensity = mix(BOUNCE.off, BOUNCE.on, soft); scene.environmentIntensity = mix(AMBIENT.off * (night?.ambient ?? 1), AMBIENT.on, soft) * ambient; renderer.toneMappingExposure = mix(night?.exposure ?? EXPOSURE.off, EXPOSURE.on, k);
  }
  return { group: g, sun, overhead, lamps, bounce, renew, setPower, refresh: () => setPower(level),
    // Environnement de repli (photo illisible) : il éclaire plus que la photo, on le baisse.
    setAmbient(k) { ambient = k; setPower(level); },
    // À chaque image : une seule carte d'ombre refaite. À 60 images par seconde, l'ombre des gens reste fluide.
    tick() { turn = (turn + 1) % casters.length; const l = casters[turn].intensity > DARK ? casters[turn] : casters.find((c) => c.intensity > DARK); if (l) l.shadow.needsUpdate = true; },
    // Lumière qui entre par la vitrine à l'heure du jeu. Renvoie sa part du plein jour (0 à 1).
    setHour(hour) { const { intensity, color } = roomDaylight(hour); if (!night) { sun.intensity = NOON * intensity; sun.color.set(color); } return intensity; },
    // Nuit (room-night.js) ou null : la même lampe, posée à la hauteur du lampadaire. Au retour du jour, setHour lui rend sa force et sa couleur.
    setNight(next) {
      night = next; const { high, side } = next ?? SUN; sun.position.copy(P(w / 2 - side, SUN.out, high)); if (next) { sun.color.set(next.color); sun.intensity = next.lamp; } fitShadow(sun, bounds, h + 0.15); setPower(level); renew();
    },
    // Salle agrandie : les deux cartes d'ombre la couvrent, sinon le soleil passerait à travers murs et toit.
    setSite(site) { bounds = { w: site.w, d: site.d }; const k = w / site.w; fitShadow(sun, bounds, h + 0.15); fitShadow(overhead, bounds, h - 0.6); sun.shadow.radius = 3 * k; overhead.shadow.radius = 7 * k; renew(); },
    setQuality(id) { const s = qualityOf(id).shadow; for (const l of casters) { if (l.shadow.mapSize.x === s) continue; l.shadow.mapSize.set(s, s); l.shadow.map?.dispose(); l.shadow.map = null; } renew(); },
    dispose() { for (const l of casters) l.dispose(); } };
}

// Écran invisible : murs, cloisons, plafond et trumeaux arrêtent la lumière, qui n'entre que par la vitrine et les portes.
export function shadowScreen(plan, piers, site = BASE) {
  const { w, d, h } = plan.room; const slab = (x0, x1, z0, z1, y0, y1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, -(z0 + z1) / 2);
  const shell = [...piers.map((p) => slab(p.x0, p.x1, -0.12, -0.02, 0, h)), ...plan.walls.map((b) => slab(b.x0 + 0.01, b.x1 - 0.01, b.z0 + 0.01, b.z1 - 0.01, b.y0, b.y1)), ...site.walls.filter((b) => b.kind).map((b) => slab(b.x0, b.x1, b.z0, b.z1, b.y0, b.y1))];
  // Parcelles : un toit chacune, leurs murs extérieurs, et ce qui reste de l'ancien mur de droite.
  if (site !== BASE && site.lots.length > 1) {
    const out = outline(site.lots).filter((o) => o.lot !== 'base').map((o) => { const [a, b] = o.sign < 0 ? [o.at - 0.13, o.at - 0.01] : [o.at + 0.01, o.at + 0.13]; return o.axis === 'x' ? slab(a, b, o.from, o.to, 0, h) : slab(o.from, o.to, a, b, 0, h); });
    return [...site.lots.map((l) => slab(l.x0 - 0.3, l.x1 + 0.3, l.z0 - 0.3, l.z1 + 0.3, h + 0.01, h + 0.11)), slab(-0.13, -0.01, 0, d, 0, h), ...out, ...site.walls.filter((b) => !b.kind).map((b) => slab(b.x0 + 0.01, b.x1 - 0.01, b.z0, b.z1, b.y0, b.y1)), ...shell];
  }
  return [slab(-0.3, w + 0.3, -0.3, d + 0.3, h + 0.01, h + 0.11), slab(-0.13, -0.01, 0, d, 0, h), slab(w + 0.01, w + 0.13, 0, d, 0, h), ...shell];
}
