// Écrans allumés : tapis, vélo, borne, caisse, terminal, ordinateur, téléphone. Une seule image partagée (une case par écran) et une
// seule matière : tous les écrans de la salle partent en un appel de dessin. Dessins faits ici, sans marque ni image extérieure.
// Les dalles des modèles (nœuds « ecran », « ecran_client ») ont des UV de 0 à 1, image à l'endroit avec flipY = false.
import * as THREE from 'three';
import { SCREENS, cellOf, clockText, minutes } from './screens-data.js';

const FONT = '-apple-system, "Helvetica Neue", Arial, sans-serif';
const INK = Object.freeze({ back: '#0b0d10', soft: '#8d939b', text: '#f4f5f6', accent: '#ff7a2b', good: '#3ddc84', line: '#262a30' });
const GLOW = 0.85;
const EVERY = 0.4;                   // s : au plus deux ou trois envois d'image par seconde

const euros = (cents) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;
const text = (g, value, x, y, size, color = INK.text, weight = 600, align = 'left') => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.fillText(value, x, y); };
function figure(g, value, unit, label, x, y, size) { text(g, label, x, y - size * 1.02, size * 0.34, INK.soft, 500); text(g, value, x, y, size); const w = g.measureText(value).width; text(g, unit, x + w + size * 0.14, y, size * 0.38, INK.soft, 500); }

// Profil d'effort en barres : la part déjà faite est en couleur.
function bars(g, x, y, w, h, done) { const n = 16; for (let i = 0; i < n; i += 1) { const k = 0.35 + 0.65 * Math.abs(Math.sin(i * 0.72 + 0.4)); g.fillStyle = i / n < done ? INK.accent : INK.line; g.fillRect(x + (w * i) / n, y - h * k, (w / n) * 0.72, h * k); } }

