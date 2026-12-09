// Décors des lieux 8 et 9 : championnat du monde (carte en points, colonnes éclairées, or) et Panthéon (marbre, statues et disques dorés).
import { THREE } from './three-setup.js';
import { mat, metal, box, cyl, canvasTex, instanced, UNIT_CYL } from './scene-venue-kit.js';
import { platformSlab, judgesTable, cameraFlashes } from './scene-props-stage.js';

// Continents simplifiés (longitude, latitude) pour la carte en points.
const LAND = [
  [[-168, 66], [-150, 71], [-125, 70], [-95, 72], [-80, 72], [-62, 60], [-55, 50], [-67, 45], [-76, 38], [-81, 31], [-80, 25], [-90, 29], [-97, 26], [-105, 22], [-97, 16], [-88, 15], [-83, 9], [-78, 8], [-92, 14], [-105, 20], [-110, 24], [-117, 32], [-124, 40], [-125, 49], [-135, 58], [-150, 60], [-165, 60]],
  [[-78, 8], [-72, 12], [-60, 10], [-50, 0], [-35, -6], [-40, -22], [-48, -28], [-58, -38], [-65, -42], [-68, -55], [-74, -50], [-72, -35], [-71, -18], [-80, -5]],
  [[-55, 60], [-45, 60], [-20, 70], [-20, 80], [-40, 83], [-60, 80], [-70, 76], [-55, 68]],
  [[-10, 36], [-9, 43], [-2, 48], [-5, 52], [5, 54], [8, 58], [5, 62], [12, 66], [25, 70], [40, 68], [40, 56], [30, 46], [28, 41], [20, 40], [16, 38], [12, 44], [3, 43]],
  [[-17, 21], [-16, 12], [-8, 5], [8, 4], [10, -2], [14, -12], [12, -25], [18, -34], [28, -33], [35, -22], [40, -12], [40, -2], [44, 10], [51, 12], [43, 12], [35, 28], [32, 31], [20, 32], [10, 34], [-5, 35], [-13, 28]],
  [[28, 41], [40, 56], [40, 68], [70, 73], [100, 77], [140, 72], [170, 68], [180, 65], [160, 58], [142, 50], [135, 35], [122, 30], [120, 22], [108, 18], [104, 8], [98, 8], [93, 18], [88, 22], [80, 10], [73, 20], [67, 25], [56, 26], [50, 30], [44, 40], [36, 36], [28, 36]],
  [[35, 30], [44, 30], [56, 24], [58, 20], [44, 13], [39, 22]],
  [[95, 5], [105, -6], [115, -8], [120, -4], [112, 0]],
  [[130, 32], [141, 36], [142, 44], [138, 38]],
  [[114, -22], [122, -18], [132, -12], [142, -11], [146, -19], [153, -27], [150, -37], [140, -38], [130, -32], [116, -35]],
  [[-6, 50], [2, 51], [0, 58], [-6, 58]],
  [[172, -35], [178, -38], [170, -46]],
];
const MAP_W = 360;
const MAP_H = 150;
const MAP_STEP = 3;
const GOLD = '#c9a24a';

