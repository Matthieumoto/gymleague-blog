// Objets d'une vraie salle de sport, en blocs : râtelier d'haltères, arbre à disques, rack à squat, miroir, bac de magnésie.
// Peu d'objets, bien placés ; les séries identiques passent en instances (un seul appel de dessin).
import { THREE } from './three-setup.js';
import { mat, metal, box, cyl, canvasTex, instanced, UNIT_BOX, UNIT_CYL } from './scene-venue-kit.js';

export const MATS = {
  iron: () => mat('#2a2b2e', { roughness: 0.55, metalness: 0.3 }),
  steel: () => metal('#9a9ca2', 0.35),
  chrome: () => metal('#e4e6ea', 0.12),
  frame: () => mat('#3b3c40', { roughness: 0.5, metalness: 0.6 }),
};

const HEX = new THREE.CylinderGeometry(1, 1, 1, 6);

// Râtelier : deux flancs, étagères inclinées, haltères hexagonaux du plus léger au plus lourd (axe vers la caméra).
export function dumbbellRack(parent, { x, z, rotY = 0, tiers = 2, count = 5, chrome = false, frame = MATS.frame() }) {
  const g = new THREE.Group();
  g.position.set(x, 0, z); g.rotation.y = rotY;
  const w = count * 0.3 + 0.2;
  [-1, 1].forEach((s) => box(g, 0.05, 0.1 + tiers * 0.36, 0.42, frame, s * w / 2, (0.1 + tiers * 0.36) / 2, 0, { cast: true }));
  const head = chrome ? MATS.chrome() : MATS.iron();
  const bar = MATS.chrome();
  const heads = []; const grips = [];
  for (let t = 0; t < tiers; t += 1) {
    const y = 0.26 + t * 0.36;
    box(g, w, 0.04, 0.42, frame, 0, y - 0.04, 0);
    for (let i = 0; i < count; i += 1) {
      const k = 0.05 + (i + t * 0.7) * 0.0065 + t * 0.012; // rayon de la tête
      const px = -w / 2 + 0.25 + i * 0.3;
      [-1, 1].forEach((s) => heads.push({ p: [px, y + k - 0.02, s * 0.12], s: [k, 0.075, k], r: [Math.PI / 2, 0, 0] }));
      grips.push({ p: [px, y + k - 0.02, 0], s: [0.016, 0.2, 0.016], r: [Math.PI / 2, 0, 0] });
    }
  }
  instanced(g, HEX, head, heads, { cast: true });
  instanced(g, UNIT_CYL, bar, grips);
  parent.add(g);
  return g;
}

// Arbre à disques : mât, bras horizontaux, disques en fonte empilés.
export function plateTree(parent, x, z, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z); g.rotation.y = rotY;
  const steel = MATS.frame();
  box(g, 0.5, 0.04, 0.5, steel, 0, 0.02, 0, { cast: true });
  cyl(g, 0.025, 1.1, steel, 0, 0.58, 0, { cast: true });
  const dark = mat('#26272a', { roughness: 0.6, metalness: 0.2 });
  const grey = mat('#5e5f64', { roughness: 0.55, metalness: 0.2 });
  const arms = []; const plates = []; const plates2 = [];
  [[0.35, 0.2], [0.65, 0.17], [0.95, 0.14]].forEach(([y, r], row) => {
    [-1, 1].forEach((s) => {
      arms.push({ p: [0, y, s * 0.13], s: [0.014, 0.26, 0.014], r: [Math.PI / 2, 0, 0] });
      for (let k = 0; k < 3 - (row === 2 ? 1 : 0); k += 1) {
        (k === 2 ? plates2 : plates).push({ p: [0, y, s * (0.07 + k * 0.045)], s: [r, 0.035, r], r: [Math.PI / 2, 0, 0] });
      }
    });
  });
  instanced(g, UNIT_CYL, steel, arms);
  instanced(g, UNIT_CYL, dark, plates, { cast: true });
  instanced(g, UNIT_CYL, grey, plates2, { cast: true });
  parent.add(g);
  return g;
}

// Rack à squat : quatre montants, traverses hautes, crochets en J et barre de traction.
export function squatRack(parent, x, z, accent = '#ff6a13') {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const frame = MATS.frame();
  const hook = mat(accent, { roughness: 0.5 });
  [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].forEach(([px, pz]) => box(g, 0.07, 2.3, 0.07, frame, px, 1.15, pz, { cast: true }));
  [-1, 1].forEach((s) => {
    box(g, 0.07, 0.07, 1.27, frame, s * 0.6, 2.28, 0);
    box(g, 0.07, 0.07, 1.27, frame, s * 0.6, 0.06, 0);
    box(g, 0.05, 0.05, 0.16, hook, s * 0.6, 1.35, -0.67, { cast: true });
  });
  box(g, 1.27, 0.07, 0.07, frame, 0, 2.28, -0.6);
  box(g, 1.27, 0.07, 0.07, frame, 0, 2.28, 0.6);
  cyl(g, 0.018, 1.27, MATS.chrome(), 0, 2.1, -0.6).rotation.z = Math.PI / 2;
  parent.add(g);
  return g;
}

// Miroir mural : cadre fin et glace neutre, avec deux reflets discrets.
export function mirror(parent, w, h, x, y, z, rotY = 0, frameColor = '#2c2d30') {
  const tex = canvasTex(256, 128, (g, cw, ch) => {
    const gr = g.createLinearGradient(0, 0, cw, ch);
    gr.addColorStop(0, '#a9aeb6'); gr.addColorStop(0.5, '#c4c8ce'); gr.addColorStop(1, '#8f949c');
    g.fillStyle = gr; g.fillRect(0, 0, cw, ch);
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.beginPath(); g.moveTo(70, 0); g.lineTo(115, 0); g.lineTo(60, ch); g.lineTo(15, ch); g.fill();
    g.beginPath(); g.moveTo(170, 0); g.lineTo(188, 0); g.lineTo(133, ch); g.lineTo(115, ch); g.fill();
  });
  const grp = new THREE.Group();
  grp.position.set(x, y, z); grp.rotation.y = rotY;
  const frame = new THREE.Mesh(UNIT_BOX, mat(frameColor, { roughness: 0.5 }));
  frame.scale.set(w + 0.08, h + 0.08, 0.03);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, metalness: 0.35, roughness: 0.1 }));
  glass.position.z = 0.017;
  grp.add(frame, glass);
  parent.add(grp);
  return grp;
}

// Bac de magnésie : caisse basse, poudre blanche, bloc de craie posé dessus.
export function chalkBin(parent, x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  box(g, 0.5, 0.34, 0.36, mat('#3b3c40', { roughness: 0.6 }), 0, 0.17, 0, { cast: true });
  box(g, 0.44, 0.02, 0.3, mat('#f6f6f4', { roughness: 1 }), 0, 0.345, 0);
  box(g, 0.1, 0.05, 0.07, mat('#ffffff', { roughness: 1 }), 0.05, 0.37, 0.02);
  parent.add(g);
  return g;
}
