// Modèles 3D des machines du catalogue, construits en formes simples (aucun logo, aucune marque : machines génériques d'un type réel).
// Repère local : l'avant de la machine regarde vers -z de la scène (= vers +z du jeu à rotation 0). Les cotes sont celles de DEFS.
import * as THREE from 'three';
import { DEFS } from '../data/catalog.js';

const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.25, ...o });
const PAD = () => M(0x23262b, { roughness: 0.9, metalness: 0 });
const STEEL = () => M(0xb9bec6, { roughness: 0.3, metalness: 0.8 });
const BLACK = () => M(0x1a1c20, { roughness: 0.6, metalness: 0.4 });

const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); return o; };
const cyl = (r, len, m, x, y, z, axis = 'y') => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 20), m); o.position.set(x, y, z); if (axis === 'x') o.rotation.z = Math.PI / 2; if (axis === 'z') o.rotation.x = Math.PI / 2; return o; };
// Barre entre deux points (tube de cadre).
function tube(a, b, r, m) {
  const va = new THREE.Vector3(...a); const vb = new THREE.Vector3(...b); const len = va.distanceTo(vb);
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 14), m); o.position.copy(va).add(vb).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize()); return o;
}
const plate = (r, x, y, z) => { const g = new THREE.Group(); g.add(cyl(r, 0.05, BLACK(), x, y, z, 'x'), cyl(0.05, 0.07, STEEL(), x, y, z, 'x')); return g; };

