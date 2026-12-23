// Bras et jambe des deux garçons, posés par le calcul par-dessus leurs mouvements : mains dans les poches, bras tendus pendant la poussée, pied sur
// le bonnet. Chaque membre : deux os, une cible, un côté pour le coude ou le genou (tool-arm.js, elbow). Repère : celui du corps, l'avant vers −z.
import * as THREE from 'three';
import { elbow } from '../tool-arm.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// m, pour une taille de 1 : poignet à l'entrée de la poche, mains armées près du torse, bras tendus. x : vers l'extérieur.
const POCKET = V(0.146, 0.905, -0.045); const READY = V(0.16, 1.06, -0.26); const SHOVE = V(0.13, 1.19, -0.6); const READY_AT = 0.25;      // READY_AT : part de la courbe où les mains sont armées
const ELBOW = Object.freeze({ pocket: V(0.85, -0.1, 0.75), push: V(0.75, -0.9, 0.2) }); const KNEE = V(0.12, 0, -1);
const HAND = Object.freeze({ pocket: { along: V(-0.16, -1, -0.12), palm: V(-1, 0, 0.1) }, push: { along: V(-0.12, 0.95, -0.28), palm: V(0, -0.22, -1) } });      // doigts, puis creux de la paume
const LEAN = 0.2;                    // rad : le buste accompagne la poussée
const ANKLE = 0.085;                 // m : cheville au-dessus de la semelle
const smooth = (k) => k * k * (3 - 2 * k);

// person : people-model.js, en pose de repos. Renvoie { release (avant l'animation), apply (après) }.
export function aimLimbs(person, { nod = 0 } = {}) {
  const { bones, group, body } = person; const size = () => body.scale.x; const sides = [['L', bones.LUpperArm], ['R', bones.RUpperArm]].map(([s, o]) => ({ s, sign: Math.sign(group.worldToLocal(o.getWorldPosition(V(0, 0, 0))).x) || 1 }));
  const kept = [bones.Spine1, bones.Spine].filter(Boolean).map((o) => ({ o, q: o.quaternion.clone(), used: false })); const [root, turn, parent, world, goalQ] = Array.from({ length: 5 }, () => new THREE.Quaternion()); const [from, to, at, joint, pole, x, y, z] = Array.from({ length: 8 }, () => V(0, 0, 0)); const m = new THREE.Matrix4();
  // Repère de repos de chaque main : doigts, creux de la paume (du côté de l'objet tenu). Celui du pied : à plat.
  const palms = Object.fromEntries(sides.map(({ s }) => { const along = bones[`${s}Finger2`].position.clone().normalize(); const palm = V(0, 0, 0).crossVectors(along, bones[`${s}Finger4`].position.clone().sub(bones[`${s}Finger1`].position)).normalize(); const grip = person.moves.grip(person.sex, s); if (grip && palm.dot(V(...grip.centre)) < 0) palm.negate(); return [s, basis(along, palm, new THREE.Quaternion()).invert()]; }));
  const footFlat = bones.RFoot.getWorldQuaternion(new THREE.Quaternion()).premultiply(group.getWorldQuaternion(new THREE.Quaternion()).invert());

  function basis(dir, normal, out) { x.copy(dir).normalize(); z.copy(normal).addScaledVector(x, -normal.dot(x)).normalize(); y.crossVectors(z, x); return out.setFromRotationMatrix(m.makeBasis(x, y, z)); }
  // Donne à un os, en part k, l'orientation voulue dans la scène.
  function orient(bone, wanted, k) { bone.parent.getWorldQuaternion(parent).invert(); bone.quaternion.slerp(goalQ.copy(parent).multiply(wanted), k); bone.updateWorldMatrix(false, true); }
  // Tourne un os pour que son bout (l'os suivant) vienne vers un point.
  function point(bone, tip, target, k) { from.setFromMatrixPosition(tip.matrixWorld).sub(at.setFromMatrixPosition(bone.matrixWorld)).normalize(); to.copy(target).sub(at).normalize(); turn.setFromUnitVectors(from, to); orient(bone, world.setFromRotationMatrix(m.extractRotation(bone.matrixWorld)).premultiply(turn), k); }
  function limb(a, b, c, target, side, k) { const s = V(0, 0, 0).setFromMatrixPosition(a.matrixWorld); const n = size(); elbow(s, target, b.position.length() * n, c.position.length() * n, pole.copy(side).applyQuaternion(root), joint); const mid = joint.clone(); point(a, b, mid, k); point(b, c, target, k); }
  const inScene = (v, sign) => V(v.x * sign, v.y, v.z).multiplyScalar(size()).applyQuaternion(root).add(at.setFromMatrixPosition(group.matrixWorld));

  function arms(push) {
    const armed = Math.min(1, push / READY_AT); const out = smooth(Math.min(1, Math.max(0, (push - READY_AT) / (1 - READY_AT)))); const pushing = armed > 0; const hip = bones.Pelvis.getWorldPosition(V(0, 0, 0)).sub(group.position.clone().applyMatrix4(group.parent.matrixWorld)); hip.y = 0;
    for (const { s, sign } of sides) {
      const goal = V(0, 0, 0).copy(POCKET).lerp(READY, smooth(armed)).lerp(SHOVE, out); const target = inScene(goal, sign); if (!pushing) target.add(hip); const side = V(0, 0, 0).copy(ELBOW.pocket).lerp(ELBOW.push, armed); side.x *= sign;
      limb(bones[`${s}UpperArm`], bones[`${s}Forearm`], bones[`${s}Hand`], target, side, 1);
      const along = V(0, 0, 0).copy(HAND.pocket.along).lerp(HAND.push.along, armed); const palm = V(0, 0, 0).copy(HAND.pocket.palm).lerp(HAND.push.palm, armed); for (const v of [along, palm]) { v.x *= sign; v.applyQuaternion(root); } orient(bones[`${s}Hand`], basis(along, palm, new THREE.Quaternion()).multiply(palms[s]), 1);
    }
  }
  // foot : fp/intro.js FOOT ; x et z du plan, y : semelle au-dessus du trottoir.
  function step(foot) {
    const target = V(foot.x - 6, foot.y + ANKLE * size(), -foot.z).add(V(0, group.position.y, 0)).applyMatrix4(group.parent.matrixWorld); limb(bones.RThigh, bones.RCalf, bones.RFoot, target, KNEE, foot.k); orient(bones.RFoot, new THREE.Quaternion().copy(root).multiply(footFlat), foot.k);
  }
  function tilt(bone, angle) { if (!bone || !angle) return; const axis = V(1, 0, 0).applyQuaternion(root); turn.setFromAxisAngle(axis, angle); orient(bone, world.setFromRotationMatrix(m.extractRotation(bone.matrixWorld)).premultiply(turn), 1); }
  return {
    // Les os du dos retrouvent la pose de l'animation avant qu'elle n'avance : elle n'écrit que ce qui change.
    release() { for (const k of kept) if (k.used) { k.o.quaternion.copy(k.q); k.used = false; } },
    apply({ push = 0, foot = null } = {}) {
      group.getWorldQuaternion(root); if (push > 0) for (const k of kept) { k.q.copy(k.o.quaternion); k.used = true; tilt(k.o, (-LEAN * push) / kept.length); }
      tilt(bones.Head, -nod); arms(push); if (foot?.k > 0) step(foot);
    },
  };
}
