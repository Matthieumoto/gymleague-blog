// La femme devant la vitre (H53), à l'écran : le corps de la première cliente, demandé un peu plus tôt. Quand sa visite commence, la salle reprend ce
// même corps (crowd.js) : le passage de l'une à l'autre ne se voit pas. Aucun visiteur, aucun nom, aucune visée : fp/lingering.js dit où elle est.
import * as THREE from 'three';
import { WAITER, waiterNow, waiterSoon } from '../fp/lingering.js';
import { bodyOfClient } from './people-look.js';
import { reachHand } from './people-reach.js';

const EARLY = 120;                   // s de jeu : son corps se charge avant qu'elle ne paraisse
const WRIST = Object.freeze({ ahead: 0.3, side: -0.02, up: 1.2 });      // m : le poignet levé devant la poitrine ; side : vers sa droite
const ELBOW = new THREE.Vector3(0, -1, 0);

export function createWaitingOutside({ people3d, group }) {
  let body = null; let gone = false; const wrist = new THREE.Vector3();
  // Le poignet levé devant elle : le bras suit, et ses yeux aussi.
  function look(m, at) {
    const tall = m.userData.look?.taille ?? 1; const a = m.rotation.y; const { x, z } = m.position; const [fx, fz] = [-Math.sin(a), -Math.cos(a)];
    wrist.set(x + fx * WRIST.ahead - fz * WRIST.side, WRIST.up * tall, z + fz * WRIST.ahead + fx * WRIST.side); return at.watch > 0.1 ? wrist : null;
  }
  function drop() { if (body) people3d.disposePerson(body); body = null; }
  return {
    update(state, dt, clock) {
      const at = waiterNow(state); if (!at && !waiterSoon(state, EARLY)) { drop(); return; }
      if (!body && !gone) { body = people3d.createPerson(WAITER.personId, { name: WAITER.name, model: bodyOfClient(WAITER.personId, WAITER.name) }); group.add(body); }
      if (!body) return; body.visible = Boolean(at); if (!at) return;
      people3d.updatePerson(body, { id: 'dehors', personId: WAITER.personId, state: 'outside', pose: null, ...at, gaze: look(body, at) }, dt, clock, null);
      const bones = body.userData.person?.bones; if (at.watch > 0 && bones) { look(body, at); reachHand(bones, 'L', wrist, ELBOW, at.watch); }
    },
    // Sa visite commence : le corps passe à la salle, là où il est. null si ce n'est pas elle, ou si elle n'était pas là.
    take(personId) { if (!body || personId !== WAITER.personId) return null; const m = body; body = null; gone = true; m.visible = true; return m; },
    get body() { return body; }, dispose: drop,
  };
}
