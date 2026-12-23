// Flèches au sol et colonne de lumière vers la cible de l'étape : maillages de la scène, posés à plat, cachés par les murs et
// les meubles. Trois appels de dessin pour toute la file (InstancedMesh) : assise sombre, liseré blanc, chevron orange.
// Rien n'est calculé ici : places et teintes viennent de fp/guide.js (ui/guidectl.js fait le lien).
import * as THREE from 'three';
import { P } from './materials.js';
import { GUIDE, waveTint } from '../fp/guide.js';

const SHAPE = Object.freeze({ half: 0.23, tip: 0.17, thick: 0.145 });      // m : demi-largeur, avancée de la pointe, épaisseur
const LAYERS = Object.freeze([
  { grow: 0.05, y: 0.013, color: 0x1d1d1f, opacity: 0.6, order: 4 },        // assise : lisible sur le parquet clair
  { grow: 0.022, y: 0.016, color: 0xffffff, opacity: 0.95, order: 5 },
  { grow: 0, y: 0.019, color: 0xffffff, opacity: 1, order: 6 },             // teinté chevron par chevron
]);
const RING = Object.freeze({ inner: 0.3, outer: 0.345, edge: 0.365 });
const BEAM = Object.freeze({ radii: [0.13, 0.055], height: 1.3, below: 0.25, off: 0.14 });
const ORANGE = 0xff6a13;

const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false, depthWrite: false, side: THREE.DoubleSide });
function chevron(grow) {
  const { half: W, tip: L, thick: E } = SHAPE; const k = L * 0.6; const m = grow;
  const pts = [[0, L + m * 1.5], [W + m, -k + m * 0.3], [W + m, -k - E - m * 1.6], [0, L - E - m * 1.5], [-W - m, -k - E - m * 1.6], [-W - m, -k + m * 0.3]];
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))));
  g.rotateX(-Math.PI / 2);
  return g;
}
// Dégradé vertical de la colonne : orange léger au pied, transparent en haut.
function beamTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 128; const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 128, 0, 0); grad.addColorStop(0, 'rgba(255,106,19,.55)'); grad.addColorStop(0.5, 'rgba(255,106,19,.24)'); grad.addColorStop(1, 'rgba(255,106,19,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// layer : couche de dessin réservée aux caméras du joueur, pour que ces repères ne se voient pas dans le miroir.
export function createGuideView(world, { layer = 0 } = {}) {
  const group = new THREE.Group(); group.visible = false; world.add(group);
  const layers = LAYERS.map((l) => {
    const mesh = new THREE.InstancedMesh(chevron(l.grow), flat(l.color, l.opacity), GUIDE.max);
    mesh.material.transparent = true; mesh.renderOrder = l.order; mesh.frustumCulled = false; mesh.count = 0; mesh.userData.y = l.y; group.add(mesh);
    return mesh;
  });
  const tint = layers[2]; tint.setColorAt(0, new THREE.Color(ORANGE));      // couleur par exemplaire dès la création : même programme ensuite, rien à compiler en jeu
  const ring = new THREE.Group(); group.add(ring);
  const disc = (geo, color, opacity, y, order) => { const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), flat(color, opacity)); m.material.transparent = true; m.position.y = y; m.renderOrder = order; ring.add(m); };
  disc(new THREE.CircleGeometry(RING.inner, 48), ORANGE, 0.22, 0.015, 5); disc(new THREE.RingGeometry(RING.outer, RING.edge, 48), 0xffffff, 0.9, 0.016, 5); disc(new THREE.RingGeometry(RING.inner, RING.outer, 48), ORANGE, 1, 0.018, 6);
  const beam = new THREE.Group(); group.add(beam);
  {
    const map = beamTexture();
    for (const r of BEAM.radii) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 32, 1, true), new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false, side: THREE.DoubleSide })); m.position.y = 0.5; m.renderOrder = 7; beam.add(m); }
  }

  group.traverse((o) => o.layers.set(layer));

  const m4 = new THREE.Matrix4(); const quat = new THREE.Quaternion(); const up = new THREE.Vector3(0, 1, 0); const scale = new THREE.Vector3(); const color = new THREE.Color();
  // Sommet de la colonne, dans le repère de la simulation : l'étiquette de la balise s'y accroche.
  let top = null;

  return {
    get top() { return group.visible && beam.visible ? top : null; },
    get visible() { return group.visible; },
    hide() { group.visible = false; },
    // Colonne au-dessus de la cible (un peu en avant du mur, vers le point d'appui) et anneau d'arrivée au sol. target.low : hauteur (m) d'une colonne
    // courte, posée sur un objet à portée de main, sans cacher son étiquette.
    setTarget(target, { arrows = true } = {}) {
      const { point, stand } = target; const dx = stand.x - point.x; const dz = stand.z - point.z; const l = Math.hypot(dx, dz) || 1;
      const x = point.x + (dx / l) * BEAM.off; const z = point.z + (dz / l) * BEAM.off; const y0 = Math.max(0.02, point.y - (target.low ? 0 : BEAM.below)); const y1 = point.y + (target.low ?? BEAM.height);
      beam.position.copy(P(x, z, y0)); beam.scale.set(1, y1 - y0, 1); top = { x, z, y: y1 };
      ring.visible = arrows; ring.position.copy(P(stand.x, stand.z));
      layers.forEach((mesh) => { mesh.visible = arrows; });
      group.visible = true;
    },
    // Une image : chevrons [{ x, z, ux, uz, k, size (0 à 1) }], temps en ms ; still : animations réduites.
    draw(slots, ms, { still = false } = {}) {
      const n = Math.min(slots.length, GUIDE.max);
      for (const mesh of layers) {
        for (let i = 0; i < n; i += 1) {
          const s = slots[i]; const size = Math.max(0.001, s.size);
          quat.setFromAxisAngle(up, -Math.atan2(s.ux, s.uz)); scale.set(size, 1, size);
          mesh.setMatrixAt(i, m4.compose(P(s.x, s.z, mesh.userData.y), quat, scale));
        }
        mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
      }
      for (let i = 0; i < n; i += 1) tint.setColorAt(i, color.setHex(waveTint(slots[i].k, ms, { still })));
      if (tint.instanceColor) tint.instanceColor.needsUpdate = true;
    },
  };
}
