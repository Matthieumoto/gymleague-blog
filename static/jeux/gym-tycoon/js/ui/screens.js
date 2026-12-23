// Écrans allumés : tapis, vélo, borne, caisse, terminal, ordinateur, téléphone. Une seule image partagée (une case par écran) et une
// seule matière : tous les écrans de la salle partent en un appel de dessin. Dessins faits ici, sans marque ni image extérieure.
// Les dalles des modèles (nœuds « ecran », « ecran_client ») ont des UV de 0 à 1, image à l'endroit avec flipY = false.
import * as THREE from 'three';
import { OWN, SCREENS, cellOf, clockText, minutes } from './screens-data.js';
import { INK, euros, fontOf, text } from './screen-ink.js';
import { drawTill } from './screen-till.js';
import { drawDesktop } from './pc/miniature.js';

const GLOW = 0.85;
const EVERY = 0.4;                   // s : au plus deux ou trois envois d'image par seconde

// room : largeur à ne pas dépasser ; un nombre plus long s'écrit plus petit, il ne passe jamais sous son voisin.
function figure(g, value, unit, label, x, y, most, room = Infinity) { g.font = fontOf(600, most); const wide = g.measureText(value).width; g.font = fontOf(500, most * 0.38); const size = most * Math.min(1, room / (wide + most * 0.14 + g.measureText(unit).width)); text(g, label, x, y - size * 1.02, size * 0.34, INK.soft, 500); text(g, value, x, y, size); const w = g.measureText(value).width; text(g, unit, x + w + size * 0.14, y, size * 0.38, INK.soft, 500); }

// Profil d'effort en barres : la part déjà faite est en couleur.
function bars(g, x, y, w, h, done) { const n = 16; for (let i = 0; i < n; i += 1) { const k = 0.35 + 0.65 * Math.abs(Math.sin(i * 0.72 + 0.4)); g.fillStyle = i / n < done ? INK.accent : INK.line; g.fillRect(x + (w * i) / n, y - h * k, (w / n) * 0.72, h * k); } }

