// Corps du joueur en première personne, image par image : intention de déplacement, collisions (pas fourni par la
// simulation, sim/player.js via Game.stepPlayer), foulée et balancement de tête. Fonctions pures, temps réel en paramètre :
// la simulation n'en dépend jamais. La position reste hors sauvegarde (décision 1).
import { moveIntent, strideAdvance, headBob, smoothToward, STEP_LENGTH, MAX_PITCH } from './controls.js';
import { push, brake, settle, grounded } from './leap.js';

export const MAX_FRAME_DT = 0.1;     // s : un gel d'image (onglet caché, ramasse-miettes) ne téléporte pas le joueur
export const BOB_RETURN_RATE = 10;   // retour du balancement à zéro à l'arrêt (1/s)

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const body = (b) => Object.freeze({ x: b.x, z: b.z, yaw: b.yaw, pitch: b.pitch, stride: b.stride, bob: b.bob });

export const bodyAt = (spawn) => body({ x: spawn.x, z: spawn.z, yaw: finite(spawn.yaw) ? spawn.yaw : 0, pitch: finite(spawn.pitch) ? clamp(spawn.pitch, -MAX_PITCH, MAX_PITCH) : 0, stride: 0, bob: 0 });
export const withLook = (b, { yaw, pitch }) => body({ ...b, yaw, pitch });

// Téléportation (crochets de test) : position et regard ; null si la position est invalide.
export function teleportBody(b, { x, z, yaw, pitch }) {
  if (!finite(x) || !finite(z)) return null;
  return body({ x, z, yaw: finite(yaw) ? yaw : b.yaw, pitch: finite(pitch) ? clamp(pitch, -MAX_PITCH, MAX_PITCH) : b.pitch, stride: 0, bob: 0 });
}

// Une image : { actions, dt (s réelles), enabled (en jeu), headBob (réglage), speeds { walkSpeed, runSpeed } } et
// step(pos, delta) → { x, z }. Renvoie { body, steps (pas franchis, pour les sons), moved (m), running }.
// motion : élan et saut (fp/leap.js) ; rendu avec landed (il retombe sur ses pieds). Sans lui, la vitesse voulue s'applique d'un coup.
export function stepBody(b, { actions, dt, enabled, headBob: bobOn, speeds, motion = null }, step) {
  const t = finite(dt) ? clamp(dt, 0, MAX_FRAME_DT) : 0;
  const intent = enabled && t > 0 ? moveIntent(actions, b.yaw, speeds) : { x: 0, z: 0, moving: false, running: false };
  if (motion) return stepMoving(b, { t, intent, enabled, bobOn, speeds, motion }, step);
  const to = intent.moving ? step({ x: b.x, z: b.z }, { x: intent.x * t, z: intent.z * t }) : { x: b.x, z: b.z };
  const moved = Math.hypot(to.x - b.x, to.z - b.z);
  const s = strideAdvance(b.stride, moved, STEP_LENGTH[intent.running ? 'run' : 'walk']);
  const speedFactor = t > 0 ? moved / t / speeds.walkSpeed : 0;
  const bob = moved > 0 ? headBob(s.phase, speedFactor, bobOn) : smoothToward(b.bob, 0, t, BOB_RETURN_RATE);
  return { body: body({ x: to.x, z: to.z, yaw: b.yaw, pitch: b.pitch, stride: s.stride, bob }), steps: s.steps, moved, running: intent.running };
}

// La même image avec de l'élan : la vitesse rejoint celle voulue, la distance suit sa moyenne sur l'image. En l'air, ni pas ni balancement.
function stepMoving(b, { t, intent, enabled, bobOn, speeds, motion }, step) {
  const next = enabled ? push(motion, intent, t) : { ...motion, vx: 0, vz: 0 }; const asked = enabled ? { x: ((motion.vx + next.vx) / 2) * t, z: ((motion.vz + next.vz) / 2) * t } : { x: 0, z: 0 };
  const from = { x: b.x, z: b.z }; const to = asked.x || asked.z ? step(from, asked) : from; const got = { x: to.x - b.x, z: to.z - b.z }; const moved = Math.hypot(got.x, got.z);
  const { motion: after, landed } = settle(brake(next, asked, got, t), t, { soft: !bobOn }); const down = grounded(motion);
  const s = down ? strideAdvance(b.stride, moved, STEP_LENGTH[intent.running ? 'run' : 'walk']) : { stride: 0, steps: 0, phase: 0 };
  const bob = down && moved > 0 ? headBob(s.phase, moved / t / speeds.walkSpeed, bobOn) : smoothToward(b.bob, 0, t, BOB_RETURN_RATE);
  return { body: body({ x: to.x, z: to.z, yaw: b.yaw, pitch: b.pitch, stride: s.stride, bob }), motion: after, landed, steps: s.steps, moved, running: intent.running };
}
