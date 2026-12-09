// Affiche murale « NO PAIN » : portrait graphique ORIGINAL (aucune photo, aucune personne réelle, aucun personnage existant).
// Style : aplats, trame de points côté ombre, grand disque orange derrière la tête. Dessiné sur canvas, une seule fois.
// Si jeu/affiche.png existe, il remplace ce dessin (voir poster-image.js) : c'est l'affiche modifiable sans code.
import { THREE } from './three-setup.js';
import { canvasTex, rng } from './scene-venue-kit.js';
import { POSTER_FILE, coverFit, loadPosterImage } from './poster-image.js';

const W = 512;
const H = 704;
const INK = '#1d1d1f';
const PAPER = '#f1f0ec';
const SKIN = '#efcdb0';
const SKIN_SHADE = '#d6a583';
const ORANGE = '#ff6a13';
export const POSTER_SIZE = Object.freeze({ w: W, h: H });

// Contour de la tête : front haut, mâchoire large et plutôt carrée, menton légèrement avancé.
function headPath(g) {
  g.beginPath();
  g.moveTo(176, 222);
  g.bezierCurveTo(172, 168, 214, 142, 262, 142);
  g.bezierCurveTo(314, 142, 350, 172, 348, 226);
  g.lineTo(346, 334);
  g.bezierCurveTo(344, 404, 312, 456, 262, 462);
  g.bezierCurveTo(212, 456, 180, 404, 178, 334);
  g.closePath();
}

function drawTorso(g) {
  g.fillStyle = SKIN_SHADE; // cou
  g.beginPath(); g.moveTo(218, 430); g.lineTo(306, 430); g.lineTo(318, 520); g.lineTo(206, 520); g.closePath(); g.fill();
  g.fillStyle = INK; // débardeur
  g.beginPath(); g.moveTo(50, 584); g.lineTo(84, 516); g.bezierCurveTo(120, 496, 176, 492, 206, 488);
  g.bezierCurveTo(226, 540, 298, 540, 318, 488); g.bezierCurveTo(350, 492, 404, 496, 440, 516); g.lineTo(474, 584); g.closePath(); g.fill();
  g.fillStyle = SKIN; // épaules nues
  g.beginPath(); g.moveTo(84, 516); g.bezierCurveTo(70, 540, 62, 562, 58, 584); g.lineTo(34, 584); g.lineTo(60, 520); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(440, 516); g.bezierCurveTo(454, 540, 462, 562, 466, 584); g.lineTo(490, 584); g.lineTo(464, 520); g.closePath(); g.fill();
}

// Trame de points : plus gros vers la gauche (côté ombre), clippée dans la tête.
function drawHalftone(g) {
  g.save(); headPath(g); g.clip();
  g.fillStyle = SKIN_SHADE;
  for (let y = 150; y < 470; y += 9) {
    for (let x = 172; x < 262; x += 9) {
      const r = 3.6 * Math.max(0, 1 - (x - 172) / 88);
      if (r < 0.6) continue;
      g.beginPath(); g.arc(x + (y % 18 ? 4.5 : 0), y, r, 0, 6.3); g.fill();
    }
  }
  g.restore();
}

function drawHair(g) {
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(170, 246);
  g.bezierCurveTo(150, 170, 196, 108, 268, 106);
  g.bezierCurveTo(336, 104, 372, 156, 352, 244);
  g.bezierCurveTo(346, 204, 318, 178, 276, 176);
  g.bezierCurveTo(252, 190, 200, 188, 170, 246);
  g.closePath(); g.fill();
  g.beginPath(); g.moveTo(238, 112); g.bezierCurveTo(256, 84, 300, 80, 330, 100); g.bezierCurveTo(300, 100, 270, 106, 238, 112); g.fill(); // épi
}

// Paupières mi-closes : sclère clippée, iris qui regarde de côté, grosse paupière sombre.
function drawEye(g, cx, cy) {
  g.save();
  g.beginPath(); g.ellipse(cx, cy, 25, 12, 0, 0, 6.3); g.clip();
  g.fillStyle = '#f7f5ef'; g.fillRect(cx - 26, cy - 13, 52, 26);
  g.fillStyle = INK; g.beginPath(); g.arc(cx + 8, cy + 3, 8, 0, 6.3); g.fill();
  g.fillStyle = SKIN_SHADE; g.fillRect(cx - 26, cy - 13, 52, 14); // paupière tombante
  g.restore();
  g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx - 27, cy - 2); g.quadraticCurveTo(cx, cy - 8, cx + 27, cy - 1); g.stroke();
  g.lineWidth = 2.5; g.strokeStyle = SKIN_SHADE;
  g.beginPath(); g.moveTo(cx - 20, cy + 17); g.quadraticCurveTo(cx, cy + 22, cx + 20, cy + 16); g.stroke(); // poche
}