const DRAW = {
  tapis(g, w, h, { speed = 0, distance = 0, time = 0 }) { figure(g, speed.toFixed(1).replace('.', ','), 'km/h', 'Vitesse', w * 0.05, h * 0.62, h * 0.34, w * 0.285); figure(g, distance.toFixed(2).replace('.', ','), 'km', 'Distance', w * 0.36, h * 0.62, h * 0.34, w * 0.295); figure(g, minutes(time), '', 'Temps', w * 0.68, h * 0.62, h * 0.34, w * 0.29); bars(g, w * 0.05, h * 0.93, w * 0.9, h * 0.2, Math.min(1, time / 1200)); },
  velo(g, w, h, { cadence = 0, time = 0, power = 0 }) { figure(g, String(Math.round(cadence)), 'tr/min', 'Cadence', w * 0.07, h * 0.42, h * 0.24); figure(g, String(Math.round(power)), 'W', 'Puissance', w * 0.55, h * 0.42, h * 0.24); figure(g, minutes(time), '', 'Temps', w * 0.07, h * 0.86, h * 0.24); bars(g, w * 0.5, h * 0.86, w * 0.43, h * 0.24, Math.min(1, time / 1200)); },
  borne(g, w, h, { hello = false }) {
    if (hello) { g.fillStyle = INK.good; g.beginPath(); g.arc(w / 2, h * 0.36, w * 0.17, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#06130b'; g.lineWidth = w * 0.035; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * 0.43, h * 0.365); g.lineTo(w * 0.485, h * 0.4); g.lineTo(w * 0.58, h * 0.32); g.stroke(); text(g, 'Bonne séance', w / 2, h * 0.68, w * 0.1, INK.text, 600, 'center'); return; }
    text(g, 'Bienvenue', w / 2, h * 0.24, w * 0.125, INK.text, 600, 'center'); g.strokeStyle = INK.accent; g.lineWidth = w * 0.018; g.beginPath(); g.roundRect(w * 0.29, h * 0.36, w * 0.42, h * 0.2, w * 0.03); g.stroke(); g.fillStyle = INK.accent; g.fillRect(w * 0.29, h * 0.41, w * 0.42, h * 0.035);
    text(g, 'Passe ton badge', w / 2, h * 0.72, w * 0.085, INK.text, 500, 'center'); text(g, 'sur le lecteur', w / 2, h * 0.79, w * 0.085, INK.soft, 500, 'center');
  },
  caisse: drawTill,
  client(g, w, h, { total = 0 }) { if (!total) { text(g, 'Bienvenue', w / 2, h * 0.66, h * 0.46, INK.text, 600, 'center'); return; } text(g, 'Total', w * 0.05, h * 0.66, h * 0.34, INK.soft, 500); text(g, euros(total), w * 0.95, h * 0.68, h * 0.5, INK.good, 600, 'right'); },
  terminal(g, w, h, { paid = false }) { if (paid) { text(g, 'Paiement', w / 2, h * 0.42, h * 0.17, INK.good, 600, 'center'); text(g, 'accepté', w / 2, h * 0.68, h * 0.17, INK.good, 600, 'center'); return; } text(g, 'Carte', w / 2, h * 0.4, h * 0.2, INK.text, 600, 'center'); text(g, 'ou sans contact', w / 2, h * 0.68, h * 0.15, INK.soft, 500, 'center'); },
  // Le bureau « Fonte » en petit : en s'asseyant, le joueur voit s'ouvrir ce que l'écran montrait déjà. Sans courant, setPower éteint tout.
  ordinateur(g, w, h, { name = 'Ma salle', color = '#ff6a13' }) { drawDesktop(g, { name, color, on: true }, w, h); },
  telephone(g, w, h, { hour = 17, ringing = false }) { if (ringing) { g.fillStyle = INK.good; g.fillRect(0, 0, w, h); text(g, 'Appel', w / 2, h * 0.66, h * 0.44, '#06130b', 700, 'center'); return; } text(g, clockText(hour), w / 2, h * 0.65, h * 0.42, INK.text, 600, 'center'); },
};

export function createScreens() {
  // Une planche : son image, sa matière. La caisse a la sienne, plus fine : on la lit de près, et elle ne se redessine qu'à une vente.
  function sheetOf({ width, height }, anisotropy) {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; const g = canvas.getContext('2d'); g.textBaseline = 'alphabetic'; g.fillStyle = INK.back; g.fillRect(0, 0, width, height);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.flipY = false; texture.anisotropy = anisotropy;
    const material = new THREE.MeshStandardMaterial({ name: 'ecrans', color: 0x05070a, roughness: 0.22, metalness: 0, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: GLOW }); material.userData.batch = true; return { width, height, g, texture, material };
  }
  const common = sheetOf(SCREENS, 4); const own = new Map(Object.entries(OWN).map(([kind, size]) => [kind, sheetOf(size, 8)])); const sheets = [common, ...own.values()]; const sheetFor = (kind) => own.get(kind) ?? common;
  const all = new Set(); let wait = 0;
  // Première case libre du genre ; toutes prises, la dernière est partagée : deux tapis de plus montrent la même chose, aucun ne reste noir.
  function cellFor(kind) { const used = new Set([...all].filter((s) => s.kind === kind).map((s) => s.cell)); let last = null; for (let n = 0; ; n += 1) { const cell = cellOf(kind, n); if (!cell) return last; if (!used.has(cell)) return cell; last = cell; } }

  function paint(screen) {
    const { x, y, w, h } = screen.cell; const { g } = screen.sheet; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.fillStyle = INK.back; g.fillRect(0, 0, w, h); DRAW[screen.kind](g, w, h, screen.data); g.restore(); screen.dirty = false;
  }
  return {
    material: common.material,
    // Allume la dalle « node » d'un modèle. kind : genre de dessin (screens-data.js). Renvoie { set(données), release() }, ou null si le modèle
    // n'a pas cette dalle. release : à appeler quand l'appareil est vendu ; sa case sert alors au suivant.
    attach(group, kind, node = 'ecran') {
      const cell = cellFor(kind); const holder = group?.getObjectByName(node); if (!cell || !holder) return null; const sheet = sheetFor(kind); const screen = { kind, cell, sheet, data: {}, dirty: true }; const made = [];
      holder.traverse((o) => {
        if (!o.isMesh) return; const from = o.geometry.attributes.uv; const uv = new Float32Array(from.count * 2); for (let i = 0; i < from.count; i += 1) { uv[i * 2] = (cell.x + from.getX(i) * cell.w) / sheet.width; uv[i * 2 + 1] = (cell.y + from.getY(i) * cell.h) / sheet.height; }
        o.geometry = o.geometry.clone(); made.push(o.geometry); o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.material = sheet.material; o.castShadow = false;
      });
      all.add(screen); paint(screen); sheet.texture.needsUpdate = true;
      return {
        set(data) { for (const [k, v] of Object.entries(data)) if (screen.data[k] !== v) { screen.data = { ...screen.data, ...data }; screen.dirty = true; return; } },
        release() { if (!all.delete(screen)) return; for (const geometry of made) geometry.dispose(); },
      };
    },
    update(dt) { wait -= dt; if (wait > 0 || ![...all].some((s) => s.dirty)) return; wait = EVERY; for (const s of all) if (s.dirty) { paint(s); s.sheet.texture.needsUpdate = true; } },
    // Courant : 0 éteint tous les écrans, 1 les allume.
    setPower(k) { for (const s of sheets) s.material.emissiveIntensity = GLOW * k; },
    // Mémoire vidéo des planches (calcul).
    get memory() { return sheets.reduce((n, s) => n + s.width * s.height * 4 * 4 / 3, 0); },
    dispose() { for (const s of sheets) { s.texture.dispose(); s.material.dispose(); } },
  };
}
