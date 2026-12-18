// Étagère de trophées (12 objets au plus, tailles variées) : coupes, étoiles, médailles, obélisques.
import { THREE } from './three-setup.js';
import { block, setBox } from './scene-blocks.js';

export const MAX_TROPHIES = 12;
const PER_SHELF = 4;
// Dessus de chaque planche : trois niveaux égaux entre le socle (0,10) et le dessous du toit (1,595).
const SHELF_Y = [0.12, 0.62, 1.12];
const CLEARANCE = 0.4;
const MAX_WIDTH = 0.23;
// [largeur, hauteur] de chaque forme à l'échelle 1 : l'échelle est bornée pour que rien ne traverse ni ne se touche.
const FOOTPRINTS = new Map();
const METALS = ['#ffc83a', '#d9dde5', '#d08a46'].map((c) => new THREE.MeshStandardMaterial({ color: c, metalness: 1, roughness: 0.22 }));
const wood = new THREE.MeshStandardMaterial({ color: '#4b3426', roughness: 0.7 });
const woodLight = new THREE.MeshStandardMaterial({ color: '#7a5638', roughness: 0.6 });
const backMat = new THREE.MeshStandardMaterial({ color: '#4a5366', roughness: 0.8 });
const glass = new THREE.MeshBasicMaterial({ color: '#e8eef5', transparent: true, opacity: 0.06, depthWrite: false });
const cupBowl = new THREE.CylinderGeometry(0.06, 0.028, 0.1, 8);
const stem = new THREE.CylinderGeometry(0.014, 0.02, 0.07, 6);
const medal = new THREE.CylinderGeometry(0.05, 0.05, 0.012, 14);
const star = new THREE.OctahedronGeometry(0.07, 0);

function cup(m, s) {
  const g = new THREE.Group();
  setBox(block(wood, g), 0.1, 0.03, 0.1, 0, 0.015, 0);
  const st = new THREE.Mesh(stem, m); st.position.y = 0.065; g.add(st);
  const bowl = new THREE.Mesh(cupBowl, m); bowl.position.y = 0.15; bowl.castShadow = true; g.add(bowl);
  [1, -1].forEach((x) => setBox(block(m, g), 0.02, 0.06, 0.02, x * 0.075, 0.16, 0));
  g.scale.setScalar(s);
  return g;
}
function medalStand(m, s) {
  const g = new THREE.Group();
  setBox(block(wood, g), 0.12, 0.02, 0.07, 0, 0.01, 0);
  const d = new THREE.Mesh(medal, m); d.rotation.x = Math.PI / 2; d.position.set(0, 0.08, 0.02); d.rotation.x = Math.PI / 2 - 0.2; d.castShadow = true; g.add(d);
  setBox(block(woodLight, g), 0.02, 0.07, 0.02, 0, 0.05, -0.01);
  g.scale.setScalar(s);
  return g;
}
function starBlock(m, s) {
  const g = new THREE.Group();
  setBox(block(wood, g), 0.1, 0.06, 0.1, 0, 0.03, 0);
  const o = new THREE.Mesh(star, m); o.position.y = 0.14; o.castShadow = true; g.add(o);
  g.scale.setScalar(s);
  return g;
}
function obelisk(m, s) {
  const g = new THREE.Group();
  setBox(block(wood, g), 0.1, 0.03, 0.1, 0, 0.015, 0);
  setBox(block(m, g), 0.055, 0.2, 0.055, 0, 0.13, 0);
  setBox(block(m, g), 0.04, 0.04, 0.04, 0, 0.26, 0);
  g.scale.setScalar(s);
  return g;
}
const MAKERS = [cup, medalStand, starBlock, obelisk, cup, starBlock];
FOOTPRINTS.set(cup, [0.17, 0.2]).set(medalStand, [0.12, 0.14]).set(starBlock, [0.14, 0.22]).set(obelisk, [0.1, 0.28]);
export const trophyScale = (maker, wanted) => Math.min(wanted, MAX_WIDTH / FOOTPRINTS.get(maker)[0], CLEARANCE / FOOTPRINTS.get(maker)[1]);

export function createTrophyShelf() {
  const group = new THREE.Group();
  group.position.set(-2.8, 0, -1.0);
  group.rotation.y = Math.PI / 2;
  setBox(block(backMat, group), 1.2, 1.6, 0.04, 0, 0.8, -0.14);
  [0.6, -0.6].forEach((x) => setBox(block(wood, group), 0.05, 1.6, 0.32, x, 0.8, 0));
  setBox(block(woodLight, group), 1.25, 0.05, 0.34, 0, 1.62, 0);
  SHELF_Y.forEach((y) => setBox(block(woodLight, group), 1.2, 0.04, 0.3, 0, y - 0.02, 0));
  setBox(block(wood, group), 1.25, 0.1, 0.34, 0, 0.05, 0);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.5), glass); plane.position.set(0, 0.85, 0.16); group.add(plane);
  const items = new THREE.Group();
  group.add(items);
  let shown = -1;
  return {
    group,
    set(n) {
      const count = Math.min(MAX_TROPHIES, Math.max(0, Math.floor(Number.isFinite(n) ? n : 0)));
      if (count === shown) return;
      shown = count;
      while (items.children.length) items.remove(items.children[0]);
      for (let i = 0; i < count; i += 1) {
        const shelf = Math.floor(i / PER_SHELF);
        const col = i % PER_SHELF;
        const size = [2.0, 1.5, 1.7, 1.3][(i * 3 + shelf) % 4];
        const make = MAKERS[i % MAKERS.length];
        const t = make(METALS[(i + shelf) % METALS.length], trophyScale(make, size));
        t.position.set(-0.42 + col * 0.28 + (shelf % 2) * 0.03, SHELF_Y[shelf], 0.02);
        t.rotation.y = (col - 1.5) * 0.12;
        items.add(t);
      }
    },
  };
}
