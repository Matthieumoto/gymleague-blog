// Matières et formes du décor. Matières dessinées une fois dans des canvas (aucun fichier externe, aucune marque) : caoutchouc, parquet,
// béton, dalles de plafond, lames du rideau, façades d'en face, écran du PC. Aucune règle ici.
import * as THREE from 'three';

const TEX_SIZE = 256;

// Bruit déterministe (rendu seulement : n'a rien à voir avec l'aléa de la simulation).
function noise(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
function canvas(w = TEX_SIZE, h = TEX_SIZE) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function texture(c, { repeat = true, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function speckle(g, rnd, n, size, tone) {
  for (let i = 0; i < n; i += 1) {
    const v = tone[0] + rnd() * tone[1];
    g.fillStyle = `rgba(${v},${v + 2},${v + 4},${0.18 + rnd() * 0.3})`;
    g.fillRect(rnd() * TEX_SIZE, rnd() * TEX_SIZE, size, size);
  }
}

// Dalles de caoutchouc de 1 m, granulat clair, joints sombres.
export function rubberTexture() {
  const [c, g] = canvas(); const rnd = noise(7);
  g.fillStyle = '#3c4046'; g.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  speckle(g, rnd, 5200, 1.3, [52, 46]);
  g.strokeStyle = 'rgba(18,19,22,0.95)'; g.lineWidth = 2.5; g.strokeRect(0, 0, TEX_SIZE, TEX_SIZE);
  return texture(c);
}

// Parquet de chêne : lames de 16 cm, joints décalés, teintes variées.
export function woodTexture() {
  const [c, g] = canvas(); const rnd = noise(11); const rows = 8; const hRow = TEX_SIZE / rows;
  for (let r = 0; r < rows; r += 1) {
    let x = -rnd() * 160;
    while (x < TEX_SIZE) {
      const len = 110 + rnd() * 120; const l = 52 + rnd() * 12;
      g.fillStyle = `hsl(${30 + rnd() * 6} ${34 + rnd() * 10}% ${l}%)`; g.fillRect(x, r * hRow, len, hRow);
      for (let k = 0; k < 6; k += 1) { g.fillStyle = `rgba(90,58,28,${0.05 + rnd() * 0.08})`; g.fillRect(x, r * hRow + rnd() * hRow, len, 1); }
      g.fillStyle = 'rgba(60,38,18,0.55)'; g.fillRect(x, r * hRow, 1.5, hRow);
      x += len;
    }
    g.fillStyle = 'rgba(60,38,18,0.6)'; g.fillRect(0, r * hRow + hRow - 1, TEX_SIZE, 1);
  }
  return texture(c);
}

// Béton lissé de la réserve.
export function concreteTexture() {
  const [c, g] = canvas(); const rnd = noise(23);
  g.fillStyle = '#8d8f91'; g.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  speckle(g, rnd, 3800, 2, [120, 40]);
  return texture(c);
}

// Faux plafond : dalles de 60 cm, perforations fines, ossature claire.
export function ceilingTexture() {
  const [c, g] = canvas(); const rnd = noise(31);
  g.fillStyle = '#eeeeea'; g.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  for (let i = 0; i < 1600; i += 1) { g.fillStyle = `rgba(150,150,145,${0.15 + rnd() * 0.25})`; g.fillRect(rnd() * TEX_SIZE, rnd() * TEX_SIZE, 1.2, 1.2); }
  g.strokeStyle = '#d4d4cf'; g.lineWidth = 3; g.strokeRect(0, 0, TEX_SIZE, TEX_SIZE);
  return texture(c);
}

// Lames d'un rideau métallique.
export function slatTexture() {
  const [c, g] = canvas(64, 64);
  g.fillStyle = '#9ea3aa'; g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) { g.fillStyle = '#7b8088'; g.fillRect(0, y, 64, 2); g.fillStyle = '#c0c4ca'; g.fillRect(0, y + 2, 64, 1); }
  return texture(c);
}

// Façade d'immeuble d'en face : enduit, fenêtres régulières, quelques-unes éclairées.
export function buildingTexture() {
  const [c, g] = canvas(512, 256); const rnd = noise(41);
  g.fillStyle = '#c9c2b6'; g.fillRect(0, 0, 512, 256);
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 12; col += 1) {
      const lit = rnd() < 0.22;
      g.fillStyle = lit ? '#f1d9a0' : `hsl(210 14% ${26 + rnd() * 10}%)`;
      g.fillRect(14 + col * 42, 22 + row * 58, 24, 36);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(14 + col * 42, 56 + row * 58, 24, 3);
    }
  }
  g.fillStyle = '#7d756b'; g.fillRect(0, 240, 512, 16);
  return texture(c, { repeat: true });
}

// Écran du PC : tableau de bord générique (blocs, courbe), sans texte de marque.
export function screenTexture() {
  const [c, g] = canvas(256, 160);
  g.fillStyle = '#14223a'; g.fillRect(0, 0, 256, 160);
  g.fillStyle = '#1f3b63'; g.fillRect(0, 0, 256, 18);
  [[10, 28, 110, 54], [130, 28, 116, 54], [10, 92, 236, 58]].forEach(([x, y, w, h]) => { g.fillStyle = '#20314d'; g.fillRect(x, y, w, h); });
  g.strokeStyle = '#6fb1ff'; g.lineWidth = 2; g.beginPath();
  [0, 12, 8, 22, 18, 30, 26, 36].forEach((v, i) => { const x = 20 + i * 30; const y = 140 - v; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
  g.fillStyle = '#e8c170'; g.fillRect(20, 40, 60, 8); g.fillStyle = '#9bb4d6'; g.fillRect(20, 56, 80, 5); g.fillRect(140, 40, 70, 6); g.fillRect(140, 54, 90, 5);
  return texture(c, { repeat: false });
}

// Film dépoli d'une vitrine : blanc laiteux, plus clair en haut, fines bandes satinées. Opaque : on ne voit pas à travers.
export function frostTexture() {
  const [c, g] = canvas(64, 256); const fade = g.createLinearGradient(0, 0, 0, 256);
  fade.addColorStop(0, '#f6fafb'); fade.addColorStop(0.55, '#e3eaed'); fade.addColorStop(1, '#c9d2d6');
  g.fillStyle = fade; g.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 8) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, y, 64, 3); }
  return texture(c, { repeat: false });
}

// Matière standard : couleur, rugosité, métal ; options libres.
export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });

// Repère du jeu → scène : le jeu pousse z vers le fond, la scène l'inverse pour garder +x à droite.
export const P = (x, z, y = 0) => new THREE.Vector3(x, y, -z);
// Boîte de x0 à x1, z0 à z1, y0 à y1 (coordonnées du jeu), ombres portées et reçues par défaut.
export function slab(x0, x1, z0, z1, y0, y1, m, { cast = true, receive = true } = {}) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m);
  o.position.copy(P((x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2)); o.castShadow = cast; o.receiveShadow = receive;
  return o;
}
