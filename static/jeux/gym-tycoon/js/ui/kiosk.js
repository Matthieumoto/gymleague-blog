// Borne de badge de l'entrée : socle, mât, écran incliné tourné vers la porte et lecteur sans contact. Deux écrans dessinés
// une fois dans des canevas (« Passe ton badge », puis « Bienvenue » sur fond vert). Aucune règle : l'état dit seulement si un
// abonné est en train de badger (sim/visits.js atKiosk). Dessin original, sans marque.
import * as THREE from 'three';
import { atKiosk } from '../sim/visits.js';
import { kioskSpot } from '../fp/layout.js';
import { std, slab, P } from './materials.js';

const SCREEN = Object.freeze({ w: 0.26, h: 0.34 });
const TILT = 0.32;                   // rad : l'écran regarde un peu vers le haut
const IDLE = Object.freeze({ bg: '#10253d', ink: '#e9f1fa', accent: '#5fb0ff', glow: 0.7 });
const OK = Object.freeze({ bg: '#1c8f4b', ink: '#ffffff', accent: '#ffffff', glow: 1.25 });
const LED_IDLE = 0x3a8fe0; const LED_OK = 0x35e07c;

function screenCanvas(look, lines, icon) {
  const c = document.createElement('canvas'); c.width = 208; c.height = 272; const g = c.getContext('2d');
  g.fillStyle = look.bg; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = look.accent; g.fillStyle = look.accent; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round';
  icon(g);
  g.fillStyle = look.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 30px -apple-system, "Helvetica Neue", Arial, sans-serif';
  lines.forEach((t, i) => g.fillText(t, c.width / 2, 190 + i * 36));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// Carte et ondes du sans-contact ; coche.
function cardIcon(g) {
  g.strokeRect(38, 66, 82, 54); g.fillRect(50, 80, 18, 14);
  for (const r of [16, 30, 44]) { g.beginPath(); g.arc(124, 93, r, -0.75, 0.75); g.stroke(); }
}
function checkIcon(g) { g.beginPath(); g.arc(104, 92, 46, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(82, 94); g.lineTo(98, 110); g.lineTo(128, 74); g.stroke(); }

// Renvoie update(state) : écran vert tant qu'un abonné badge.
export function buildKiosk(world, plan) {
  const k = plan.furniture.find((f) => f.id === 'kiosk'); const at = kioskSpot(plan); const cx = (k.x0 + k.x1) / 2; const cz = at.z;
  const g = new THREE.Group(); world.add(g);
  const dark = std(0x24272c, { roughness: 0.45, metalness: 0.5 }); const steel = std(0xaab0b7, { roughness: 0.3, metalness: 0.85 });
  g.add(slab(k.x0, k.x1, k.z0, k.z1, 0, 0.03, steel), slab(cx - 0.05, cx + 0.07, cz - 0.08, cz + 0.08, 0.03, at.y - 0.08, dark));
  const head = new THREE.Group(); head.position.copy(P(cx - 0.02, cz, at.y)); head.rotation.set(0, -Math.PI / 2, 0); g.add(head);   // l'avant de la tête (+z local) regarde −x
  const tilt = new THREE.Group(); tilt.rotation.x = -TILT; head.add(tilt);
  const part = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; tilt.add(o); return o; };
  part(SCREEN.w + 0.04, SCREEN.h + 0.05, 0.05, dark, 0, 0.02, 0);
  const idle = screenCanvas(IDLE, ['Passe', 'ton badge'], cardIcon); const ok = screenCanvas(OK, ['Bienvenue'], checkIcon);
  const face = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: idle, emissiveIntensity: IDLE.glow, roughness: 0.25 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), face); screen.position.set(0, 0.02, 0.0265); tilt.add(screen);
  part(0.16, 0.1, 0.09, dark, 0, -SCREEN.h / 2 - 0.05, 0.05);                                           // lecteur sous l'écran
  const led = new THREE.MeshBasicMaterial({ color: LED_IDLE, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 8, 28), led); ring.position.set(0, -SCREEN.h / 2 - 0.05, 0.097); tilt.add(ring);
  let green = false;
  return {
    get green() { return green; },
    update(state) {
      const on = Object.values(state.visitors).some(atKiosk);
      if (on === green) return;
      green = on; face.emissiveMap = on ? ok : idle; face.emissiveIntensity = on ? OK.glow : IDLE.glow; led.color.setHex(on ? LED_OK : LED_IDLE);
    },
  };
}
