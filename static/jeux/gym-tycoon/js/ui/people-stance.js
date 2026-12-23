// Bras et jambes écartés du corps pour les silhouettes larges : la même animation sert à tous, sans que les bras entrent dans le
// ventre. Ajouté par-dessus l'animation, seulement pour les mouvements debout sans contact avec une machine.
import * as THREE from 'three';

const PLAN = Object.freeze([['UpperArm', 'bras', 1], ['Forearm', 'bras', -0.62], ['Thigh', 'jambes', 1], ['Foot', 'jambes', -1]]);   // os, réglage, part
const FORWARD = new THREE.Vector3(0, 0, 1); const RAD = Math.PI / 180;

// À créer quand la personne est encore dans sa pose de repos.
export function createStance(bones, group) {
  group.updateMatrixWorld(true); const still = group.getWorldQuaternion(new THREE.Quaternion()); const q = new THREE.Quaternion(); const turn = new THREE.Quaternion();
  const joints = ['L', 'R'].flatMap((side) => PLAN.filter(([name]) => bones[side + name]).map(([name, key, part]) => {
    const bone = bones[side + name]; const frame = bone.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(still);
    return { bone, key, part: part * (side === 'L' ? -1 : 1) * RAD, frame, back: frame.clone().invert() };
  }));
  return {
    // wide : { bras, jambes } en degrés ; weight : 0 à 1.
    apply(wide, weight) {
      if (weight <= 0) return;
      for (const j of joints) { const angle = (wide[j.key] ?? 0) * j.part * weight; if (!angle) continue; turn.setFromAxisAngle(FORWARD, angle); j.bone.quaternion.multiply(q.copy(j.frame).multiply(turn).multiply(j.back)); }
    },
  };
}

// Tenue du corps : au départ, celle de l'animation ; ensuite la poitrine s'ouvre, les épaules passent en arrière, la tête reste droite.
// [os, axe, degrés à l'athlète] ; l'avant est vers −z.
const X = new THREE.Vector3(1, 0, 0); const Y = new THREE.Vector3(0, 1, 0);
const BEARING = Object.freeze([['Spine1', X, 2.4], ['Spine2', X, 3.4], ['Neck', X, -3.2], ['Head', X, -1.4], ['RClavicle', Y, -7], ['LClavicle', Y, 7]]);
export const BEARING_BONES = Object.freeze(BEARING.map(([name]) => name));
export function createBearing(bones, group) {
  group.updateMatrixWorld(true); const still = group.getWorldQuaternion(new THREE.Quaternion()); const [q, turn] = [new THREE.Quaternion(), new THREE.Quaternion()];
  const joints = BEARING.filter(([name]) => bones[name]).map(([name, axis, deg]) => { const bone = bones[name]; const frame = bone.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(still); return { bone, axis, angle: deg * RAD, frame, back: frame.clone().invert() }; });
  // k : de 0 (départ) à 1 (athlète).
  return { apply(k) { if (k <= 0) return; for (const j of joints) { turn.setFromAxisAngle(j.axis, j.angle * k); j.bone.quaternion.multiply(q.copy(j.frame).multiply(turn).multiply(j.back)); } } };
}