const DRAW = {
  tapis(g, w, h, { speed = 0, distance = 0, time = 0 }) { figure(g, speed.toFixed(1).replace('.', ','), 'km/h', 'Vitesse', w * 0.05, h * 0.62, h * 0.34); figure(g, distance.toFixed(2).replace('.', ','), 'km', 'Distance', w * 0.36, h * 0.62, h * 0.34); figure(g, minutes(time), '', 'Temps', w * 0.68, h * 0.62, h * 0.34); bars(g, w * 0.05, h * 0.93, w * 0.9, h * 0.2, Math.min(1, time / 1200)); },
  velo(g, w, h, { cadence = 0, time = 0, power = 0 }) { figure(g, String(Math.round(cadence)), 'tr/min', 'Cadence', w * 0.07, h * 0.42, h * 0.24); figure(g, String(Math.round(power)), 'W', 'Puissance', w * 0.55, h * 0.42, h * 0.24); figure(g, minutes(time), '', 'Temps', w * 0.07, h * 0.86, h * 0.24); bars(g, w * 0.5, h * 0.86, w * 0.43, h * 0.24, Math.min(1, time / 1200)); },
  borne(g, w, h, { hello = false }) {
    if (hello) { g.fillStyle = INK.good; g.beginPath(); g.arc(w / 2, h * 0.36, w * 0.17, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#06130b'; g.lineWidth = w * 0.035; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * 0.43, h * 0.365); g.lineTo(w * 0.485, h * 0.4); g.lineTo(w * 0.58, h * 0.32); g.stroke(); text(g, 'Bonne séance', w / 2, h * 0.68, w * 0.1, INK.text, 600, 'center'); return; }
    text(g, 'Bienvenue', w / 2, h * 0.24, w * 0.125, INK.text, 600, 'center'); g.strokeStyle = INK.accent; g.lineWidth = w * 0.018; g.beginPath(); g.roundRect(w * 0.29, h * 0.36, w * 0.42, h * 0.2, w * 0.03); g.stroke(); g.fillStyle = INK.accent; g.fillRect(w * 0.29, h * 0.41, w * 0.42, h * 0.035);
    text(g, 'Passe ton badge', w / 2, h * 0.72, w * 0.085, INK.text, 500, 'center'); text(g, 'sur le lecteur', w / 2, h * 0.79, w * 0.085, INK.soft, 500, 'center');
  },
  caisse(g, w, h, { total = 0 }) { text(g, 'Accueil', w * 0.05, h * 0.14, h * 0.085); ['Abonnement', 'Séance', 'Boisson', 'Serviette', 'Cadenas', 'Badge'].forEach((t, i) => { const x = w * (0.05 + 0.305 * (i % 3)); const y = h * (0.24 + 0.31 * Math.floor(i / 3)); g.fillStyle = i === 0 ? INK.accent : INK.line; g.beginPath(); g.roundRect(x, y, w * 0.285, h * 0.27, h * 0.03); g.fill(); text(g, t, x + w * 0.02, y + h * 0.23, h * 0.062, i === 0 ? '#1d1d1f' : INK.text, 600); }); text(g, 'Total', w * 0.05, h * 0.95, h * 0.07, INK.soft, 500); text(g, euros(total), w * 0.95, h * 0.95, h * 0.085, total ? INK.good : INK.text, 600, 'right'); },
  client(g, w, h, { total = 0 }) { text(g, total ? 'Merci' : 'Bonjour', w / 2, h * 0.45, h * 0.24, INK.text, 600, 'center'); text(g, euros(total), w / 2, h * 0.8, h * 0.2, INK.good, 600, 'center'); },
  terminal(g, w, h, { paid = false }) { if (paid) { text(g, 'Paiement', w / 2, h * 0.42, h * 0.17, INK.good, 600, 'center'); text(g, 'accepté', w / 2, h * 0.68, h * 0.17, INK.good, 600, 'center'); return; } text(g, 'Carte', w / 2, h * 0.4, h * 0.2, INK.text, 600, 'center'); text(g, 'ou sans contact', w / 2, h * 0.68, h * 0.15, INK.soft, 500, 'center'); },
  ordinateur(g, w, h, { hour = 17, name = 'Ma salle', color = '#d4500b', inside = 13, visits = 27, cash = 18400 }) {
    g.fillStyle = '#f5f5f7'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(0, 0, w * 0.2, h); g.fillStyle = color; g.fillRect(0, 0, w * 0.2, h * 0.018); text(g, name.length > 13 ? `${name.slice(0, 12)}…` : name, w * 0.02, h * 0.1, h * 0.048, '#1d1d1f'); ['Journée', 'Clients', 'Machines', 'Caisse'].forEach((t, i) => text(g, t, w * 0.02, h * (0.21 + i * 0.085), h * 0.042, i ? '#6e6e73' : '#1d1d1f', i ? 500 : 600)); text(g, clockText(hour), w * 0.96, h * 0.1, h * 0.05, '#6e6e73', 500, 'right');
    [['Dans la salle', String(inside)], ['Venus ce soir', String(visits)], ['Caisse', `${Math.round(cash / 100)} €`]].forEach(([a, b], i) => { const x = w * (0.23 + i * 0.255); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x, h * 0.17, w * 0.235, h * 0.25, h * 0.025); g.fill(); text(g, a, x + w * 0.015, h * 0.245, h * 0.036, '#6e6e73', 500); text(g, b, x + w * 0.015, h * 0.37, h * 0.085, '#1d1d1f'); });
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(w * 0.23, h * 0.47, w * 0.745, h * 0.47, h * 0.025); g.fill(); g.strokeStyle = '#ff7a2b'; g.lineWidth = h * 0.011; g.beginPath(); for (let i = 0; i <= 40; i += 1) { const x = w * (0.25 + 0.7 * (i / 40)); const y = h * (0.86 - 0.3 * Math.exp(-(((i - 26) / 9) ** 2)) - 0.03 * Math.sin(i * 0.9)); if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke();
  },
  telephone(g, w, h, { hour = 17, ringing = false }) { if (ringing) { g.fillStyle = INK.good; g.fillRect(0, 0, w, h); text(g, 'Appel', w / 2, h * 0.66, h * 0.44, '#06130b', 700, 'center'); return; } text(g, clockText(hour), w / 2, h * 0.65, h * 0.42, INK.text, 600, 'center'); },
};

export function createScreens() {
  const canvas = document.createElement('canvas'); canvas.width = SCREENS.width; canvas.height = SCREENS.height; const g = canvas.getContext('2d'); g.textBaseline = 'alphabetic'; g.fillStyle = INK.back; g.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.flipY = false; texture.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({ name: 'ecrans', color: 0x05070a, roughness: 0.22, metalness: 0, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: GLOW }); material.userData.batch = true;
  const all = new Set(); let wait = 0;
  // Première case libre du genre ; toutes prises, la dernière est partagée : deux tapis de plus montrent la même chose, aucun ne reste noir.
  function cellFor(kind) { const used = new Set([...all].filter((s) => s.kind === kind).map((s) => s.cell)); let last = null; for (let n = 0; ; n += 1) { const cell = cellOf(kind, n); if (!cell) return last; if (!used.has(cell)) return cell; last = cell; } }

  function paint(screen) {
    const { x, y, w, h } = screen.cell; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.fillStyle = INK.back; g.fillRect(0, 0, w, h); DRAW[screen.kind](g, w, h, screen.data); g.restore(); screen.dirty = false;
  }
  return {
    material,
    // Allume la dalle « node » d'un modèle. kind : genre de dessin (screens-data.js). Renvoie { set(données), release() }, ou null si le modèle
    // n'a pas cette dalle. release : à appeler quand l'appareil est vendu ; sa case sert alors au suivant.
    attach(group, kind, node = 'ecran') {
      const cell = cellFor(kind); const holder = group?.getObjectByName(node); if (!cell || !holder) return null; const screen = { kind, cell, data: {}, dirty: true }; const made = [];
      holder.traverse((o) => {
        if (!o.isMesh) return; const from = o.geometry.attributes.uv; const uv = new Float32Array(from.count * 2); for (let i = 0; i < from.count; i += 1) { uv[i * 2] = (cell.x + from.getX(i) * cell.w) / SCREENS.width; uv[i * 2 + 1] = (cell.y + from.getY(i) * cell.h) / SCREENS.height; }
        o.geometry = o.geometry.clone(); made.push(o.geometry); o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.material = material; o.castShadow = false;
      });
      all.add(screen); paint(screen); texture.needsUpdate = true;
      return {
        set(data) { for (const [k, v] of Object.entries(data)) if (screen.data[k] !== v) { screen.data = { ...screen.data, ...data }; screen.dirty = true; return; } },
        release() { if (!all.delete(screen)) return; for (const geometry of made) geometry.dispose(); },
      };
    },
    update(dt) { wait -= dt; if (wait > 0 || ![...all].some((s) => s.dirty)) return; wait = EVERY; for (const s of all) if (s.dirty) paint(s); texture.needsUpdate = true; },
    // Courant : 0 éteint tous les écrans, 1 les allume.
    setPower(k) { material.emissiveIntensity = GLOW * k; },
    // Mémoire vidéo de la planche (calcul).
    get memory() { return SCREENS.width * SCREENS.height * 4 * 4 / 3; },
    dispose() { texture.dispose(); material.dispose(); },
  };
}
