// Cinématique inverse à deux segments + profil temporel d'une poussée. Pur, sans DOM.

const EPS = 1e-9;

export function dist(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

// Épaule fixe, main (poignet) cible : renvoie le coude et le poignet réellement atteints.
// bend = +1 ou -1 : côté vers lequel le coude plie. La cible est ramenée à la portée si besoin.
export function solveTwoBone(shoulder, target, upper, fore, bend = 1) {
  const dx = target.x - shoulder.x;
  const dy = target.y - shoulder.y;
  const rawD = Math.hypot(dx, dy);
  const minD = Math.abs(upper - fore) + EPS;
  const maxD = upper + fore - EPS;
  const d = Math.min(maxD, Math.max(minD, rawD));
  const ux = rawD < EPS ? 1 : dx / rawD;
  const uy = rawD < EPS ? 0 : dy / rawD;
  const a = (d * d + upper * upper - fore * fore) / (2 * d);
  const h = Math.sqrt(Math.max(0, upper * upper - a * a));
  const base = { x: shoulder.x + ux * a, y: shoulder.y + uy * a };
  const elbow = { x: base.x - uy * h * bend, y: base.y + ux * h * bend };
  const wrist = { x: shoulder.x + ux * d, y: shoulder.y + uy * d };
  return { elbow, wrist, reached: Math.abs(rawD - d) < 1e-6 };
}

export const easeInOut = (u) => (u < 0.5 ? 2 * u * u : 1 - ((-2 * u + 2) ** 2) / 2);
export const easeOutCubic = (u) => 1 - (1 - u) ** 3;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const DOWN_MS = 140;
const MIN_DOWN_MS = 70;
const UP_MS = 210;
const ATTACK_MS = 60;

// Démarre (ou relance sans saut) une poussée à partir de la profondeur actuelle de la barre.
export function startPush(previous, now) {
  const from = previous ? sampleMotion(previous, now).depth : 0;
  const down = Math.max(MIN_DOWN_MS, DOWN_MS * (1 - from));
  return Object.freeze({ t0: now, from, down, up: UP_MS });
}

// depth : 0 = bras tendus (haut), 1 = barre sur la poitrine.
export function sampleMotion(anim, now) {
  if (!anim) return { depth: 0, effort: 0, phase: 'idle', done: true };
  const el = now - anim.t0;
  const total = anim.down + anim.up;
  if (el >= total) return { depth: 0, effort: 0, phase: 'idle', done: true };
  const attack = clamp01(el / ATTACK_MS);
  const release = 1 - smoothstep(0.7, 1, el / total);
  const effort = attack * release;
  if (el < anim.down) {
    const depth = anim.from + (1 - anim.from) * easeInOut(el / anim.down);
    return { depth, effort, phase: 'down', done: false };
  }
  const depth = 1 - easeOutCubic((el - anim.down) / anim.up);
  return { depth, effort, phase: 'up', done: false };
}