// Points terrestres (coordonnées de la grille) calculés une fois depuis un masque canvas.
function landDots() {
  const c = document.createElement('canvas'); c.width = MAP_W; c.height = MAP_H;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  LAND.forEach((poly) => { g.beginPath(); poly.forEach(([lon, lat], i) => { const x = lon + 180; const y = 85 - lat; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.fill(); });
  const data = g.getImageData(0, 0, MAP_W, MAP_H).data;
  const dots = [];
  for (let y = 0; y < MAP_H; y += MAP_STEP) for (let x = 0; x < MAP_W; x += MAP_STEP) if (data[(y * MAP_W + x) * 4] > 128) dots.push([x, y]);
  return dots;
}

// Carte du monde en points clairs sur graphite, dessinée une seule fois.
function mapTexture(dots) {
  return canvasTex(1024, 440, (g, w, h) => {
    g.fillStyle = '#1d1d20'; g.fillRect(0, 0, w, h);
    const sx = w / MAP_W; const sy = h / MAP_H;
    g.fillStyle = '#d9d9de';
    dots.forEach(([x, y]) => g.fillRect(x * sx, y * sy, 5, 5));
  });
}

function monde(group, { def }) {
  platformSlab(group, def.platform, -3.8, 3.4, -2.4, 1.9, GOLD, 'dark');
  const back = def.room.back;
  const gold = metal(GOLD, 0.28);
  box(group, 8.1, 3.5, 0.12, mat('#17181b', { roughness: 0.5 }), 1.0, 2.6, back + 0.08);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 3.1), new THREE.MeshBasicMaterial({ map: mapTexture(landDots()) }));
  face.position.set(1.0, 2.6, back + 0.16); group.add(face);
  [4.38, 0.82].forEach((y) => box(group, 8.1, 0.1, 0.16, gold, 1.0, y, back + 0.12));
  // Quatre colonnes : fût graphite, socle et chapiteau dorés, filet de lumière blanche chaude.
  const strip = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff0d8', emissiveIntensity: 2.4 });
  [-5.2, -3.5, 5.5, 7.2].forEach((x) => {
    cyl(group, 0.38, 6.4, mat('#2a2b2e', { roughness: 0.4 }), x, 3.2, back + 1.0);
    cyl(group, 0.46, 0.14, gold, x, 0.07, back + 1.0); cyl(group, 0.46, 0.14, gold, x, 6.4, back + 1.0);
    box(group, 0.05, 6.0, 0.03, strip, x, 3.2, back + 1.0 + 0.385);
  });
  const judges = judgesTable(group, -0.5, -2.8, '#17181b', GOLD);
  const flashes = cameraFlashes(group, 10, [-9, 0.8, back + 0.6], [9, 7, back + 1.2]);
  let calm = false;
  return {
    update(t) { judges.update(t); flashes.update(t, calm); },
    onRep(t) { judges.flash(t); flashes.burst(t, 3, calm); },
    setReduced(r) { calm = r; },
  };
}

// Statue dorée en blocs : socle de marbre, jambes, buste, tête, bras levés tenant une barre.
function statue(parent, x, z, goldMat) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(0.62); parent.add(g);
  const marble = mat('#f4efe4', { roughness: 0.25 });
  box(g, 0.9, 1.0, 0.9, marble, 0, 0.5, 0); box(g, 1.0, 0.1, 1.0, goldMat, 0, 1.05, 0);
  [0.1, -0.1].forEach((dx) => box(g, 0.16, 0.8, 0.18, goldMat, dx, 1.5, 0));
  box(g, 0.42, 0.55, 0.24, goldMat, 0, 2.2, 0); box(g, 0.24, 0.24, 0.24, goldMat, 0, 2.62, 0);
  [1, -1].forEach((s) => { box(g, 0.12, 0.5, 0.12, goldMat, s * 0.3, 2.65, 0); box(g, 0.12, 0.4, 0.12, goldMat, s * 0.3, 3.0, 0); });
  box(g, 1.5, 0.05, 0.05, goldMat, 0, 3.25, 0);
  [0.7, -0.7].forEach((dx) => { cyl(g, 0.22, 0.08, goldMat, dx, 3.25, 0).rotation.z = Math.PI / 2; });
  return g;
}

function pantheon(group, { def }) {
  platformSlab(group, def.platform, -3.6, 3.0, -2.4, 1.7, GOLD, 'marble');
  const back = def.room.back;
  const gold = metal('#d4af4f', 0.25);
  const marble = mat('#f6f1e6', { roughness: 0.22 });
  for (let i = 0; i < 7; i += 1) {
    const x = -3.6 + i * 1.55;
    cyl(group, 0.3, 5.4, marble, x, 2.7, back + 0.5); box(group, 0.8, 0.2, 0.8, gold, x, 0.1, back + 0.5); box(group, 0.85, 0.28, 0.85, gold, x, 5.45, back + 0.5);
  }
  box(group, 12, 0.35, 1.1, marble, 1, 5.75, back + 0.5);
  statue(group, -2.1, back + 1.3, gold); statue(group, 3.0, back + 1.3, gold);
  [[-3.3, -1.7], [3.3, -1.2]].forEach(([x, z], i) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = 0.6; group.add(g);
    box(g, 0.7, 0.5 + i * 0.12, 0.7, marble, 0, 0.25 + i * 0.06, 0);
    cyl(g, 0.42, 0.08, gold, 0, 0.95 + i * 0.12, 0).rotation.x = Math.PI / 2;
  });
  void UNIT_CYL; void instanced;
  return { update() {} };
}

export const PROPS_GRAND = { monde, pantheon };
