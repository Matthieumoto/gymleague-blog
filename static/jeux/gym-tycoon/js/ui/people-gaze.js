// Regard : les yeux, puis un peu la tête, suivent un point (le joueur au comptoir). Mouvement ajouté par-dessus l'animation.
import * as THREE from 'three';

const EYES = Object.freeze({ yaw: 0.42, pitch: 0.24, speed: 14 });   // radians, 1/s
const HEAD = Object.freeze({ yaw: 0.55, pitch: 0.26, part: 0.6, speed: 3.5 });
const RANGE = 1.75;                  // radians : au-delà de cet angle, la personne ne se retourne pas
const DARTS = Object.freeze({ every: 1.6, size: 0.035 });           // petits mouvements naturels des yeux
const clamp = (v, m) => Math.min(m, Math.max(-m, v));

export function createGaze(bones, group) {
  const { Head, Neck, LEye, REye } = bones; if (!Head || !LEye || !REye) return { aim() {}, update() {} };
  group.updateMatrixWorld(true); const q = new THREE.Quaternion(); const p = new THREE.Vector3(); const base = new THREE.Quaternion(); const turn = new THREE.Quaternion(); const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  // Repère du personnage vu depuis la tête au repos : sert à exprimer « haut » et « droite » dans le repère de l'os.
  const still = group.getWorldQuaternion(new THREE.Quaternion()); const upright = (bone) => bone.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(still); const frame = upright(Head); const neckFrame = Neck ? upright(Neck) : null; const eyes = [LEye, REye].map((bone) => ({ bone, rest: bone.quaternion.clone() }));
  let target = null; let next = 0; const dart = { yaw: 0, pitch: 0 }; const eye = { yaw: 0, pitch: 0 }; const head = { yaw: 0, pitch: 0 };

  // Rotation (lacet, tangage) du repère « droit », exprimée dans le repère de l'os f.
  function spin(a, f) { euler.set(a.pitch, a.yaw, 0); turn.setFromEuler(euler); return q.copy(f).multiply(turn).multiply(base.copy(f).invert()); }
  function wanted() {
    if (!target) return { yaw: 0, pitch: 0 };
    Head.getWorldQuaternion(q).multiply(frame); LEye.getWorldPosition(p); const v = target.clone().sub(p).applyQuaternion(q.invert());
    const yaw = Math.atan2(-v.x, -v.z); return Math.abs(yaw) > RANGE ? { yaw: 0, pitch: 0 } : { yaw, pitch: Math.atan2(v.y, Math.hypot(v.x, v.z)) };
  }
  const ease = (a, to, k) => { a.yaw += (to.yaw - a.yaw) * k; a.pitch += (to.pitch - a.pitch) * k; };
  return {
    aim(point) { target = point ? new THREE.Vector3().copy(point) : null; },
    update(dt) {
      group.updateWorldMatrix(true, true); const w = wanted(); next -= dt;
      if (next <= 0) { next = DARTS.every * (0.4 + Math.random()); dart.yaw = (Math.random() - 0.5) * DARTS.size * 2; dart.pitch = (Math.random() - 0.5) * DARTS.size; }
      ease(head, { yaw: clamp(w.yaw * HEAD.part, HEAD.yaw), pitch: clamp(w.pitch * HEAD.part, HEAD.pitch) }, Math.min(1, dt * HEAD.speed));
      if (Math.abs(head.yaw) + Math.abs(head.pitch) > 1e-4) { const half = { yaw: head.yaw / 2, pitch: head.pitch / 2 }; if (Neck) Neck.quaternion.multiply(spin(half, neckFrame)); Head.quaternion.multiply(spin(half, frame)); }
      ease(eye, { yaw: clamp(w.yaw - head.yaw, EYES.yaw) + dart.yaw, pitch: clamp(w.pitch - head.pitch, EYES.pitch) + dart.pitch }, Math.min(1, dt * EYES.speed));
      for (const e of eyes) e.bone.quaternion.copy(e.rest).premultiply(spin(eye, frame));
    },
  };
}
