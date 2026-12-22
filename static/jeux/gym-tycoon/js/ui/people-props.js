// Ce que les gens tiennent : haltères, kettlebells, carte de badge. Chaque objet est créé une fois par personne, puis montré ou caché.
import * as THREE from 'three';
import { dumbbellSize, kettlebellScale } from './assets-data.js';

const DUMBBELL = Object.freeze({ base: 10, spread: 0.018 });     // les têtes grossissent d'environ 2 % par kilo autour de 10 kg, comme au râtelier
const BELL_HANDLE = 0.262;                                       // m : milieu de l'anse au-dessus du sol, kettlebell de 24 kg
const TWO_HANDS = 0.046;                                         // m : à deux mains, chaque main est à côté du milieu de l'anse
// Carte au format bancaire, à plat contre le bout des doigts, face au lecteur. at : repère de la prise ; turn : pour la tenir droite.
const CARD = Object.freeze({ w: 0.0856, h: 0.054, t: 0.0011, at: Object.freeze([0.004, 0.041, 0.023]), turn: -0.64 });

export const dumbbellOf = (kg) => { const d = 1 + (kg - DUMBBELL.base) * DUMBBELL.spread; return Object.freeze({ kg, diametre: d, epaisseur: 1 + (d - 1) * 0.4 }); };

function card() {
  const g = new THREE.Group(); const flat = new THREE.Group(); flat.rotation.y = CARD.turn; g.add(flat); const o = new THREE.Mesh(new THREE.BoxGeometry(CARD.w, CARD.t, CARD.h), new THREE.MeshStandardMaterial({ name: 'carte-badge', color: 0xf3f3f1, roughness: 0.35 }));
  const band = new THREE.Mesh(new THREE.BoxGeometry(CARD.w * 0.18, CARD.t * 1.2, CARD.h), new THREE.MeshStandardMaterial({ name: 'carte-bande', color: 0xff6a13, roughness: 0.4 })); band.position.x = CARD.w * 0.3; o.castShadow = true; flat.add(o, band);
  return g;
}

// assets : bibliothèque de modèles (assets.js) ; batch : lots de dessin, facultatif. Renvoie { use(mouvement), dispose }.
export function createProps(person, loads, { assets, batch } = {}) {
  const made = new Map(); let shown = null;
  function hold(side, object, at) { person.hold(side, object, at); object.traverse((o) => { if (o.isMesh) o.frustumCulled = true; }); return object; }
  const bell = (kg, side, dx) => { const o = assets?.createKettlebell(kg); if (!o) return null; const k = kettlebellScale(kg); return hold(side, o, [dx * k, BELL_HANDLE * k, 0]); };
  const make = {
    curl: () => ['L', 'R'].map((side) => { const size = dumbbellOf(loads.curl); const o = assets?.createDumbbell(size); return o ? hold(side, o, [0, dumbbellSize(size).y, 0]) : null; }),
    swing: () => [bell(loads.swing, 'R', -TWO_HANDS)],
    portage: () => [bell(loads.portage, 'L', 0), bell(loads.portage, 'R', 0)],
    badge: () => [hold('R', card(), CARD.at)],
  };
  return {
    // Montre les objets du mouvement en cours et cache les autres.
    use(move) {
      if (move === shown) return; for (const o of made.get(shown) ?? []) o.visible = false; shown = move; if (!Object.hasOwn(make, move)) return;
      if (!made.has(move)) { const list = make[move]().filter(Boolean); made.set(move, list); person.group.updateMatrixWorld(true); if (move !== 'badge') for (const o of list) batch?.add(o); }
      for (const o of made.get(move)) o.visible = true;
    },
    dispose() {
      for (const [move, list] of made) for (const o of list) { batch?.remove(o); o.parent?.removeFromParent(); o.traverse((x) => { if (x.isMesh && (x.name === 'poids' || move === 'badge')) { x.geometry.dispose(); if (move === 'badge') x.material.dispose(); } }); }
      made.clear(); shown = null;
    },
  };
}
