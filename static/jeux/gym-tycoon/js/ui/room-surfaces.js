// Grands pans de la salle (sols, murs, plafond) : matières à l'échelle réelle, et trois lumières portées par les sommets. « color » :
// ombre douce des angles et salissures. « lueur » : lumière rebondie quand les néons sont allumés, que les lampes ne calculent pas.
// « jour » : part du ciel reçue par la vitrine, courant coupé. Un seul nombre partagé (uCourant) passe de l'une à l'autre : les néons
// battent sans recompiler aucune matière.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { panelGeometry } from './panel.js';
import { shadeAt, skyAt, glassPanes } from '../fp/room-plan.js';
import { P } from './materials.js';

const UP = new THREE.Vector3(0, 1, 0);
const SCUFF = Object.freeze({ dark: 0.13, reach: 0.11 });   // salissures au ras du sol
// Courant coupé : plancher de lumière, gain de la vitrine, plafond. down : rattrapage d'une face tournée vers le bas, que
// l'environnement photo éclaire quatre fois moins. ground : plancher de lumière des sols ; le caoutchouc, presque noir, y perdait ses joints.
const DIM = Object.freeze({ floor: 0.5, ground: 1.6, gain: 7, max: 3.2, down: 3.1 });
const smooth = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

// Haut des murs : les lampes ne l'éclairent pas, la lumière rebondie par le sol et le plafond oui. from : hauteur de départ (m).
export const RISE = Object.freeze({ from: 1.5, side: 1.35, back: 0.5 });
export const rise = (gain, h) => (p) => 1 + gain * smooth((p.y - RISE.from) / (h - RISE.from));
const scuffs = (p) => 1 - SCUFF.dark * Math.exp(-p.y / SCUFF.reach) * (0.65 + 0.35 * Math.sin((p.x + p.z) * 5.3 + 1.7 * Math.sin((p.x + p.z) * 2.1)));

// Matière d'un pan : celle de la bibliothèque, avec le mélange des deux lumières. Il multiplie la lumière reçue, pas la couleur : une
// couleur au-dessus de 1 fait diviser par zéro le calcul des reflets de Three.js, et un pixel noir apparaît çà et là au plafond.
// dust : poussière de la salle abandonnée (dirt-floor.js), ajoutée à la matière des sols, et sa crasse (dust.walls, dirt-walls.js) à celle des
// murs et du plafond ; null : salle toujours propre.
function dressed(pbr, name, use, power, dust) {
  const m = pbr.get(name, { ...use, shade: true, apart: use?.color === undefined ? undefined : true }); if (m.userData.salle) return m; const dusty = Boolean(dust?.floors.includes(name));
  m.userData.salle = true; m.customProgramCacheKey = () => (dusty ? 'gl-salle-sol' : 'gl-salle');
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uCourant = power;
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float lueur; attribute float jour; uniform float uCourant; varying float vRebond;\nvoid main() {\n  vRebond = mix( jour, lueur, uCourant );');
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vRebond;\nvoid main() {').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  reflectedLight.directDiffuse *= vRebond; reflectedLight.indirectDiffuse *= vRebond;');
    if (dusty) dust.dress(shader); else dust?.walls?.dress(shader);
  };
  return m;
}

// plan : plan du local ; power : { value } partagé, 0 = courant coupé, 1 = néons allumés ; dust : poussière au sol (dirt-floor.js).
// shade, sky : ombre des angles et jour en un point, pour un lieu que le plan ne connaît pas (ui/annex.js).
export function createSurfaces(pbr, plan, power, dust = null, { shade = (p, g) => shadeAt(plan, p, g), sky = null } = {}) {
  const panes = sky ? null : glassPanes(plan); const seen = sky ?? ((p, g) => skyAt(plan, p, g, panes));
  function light(geometry, n, glow) {
    const at = geometry.attributes.position; const count = at.count; const color = new Float32Array(count * 3); const lueur = new Float32Array(count); const jour = new Float32Array(count); const upright = Math.abs(n.y) < 0.5; const down = n.y < -0.5 ? DIM.down : 1; const least = n.y > 0.5 ? DIM.ground : DIM.floor;
    const g = { x: n.x, y: n.y, z: -n.z };
    for (let i = 0; i < count; i += 1) {
      const p = { x: at.getX(i), y: at.getY(i), z: -at.getZ(i) }; const k = shade(p, g) * (upright ? scuffs(p) : 1); color.fill(k, i * 3, i * 3 + 3); lueur[i] = glow(p);
      // Le calcul part de 2 cm devant la face : au ras d'un mur, le mur lui-même cacherait la vitrine.
      jour[i] = down * Math.min(DIM.max, least + DIM.gain * seen({ x: p.x + g.x * 0.02, y: p.y + g.y * 0.02, z: Math.max(0.02, p.z + g.z * 0.02) }, g));
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3)); geometry.setAttribute('lueur', new THREE.BufferAttribute(lueur, 1)); geometry.setAttribute('jour', new THREE.BufferAttribute(jour, 1));
    return geometry;
  }
  // Un pan : { name, origin (Vector3), u, v, w, h, start, cell, turn }, sa matière (use) et sa lumière rebondie glow({ x, y, z }).
  function panel(spec, { use = {}, glow = () => 1 } = {}) {
    const n = new THREE.Vector3().crossVectors(spec.u, spec.v).normalize();
    return { geometry: light(panelGeometry({ ...spec, dark: [] }), n, glow), material: dressed(pbr, spec.name, use, power, dust) };
  }
  // Face verticale de room-plan.js. band : bande horizontale { y0, y1 } au lieu de la face entière ; lift : m devant la face.
  function wall(face, name, { use, glow, start = [0, 0], cell = 0.3, band = null, lift = 0 } = {}) {
    const y0 = band ? band.y0 : face.y0; const h = band ? band.y1 - band.y0 : face.h; const n = new THREE.Vector3(face.n.x, 0, -face.n.z);
    return panel({ name, origin: P(face.origin.x, face.origin.z, y0).addScaledVector(n, lift), u: new THREE.Vector3().crossVectors(UP, n), v: UP, w: face.w, h, start: [start[0], start[1] + y0], cell }, { use, glow });
  }
  // Un mur est tombé : l'ombre de ses angles s'en va aussi du sol et du plafond déjà posés.
  function reshade({ geometry: { attributes: { position: at, normal: n, color } } }, next) {
    for (let i = 0; i < at.count; i += 1) { const k = next({ x: at.getX(i), y: at.getY(i), z: -at.getZ(i) }, { x: n.getX(i), y: n.getY(i), z: -n.getZ(i) }); color.setXYZ(i, k, k, k); }
    color.needsUpdate = true;
  }
  return { panel, wall, reshade, panelMaterial: (name, use) => dressed(pbr, name, use, power, dust) };
}

// Pans de même matière réunis : un seul appel de dessin par matière. Renvoie les maillages ajoutés à g.
export function mergePanels(g, list) {
  const groups = new Map(); for (const o of list) { if (!groups.has(o.material)) groups.set(o.material, []); groups.get(o.material).push(o.geometry); }
  return [...groups].map(([material, geometries]) => { const o = new THREE.Mesh(mergeGeometries(geometries), material); o.name = `pan:${material.name}`; o.receiveShadow = true; g.add(o); geometries.forEach((x) => x.dispose()); return o; });
}
