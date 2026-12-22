// L'outil du joueur, tel que le miroir le montre : son double tient le même balai ou le même chiffon, du même bras. Le balai du joueur s'allonge
// jusqu'à la poussière (la perspective le cache) ; dans la glace, il garde sa vraie longueur et balaie devant ses pieds. Vu dans le reflet seulement.
import * as THREE from 'three';
import { BROOM, COLLAR, buildBroom } from './tool-props.js';
import { VIEWER_LAYER } from './mirror.js';
import { reachHand } from './people-reach.js';

const STICK = 1.32;                  // m du bout du manche au collier
const BELOW = 0.42;                  // m de manche au-dessus de la main
const RATE = 7;                      // 1/s : le bras se lève et redescend
const UP = new THREE.Vector3(0, 1, 0); const POLE = Object.freeze({ side: 0.6, down: 0.8 });

export function createMirrorTool(pbr) {
  const broom = buildBroom(pbr); broom.group.name = 'balai-reflet'; broom.group.visible = false; broom.setLength(STICK); broom.group.traverse((o) => { o.layers.set(VIEWER_LAYER); if (o.isMesh) o.frustumCulled = false; });
  const [grip, foot, stick, side, front, pole, local] = Array.from({ length: 7 }, () => new THREE.Vector3()); const frame = new THREE.Matrix4(); const back = new THREE.Quaternion(); let k = 0;
  // Brosse au sol, en direction de la poussière visée, à la distance que permet le manche.
  function place(held) {
    front.subVectors(held.goal, grip).setY(0); if (front.lengthSq() < 1e-4) front.set(0, 0, -1); front.normalize();
    const high = Math.max(0.1, grip.y - COLLAR); const long = STICK - BELOW; const out = Math.sqrt(Math.max(0.04, long * long - high * high)); foot.copy(grip).addScaledVector(front, out).setY(0);
    side.crossVectors(UP, front).normalize(); frame.makeBasis(side, UP, stick.crossVectors(side, UP)); broom.group.position.copy(foot); broom.group.quaternion.setFromRotationMatrix(frame);
    local.copy(foot).setY(COLLAR); stick.subVectors(grip, local).normalize().applyQuaternion(back.copy(broom.group.quaternion).invert()); broom.stick.quaternion.setFromUnitVectors(UP, stick);
  }
  return {
    group: broom.group, BROOM,
    // Une image, après le corps : held : { name, grip, goal } (tool.js pose) ou null ; bones : os du héros ; yaw : cap du rendu.
    update(held, bones, yaw, dt) {
      k += ((held ? 1 : 0) - k) * Math.min(1, dt * RATE); if (held) grip.copy(held.grip);
      broom.group.visible = held?.name === 'broom' && k > 0.35; if (k < 0.01 || !bones) return; if (broom.group.visible) place(held);
      pole.set(Math.cos(yaw) * POLE.side, -POLE.down, -Math.sin(yaw) * POLE.side); reachHand(bones, 'R', grip, pole, k);
    },
    dispose() { broom.dispose(); broom.group.removeFromParent(); },
  };
}