const BUILDERS = {
  // Pec deck / oiseau à charge guidée : colonne de plaques derrière, dossier, deux bras qui se referment, grips.
  pec_fly(def) {
    const g = new THREE.Group(); const fr = M(def.color);
    g.add(box(0.7, 1.9, 0.18, fr, 0, 0, 0.5));                  // colonne et carter des plaques
    g.add(box(0.55, 0.03, 0.04, STEEL(), 0, 1.05, 0.4));
    g.add(box(0.5, 0.06, 1.0, fr, 0, 0.0, 0.05));              // lisse au sol
    g.add(box(0.1, 0.45, 0.1, fr, 0, 0.0, -0.2));
    g.add(box(0.4, 0.1, 0.4, PAD(), 0, 0.46, -0.28));          // assise
    g.add(box(0.38, 0.72, 0.1, PAD(), 0, 0.62, 0.1).rotateX(-0.12)); // dossier
    for (const s of [-1, 1]) {                                  // bras articulés
      g.add(tube([s * 0.14, 1.2, 0.2], [s * 0.5, 1.12, -0.15], 0.035, fr));
      g.add(box(0.08, 0.34, 0.1, PAD(), s * 0.52, 0.95, -0.17));   // coussin d'avant-bras
      g.add(cyl(0.025, 0.22, STEEL(), s * 0.55, 0.96, -0.32, 'z'));  // poignée
    }
    g.add(cyl(0.05, 0.14, STEEL(), 0, 1.22, 0.2));
    return g;
  },
  // Tirage vertical iso-latéral à disques : deux bras rouges inclinés, cadre en A, assise, appuie-cuisses.
  lat_pulldown(def) {
    const g = new THREE.Group(); const fr = M(def.color); const red = M(0xb3262d, { roughness: 0.35, metalness: 0.4 });
    g.add(box(1.4, 0.08, 0.1, fr, 0, 0, 0.7), box(1.4, 0.08, 0.1, fr, 0, 0, -0.7), box(0.1, 0.08, 1.5, fr, -0.65, 0, 0), box(0.1, 0.08, 1.5, fr, 0.65, 0, 0));
    for (const s of [-1, 1]) {
      g.add(tube([s * 0.5, 0.08, 0.1], [s * 0.35, 1.7, 0.45], 0.05, fr));   // montant incliné
      g.add(tube([s * 0.5, 0.08, 0.1], [s * 0.4, 1.0, -0.5], 0.04, fr));    // jambe avant
      g.add(tube([s * 0.35, 1.7, 0.45], [s * 0.55, 1.95, -0.7], 0.05, red)); // bras de tirage rouge
      g.add(cyl(0.025, 0.2, STEEL(), s * 0.55, 1.95, -0.78, 'x'));         // poignée
      g.add(plate(0.2, s * 0.62, 1.1, 0.62));                              // disque sur le manchon
    }
    g.add(box(0.5, 0.1, 0.4, PAD(), 0, 0.5, -0.15));                        // assise
    for (const s of [-1, 1]) g.add(box(0.12, 0.1, 0.34, PAD(), s * 0.3, 0.88, -0.45).rotateZ(s * 0.15)); // appuie-cuisses
    g.add(box(0.4, 0.05, 0.5, BLACK(), 0, 0.0, -0.75)); // repose-pieds
    return g;
  },
  // Leg curl assis à disques : dossier incliné, rouleau de jambes, bras de levier avec disque, repose-pieds.
  leg_curl(def) {
    const g = new THREE.Group(); const fr = M(def.color);
    g.add(box(0.12, 0.08, 1.8, fr, -0.35, 0, 0), box(0.12, 0.08, 1.8, fr, 0.35, 0, 0), box(0.8, 0.08, 0.12, fr, 0, 0, 0.7), box(0.8, 0.08, 0.12, fr, 0, 0, -0.6));
    g.add(box(0.45, 0.12, 0.75, PAD(), 0, 0.42, 0.3));                      // assise
    g.add(box(0.4, 0.6, 0.1, PAD(), 0, 0.5, 0.78).rotateX(0.35));           // dossier incliné
    g.add(tube([-0.25, 0.1, 0.1], [-0.25, 0.8, -0.1], 0.04, fr), tube([0.25, 0.1, 0.1], [0.25, 0.8, -0.1], 0.04, fr));
    g.add(cyl(0.07, 0.5, PAD(), 0, 0.62, -0.28, 'x'));                      // rouleau mollets
    g.add(tube([0, 0.62, -0.28], [0.45, 0.95, -0.55], 0.03, STEEL()));       // bras de levier
    g.add(plate(0.22, 0.6, 0.95, -0.58));
    g.add(box(0.5, 0.04, 0.4, BLACK(), 0, 0.02, -0.82).rotateX(0.5));       // plaque repose-pieds
    return g;
  },
  // Rameur : cage du volant devant, rail, siège et poignée.
  rower(def) {
    const g = new THREE.Group(); const fr = M(def.color);
    g.add(box(0.052, 0.06, 1.53, STEEL(), 0, 0.263, 0.265), box(0.56, 0.06, 0.056, fr, 0, 0.015, -1.05), box(0.56, 0.06, 0.056, fr, 0, 0.015, 1.05), box(0.05, 0.22, 0.05, fr, 0, 0.06, 1.0));
    g.add(cyl(0.268, 0.18, BLACK(), 0, 0.365, -0.8, 'x'), box(0.19, 0.13, 0.03, BLACK(), 0, 0.945, -0.88), box(0.03, 0.35, 0.03, fr, 0, 0.6, -0.92));
    g.add(box(0.3, 0.06, 0.25, PAD(), 0, 0.34, 0.16), cyl(0.014, 0.5, STEEL(), 0, 0.735, -0.652, 'x')); for (const s of [-1, 1]) g.add(box(0.11, 0.014, 0.28, BLACK(), s * 0.1, 0.18, -0.33).rotateX(0.73));
    return g;
  },
  // Barre de traction : deux montants, deux longerons, la barre en avant.
  pullup_bar(def) {
    const g = new THREE.Group(); const fr = M(def.color); g.add(box(1.0, 0.08, 0.06, fr, 0, 2.16, -0.43), box(1.0, 0.06, 0.06, fr, 0, 0.017, -0.43), cyl(0.016, 1.02, STEEL(), 0, 2.2, 0, 'x'));
    for (const s of [-1, 1]) g.add(box(0.07, 0.06, 1.2, fr, s * 0.535, 0.017, 0), box(0.07, 2.18, 0.07, fr, s * 0.535, 0.07, -0.43), box(0.05, 0.06, 0.46, fr, s * 0.535, 2.17, -0.18), box(0.15, 0.03, 0.046, BLACK(), s * 0.43, 0.405, -0.43));
    return g;
  },
  // Banc incliné : dossier relevé, assise, deux montants et leur barre.
  incline_bench(def) {
    const g = new THREE.Group(); const fr = M(def.color); g.add(box(0.29, 0.06, 0.33, PAD(), 0, 0.42, 0.3)); const back = box(0.29, 0.06, 0.86, PAD(), 0, 0, 0); back.rotation.x = 0.663; back.position.set(0, 0.71, -0.23); g.add(back);
    g.add(box(0.06, 0.06, 0.85, fr, 0, 0.3, -0.09), box(0.92, 0.06, 0.06, fr, 0, 0.3, -0.52), box(0.3, 0.05, 0.05, fr, 0, 0.015, 0.66), tube([0, 0.32, 0.27], [0, 0.05, 0.64], 0.03, fr), cyl(0.014, 1.28, STEEL(), 0, 1.22, -0.458, 'x'));
    for (const s of [-1, 1]) g.add(box(0.06, 0.06, 0.52, fr, s * 0.485, 0.015, -0.41), box(0.06, 1.26, 0.06, fr, s * 0.485, 0.07, -0.52), cyl(0.17, 0.03, BLACK(), s * 0.558, 1.22, -0.458, 'x'));
    return g;
  },
  // Poulie réglable : colonne et pile devant, deux longerons au sol, barre au bout du câble.
  cable_station(def) {
    const g = new THREE.Group(); const fr = M(def.color);
    for (const s of [-1, 1]) g.add(box(0.066, 0.08, 1.3, fr, s * 0.505, 0, 0), box(0.05, 2.0, 0.09, fr, s * 0.225, 0.06, -0.56));
    g.add(box(0.95, 0.08, 0.1, fr, 0, 0, -0.56), box(0.5, 0.1, 0.24, BLACK(), 0, 2.05, -0.52), box(0.32, 0.42, 0.13, BLACK(), 0, 0.12, -0.56), box(0.05, 1.95, 0.05, STEEL(), 0, 0.09, -0.452));
    g.add(cyl(0.004, 0.3, BLACK(), 0, 1.83, -0.34), cyl(0.015, 0.58, STEEL(), 0, 1.685, -0.34, 'x'));
    return g;
  },
  bench(def) {
    const g = new THREE.Group(); const fr = M(def.color);
    g.add(box(0.28, 0.1, 1.2, M(0x24467f), 0, 0.42, 0), box(0.1, 0.42, 1.1, fr, 0, 0, 0), box(0.62, 0.06, 0.1, fr, 0, 0, 0.5), box(0.62, 0.06, 0.1, fr, 0, 0, -0.5));
    for (const s of [-1, 1]) { g.add(box(0.06, 0.9, 0.06, fr, s * 0.45, 0, -0.35)); g.add(cyl(0.025, 0.1, STEEL(), s * 0.45, 0.93, -0.35, 'z')); }
    g.add(cyl(0.015, 1.9, STEEL(), 0, 0.93, -0.35, 'x')); g.add(plate(0.2, -0.82, 0.93, -0.35), plate(0.2, 0.82, 0.93, -0.35));
    return g;
  },
  dumbbell_rack(def) {
    const g = new THREE.Group(); const fr = M(def.color);
    g.add(box(1.1, 0.06, 0.4, fr, 0, 0.62, 0), box(1.1, 0.06, 0.4, fr, 0, 0.34, 0.04));
    for (const x of [-0.5, 0.5]) g.add(box(0.05, 0.7, 0.4, fr, x, 0, 0));
    for (let i = 0; i < 5; i += 1) g.add(cyl(0.05 + i * 0.006, 0.2, BLACK(), -0.42 + i * 0.21, 0.72, 0, 'x').rotateY(Math.PI / 2));
    return g;
  },
  bike_upright(def) {
    const g = new THREE.Group(); const fr = M(def.color);
    g.add(box(0.5, 0.05, 0.1, fr, 0, 0, 0.45), box(0.5, 0.05, 0.1, fr, 0, 0, -0.45), tube([0, 0.05, 0.4], [0, 0.95, -0.1], 0.04, fr));
    g.add(box(0.22, 0.07, 0.3, PAD(), 0, 0.85, 0.4)); g.add(tube([0, 0.5, -0.1], [0, 1.1, -0.3], 0.03, fr));
    g.add(box(0.4, 0.2, 0.06, BLACK(), 0, 1.1, -0.34)); g.add(cyl(0.16, 0.05, STEEL(), 0, 0.4, 0.05, 'x'));
    return g;
  },
  kettlebell_rack(def) {
    const g = new THREE.Group(); const fr = M(def.color);
    g.add(box(0.9, 0.05, 0.4, fr, 0, 0.4, 0), box(0.9, 0.05, 0.4, fr, 0, 0.05, 0));
    for (const x of [-0.45, 0.45]) g.add(box(0.05, 0.5, 0.4, fr, x, 0, 0));
    for (let i = 0; i < 4; i += 1) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.1 + i * 0.012, 14, 10), BLACK()); k.position.set(-0.33 + i * 0.22, 0.52, 0); g.add(k); g.add(tube([-0.33 + i * 0.22 - 0.05, 0.62, 0], [-0.33 + i * 0.22 + 0.05, 0.62, 0], 0.012, STEEL())); }
    return g;
  },
  carry_lane(def) {
    const g = new THREE.Group(); g.add(box(def.w, 0.02, def.d, M(def.color, { roughness: 0.9, metalness: 0 })));
    for (let i = 0; i < 6; i += 1) g.add(box(def.w * 0.6, 0.025, 0.06, M(0x1d1d1f), 0, 0, -def.d / 2 + 0.4 + i * 0.64));
    return g;
  },
  treadmill(def) {
    const g = new THREE.Group(); const fr = M(def.color);
    g.add(box(0.8, 0.14, 1.75, fr, 0, 0.1, 0.1), box(0.7, 0.04, 1.6, BLACK(), 0, 0.24, 0.1));
    for (const s of [-1, 1]) { g.add(box(0.05, 1.05, 0.05, fr, s * 0.4, 0.2, -0.75)); g.add(tube([s * 0.4, 1.2, -0.75], [s * 0.4, 1.0, -0.2], 0.022, STEEL())); }
    g.add(box(0.7, 0.2, 0.12, BLACK(), 0, 1.15, -0.77).rotateX(-0.4)); g.add(box(0.5, 0.08, 0.02, M(0x30c46b, { emissive: 0x0b5a2c }), 0, 1.22, -0.84));
    return g;
  },
  lockers(def) {
    const g = new THREE.Group(); const fr = M(def.color);
    for (let i = 0; i < 4; i += 1) { g.add(box(0.48, 1.8, 0.45, fr, -0.75 + i * 0.5, 0, 0)); g.add(box(0.4, 1.6, 0.02, M(0xa7adb6), -0.75 + i * 0.5, 0.1, -0.235)); g.add(box(0.03, 0.12, 0.03, BLACK(), -0.63 + i * 0.5, 0.9, -0.26)); }
    return g;
  },
  // Objets de confort : formes simples, sans fichier à charger.
  water_fountain(def) {
    const g = new THREE.Group(); g.add(box(0.38, 0.95, 0.36, M(0xeef2f5, { metalness: 0.1 })), box(0.26, 0.05, 0.05, STEEL(), 0, 0.72, -0.19), box(0.3, 0.3, 0.02, BLACK(), 0, 0.5, -0.185));
    g.add(cyl(0.15, 0.4, M(def.color, { transparent: true, opacity: 0.7, roughness: 0.15 }), 0, 1.16, 0)); return g;
  },
  wait_bench(def) {
    const g = new THREE.Group(); const wood = M(def.color, { roughness: 0.8, metalness: 0 });
    for (const z of [-0.14, 0, 0.14]) g.add(box(1.4, 0.04, 0.12, wood, 0, 0.42, z)); for (const x of [-0.55, 0.55]) g.add(box(0.06, 0.42, 0.38, BLACK(), x, 0, 0)); return g;
  },
  bin(def) { const g = new THREE.Group(); g.add(cyl(0.17, 0.62, M(def.color), 0, 0.31, 0), cyl(0.18, 0.06, BLACK(), 0, 0.65, 0), box(0.18, 0.03, 0.1, STEEL(), 0, 0.68, 0)); return g; },
  wall_mirror(def) {
    const g = new THREE.Group(); const fr = M(def.color); g.add(box(1.2, 1.8, 0.05, fr, 0, 0.1, 0), box(1.1, 1.7, 0.01, M(0xc9d8e2, { roughness: 0.08, metalness: 0.9 }), 0, 0.15, -0.03));
    for (const x of [-0.5, 0.5]) g.add(box(0.06, 0.1, 0.38, fr, x, 0, 0)); return g;
  },
  // Bac, trois parois, une barre et un rideau tiré : on y entre par devant, seuls les pieds dépassent.
  shower(def) {
    const g = new THREE.Group(); const tile = M(0xe8edf0, { roughness: 0.35, metalness: 0 }); const cloth = M(def.color, { roughness: 0.85, metalness: 0 });
    g.add(box(0.98, 0.1, 0.98, M(0xf6f7f8, { roughness: 0.4, metalness: 0 })), box(0.98, 2.0, 0.04, tile, 0, 0.1, 0.47)); for (const x of [-0.47, 0.47]) g.add(box(0.04, 2.0, 0.94, tile, x, 0.1, -0.02));
    g.add(cyl(0.015, 0.94, STEEL(), 0, 2.02, -0.45, 'x'), tube([0, 1.0, 0.42], [0, 2.0, 0.42], 0.014, STEEL()), tube([0, 2.0, 0.42], [0, 1.98, 0.2], 0.014, STEEL()), cyl(0.09, 0.025, STEEL(), 0, 1.96, 0.2), box(0.16, 0.05, 0.05, STEEL(), 0, 1.05, 0.43));
    for (let i = 0; i < 9; i += 1) g.add(cyl(0.052, 1.68, cloth, -0.4 + i * 0.1, 1.16, -0.45 + (i % 2) * 0.02)); return g;
  },
  plant(def) {
    const g = new THREE.Group(); g.add(cyl(0.16, 0.32, M(0xb5653a, { roughness: 0.9, metalness: 0 }), 0, 0.16, 0));
    for (let i = 0; i < 7; i += 1) { const a = i * 0.9; g.add(tube([0, 0.3, 0], [Math.cos(a) * 0.2, 0.75 + (i % 3) * 0.2, Math.sin(a) * 0.2], 0.03, M(def.color, { roughness: 0.8, metalness: 0 }))); } return g;
  },
  vending(def) {
    const g = new THREE.Group(); g.add(box(0.9, 1.83, 0.74, M(def.color), 0, 0, 0.03), box(0.58, 1.25, 0.02, M(0x16202c, { roughness: 0.15 }), -0.12, 0.45, -0.35), box(0.5, 0.16, 0.02, BLACK(), -0.12, 0.16, -0.35), box(0.14, 0.3, 0.02, STEEL(), 0.32, 0.95, -0.35));
    const cans = [0xd9483b, 0xf2b63c, 0x47a86b]; for (let r = 0; r < 4; r += 1) for (let c = 0; c < 4; c += 1) g.add(box(0.08, 0.17, 0.01, M(cans[(r + c) % 3]), -0.33 + c * 0.14, 0.53 + r * 0.29, -0.365)); return g;
  },
  wc(def) {
    const g = new THREE.Group(); const w = M(0xf3f4f6, { roughness: 0.3, metalness: 0 });
    g.add(box(1.5, 0.04, 1.5, M(0xe3e6ea, { roughness: 0.8, metalness: 0 })));
    g.add(box(1.5, 2.0, 0.04, M(0xd9dde2, { roughness: 0.9, metalness: 0 }), 0, 0, 0.73), box(0.04, 2.0, 1.5, M(0xd9dde2, { roughness: 0.9, metalness: 0 }), -0.73, 0, 0));
    g.add(box(0.4, 0.4, 0.55, w, 0, 0.04, 0.4)); g.add(box(0.4, 0.45, 0.2, w, 0, 0.44, 0.62)); g.add(box(0.5, 0.12, 0.35, w, 0.45, 0.8, 0.55));
    return g;
  },
};