function drawBrow(g, pts) {
  g.fillStyle = INK; g.beginPath();
  g.moveTo(...pts[0]); g.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]); g.lineTo(...pts[4]); g.bezierCurveTo(...pts[5], ...pts[6], ...pts[7]); g.closePath(); g.fill();
}

function drawFace(g) {
  headPath(g); g.fillStyle = SKIN; g.fill();
  drawHalftone(g);
  g.fillStyle = SKIN_SHADE; // oreilles
  [[174, 312], [350, 312]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, 11, 24, 0, 0, 6.3); g.fill(); });
  drawHair(g);
  drawEye(g, 224, 292); drawEye(g, 300, 292);
  drawBrow(g, [[188, 270], [206, 258], [232, 254], [254, 262], [252, 276], [232, 270], [210, 272], [190, 284]]); // sourcil gauche, bas
  drawBrow(g, [[282, 252], [302, 232], [334, 232], [352, 248], [348, 264], [330, 250], [306, 252], [286, 268]]); // sourcil droit, relevé
  g.strokeStyle = INK; g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round'; // nez
  g.beginPath(); g.moveTo(266, 296); g.bezierCurveTo(272, 330, 280, 346, 264, 358); g.bezierCurveTo(254, 362, 246, 358, 242, 352); g.stroke();
  g.fillStyle = 'rgba(160,110,80,0.35)';
  g.beginPath(); g.moveTo(268, 300); g.lineTo(290, 346); g.lineTo(268, 358); g.closePath(); g.fill();
  g.lineWidth = 6; // sourire en coin : un seul côté remonte
  g.beginPath(); g.moveTo(226, 402); g.bezierCurveTo(250, 408, 282, 404, 304, 386); g.stroke();
  g.lineWidth = 3.5;
  g.beginPath(); g.moveTo(316, 372); g.quadraticCurveTo(322, 388, 312, 402); g.stroke(); // fossette
  g.strokeStyle = SKIN_SHADE; g.lineWidth = 3;
  g.beginPath(); g.moveTo(244, 424); g.quadraticCurveTo(262, 432, 284, 424); g.stroke();
  g.save(); headPath(g); g.clip(); // barbe de trois jours
  const r = rng(12); g.fillStyle = 'rgba(29,29,31,0.35)';
  for (let i = 0; i < 260; i += 1) { const x = 190 + r() * 150; const y = 372 + r() * 90; if (y > 384 + Math.abs(x - 262) * 0.1 || x < 232 || x > 300) g.fillRect(x, y, 2, 2); }
  g.restore();
}

// Dessin complet de l'affiche (exporté pour être inspecté seul).
export function drawPoster(g) {
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  g.fillStyle = ORANGE; g.beginPath(); g.arc(256, 340, 226, 0, 6.3); g.fill();
  g.save(); g.beginPath(); g.rect(0, 0, W, H - 120); g.clip(); drawTorso(g); drawFace(g); g.restore();
  g.fillStyle = INK; g.fillRect(0, H - 120, W, 120);
  g.fillStyle = '#f5f5f7'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 92px system-ui, sans-serif'; g.fillText('NO PAIN', W / 2, H - 62);
  g.strokeStyle = INK; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10);
}

const POSTER_URL = new URL(`../${POSTER_FILE}`, import.meta.url).href;

// Remplace l'affiche dessinée par le PNG (recadré sans déformation) une fois chargé ; sinon, rien ne change.
function useImage(material, img) {
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const fit = coverFit(img.naturalWidth, img.naturalHeight, W, H);
  tex.repeat.set(fit.repeat[0], fit.repeat[1]);
  tex.offset.set(fit.offset[0], fit.offset[1]);
  tex.needsUpdate = true;
  material.map?.dispose();
  material.map = tex;
  material.needsUpdate = true;
}

export function buildPoster() {
  const tex = canvasTex(W, H, drawPoster);
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8 * (H / W)), material);
  loadPosterImage(POSTER_URL).then((img) => { if (img) useImage(material, img); });
  board.position.set(-2.5, 2.12, -2.585);
  board.receiveShadow = true;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.8 * (H / W) + 0.05, 0.012), new THREE.MeshStandardMaterial({ color: '#2a2b2e', roughness: 0.5 }));
  frame.position.set(-2.5, 2.12, -2.6);
  group.add(frame, board);
  return group;
}
