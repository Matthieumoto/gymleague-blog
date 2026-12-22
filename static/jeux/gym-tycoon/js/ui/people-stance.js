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