// Machine complète. `height` sert à l'animation de fabrication.
export function buildMachine(defId) {
  const def = DEFS[defId]; const make = BUILDERS[defId];
  const g = make ? make(def) : new THREE.Group();
  if (!make) g.add(box(def.w, 0.8, def.d, M(def.color)));
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; } });
  const bb = new THREE.Box3().setFromObject(g);
  g.userData.height = Math.max(0.05, bb.max.y);
  return g;
}

// Animation « impression 3D » : la machine se construit du bas vers le haut, une bande bleue lumineuse marque la couche en cours.
const BAND = 0.16;
export function startBuild(group) {
  const top = group.userData.height; const lower = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0); const bandLo = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); const bandHi = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const blue = new THREE.MeshStandardMaterial({ color: 0x2f7bff, emissive: 0x1f5bff, emissiveIntensity: 1.2, transparent: true, opacity: 0.85, roughness: 0.4, metalness: 0, clippingPlanes: [bandLo, bandHi] });
  const clones = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.userData.realMat = o.material; const mats = Array.isArray(o.material) ? o.material : [o.material];
    const real = mats.map((m) => { const c = m.clone(); c.clippingPlanes = [lower]; return c; }); o.material = Array.isArray(o.material) ? real : real[0];
    const ghost = new THREE.Mesh(o.geometry, blue); ghost.position.copy(o.position); ghost.quaternion.copy(o.quaternion); ghost.scale.copy(o.scale); o.parent.add(ghost); clones.push(ghost);
  });
  const state = { t: 0, done: false };
  state.update = (dt, worldY = 0) => {
    state.t = Math.min(1, state.t + dt / 1.9); const e = 1 - (1 - state.t) ** 2; const y = worldY + e * (top + BAND);
    lower.constant = y - BAND; bandLo.constant = -(y - BAND); bandHi.constant = y;
    if (state.t >= 1 && !state.done) {
      state.done = true; clones.forEach((c) => c.parent?.remove(c));
      group.traverse((o) => { if (o.isMesh && o.userData.realMat) { o.material = o.userData.realMat; } });
    }
  };
  return state;
}
