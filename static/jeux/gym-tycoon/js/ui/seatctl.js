// S'asseoir au PC du bureau (D6) : enveloppe mince de fp/seat.js pour app.js. La caméra glisse de l'œil du joueur vers une
// pose qui cadre l'écran, puis revient. Le corps du joueur ne bouge pas ; rien n'est sauvegardé (décision 1 du plan).
import { INITIAL_SEAT, SEAT_PHASES, sitDown, standUp, seatTick, seatCamera, seatBlocksLook, monitorOpen, seatedPose } from '../fp/seat.js';

const AT_ONCE = 1e-6;                // s : animations réduites, la caméra est déjà arrivée à l'image suivante

// pc : boîte de l'écran (Game.plan().pc) ; eyeHeight : hauteur de l'œil debout (m) ; still() : animations réduites.
export function createSeatControl({ pc, eyeHeight, still = () => false }) {
  let state = INITIAL_SEAT;
  const swap = (next) => { const changed = next !== state; state = next; return changed; };
  return {
    get phase() { return state.phase; },
    // Assis ou en mouvement : ni regard ni marche, la souris est libre.
    get busy() { return seatBlocksLook(state); },
    // Arrivé devant l'écran : les onglets du PC s'affichent.
    get seated() { return monitorOpen(state); },
    // body : { x, z, yaw, pitch, bob } du joueur ; view : champ vertical (degrés) et rapport de l'écran.
    sit(body, { fov, aspect }) {
      const stand = { x: body.x, y: body.y ?? eyeHeight + (body.bob ?? 0), z: body.z, yaw: body.yaw, pitch: body.pitch };
      return swap(sitDown(state, { stand, seat: seatedPose(pc, { from: body, fov, aspect }), ...(still() ? { duration: AT_ONCE } : {}) }));
    },
    stand() { return swap(standUp(state)); },
    // Debout sur-le-champ (une pose lancée depuis le PC quitte l'écran sans attendre le glissement).
    reset() { state = INITIAL_SEAT; },
    // dt en secondes réelles ; renvoie 'seated', 'stood' ou null.
    tick(dt) { state = seatTick(state, dt); return state.event; },
    camera() { return seatCamera(state); },
    get standing() { return state.phase === SEAT_PHASES.STANDING; },
  };
}
