// Bras d'un personnage tendu vers un point : l'épaule et le coude tournent, l'animation garde le reste. À appeler après person.update : les os du
// bras reprennent leur pose animée à l'image suivante (people-model.js).
import * as THREE from 'three';
import { elbow } from './tool-arm.js';

const [shoulder, joint, wrist, goal, bent, from, to] = Array.from({ length: 7 }, () => new THREE.Vector3());
const [turn, parent, inverse] = Array.from({ length: 3 }, () => new THREE.Quaternion());
const PALM = 0.085;                  // m du poignet au creux de la main
const at = (bone, out) => out.setFromMatrixPosition(bone.matrixWorld);

// Fait tourner un os, dans le repère du monde, pour amener la direction a sur la direction b.
function swing(bone, a, b) {
  turn.setFromUnitVectors(from.copy(a).normalize(), to.copy(b).normalize()); bone.parent.getWorldQuaternion(parent); inverse.copy(parent).invert();
  bone.quaternion.premultiply(parent).premultiply(turn).premultiply(inverse); bone.updateMatrixWorld(true);
}
// bones : os du personnage ; side : 'R' ou 'L' ; target : point du monde à tenir ; pole : côté du coude (monde) ; k : de 0 (animation) à 1.
export function reachHand(bones, side, target, pole, k = 1) {
  const [upper, fore, hand] = ['UpperArm', 'Forearm', 'Hand'].map((n) => bones[side + n]); if (k <= 0 || !upper || !fore || !hand) return;
  at(upper, shoulder); at(fore, joint); at(hand, wrist); const [u, v] = [shoulder.distanceTo(joint), joint.distanceTo(wrist)];
  goal.copy(target); from.subVectors(shoulder, goal).normalize(); goal.addScaledVector(from, PALM); goal.lerpVectors(wrist, goal, k);
  elbow(shoulder, goal, u, v, pole, bent); swing(upper, joint.sub(shoulder), bent.clone().sub(shoulder));
  at(fore, joint); at(hand, wrist); swing(fore, wrist.sub(joint), goal.sub(joint));
}
