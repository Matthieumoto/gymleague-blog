// Clients dehors, partie pure : la simulation les fait venir droit devant la porte, à travers le banc et la chaussée. L'affichage plie
// ce trajet le long du trottoir : même distance, même vitesse, même place à la porte. Rien ne change dans la simulation.
import { hashOf } from '../ui/people-look.js';

const STRAIGHT = 0.7;                // m devant la porte avant de tourner
const BEND = 0.9;                    // m : rayon du virage
const QUARTER = Math.PI / 2;
const SHOULDER = 0.34;               // m : on ne franchit pas la porte plus près de son bord
const DOORWAY = Object.freeze({ deep: 1, wide: 0.4 });      // m autour du seuil, et à côté de la porte, où l'on s'écarte du bord
const smooth = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

// La simulation passe au ras du montant : l'affichage écarte le client, assez pour ses épaules, et s'efface à un mètre du seuil.
function throughDoor({ door }, spot) {
  const near = 1 - smooth(Math.abs(spot.z) / DOORWAY.deep); if (near <= 0) return spot;
  const push = (gap) => (gap >= SHOULDER ? 0 : gap >= 0 ? SHOULDER - gap : SHOULDER * Math.max(0, 1 + gap / DOORWAY.wide)); const shift = (push(spot.x - door.x0) - push(door.x1 - spot.x)) * near;
  return shift ? { ...spot, x: spot.x + shift } : spot;
}

// at : { x, z, heading… } de la simulation ; id : identifiant du client, qui choisit son côté une fois pour toutes. Loin de la porte, dans
// la salle, rien ne change.
export function outsideSpot(plan, at, id) {
  const spot = throughDoor(plan, at); if (!(spot.z < 0)) return spot;
  const middle = (plan.door.x0 + plan.door.x1) / 2; const side = hashOf(String(id)) % 2 ? 1 : -1; const run = -spot.z; const turn = Math.min(QUARTER, Math.max(0, (run - STRAIGHT) / BEND)); const along = Math.max(0, run - STRAIGHT - BEND * QUARTER);
  const x = BEND * (1 - Math.cos(turn)) + along; const z = Math.min(run, STRAIGHT) + BEND * Math.sin(turn);
  // Décalage d'origine par rapport au milieu de la porte, tourné avec le trajet et resserré au loin.
  const cap = -side * turn; const off = (spot.x - middle) * Math.cos(turn / 2);
  return { ...spot, x: middle + side * x + off * Math.cos(cap), z: -z - off * Math.sin(cap), heading: (spot.heading ?? 0) + cap };
}
